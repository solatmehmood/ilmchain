// API matrix: calls every route in web/src/app/api directly as anonymous and as each of the 6 roles, and checks the answer.
// Routes and methods are discovered from the route.ts files (exported GET/POST/PUT/PATCH/DELETE), never hardcoded.
//
// Usage: [QA_ALLOW_SUPABASE=1] [OUT=/tmp/ilmchain-qa] [ROUTES=admin/students,parent] node web/scripts/qa-knowledge/api-matrix.cjs
//   Local or staging only (see _guard.cjs). In MOCK mode the server has no cookie sessions, so every context behaves like anonymous
//   and access-control expectations are reported as INFO. Run it against Supabase mode (local Docker DB) for the real security result.
//
// Checks
//   - any 5xx                                         FINDING (a bad request must give 4xx, never crash)
//   - anonymous gets 2xx on a non-public route        FINDING in Supabase mode (INFO in mock mode)
//   - a role gets 2xx on another role's route         FINDING in Supabase mode (INFO in mock mode)
//   - owner role sends `{}` and malformed JSON        must be 4xx (validation), never 2xx/5xx
//   - 2xx bodies containing secrets (service_role, password hash, JWT)   FINDING
// Side-effect routes (password change, signout, email/WhatsApp, upload, AI) are probed ONLY anonymously with an empty body, so
// nothing is sent, changed or billed. Cross-tenant/IDOR tests need real ids: use the existing supabase-*-security-check.cjs suites.
// Output: OUT/api-matrix.md (route x context grid) and a SUMMARY line. Exit 1 on any FINDING.
const fs = require('fs'), path = require('path');
const { guard } = require('./_guard.cjs');
const { supabaseMode } = guard('api-matrix');
const dq = path.resolve(__dirname, '../design-qa');
const SRC = path.resolve(__dirname, '../../src/app/api');
const OUT = process.env.OUT || '/tmp/ilmchain-qa';
const ONLY = process.env.ROUTES ? process.env.ROUTES.split(',') : null;
const ROLES = ['superadmin', 'group', 'admin', 'accountant', 'teacher', 'parent'];
const OWNER = { 'super-admin': 'superadmin', executive: 'group', admin: 'admin', accountant: 'accountant', teacher: 'teacher', parent: 'parent' };
const PUBLIC = [/^public\//, /^auth\/forgot-password$/, /^auth\/me$/, /^auth\/signout$/, /^support\/context$/]; // support/context returns {support:null} anonymously; auth/me returns {user:null} anonymously; signout is idempotent // reachable without a session by design
const SIDE_EFFECT = [/^auth\/password$/, /^auth\/signout$/, /^auth\/forgot-password$/, /^notify$/, /^super-admin\/onboarding-email$/, /^super-admin\/billing-status-email$/, /^storage\/upload$/, /^mushir$/];
const UUID = '99999999-9999-9999-9999-999999999999';
const SECRET = /service_role|SUPABASE_SERVICE|password_hash|"password"\s*:|\beyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}/;

const routes = [];
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name === 'route.ts') {
      const src = fs.readFileSync(p, 'utf8'), rel = path.relative(SRC, path.dirname(p)).replace(/\\/g, '/');
      const methods = [...new Set([...src.matchAll(/export\s+(?:async\s+)?function\s+(GET|POST|PUT|PATCH|DELETE)\b/g)].map(m => m[1]).concat([...src.matchAll(/export\s+const\s+(GET|POST|PUT|PATCH|DELETE)\b/g)].map(m => m[1])))];
      routes.push({ rel, url: '/api/' + rel.replace(/\[[^\]]+\]/g, UUID), methods, owner: OWNER[rel.split('/')[0]] || null, side: SIDE_EFFECT.some(r => r.test(rel)), pub: PUBLIC.some(r => r.test(rel)) });
    }
  }
})(SRC);
const targets = routes.filter(r => !ONLY || ONLY.some(o => r.rel.startsWith(o))).sort((a, b) => a.rel.localeCompare(b.rel));

