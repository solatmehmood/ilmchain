// Phase 5 permission grid: every API method as anonymous + 6 roles, against the ledger's expected allow/deny.
// Safe by construction: GET has no params; every other method sends invalid JSON with no id, and [id] is a nil uuid,
// so an allowed caller gets a 4xx and nothing changes. Usage: node api-grid.cjs  (then node api-grid.cjs --mark)
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
require('./run5/common.cjs'); // Node fetch: Chrome drops requests on this laptop
const L = require('./lib.cjs'); const U = require('./users.cjs'); const g = L.guard('api-grid');
const DIR = path.join(L.OUT, 'api'); const ledger = require(path.join(L.OUT, 'ledger.json'));
const rows = ledger.rows.filter(r => r.kind === 'apicell' && !r.stale);
const parse = r => { const m = r.id.match(/^api:([A-Z]+):(.+):([a-z]+)$/); return { method: m[1], route: m[2], role: m[3], expect: r.text.match(/expected (.*?); actual/)[1], id: r.id }; };
const file = route => path.join(DIR, route.replace(/^\/api\//, '').replace(/[^a-z0-9]+/gi, '-') + '.json');
const judge = c => { if (c.status >= 500) return 'FAIL'; if (c.expect.startsWith('deny')) return [401, 403].includes(c.status) ? 'PASS' : 'REVIEW';
  if (c.expect === 'allow') return [401, 403].includes(c.status) || (c.status >= 300 && c.status < 400) ? 'REVIEW' : 'PASS'; return 'REVIEW'; };

if (process.argv[2] === '--mark') {
  let n = 0;
  for (const r of rows) { const c = parse(r); const f = file(c.route); if (!fs.existsSync(f)) continue; const x = JSON.parse(fs.readFileSync(f)).find(y => y.id === c.id);
    if (!x || x.verdict !== 'PASS') continue; execFileSync('node', [path.join(__dirname, 'ledger.cjs'), 'mark', c.id, 'PASS', path.relative(path.resolve(L.WEB, '..'), f)]); n++; }
  console.log('marked PASS', n); process.exit(0);
}
(async () => {
  fs.mkdirSync(DIR, { recursive: true });
  const slug = process.env.GRID_SLUG || 'crescent-model'; // school of the A_* logins
  const who = { owner: 'A_OWNER', admin: 'A_ADMIN1', accountant: 'A_ACCT1', teacher: 'A1_T1', parent: 'A1_P1' };
  const browser = await L.launch(); const ctx = { anonymous: await L.newContext(browser), superadmin: await L.newContext(browser) };
  await L.uiLogin(ctx.superadmin, '/login', L.env.STAGING_SA_EMAIL, L.env.STAGING_SA_PASSWORD);
  for (const [role, tag] of Object.entries(who)) ctx[role] = await U.session(browser, slug, tag);
  const bypass = { 'x-vercel-protection-bypass': L.env.VERCEL_AUTOMATION_BYPASS_SECRET || '' };
  const all = rows.map(parse).sort((a, b) => (a.route === '/api/auth/signout') - (b.route === '/api/auth/signout')); // signout last: it ends the session
  const out = {};
  for (const c of all) {
    const url = g.app + c.route.replace('[id]', '00000000-0000-0000-0000-000000000000');
    const t = Date.now(); let status = 0, body = '';
    try { const r = await ctx[c.role].request.fetch(url, { method: c.method, maxRedirects: 0, timeout: 90000, headers: { ...bypass, ...(c.method === 'GET' ? {} : { 'Content-Type': 'application/json' }) }, data: c.method === 'GET' ? undefined : Buffer.from('{') });
      status = r.status(); body = (await r.text()).replace(/("[^"]*(password|token|secret|key)[^"]*"\s*:\s*)"[^"]*"/gi, '$1"[redacted]"').slice(0, 200); } catch (e) { status = 599; body = 'request failed: ' + e.message.split('\n')[0]; }
    const x = { ...c, status, ms: Date.now() - t, body }; x.verdict = judge(x); (out[c.route] ||= []).push(x);
    fs.writeFileSync(file(c.route), JSON.stringify(out[c.route], null, 1));
  }
  await browser.close();
  const flat = Object.values(out).flat(); const count = v => flat.filter(x => x.verdict === v).length;
  console.log(`cells ${flat.length}/${rows.length}: PASS ${count('PASS')} REVIEW ${count('REVIEW')} FAIL ${count('FAIL')}`);
  for (const x of flat.filter(x => x.verdict !== 'PASS')) console.log(x.verdict, x.method, x.route, x.role, x.expect, '->', x.status, x.body.slice(0, 90));
})().catch(e => { console.error(e.message); process.exit(1); });
