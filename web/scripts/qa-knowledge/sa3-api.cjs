// Round-2 API checks for the routes/fields added or changed in round 2 (local DB, QA-Test School One only, NO valid Add-School body, NO resend, no mail path).
// PATCH schools/[id] expected_students/types/response shape, POST schools with INVALID bodies only, credentials route role gate, webhook gate on :3011, length handling, restore.
// Usage (from web/): SA_OUT=<dir> APP_URL=http://localhost:3011 QA_ALLOW_SUPABASE=1 node scripts/qa-knowledge/sa3-api.cjs
const { guard } = require('./_guard.cjs'); guard('sa3-api');
const L = require('./sa-lib.cjs'); const { sb, ok, bad, info } = L; const { chromium } = require(L.PW);
(async () => {
  const sch = (await sb.from('schools').select('*').eq('slug', 'qa-test-school-one').single()).data; const ID = sch.id;
  const extra0 = (await sb.from('platform_settings').select('*').eq('key', 'school_extra:' + ID).maybeSingle()).data;
  const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
  const login = async (path_, e, pw) => { const c = await br.newContext(); const p = await c.newPage(); await p.goto(L.APP + path_, { waitUntil: 'networkidle' }); for (let i = 0; i < 8; i++) { await p.fill('input[type=email]', e); await p.waitForTimeout(250); if (await p.inputValue('input[type=email]') === e) break; } await p.fill('input[type=password]', pw); await p.keyboard.press('Enter'); await p.waitForTimeout(7000); return c; };
  const J = (c, m, u, body, raw) => c.request.fetch(L.APP + u, { method: m, headers: { 'content-type': 'application/json' }, data: raw ?? (body === undefined ? undefined : JSON.stringify(body)), failOnStatusCode: false, timeout: 60000 }).then(async r => { const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {} return { s: r.status(), j, t: t.slice(0, 220) }; });
  const sa = await login('/login', process.env.QA_SUPERADMIN_EMAIL, process.env.QA_SUPERADMIN_PASSWORD);
  const U = `/api/super-admin/schools/${ID}`;
  for (const [lbl, v] of [['string "5"', '5'], ['12.5', 12.5], ['7', 7], ['null', null], ['-1', -1], ['1e9', 1e9], ['1000001', 1000001], ['true', true], ['array [5]', [5]], ['object', { a: 1 }], ['NaN-ish "abc"', 'abc'], ['0', 0], ['1000000', 1000000]]) {
    const r = await J(sa, 'PATCH', U, { expected_students: v }); const shape = r.j && (r.j.school ? 'school-shape' : Object.keys(r.j).join(','));
    info('api', `expected_students=${lbl} -> ${r.s} ${shape} ${r.s >= 400 ? r.j?.error : ''}`); if (r.s === 500) bad('api', `500 for expected_students=${lbl}`);
    if (r.s === 200 && !r.j?.school) bad('api', `200 without school shape for ${lbl}`);
  }
  let r = await J(sa, 'PATCH', U, { expected_students: 5, student_limit: 801 }); info('api', `expected 5 + student_limit 801 (Growth cap 800) -> ${r.s} ${r.j?.error || ''}; stored expectedStudents now ${(await sb.from('platform_settings').select('value').eq('key', 'school_extra:' + ID).maybeSingle()).data?.value?.expectedStudents}`);
  r = await J(sa, 'PATCH', U, { name: 'N'.repeat(300) }); info('api', `name 300 chars -> ${r.s} stored length ${(await sb.from('schools').select('name').eq('id', ID).single()).data.name.length}`);
  r = await J(sa, 'PATCH', U, { name: 'QA-Test School One', city: 'C'.repeat(300) }); info('api', `city 300 chars -> ${r.s} stored length ${(await sb.from('schools').select('city').eq('id', ID).single()).data.city.length}`);
  r = await J(sa, 'PATCH', U, { principal_email: 'a@b.test ' }); info('api', `principal_email "a@b.test " (.test, trailing space) -> ${r.s} ${r.j?.error || ''}`);
  r = await J(sa, 'PATCH', U, { country: '' }); info('api', `country "" -> ${r.s} ${r.j?.error || ''}`);
  // POST /schools invalid bodies only
  for (const [lbl, b] of [['empty', {}], ['name only', { name: 'QA-Test X' }], ['bad email', { name: 'QA-Test X', city: 'c', principal_email: 'nope', slug: 'qa-test-x', plan: 'Growth' }], ['bad plan', { name: 'QA-Test X', city: 'c', principal_email: 'a@b.test', slug: 'qa-test-x', plan: 'Gold' }], ['bad slug', { name: 'QA-Test X', city: 'c', principal_email: 'a@b.test', slug: 'A B', plan: 'Growth' }], ['reserved slug', { name: 'QA-Test X', city: 'c', principal_email: 'a@b.test', slug: 'admin', plan: 'Growth' }], ['taken slug', { name: 'QA-Test X', city: 'c', principal_email: 'a@b.test', slug: 'apex-public-school', plan: 'Growth' }]]) {
    const before = (await sb.from('schools').select('id')).data.length; r = await J(sa, 'POST', '/api/super-admin/schools', b); const after = (await sb.from('schools').select('id')).data.length;
    info('api', `POST schools ${lbl} -> ${r.s} ${r.j?.error || r.t.slice(0, 80)} (schools ${before}->${after})`); if (r.s >= 500 || after > before) bad('api', `POST schools ${lbl}: ${r.s}, created=${after - before}`);
  }
  r = await J(sa, 'POST', '/api/super-admin/schools', undefined, '{bad'); (r.s === 400 ? ok : bad)('api', `POST schools bad JSON -> ${r.s}`);
  // role gate on new routes
  const anon = await br.newContext(); const adm = await login('/qa-test-school-one/login', 'qa-test-admin@ilmchain.test', L.TP);
  for (const [who, c] of [['anon', anon], ['school admin', adm]]) { r = await J(c, 'POST', `${U}/credentials`); (r.s === (who === 'anon' ? 401 : 403) ? ok : bad)('api', `${who} POST credentials -> ${r.s}`); r = await J(c, 'GET', '/api/super-admin/schools'); (r.s === 401 || r.s === 403 ? ok : bad)('api', `${who} GET schools -> ${r.s}`); r = await J(c, 'PATCH', U, { expected_students: 1 }); (r.s === 401 || r.s === 403 ? ok : bad)('api', `${who} PATCH expected_students -> ${r.s}`); }
  r = await J(anon, 'POST', '/api/webhooks/brevo', [{ event: 'hard_bounce', email: 'x@y.test' }]); info('api', `anon webhook on :3011 (no secret configured here) -> ${r.s} ${r.j?.error}`);
  r = await J(sa, 'GET', '/api/super-admin/schools'); const row = (r.j?.schools || []).find(x => x.id === ID); info('api', `GET schools keys for QA One: ${Object.keys(row || {}).join(',')}`); const leak = JSON.stringify(r.j).match(/service_role|password|tempPassword|secret/i); (leak ? bad : ok)('api', `schools list has no secret-like strings (${leak && leak[0]})`);
  await br.close();
  await sb.from('schools').update({ name: sch.name, city: sch.city, slug: sch.slug, principal_email: sch.principal_email, country: sch.country }).eq('id', ID);
  if (extra0) await sb.from('platform_settings').upsert({ key: extra0.key, value: extra0.value }); else await sb.from('platform_settings').delete().eq('key', 'school_extra:' + ID);
  info('cleanup', `QA One restored: ${JSON.stringify((await sb.from('schools').select('name,city,slug,principal_email,country').eq('id', ID).single()).data)}`);
})();