(async () => {
  let findings = 0, calls = 0;
  const grid = []; // {route, method, ctx, status}
  const lvl = base => (supabaseMode ? base : 'INFO');
  const note = (level, msg) => { if (level === 'FINDING') findings++; console.log(`${level} ${msg}`); };

  const { PW, APP } = require(dq + '/roles.cjs');
  const { chromium } = require(PW);
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
  const ctxs = { anon: await browser.newContext() };
  for (const role of ROLES) {
    process.env.ROLE = role; delete require.cache[require.resolve(dq + '/roles.cjs')];
    const { appLogin } = require(dq + '/roles.cjs');
    const c = await browser.newContext(); const pg = await c.newPage();
    try { await appLogin(pg); ctxs[role] = c; } catch (e) { note('FINDING', `ROLE-NOT-TESTED ${role}: login failed (${String(e.message).split('\n')[0]}). Role access-control checks did NOT run. Most likely the user does not exist in this DB (check profiles); coverage gap, not an app bug.`); }
    await pg.close();
  }
  const call = async (ctx, method, url, body, raw) => {
    calls++;
    const res = await ctxs[ctx].request.fetch(APP + url, { method, headers: body !== undefined || raw ? { 'Content-Type': 'application/json' } : undefined, data: raw ?? (body !== undefined ? JSON.stringify(body) : undefined), timeout: 20000, maxRedirects: 0 }).catch(e => ({ status: () => 0, text: async () => String(e.message) }));
    const text = await res.text().catch(() => '');
    return { status: res.status(), text };
  };

  for (const r of targets) for (const method of r.methods) {
    const body = method === 'GET' ? undefined : {};
    const contexts = r.side ? ['anon'] : ['anon', ...ROLES.filter(x => ctxs[x])];
    for (const cx of contexts) {
      const { status, text } = await call(cx, method, r.url, body);
      grid.push({ route: r.rel, method, ctx: cx, status });
      const id = `${method} /api/${r.rel} as ${cx} -> ${status}`;
      if (status >= 500 || status === 0) note(!supabaseMode && status === 503 ? 'INFO' : 'FINDING', `${id} (${!supabaseMode && status === 503 ? 'mock mode: Supabase not configured, expected' : 'server error / no answer on a ' + (method === 'GET' ? 'plain' : 'empty-body') + ' request'})`);
      if (status >= 200 && status < 300 && SECRET.test(text)) note('FINDING', `${id} body contains a secret-looking value`);
      if (r.pub && cx === 'anon') continue;
      const ok2xx = status >= 200 && status < 300;
      if (cx === 'anon' && ok2xx && !r.pub) note(lvl('FINDING'), `${id} anonymous access to a non-public route`);
      else if (cx !== 'anon' && r.owner && cx !== r.owner && ok2xx) note(lvl('FINDING'), `${id} role ${cx} reached ${r.owner}'s route`);
      else if (cx === r.owner && method !== 'GET' && ok2xx && !r.side) note(lvl('FINDING'), `${id} accepted an EMPTY body (no validation)`);
    }
    // owner: malformed JSON must be a 4xx
    if (!r.side && method !== 'GET') {
      const cx = r.owner && ctxs[r.owner] ? r.owner : ctxs.admin ? 'admin' : 'anon';
      const { status } = await call(cx, method, r.url, undefined, '{bad json');
      grid.push({ route: r.rel, method: method + ' (bad JSON)', ctx: cx, status });
      if (status >= 500 || status === 0) note(!supabaseMode && status === 503 ? 'INFO' : 'FINDING', `${method} /api/${r.rel} as ${cx} -> ${status} on malformed JSON (must be 4xx${!supabaseMode && status === 503 ? '; mock mode 503 expected' : ''})`);
      if (status >= 200 && status < 300) note(lvl('FINDING'), `${method} /api/${r.rel} as ${cx} -> ${status} accepted malformed JSON`);
    }
  }
  // unsupported method must not crash
  for (const r of targets.filter(r => !r.side).slice(0, 60)) {
    const m = ['PUT', 'DELETE', 'PATCH', 'POST', 'GET'].find(x => !r.methods.includes(x));
    if (!m) continue;
    const { status } = await call('anon', m, r.url, m === 'GET' ? undefined : {});
    grid.push({ route: r.rel, method: m + ' (not exported)', ctx: 'anon', status });
    if (status >= 500 || status === 0) note(!supabaseMode && status === 503 ? 'INFO' : 'FINDING', `${m} /api/${r.rel} (method not exported) -> ${status} (expected 405/401/404)`);
  }
  await browser.close();

  fs.mkdirSync(OUT, { recursive: true });
  const cols = ['anon', ...ROLES];
  let md = `# API matrix ${new Date().toISOString()}\nmode=${supabaseMode ? 'supabase' : 'mock (access-control findings downgraded to INFO)'} routes=${targets.length} calls=${calls}\n\n| route | method | ${cols.join(' | ')} |\n|---|---|${cols.map(() => '---').join('|')}|\n`;
  const rows = new Map(); for (const g of grid) { const k = g.route + '|' + g.method; (rows.get(k) || rows.set(k, {}).get(k))[g.ctx] = g.status; }
  for (const [k, v] of rows) { const [rt, m] = k.split('|'); md += `| ${rt} | ${m} | ${cols.map(c => v[c] ?? '').join(' | ')} |\n`; }
  fs.writeFileSync(path.join(OUT, 'api-matrix.md'), md);
  console.log(`COUNTS routes=${targets.length} method-checks=${grid.length} calls=${calls} side-effect-routes(anon only)=${targets.filter(r => r.side).length}`);
  console.log(`SUMMARY findings=${findings} mode=${supabaseMode ? 'supabase' : 'mock'} grid=${OUT}/api-matrix.md`);
  process.exit(findings ? 1 : 0);
})();
