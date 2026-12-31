// Read-only: bad phone numbers are refused (admit, Teacher and Parent profile); Super Admin pages for demo-seed text.
const fs = require('fs'), path = require('path'); const { L, logins, wait, shot } = require('./common.cjs'); const g = L.guard('gaps-check');
const RE = /Beaconwood|beacons|Harbor View|Horizon City|Meridian Prep|Sarah Ahmed|Imran Malik|Saima Rehman|Gwadar/gi;
(async () => {
  const u = logins(); const b = await L.launch();
  const open = async (path_, email, pw) => { const c = await L.newContext(b, { viewport: { width: 1440, height: 900 } }); const r = await L.uiLogin(c, path_, email, pw); return { c, ...r }; };
  for (const [key, method, route, body] of [['A_ADMIN1', 'POST', '/api/admin/students', { full_name: 'Hamza Ali', class_name: 'Class One-A', guardian_name: 'Ali Raza', guardian_phone: 'abc12' }], ['A1_T1', 'PATCH', '/api/auth/me', { phone: 'abc12' }], ['A1_P1', 'PATCH', '/api/auth/me', { phone: 'abc12' }]]) {
    const { c } = await open('/crescent-model/login', u[key + '_EMAIL'], u[key + '_PW']);
    const r = await L.api(c, method, route, body);
    L.log(r.status === 400 && /valid phone/.test(r.json?.error || '') ? 'PASS' : 'FAIL', 'gap-phone', `${key} ${route}: ${r.status} ${r.json?.error || ''}`); await c.close();
  }
  const { c, page: p, errs } = await open('/login', L.env.STAGING_SA_EMAIL, L.env.STAGING_SA_PASSWORD);
  const base = 'src/app/(portal)/super-admin';
  for (const url of ['', ...fs.readdirSync(path.join(L.WEB, base), { withFileTypes: true }).filter(d => d.isDirectory()).map(d => '/' + d.name)].map(x => '/super-admin' + x)) {
    await p.goto(g.app + url, { waitUntil: 'networkidle', timeout: 60000 }).catch(() => {}); await wait(3500);
    const text = await p.locator('body').evaluate(el => el.innerText); const name = 'gap-sa-' + (url.split('/')[2] || 'overview');
    fs.writeFileSync(path.join(L.OUT, name + '.txt'), text); await shot(p, name);
    L.log('INFO', 'gap-sa', `${url}: ${[...new Set(text.match(RE) || [])].join(', ') || 'no seed names'}`);
  }
  if (errs.length) L.log('FAIL', 'gap-sa-console', errs.slice(0, 3).join(' | '));
  await b.close();
})().catch(e => { console.error(e.message.slice(0, 400)); process.exit(1); });
