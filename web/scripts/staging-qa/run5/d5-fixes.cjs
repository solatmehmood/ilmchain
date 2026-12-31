// Long names refused (admit, edit, import); unknown portal addresses open the Overview when signed in.
const { L, logins, wait } = require('./common.cjs'); const g = L.guard('d5-fixes'); const out = (ok, sec, m) => L.log(ok ? 'PASS' : 'FAIL', sec, m);
(async () => {
  const u = logins(); const b = await L.launch(); const s = L.serviceClient();
  const open = async (key, slug = 'riverside-academy') => { const c = await L.newContext(b); const r = key === 'SA' ? await L.uiLogin(c, '/login', L.env.STAGING_SA_EMAIL, L.env.STAGING_SA_PASSWORD) : await L.uiLogin(c, `/${slug}/login`, u[key + '_EMAIL'], u[key + '_PW']); return { c, ...r }; };
  const C = (await s.from('schools').select('id').eq('slug', 'riverside-academy').single()).data; const long = 'Muhammad Abdul Rehman '.repeat(6);
  const count = async () => (await s.from('students').select('id', { count: 'exact', head: true }).eq('school_id', C.id)).count; const before = await count();
  const a = await open('C_ADMIN1'); const kid = (await s.from('students').select('*').eq('school_id', C.id).eq('full_name', 'Areeba Bhatti').single()).data;
  const row = { full_name: long, class_name: 'Class Two-A', guardian_name: 'Kamran Qureshi' };
  for (const [what, method, url, body] of [['admit', 'POST', '/api/admin/students', row], ['edit', 'PATCH', '/api/admin/students', { ...row, id: kid.id }]]) { const r = await L.api(a.c, method, url, body); out(r.status === 400 && /120/.test(r.json?.error || ''), 'd5-long-name', `${what}: ${r.status} ${r.json?.error || ''}`); }
  const imp = await L.api(a.c, 'POST', '/api/admin/students/import', { rows: [{ ...row, rowNum: 2 }] }); out(/120/.test(JSON.stringify(imp.json)) && (await count()) === before, 'd5-long-name', `import: ${imp.status} ${JSON.stringify(imp.json).slice(0, 200)}`);
  for (const [key, slug, root] of [['SA', '', 'super-admin'], ['A_OWNER', 'crescent-model', 'owner'], ['A_ADMIN1', 'crescent-model', 'admin'], ['A_ACCT1', 'crescent-model', 'accountant'], ['A1_T1', 'crescent-model', 'teacher'], ['A1_P1', 'crescent-model', 'parent']]) {
    const x = await open(key, slug); await x.page.goto(`${g.app}/${root}/no-such-page`, { waitUntil: 'networkidle' }); await wait(3000);
    out(new URL(x.page.url()).pathname === '/' + root, 'd5-unknown-url', `/${root}/no-such-page opens ${new URL(x.page.url()).pathname}`); await x.c.close();
  }
  await b.close();
})().catch(e => { console.error(e.message.slice(0, 500)); process.exit(1); });
