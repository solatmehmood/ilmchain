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
  await p.keyboard.press('Enter'); await p.waitForTimeout(wait);
  const toast = await p.evaluate(() => [...document.querySelectorAll('.toast,[class*=toast],[role=alert],[role=status]')].map(e => e.innerText.trim()).filter(Boolean).join(' | ').slice(0, 300));
  return { c, p, url: p.url(), toast, errs };
}
(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
  // extra QA-Test SA for password change / signout
  const mkSA = async (email, extra = {}) => { const { data } = await sb.auth.admin.createUser({ email, password: L.TP, email_confirm: true, user_metadata: { full_name: 'QA-Test SA', role: 'superadmin' } }); I.users.push(data.user.id); L.saveIds(I); await sb.from('profiles').insert({ id: data.user.id, school_id: null, campus_id: null, role: 'superadmin', full_name: 'QA-Test SA extra', email, title: 'superadmin', must_change_password: false, is_active: true, ...extra }); return data.user.id; };
  const sa2 = await mkSA('qa-test-sa-two@ilmchain.test');
  // school three for IDOR
  const { data: s3 } = await sb.from('schools').insert({ name: 'QA-Test School Three', slug: 'qa-test-school-three', city: 'QA-Test City', principal_email: 'qa-test-three@ilmchain.test', plan: 'Growth', status: 'Active', student_limit: 800, monthly_fee_pkr: 28000 }).select('id').single(); I.schools.push(s3.id); L.saveIds(I);
  const { data: c3 } = await sb.from('campuses').insert([{ school_id: s3.id, slug: 'campus-1', name: 'QA-Test C3a', city: 'x', head_name: '' }, { school_id: s3.id, slug: 'campus-2', name: 'QA-Test C3b', city: 'x', head_name: '' }]).select('id');
  const A = I.A.id;
  const SA = (await ui(browser, '/login', process.env.QA_SUPERADMIN_EMAIL, process.env.QA_SUPERADMIN_PASSWORD, 8000)).c;
  const CP = (m, b, q = '', id = A) => J(m, `/api/super-admin/schools/${id}/campuses${q}`, b, SA);
  let r = await CP('POST', { name: 'QA-Test Campus 2', city: 'QA-Test City', slug: 'qa-test-campus-2', headName: 'QA-Test Head' }); chk(r.s === 201, 'campuses/POST', 'create 201', `${r.s} ${r.t.slice(0, 120)}`); const cid = r.j?.campus?.id;
  r = await CP('POST', { name: 'QA-Test Campus 2 dup', city: 'x', slug: 'qa-test-campus-2' }); chk(r.s === 409 || r.s === 400, 'campuses/POST', `duplicate slug rejected ${r.s}`, `duplicate slug -> ${r.s} ${r.t.slice(0, 120)}`);
  r = await CP('POST', { name: '<img src=x onerror=alert(1)>', city: '=1+1' }); info('campuses/POST', `xss name -> ${r.s}`); const xc = r.j?.campus?.id;
  r = await CP('POST', { name: 'x'.repeat(5000), city: 'c' }); chk(r.s < 500, 'campuses/POST', `5000-char name -> ${r.s}`, `5000-char name -> ${r.s}`); const lc = r.j?.campus?.id; if (lc) info('campuses/POST', 'name length stored: ' + (await sb.from('campuses').select('name').eq('id', lc).single()).data.name.length);
  for (const b of [{}, { name: '' }, { name: 12 }]) { r = await CP('POST', b); chk(r.s >= 400 && r.s < 500, 'campuses/POST', `body ${JSON.stringify(b)} -> ${r.s}`, `-> ${r.s} ${r.t.slice(0, 100)}`); }
  r = await CP('PATCH', { campusId: cid, name: 'QA-Test Campus 2b' }); chk(r.s === 200, 'campuses/PATCH', 'edit 200', `${r.s} ${r.t.slice(0, 100)}`);
  r = await CP('PATCH', { campusId: c3[0].id, name: 'HACKED-via-school-A-path' }); const nm = (await sb.from('campuses').select('name').eq('id', c3[0].id).single()).data.name;
  chk(nm === 'QA-Test C3a', 'campuses/IDOR', `PATCH with campusId of another school via /schools/A path blocked (${r.s})`, `CROSS-SCHOOL WRITE: campus of school Three renamed via school One path (${r.s}), name now "${nm}"`);
  const cc3 = await J('DELETE', `/api/super-admin/schools/${A}/campuses?campusId=${c3[1].id}`, undefined, SA); const still = (await sb.from('campuses').select('id').eq('id', c3[1].id)).data.length;
  chk(still === 1, 'campuses/IDOR', `DELETE with campusId of another school via /schools/A path blocked (${cc3.s})`, `CROSS-SCHOOL DELETE: campus of school Three deleted via school One path (${cc3.s})`);
  r = await CP('PATCH', { campusId: 'zzz', name: 'x' }); chk(r.s === 400, 'campuses/PATCH', 'bad uuid 400', `${r.s}`);
  r = await CP('PATCH', { campusId: '99999999-9999-9999-9999-999999999999', name: 'x' }); chk(r.s === 404 || r.s === 400, 'campuses/PATCH', `unknown campus ${r.s}`, `unknown campus -> ${r.s}`);
  r = await CP('PATCH', { campusId: cid, features: { fees: 'yes', a: true } }); info('campuses/PATCH', `features non-boolean filtered -> ${r.s}`);
  for (const id of [cid, xc, lc].filter(Boolean)) { r = await CP('DELETE', undefined, `?campusId=${id}`); chk(r.s === 200, 'campuses/DELETE', `delete ${id.slice(0, 6)} -> ${r.s}`, `delete -> ${r.s} ${r.t.slice(0, 100)}`); }
  const only = (await sb.from('campuses').select('id').eq('school_id', A)).data; r = await CP('DELETE', undefined, `?campusId=${only[0].id}`); chk(r.s >= 400 && r.s < 500 && (await sb.from('campuses').select('id').eq('school_id', A)).data.length === 1, 'campuses/DELETE', `last campus blocked ${r.s}`, `LAST campus delete -> ${r.s}`);
  const cd = await Promise.all([1, 2].map(() => CP('POST', { name: 'QA-Test Campus dbl', city: 'c', slug: 'qa-test-dbl' }))); info('campuses/POST', `double-submit same slug statuses ${cd.map(x => x.s)}`); for (const x of cd) if (x.j?.campus?.id) await CP('DELETE', undefined, `?campusId=${x.j.campus.id}`);

  // ---- LOGIN FLOWS ----
  const T = [];
  const rec = (n, cond, detail) => (cond ? ok : bad)('login', cond ? n : `${n} :: ${detail}`);
  let x = await ui(browser, '/login', process.env.QA_SUPERADMIN_EMAIL, 'WrongPass!123'); const wrongMsg = x.toast; rec('SA wrong password stays on /login with error', /\/login/.test(x.url) && /invalid/i.test(x.toast), `${x.url} toast="${x.toast}"`);
  x = await ui(browser, '/login', 'qa-test-nobody@ilmchain.test', 'WrongPass!123'); rec('unknown email gives the SAME message as wrong password', x.toast === wrongMsg && !!x.toast, `"${x.toast}" vs "${wrongMsg}"`);
  x = await ui(browser, '/login', '', ''); rec('empty fields blocked with message', /\/login/.test(x.url) && !!x.toast, `toast="${x.toast}"`); info('login', `empty-field message: ${x.toast}`);
  x = await ui(browser, '/login', 'not-an-email', 'x'); info('login', `bad email format message: ${x.toast}`);
  x = await ui(browser, '/login', "' OR 1=1 --@x.com", "' OR '1'='1"); rec('SQLi-like input rejected', /\/login/.test(x.url), x.url);
  x = await ui(browser, '/login', 'qa-test-parent@ilmchain.test', L.TP); rec('school parent on SA /login refused (role-portal mismatch)', /\/login/.test(x.url) && !/parent/.test(x.url), `${x.url} toast=${x.toast}`); info('login', `parent-on-SA-login message: ${x.toast}`);
  x = await ui(browser, '/qa-test-school-one/login', process.env.QA_SUPERADMIN_EMAIL, process.env.QA_SUPERADMIN_PASSWORD); rec('SA on school login refused', /login/.test(x.url) && !/super-admin/.test(x.url), `${x.url} ${x.toast}`); info('login', `SA-on-school-login message: ${x.toast}`);
  x = await ui(browser, '/qa-test-school-three/login', 'qa-test-admin@ilmchain.test', L.TP); rec('school-one admin on school-three login refused (cross-tenant)', !/\/admin/.test(x.url), `${x.url} ${x.toast}`);
  x = await ui(browser, '/no-such-school-xyz/login', null, null, 3000); const body = await x.p.evaluate(() => document.body.innerText.slice(0, 300).replace(/\s+/g, ' ')); info('login', `nonexistent slug page text: ${body}`); rec('nonexistent slug shows TenantNotFound-like card (no login form)', !(await x.p.$('input[type=password]')), 'login form shown for unknown school');
  x = await ui(browser, '/qa-test-school-one/login', 'qa-test-admin-inactive@ilmchain.test', L.TP); rec('inactive profile refused', !/\/admin/.test(x.url), `${x.url} ${x.toast}`); info('login', `inactive msg: ${x.toast}`);
  x = await ui(browser, '/login', 'qa-test-sa-inactive@ilmchain.test', L.TP); rec('inactive SA refused', !/super-admin/.test(x.url), `${x.url} ${x.toast}`);
  // rate limit: 12 wrong attempts
  const sts = []; for (let i = 0; i < 12; i++) { const { error } = await L.anon.auth.signInWithPassword({ email: 'qa-test-teacher@ilmchain.test', password: 'Wrong' + i }); sts.push(error ? error.status : 'ok'); }
  info('login/ratelimit', `12 wrong sign-ins (GoTrue) statuses ${[...new Set(sts)]} ; 429 present=${sts.includes(429)}`); if (!sts.includes(429)) info('login/ratelimit', 'No lockout/429 after 12 failed attempts on one account (brute force possible at GoTrue level; no app-level throttle on browser sign-in)');
  // forced password change
  x = await ui(browser, '/login', 'qa-test-sa-forced@ilmchain.test', L.TP, 9000); rec('forced-change SA lands on settings?forcePasswordChange', /super-admin\/settings/.test(x.url) && /forcePasswordChange/.test(x.url), x.url);
  for (const u of ['/super-admin', '/super-admin/schools', '/super-admin/revenue', '/super-admin/plans']) { await x.p.goto(L.APP + u, { waitUntil: 'domcontentloaded' }).catch(() => {}); await x.p.waitForTimeout(2500); rec(`forced user deep link ${u} redirected back to settings`, /settings/.test(x.p.url()), x.p.url()); }
  const fa = await J('GET', '/api/super-admin/schools', undefined, x.c); rec('forced user API call blocked 403', fa.s === 403, `${fa.s}`);
  const fb = await J('POST', '/api/super-admin/schools', { name: 'QA-Test forced', slug: 'qa-test-forced-xx', city: 'c', principalEmail: 'qa-test-f@ilmchain.test' }, x.c); rec('forced user cannot create school via API (and no email path hit)', fb.s === 403, `${fb.s}`);
  const fc = await J('PATCH', '/api/auth/me', { name: 'QA-Test SA forced' }, x.c); info('login/forced', `forced user PATCH /api/auth/me -> ${fc.s}`);
  const fd = await J('GET', '/api/super-admin/guides', undefined, x.c); rec('forced user cannot read guides API', fd.s === 403, `${fd.s}`);
  const fe = await J('POST', '/api/auth/password', { currentPassword: L.TP, newPassword: 'NewForced!2026ab' }, x.c); rec('forced user can change password via API', fe.s === 200, `${fe.s} ${fe.t.slice(0, 100)}`);
  await x.p.goto(L.APP + '/super-admin/schools', { waitUntil: 'domcontentloaded' }).catch(() => {}); await x.p.waitForTimeout(3000); rec('after change, portal opens (no redirect to settings)', /super-admin\/schools/.test(x.p.url()), x.p.url());
  const f2 = await ui(browser, '/login', 'qa-test-sa-forced@ilmchain.test', L.TP); rec('old password fails after change', /\/login/.test(f2.url), f2.url);
  const f3 = await ui(browser, '/login', 'qa-test-sa-forced@ilmchain.test', 'NewForced!2026ab'); rec('new password works', /super-admin/.test(f3.url), f3.url);
  // session behaviour with sa2: reload, two tabs, signout replay, back button, deep link logged out
  x = await ui(browser, '/login', 'qa-test-sa-two@ilmchain.test', L.TP, 8000); rec('SA2 login lands on /super-admin', /\/super-admin/.test(x.url), x.url);
  await x.p.reload({ waitUntil: 'networkidle' }).catch(() => {}); rec('session persists on reload', /\/super-admin/.test(x.p.url()), x.p.url());
  const p2 = await x.c.newPage(); await p2.goto(L.APP + '/super-admin/schools', { waitUntil: 'networkidle' }).catch(() => {}); rec('second tab shares session', /schools/.test(p2.url()), p2.url()); await p2.close();
  await x.p.goto(L.APP + '/login', { waitUntil: 'networkidle' }).catch(() => {}); await x.p.waitForTimeout(1500); rec('logged-in user visiting /login is redirected to portal', /super-admin/.test(x.p.url()), x.p.url());
  const cookies = await x.c.cookies(); const ck = cookies.filter(c => /^sb-|ilm_mw/.test(c.name)).map(c => `${c.name}=${c.value}`).join('; ');
  const before = await fetch(L.APP + '/api/super-admin/plans', { headers: { cookie: ck } }); rec('cookie works before signout', before.status === 200, before.status);
  await x.p.goto(L.APP + '/super-admin/settings', { waitUntil: 'networkidle' }).catch(() => {});
  const lo = await x.p.evaluate(() => { const b = [...document.querySelectorAll('button,a,[data-action]')].find(e => /log ?out|sign ?out/i.test(e.innerText + (e.getAttribute('data-action') || ''))); return b ? b.innerText : null; });
  info('login/signout', `logout control found in page: ${lo}`);
  // UI logout via profile menu
  await x.p.evaluate(() => { const m = document.querySelector('.profile-btn,#profile-btn,[data-action="profile"],.topbar .avatar'); m && m.click(); }); await x.p.waitForTimeout(500);
  const clicked = await x.p.evaluate(() => { const b = [...document.querySelectorAll('button,a,[data-action]')].find(e => /logout|sign out/i.test((e.innerText || '') + (e.getAttribute('data-action') || ''))); if (b) { b.click(); return true; } return false; }); await x.p.waitForTimeout(3500);
  rec('UI logout returns to /login', clicked && /\/login/.test(x.p.url()), `clicked=${clicked} url=${x.p.url()}`);
  const after = await fetch(L.APP + '/api/super-admin/plans', { headers: { cookie: ck } }); rec('REPLAYED old cookie rejected after logout', after.status === 401 || after.status === 403, `status ${after.status} (old session cookie still valid server-side)`);
  const pg = await fetch(L.APP + '/super-admin', { headers: { cookie: ck }, redirect: 'manual' }); rec('REPLAYED old cookie page redirected to /login', pg.status >= 300 && pg.status < 400, `status ${pg.status}`);
  await x.p.goBack().catch(() => {}); await x.p.waitForTimeout(2500); rec('back button after logout does not show portal', !/super-admin/.test(x.p.url()) || !!(await x.p.$('input[type=password]')), x.p.url());
  // deep link while logged out
  const d = await browser.newContext(); const dp = await d.newPage(); await dp.goto(L.APP + '/super-admin/revenue', { waitUntil: 'networkidle' }).catch(() => {}); rec('deep link logged-out redirects to /login', /\/login/.test(dp.url()), dp.url()); info('login/deeplink', `redirect target kept? ${dp.url()}`);
  for (const u of ['/super-admin', '/admin', '/executive', '/accountant', '/teacher', '/parent', '/super-admin/settings']) { const q = await fetch(L.APP + u, { redirect: 'manual' }); rec(`anon ${u} redirected (${q.status})`, q.status >= 300 && q.status < 400, q.status); }
  // wrong-role page access
  const ad = await ui(browser, '/qa-test-school-one/login', 'qa-test-admin@ilmchain.test', L.TP, 6000); for (const u of ['/super-admin', '/super-admin/schools', '/executive', '/parent']) { await ad.p.goto(L.APP + u, { waitUntil: 'domcontentloaded' }).catch(() => {}); await ad.p.waitForTimeout(1800); rec(`admin on ${u} bounced to own portal`, /\/admin/.test(ad.p.url()), ad.p.url()); }
  const sax = await ui(browser, '/login', 'qa-test-sa-two@ilmchain.test', L.TP, 6000); for (const u of ['/admin', '/executive', '/accountant', '/teacher', '/parent']) { await sax.p.goto(L.APP + u, { waitUntil: 'domcontentloaded' }).catch(() => {}); await sax.p.waitForTimeout(1800); rec(`SA on ${u} bounced to /super-admin`, /super-admin/.test(sax.p.url()), sax.p.url()); }
  // expired session: wipe cookies on logged-in page
  const ex = await ui(browser, '/login', 'qa-test-sa-two@ilmchain.test', L.TP, 6000); await ex.c.clearCookies(); await ex.p.goto(L.APP + '/super-admin/plans', { waitUntil: 'domcontentloaded' }).catch(() => {}); await ex.p.waitForTimeout(2000); rec('cleared/expired session redirects to login', /\/login/.test(ex.p.url()), ex.p.url());
  // garbage cookie
  const gc = await fetch(L.APP + '/api/super-admin/plans', { headers: { cookie: 'sb-127-auth-token=garbage; ilm_mw_v=abc.def' } }); rec('garbage cookie 401', gc.status === 401, gc.status);
  const forged = await fetch(L.APP + '/super-admin', { headers: { cookie: 'ilm_mw_v=' + Buffer.from(JSON.stringify({ uid: 'x', role: 'superadmin', mcp: false, exp: Date.now() + 1e6 })).toString('base64url') + '.sig' }, redirect: 'manual' }); rec('forged ilm_mw_v cache cookie does not grant access', forged.status >= 300, forged.status);
  await browser.close(); console.log('SUMMARY', JSON.stringify(L.res));
})().catch(e => { console.error('CRASH', e); process.exit(1); });
