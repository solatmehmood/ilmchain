// Bad input on every API method (ledger api:*:input rows). Payloads carry no valid ids or required fields, so nothing can be written.
// PASS = no 5xx, no database/stack text, and a write is not accepted. Row counts are compared before and after.
require('./run5/common.cjs'); const fs = require('fs'), path = require('path'); const L = require('./lib.cjs'), U = require('./users.cjs'); const g = L.guard('api-input');
const DIR = path.join(L.OUT, 'input'); fs.mkdirSync(DIR, { recursive: true });
const rows = require(path.join(L.OUT, 'ledger.json')).rows.filter(r => r.kind === 'api' && r.id.endsWith(':input'));
const PREF = ['admin', 'accountant', 'teacher', 'parent', 'group', 'superadmin'];
const TAG = { admin: ['green-valley', 'D_ADMIN1'], accountant: ['green-valley', 'D_ACCT1'], teacher: ['green-valley', 'D1_T1'], parent: ['green-valley', 'D1_P1'], group: ['green-valley', 'D_OWNER'], superadmin: [null, null] };
const handlerRoles = (route, m) => { const s = fs.readFileSync(path.join(L.WEB, 'src/app', route, 'route.ts'), 'utf8');
  const h = s.split(/(?=^export\s)/m).find(p => new RegExp(`^export\\s+(async\\s+)?(function|const)\\s+${m}\\b`).test(p)) || '';
  const a = h.match(/allowedRoles:\s*\[([^\]]*)\]/); return a ? [...a[1].matchAll(/"(\w+)"/g)].map(x => x[1]) : PREF; };
const BODIES = ['', '{', 'null', '[]', '"x"', '{}', JSON.stringify({ id: 123, name: {}, amount: 'abc', value: 'x', rules: 'x', message: 5, entries: 'x', email: 7 }), JSON.stringify({ id: "' or 1=1 --", challan_id: '<script>', student_id: '../..', billing_month: '2026-13', due_date: '31-02-2026', amount_pkr: -1 }), JSON.stringify({ name: 'x'.repeat(100000) })];
const QUERIES = ['', '?id=abc&studentId=zz&campusId=1%27&schoolId=%3Cx%3E', '?month=2026-99&since=bad&limit=-1&offset=x&date=31-02-2026', '?id=' + 'a'.repeat(3000)];
const LEAK = /PGRST|SQLSTATE|violates|syntax error|relation "|column "|at \/var\/|node_modules|TypeError|ReferenceError/;
const COUNT = ['schools', 'campuses', 'profiles', 'students', 'fee_challans', 'fee_payments', 'attendance', 'exam_marks', 'notices', 'issues', 'expenses', 'assets', 'diary_entries', 'tests', 'online_classes', 'payroll_slips', 'notification_logs', 'platform_settings', 'plan_configs', 'classes_sections'];

(async () => {
  const S = L.serviceClient(); const counts = async () => Object.fromEntries(await Promise.all(COUNT.map(async t => [t, (await S.from(t).select('*', { count: 'exact', head: true })).count])));
  const before = await counts(); const browser = await L.launch(); const ctx = {};
  const get = async role => { if (ctx[role]) return ctx[role]; const [slug, tag] = TAG[role]; const c = await L.newContext(browser); const u = tag ? U.get(tag) : { email: L.env.STAGING_SA_EMAIL, pw: L.env.STAGING_SA_PASSWORD };
    await L.uiLogin(c, slug ? `/${slug}/login` : '/login', u.email, u.pw); return (ctx[role] = c); };
  const headers = { 'x-vercel-protection-bypass': L.env.VERCEL_AUTOMATION_BYPASS_SECRET || '' };
  const out = [];
  const parsed = rows.map(r => { const [, method, route] = r.id.match(/^api:([A-Z]+):(.+):input$/); return { id: r.id, method, route }; })
    .sort((a, b) => /signout/.test(a.route) - /signout/.test(b.route));
  for (const c of parsed) {
    const roles = handlerRoles(c.route, c.method); const role = PREF.find(r => roles.includes(r)) || 'admin';
    const anonymousOnly = /forgot-password|signout|webhooks/.test(c.route);
    const x = anonymousOnly ? await L.newContext(browser) : await get(role);
    const res = []; const url = g.app + c.route.replace('[id]', '00000000-0000-0000-0000-000000000000');
    // The caller's own profile accepts (and truncates) an over-long name, which overwrites a real account: never send that body there.
    const tries = c.method === 'GET' ? QUERIES.map(q => [url + q, undefined]) : BODIES.filter(b => !(c.route === '/api/auth/me' && b.includes('x'.repeat(100)))).map(b => [url, b]);
    if (c.method === 'DELETE') tries.push(...QUERIES.slice(1).map(q => [url + q, undefined]));
    for (const [u, body] of tries) {
      let status = 599, text = '';
      for (let i = 0; i < 3 && status === 599; i++) { try { const r = await x.request.fetch(u, { method: c.method, maxRedirects: 0, timeout: 60000, headers: { ...headers, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) }, data: body === undefined ? undefined : Buffer.from(body) }); status = r.status(); text = (await r.text()).slice(0, 600); } catch (e) { text = e.message.split('\n')[0]; await new Promise(z => setTimeout(z, 10000)); } }
      const accepted = c.method !== 'GET' && status >= 200 && status < 300;
      res.push({ q: u.slice(url.length, url.length + 60), body: body?.slice(0, 80), status, leak: LEAK.test(text), accepted, text: text.replace(/("[^"]*(password|token|secret)[^"]*"\s*:\s*)"[^"]*"/gi, '$1"[redacted]"').slice(0, 160) });
    }
    const badOnes = res.filter(t => t.status >= 500 || t.leak || t.accepted);
    const file = path.join(DIR, `${c.method}-${c.route.replace(/^\/api\//, '').replace(/[^a-z0-9]+/gi, '-')}.json`);
    fs.writeFileSync(file, JSON.stringify({ id: c.id, role, res }, null, 1));
    out.push({ ...c, role, file, bad: badOnes.length });
    console.log(badOnes.length ? 'CHECK' : 'PASS ', c.method, c.route, role, badOnes.slice(0, 3).map(t => `${t.status}${t.leak ? ' leak' : ''}${t.accepted ? ' accepted' : ''} [${t.q || t.body}] ${t.text.slice(0, 90)}`).join(' | '));
  }
  const after = await counts(); const changed = COUNT.filter(t => before[t] !== after[t]).map(t => `${t} ${before[t]}->${after[t]}`);
  fs.writeFileSync(path.join(DIR, 'summary.json'), JSON.stringify({ out, before, after, changed }, null, 1));
  console.log(`methods ${out.length}, clean ${out.filter(o => !o.bad).length}; row count changes: ${changed.join(', ') || 'none'}`);
  await browser.close();
})().catch(e => { console.error('CRASH', e.message); process.exit(1); });
