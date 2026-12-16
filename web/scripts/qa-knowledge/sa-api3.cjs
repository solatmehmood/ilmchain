// Campuses route (correct params) + IDOR across schools, then own-user signout/replay + must_change_password + inactive + login UI flows.
const fs = require('fs'); const L = require('./sa-lib.cjs'); const { sb, ok, bad, info, chk } = L; const { chromium } = require(L.PW);
const I = L.ids();
const J = (m, u, body, ctx) => ctx.request.fetch(L.APP + u, { method: m, headers: { 'content-type': 'application/json' }, data: body === undefined ? undefined : JSON.stringify(body), failOnStatusCode: false, timeout: 60000 }).then(async r => { const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {} return { s: r.status(), j, t }; });
async function ui(browser, path_, email, pw, wait = 6000) {
  const c = await browser.newContext(); const p = await c.newPage(); const errs = [];
  p.on('console', m => m.type() === 'error' && errs.push(m.text().slice(0, 150))); p.on('pageerror', e => errs.push('PAGEERR ' + e.message.slice(0, 150)));
  await p.goto(L.APP + path_, { waitUntil: 'networkidle', timeout: 90000 }).catch(() => {});
  if (email !== null) { for (let i = 0; i < 8; i++) { await p.fill('input[type=email]', email); await p.waitForTimeout(250); if (await p.inputValue('input[type=email]') === email) break; } }
  if (pw !== null) await p.fill('input[type=password]', pw);
  await p.keyboard.press('Enter'); await p.waitForSelector('.toast',{timeout:5000}).catch(()=>{}); var tt = await p.evaluate(()=>[...document.querySelectorAll('.toast')].map(e=>e.innerText.trim().replace(/\s+/g,' ')).join(' | ')); await p.waitForTimeout(wait);
  const toast = tt;
  return { c, p, url: p.url(), toast, errs };
}
(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
  const A = I.A.id, s3 = I.schools[I.schools.length-1];
  const rec = (n, cond, detail) => (cond ? ok : bad)('r3', cond ? n : `${n} :: ${detail}`);
  // tidy MY leftovers in school One (QA-Test campuses other than campus-1)
  await sb.from('campuses').delete().eq('school_id', A).neq('slug', 'campus-1');
  const SA = (await ui(browser, '/login', process.env.QA_SUPERADMIN_EMAIL, process.env.QA_SUPERADMIN_PASSWORD, 100)).c;
  const CP = (m, b, q = '', id = A) => J(m, `/api/super-admin/schools/${id}/campuses${q}`, b, SA);
  let r = await CP('POST', { name: 'QA-Test Campus 2', city: 'QA-Test City', slug: 'qa-test-campus-2', headName: 'QA-Test Head' }); rec('campus create 201', r.s === 201, r.s + r.t.slice(0, 100)); const cid = r.j?.campus?.id;
  r = await CP('PATCH', { campusId: cid, name: 'QA-Test Campus 2b', headName: '<b>x</b>' }); rec('campus PATCH 200', r.s === 200, r.s + ' ' + r.t.slice(0, 100));
  const { data: c3 } = await sb.from('campuses').select('id,name').eq('school_id', s3).order('slug');
  r = await CP('PATCH', { campusId: c3[0].id, name: 'HACKED-via-school-A-path' }); const nm = (await sb.from('campuses').select('name').eq('id', c3[0].id).single()).data.name;
  rec('campus PATCH with another school campusId via /schools/A path blocked', nm === 'QA-Test C3a', `CROSS-SCHOOL WRITE status ${r.s}, name now "${nm}"`);
  const d3 = await CP('DELETE', undefined, `?campusId=${c3[1].id}`); const still = (await sb.from('campuses').select('id').eq('id', c3[1].id)).data.length;
  rec('campus DELETE with another school campusId via /schools/A path blocked', still === 1, `CROSS-SCHOOL DELETE status ${d3.s}`);
  r = await CP('PATCH', { campusId: cid, features: { fees: 'yes', a: true } }); info('campus PATCH features', r.s);
  r = await CP('DELETE', undefined, `?campusId=${cid}`); rec('campus delete own 200', r.s === 200, r.s + r.t.slice(0, 100));
  const only = (await sb.from('campuses').select('id').eq('school_id', A)).data; r = await CP('DELETE', undefined, `?campusId=${only[0].id}`); rec('last campus delete blocked', r.s >= 400 && (await sb.from('campuses').select('id').eq('school_id', A)).data.length === 1, `LAST campus delete -> ${r.s}`);
  // login messages
  let x, base;
  x = await ui(browser, '/login', process.env.QA_SUPERADMIN_EMAIL, 'WrongPass!123', 300); base = x.toast; rec('SA wrong password error shown on /login', /\/login/.test(x.url) && /invalid/i.test(base), `${x.url} "${base}"`); info('login msg wrong pw', base);
  x = await ui(browser, '/login', 'qa-test-nobody@ilmchain.test', 'WrongPass!123', 300); rec('unknown email = same message as wrong password', x.toast === base, `"${x.toast}" vs "${base}"`);
  x = await ui(browser, '/login', '', '', 300); rec('empty fields give a message', !!x.toast, 'none'); info('login msg empty', x.toast);
  x = await ui(browser, '/login', 'not-an-email', 'x', 300); info('login msg bad email', x.toast);
  x = await ui(browser, '/login', 'qa-test-parent@ilmchain.test', L.TP, 300); rec('school parent on SA /login refused', /\/login/.test(x.url), x.url); info('login msg parent on SA login', x.toast);
  x = await ui(browser, '/qa-test-school-one/login', process.env.QA_SUPERADMIN_EMAIL, process.env.QA_SUPERADMIN_PASSWORD, 300); rec('SA on school login refused', !/super-admin/.test(x.url), x.url); info('login msg SA on school login', x.toast);
  x = await ui(browser, '/qa-test-school-one/login', 'qa-test-admin-inactive@ilmchain.test', L.TP, 300); rec('inactive profile refused', !/\/admin/.test(x.url), x.url); info('login msg inactive', x.toast);
  x = await ui(browser, '/login', 'qa-test-sa-inactive@ilmchain.test', L.TP, 300); rec('inactive SA refused', !/super-admin/.test(x.url), x.url); info('login msg inactive SA', x.toast);
  x = await ui(browser, '/qa-test-school-three/login', 'qa-test-admin@ilmchain.test', L.TP, 300); rec('cross-tenant login refused', !/\/admin/.test(x.url), x.url); info('login msg cross-tenant', x.toast);
  // replay after cache expiry
  x = await ui(browser, '/login', 'qa-test-sa-two@ilmchain.test', L.TP, 3000); const ck = (await x.c.cookies()).filter(c => /^sb-|ilm_mw/.test(c.name)).map(c => `${c.name}=${c.value}`).join('; ');
  await x.p.evaluate(async () => { await fetch('/api/auth/signout', { method: 'POST' }); }); await x.p.waitForTimeout(1500);
  const a0 = await fetch(L.APP + '/super-admin', { headers: { cookie: ck }, redirect: 'manual' }); info('replay page immediately after API signout', a0.status);
  const a1 = await fetch(L.APP + '/api/super-admin/plans', { headers: { cookie: ck } }); rec('replayed cookie API rejected after /api/auth/signout', a1.status === 401, a1.status);
  await new Promise(z => setTimeout(z, 50000));
  const a2 = await fetch(L.APP + '/super-admin', { headers: { cookie: ck }, redirect: 'manual' }); rec('replayed cookie page redirected after cache TTL (50s)', a2.status >= 300 && a2.status < 400, a2.status);
  await browser.close(); console.log('SUMMARY', JSON.stringify(L.res));
})().catch(e => { console.error('CRASH', e); process.exit(1); });
