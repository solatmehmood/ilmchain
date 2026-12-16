// Super Admin API + security run (live local DB). Uses throwaway QA-Test tenants from sa-setup.cjs. Sends NO email.
const fs = require('fs'), path = require('path');
const L = require('./sa-lib.cjs'); const { sb, ok, bad, info, chk } = L;
const { chromium } = require(L.PW);
const UUID0 = '99999999-9999-9999-9999-999999999999';
const I = L.ids();
const J = (m, u, body, ctx) => ctx.request.fetch(L.APP + u, { method: m, headers: { 'content-type': 'application/json' }, data: body === undefined ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)), failOnStatusCode: false, timeout: 60000 })
  .then(async r => { let t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {} return { s: r.status(), j, t }; });
const SEC = /service_role|SUPABASE_SERVICE|password_hash|"password"\s*:|\beyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}/;

async function login(browser, path_, email, pw) {
  const c = await browser.newContext(); const p = await c.newPage();
  await p.goto(L.APP + path_, { waitUntil: 'networkidle', timeout: 90000 }).catch(() => {});
  for (let i = 0; i < 8; i++) { await p.fill('input[type=email]', email); await p.waitForTimeout(300); if (await p.inputValue('input[type=email]') === email) break; }
  await p.fill('input[type=password]', pw); await p.keyboard.press('Enter');
  try { await p.waitForURL(/\/(super-admin|executive|admin|accountant|teacher|parent)/, { timeout: 40000 }); } catch (e) { await p.close(); return null; }
  await p.close(); return c;
}

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
  const C = { anon: await browser.newContext() };
  const qaSA = process.env.QA_SUPERADMIN_EMAIL, qaSAp = process.env.QA_SUPERADMIN_PASSWORD;
  C.sa = await login(browser, '/login', qaSA, qaSAp) || await login(browser, '/login', qaSA, qaSAp);
  for (const r of ['group', 'admin', 'accountant', 'teacher', 'parent']) C[r] = await login(browser, '/qa-test-school-one/login', `qa-test-${r}@ilmchain.test`, L.TP);
  C.adminB = await login(browser, '/qa-test-school-two/login', 'qa-test-admin-b@ilmchain.test', L.TP);
  for (const k of Object.keys(C)) chk(!!C[k], 'api/login', `context ${k} logged in`, `context ${k} could NOT log in`);
  if (!C.sa) process.exit(1);
  const SA = C.sa, A = I.A.id, B = I.B.id;

  // ---------- 1. role x route matrix (GET, no side effects) ----------
  const SRC = path.join(L.WEB, 'src/app/api'); const routes = [];
  (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (e.name === 'route.ts') { const s = fs.readFileSync(p, 'utf8'); const rel = path.relative(SRC, path.dirname(p)); routes.push({ rel, m: [...new Set([...s.matchAll(/export\s+(?:async\s+)?function\s+(GET|POST|PATCH|PUT|DELETE)\b/g)].map(x => x[1]))] }); } } })(SRC);
  const grid = []; let n500 = 0;
  for (const r of routes.filter(r => r.m.includes('GET'))) {
    const url = '/api/' + r.rel.replace(/\[[^\]]+\]/g, A);
    if (/^(notify|skolbuddy|auth\/signout)/.test(r.rel)) continue;
    const row = { route: r.rel };
    for (const k of Object.keys(C)) { const x = await J('GET', url, undefined, C[k]); row[k] = x.s; if (x.s >= 500) { n500++; bad('api/matrix', `GET ${url} as ${k} -> ${x.s} ${x.t.slice(0, 120)}`); } if (x.t && SEC.test(x.t)) bad('api/secrets', `GET ${url} as ${k} body matches secret pattern`); }
    grid.push(row);
    const own = r.rel.startsWith('super-admin') ? 'sa' : null;
    if (own) { chk(row.anon === 401, 'api/matrix', `${r.rel} anon 401`, `${r.rel} anon got ${row.anon}`); for (const k of ['group', 'admin', 'accountant', 'teacher', 'parent']) if (!/guides$/.test(r.rel)) chk(row[k] === 403, 'api/matrix', `${r.rel} ${k} 403`, `${r.rel} ${k} got ${row[k]} (expected 403)`); chk(row.sa === 200, 'api/matrix', `${r.rel} sa 200`, `${r.rel} sa got ${row.sa}`); }
  }
  fs.writeFileSync(path.join(L.OUT, 'role-route-grid.json'), JSON.stringify(grid, null, 1));
  info('api/matrix', `GET grid rows=${grid.length} 5xx=${n500}; non-SA routes called as SA (expect 403/200 never 500) saved role-route-grid.json`);
  for (const row of grid.filter(r => !r.route.startsWith('super-admin') && !/^(public|auth)/.test(r.route)))
    if (row.sa === 200 && !/ui-state|guides/.test(row.route)) info('api/matrix', `SA cookie got 200 on non-SA route ${row.route} (other roles: ${['group','admin','accountant','teacher','parent'].map(k=>row[k]).join('/')})`);

  // ---------- 2. schools list shape ----------
  let r = await J('GET', '/api/super-admin/schools', undefined, SA);
  chk(r.s === 200 && Array.isArray(r.j?.schools), 'schools/GET', `200, ${r.j?.schools?.length} schools`, `got ${r.s}`);
  const keys = new Set((r.j?.schools || []).flatMap(s => Object.keys(s)));
  chk(!['password', 'temp_password', 'tempPassword', 'service_role_key'].some(k => keys.has(k)), 'schools/GET', 'no secret keys in school objects', 'secret key present');
  for (const q of ['?status=Bogus', '?plan=%27%20OR%201=1--', '?search=%25', '?deleted=maybe', '?search=' + 'a'.repeat(5000)]) { const x = await J('GET', '/api/super-admin/schools' + q, undefined, SA); chk(x.s < 500, 'schools/GET', `query ${q.slice(0, 30)} -> ${x.s}`, `query ${q.slice(0, 30)} -> ${x.s} ${x.t.slice(0, 100)}`); }

  // ---------- 3. PATCH validation + persistence on QA school One ----------
  const P = (b, id = A, ctx = SA) => J('PATCH', `/api/super-admin/schools/${id}`, b, ctx);
  const dbS = async id => (await sb.from('schools').select('*').eq('id', id).single()).data;
  const must400 = async (label, b, id) => { const x = await P(b, id); chk(x.s >= 400 && x.s < 500, 'schools/PATCH', `${label} -> ${x.s}`, `${label} -> ${x.s} (expected 4xx) ${x.t.slice(0, 120)}`); return x; };
  r = await P({ name: 'QA-Test School One edited', city: 'QA-Test City 2' }); chk(r.s === 200 && r.j?.school?.name === 'QA-Test School One edited', 'schools/PATCH', 'valid name+city 200', `valid patch ${r.s} ${r.t.slice(0, 100)}`);
  chk((await dbS(A)).city === 'QA-Test City 2', 'schools/PATCH', 'DB row updated', 'DB row not updated');
  await must400('malformed uuid', { name: 'x' }, 'not-a-uuid');
  r = await P({ name: 'x' }, UUID0); chk(r.s === 404, 'schools/PATCH', 'unknown id with name 404', `unknown id name -> ${r.s}`);
  await must400('empty body', {}); await must400('whitespace name only', { name: '   ' }); await must400('array body', []); 
  r = await J('PATCH', `/api/super-admin/schools/${A}`, '{bad json', SA); chk(r.s === 400, 'schools/PATCH', 'invalid JSON 400', `invalid JSON -> ${r.s}`);
  await must400('name as number', { name: 12345 });
  await must400('plan invalid', { plan: 'Gold' }); await must400('status invalid', { status: 'Dead' }); await must400('status lowercase', { status: 'active' });
  await must400('negative fee', { monthly_fee_pkr: -1 }); await must400('fee NaN string', { monthly_fee_pkr: 'abc' });
  for (const v of [0, -1, 1.5, 'abc', 1e12]) await must400(`student_limit ${v}`, { student_limit: v });
  await must400('student_limit over Growth cap', { student_limit: 801 });
  await must400('lockout invalid', { lockout_mode: 'nuke' });
  await must400('next_invoice_date 2026-02-30', { next_invoice_date: '2026-02-30' }); await must400('next_invoice_date text', { next_invoice_date: 'tomorrow' });
  await must400('trial_ends_at bad', { trial_ends_at: '31/12/2026' });
  await must400('slug reserved', { slug: 'admin' }); await must400('slug uppercase+space', { slug: 'Bad Slug' }); await must400('slug 2 chars', { slug: 'ab' }); await must400('slug 49 chars', { slug: 'a'.repeat(49) });
  r = await P({ slug: 'apex-public-school' }); chk(r.s === 409, 'schools/PATCH', 'slug taken 409', `slug taken -> ${r.s}`);
  await must400('principal_email bad', { principal_email: 'not-an-email' }); await must400('country empty', { country: '  ' });
  await must400('logo javascript:', { logo_url: 'javascript:alert(1)' }); await must400('logo http (non https)', { logo_url: 'http://x.test/a.png' }); await must400('logo data:text/html', { logo_url: 'data:text/html;base64,PHNjcmlwdD4=' });
  await must400('grace days 0', { grace_override: { days: 0, reason: 'x' } }); await must400('grace days 31', { grace_override: { days: 31, reason: 'x' } });
  // overflow / big values that the code accepts
  for (const [lab, b] of [['fee 1e20', { monthly_fee_pkr: 1e20 }], ['fee 1e15', { monthly_fee_pkr: 1e15 }], ['fee 2147483648', { monthly_fee_pkr: 2147483648 }]]) { const x = await P(b); if (x.s >= 500) bad('schools/PATCH', `${lab} -> ${x.s} ${x.t.slice(0, 120)} (should be 400)`); else if (x.s === 200) info('schools/PATCH', `${lab} accepted (no upper bound), DB now ${(await dbS(A)).monthly_fee_pkr}`); else ok('schools/PATCH', `${lab} -> ${x.s}`); }
  await P({ monthly_fee_pkr: 28000 });
  r = await P({ features: { campuses: 'yes', x: { a: 1 }, nonexistent_module: true } }); info('schools/PATCH', `features with non-boolean/unknown keys -> ${r.s}; stored: ${JSON.stringify((await dbS(A)).features).slice(0, 160)}`);
  r = await P({ features: 'string' }); chk(r.s === 400, 'schools/PATCH', 'features string 400', `features string -> ${r.s}`);
  r = await P({ enabled_roles: { group: false, admin: false, teacher: false, accountant: false, parent: false } }); info('schools/PATCH', `enabled_roles all false (locks principal out) -> ${r.s}`);
  await P({ enabled_roles: { group: true, admin: true, teacher: true, accountant: true, parent: true } });
  r = await P({ principal_email: 'qa-test-changed@ilmchain.test' }); const prof = (await sb.from('profiles').select('email').eq('id', I.U.group).single()).data;
  if (r.s === 200 && prof.email !== 'qa-test-changed@ilmchain.test') info('schools/PATCH', 'principal_email PATCH updates schools.principal_email only, NOT the principal profile/auth email (admin email shown in UI diverges from login email)');
  await P({ principal_email: 'qa-test-school-one@ilmchain.test' });
  // output safety payloads
  const XSS = '<img src=x onerror=alert(1)>QA-Test', CSVI = "=cmd|' /C calc'!A0";
  r = await P({ name: XSS, city: CSVI, address: '<script>alert(2)</script>' }); chk(r.s === 200, 'schools/PATCH', 'XSS/CSV payload stored as plain text (200)', `XSS payload -> ${r.s}`);
  r = await P({ name: 'QA-Test ' + 'Ä'.repeat(300) }); chk((await dbS(A)).name.length <= 120, 'schools/PATCH', 'name truncated to 120', `name length ${(await dbS(A)).name.length}`);
  r = await P({ name: 'QA-Test 😀 اردو مدرسہ ‮', city: 'QA-Test City' }); chk(r.s === 200, 'schools/PATCH', 'emoji/RTL name ok', `emoji -> ${r.s}`);
  // concurrency / double submit
  const cc = await Promise.all([1, 2, 3, 4, 5].map(i => P({ city: 'QA-Test conc ' + i }))); chk(cc.every(x => x.s === 200), 'schools/PATCH', '5 concurrent PATCH all 200', `concurrent statuses ${cc.map(x => x.s)}`);
  await P({ name: 'QA-Test School One', city: 'QA-Test City' });

  // ---------- 4. soft delete / restore / permanent ----------
  const D = (id, b, q = '', ctx = SA) => J('DELETE', `/api/super-admin/schools/${id}${q}`, b, ctx);
  r = await D(B, { confirmName: 'wrong' }); chk(r.s === 400, 'schools/DELETE', 'wrong confirmName 400', `wrong confirmName -> ${r.s}`);
  r = await D(B, {}); chk(r.s === 400, 'schools/DELETE', 'missing confirmName 400', `missing -> ${r.s}`);
  r = await D(B, { confirmName: 'QA-Test School Two' }, '?permanent=true'); chk(r.s === 400, 'schools/DELETE', 'permanent before soft-delete 400', `permanent first -> ${r.s}`);
  r = await D(UUID0, { confirmName: 'x' }); chk(r.s === 404, 'schools/DELETE', 'unknown id 404', `unknown -> ${r.s}`);
  r = await D('xyz', { confirmName: 'x' }); chk(r.s === 400, 'schools/DELETE', 'malformed id 400', `malformed -> ${r.s}`);
  // IDOR: non-SA roles try to delete / patch / read other tenants and own tenant
  for (const k of ['group', 'admin', 'accountant', 'teacher', 'parent', 'adminB', 'anon']) {
    for (const [m, u, b] of [['DELETE', `/api/super-admin/schools/${B}`, { confirmName: 'QA-Test School Two' }], ['PATCH', `/api/super-admin/schools/${B}`, { name: 'HACK' }], ['PATCH', `/api/super-admin/schools/${A}`, { plan: 'Enterprise', status: 'Active' }], ['POST', `/api/super-admin/schools/${B}`, { action: 'restore' }], ['POST', '/api/super-admin/schools', { name: 'QA-Test hack', slug: 'qa-test-hack', city: 'x', principalEmail: 'qa-test-hack@ilmchain.test' }], ['PATCH', '/api/super-admin/plans', { tier: 'Growth', monthly_fee_pkr: 1 }], ['PATCH', '/api/super-admin/billing-rules', { rules: { graceDays: 1, defaultLockoutMode: 'blur' } }], ['POST', '/api/super-admin/guides', { guide: { role: 'parent', title: 'QA-Test hack', summary: 's', duration: '1:00' } }], ['PATCH', `/api/super-admin/schools/${B}/campuses`, { name: 'HACK' }]]) {
      const x = await J(m, u, b, C[k]); chk(x.s === 401 || x.s === 403, 'security/rolegate', `${k} ${m} ${u.replace(/[0-9a-f-]{36}/g, '<id>')} -> ${x.s}`, `${k} ${m} ${u} -> ${x.s} (expected 401/403) ${x.t.slice(0, 100)}`);
    }
  }
  chk((await dbS(B)).name === 'QA-Test School Two' && (await dbS(A)).plan === 'Growth' && !(await sb.from('schools').select('id').eq('slug', 'qa-test-hack').maybeSingle()).data, 'security/rolegate', 'DB untouched after all non-SA write attempts', 'DB CHANGED by non-SA caller');
  // soft delete B and check tenant behaviour
  const [d1, d2] = await Promise.all([D(B, { confirmName: 'QA-Test School Two', reason: 'QA-Test' }), D(B, { confirmName: 'QA-Test School Two', reason: 'QA-Test' })]);
  info('schools/DELETE', `double-submit soft delete -> ${d1.s}/${d2.s}`);
  chk((await dbS(B)).deleted_at, 'schools/DELETE', 'deleted_at set in DB', 'deleted_at NOT set');
  r = await J('GET', '/api/super-admin/schools?deleted=true', undefined, SA); chk(r.j?.schools?.some(s => s.id === B), 'schools/DELETE', 'appears in ?deleted=true', 'missing in deleted list');
  r = await J('GET', '/api/super-admin/schools', undefined, SA); chk(!r.j?.schools?.some(s => s.id === B), 'schools/DELETE', 'hidden from active list', 'still in active list');
  const w = await J('GET', '/api/auth/me', undefined, C.adminB); const w2 = await J('GET', '/api/admin/classes', undefined, C.adminB);
  info('security/deleted-tenant', `soft-deleted school: existing admin session /api/auth/me ${w.s} school=${w.j?.school ? 'present' : 'null'}, /api/admin/classes ${w2.s}`);
  if (w2.s === 200) bad('security/deleted-tenant', 'users of a SOFT-DELETED school keep working API access with an existing session (deleted_at is not enforced in requireApiAuth/middleware)');
  r = await J('POST', `/api/super-admin/schools/${B}`, { action: 'restore' }, SA); chk(r.s === 200 && !(await dbS(B)).deleted_at, 'schools/restore', 'restore 200 + DB deleted_at null', `restore -> ${r.s}`);
  r = await J('POST', `/api/super-admin/schools/${B}`, { action: 'nuke' }, SA); chk(r.s === 400, 'schools/restore', 'unsupported action 400', `-> ${r.s}`);
  r = await J('POST', `/api/super-admin/schools/${UUID0}`, { action: 'restore' }, SA); chk(r.s === 404, 'schools/restore', 'restore unknown id 404', `-> ${r.s}`);
  // permanent delete of B: auth users + settings gone
  await D(B, { confirmName: 'QA-Test School Two' }); r = await D(B, { confirmName: 'QA-Test School Two' }, '?permanent=true');
  chk(r.s === 200 && !(await dbS(B).catch(() => null)), 'schools/permanent', 'permanent delete 200, row gone', `permanent -> ${r.s} ${r.t.slice(0, 100)}`);
  const left = (await sb.from('profiles').select('id').eq('id', I.U.adminB)).data;
  const au = await sb.auth.admin.getUserById(I.U.adminB); chk(!left.length && !au.data?.user, 'schools/permanent', 'school profiles + auth users removed', `profile left=${left.length} auth user exists=${!!au.data?.user}`);
  I.schools = I.schools.filter(x => x !== B); L.saveIds(I);

  // ---------- 5. campuses route ----------
  const camp = fs.readFileSync(path.join(SRC, 'super-admin/schools/[id]/campuses/route.ts'), 'utf8'); info('campuses', 'methods: ' + [...camp.matchAll(/export\s+async\s+function\s+(\w+)/g)].map(x => x[1]).join(','));
  const CP = (m, b, q = '', id = A, ctx = SA) => J(m, `/api/super-admin/schools/${id}/campuses${q}`, b, ctx);
  r = await CP('POST', { name: 'QA-Test Campus 2', city: 'QA-Test City' }); info('campuses/POST', `valid -> ${r.s} ${r.t.slice(0, 160)}`);
  const cid = r.j?.campus?.id; if (cid) { const g = await CP('GET'); ok('campuses', 'campus created ' + cid.slice(0, 8)); r = await CP('PATCH', { id: cid, name: '<b>QA-Test</b> Campus 2b' }); info('campuses/PATCH', `-> ${r.s}`); r = await CP('DELETE', undefined, `?id=${cid}`); info('campuses/DELETE', `-> ${r.s} ${r.t.slice(0, 100)}`); }
  for (const b of [{}, { name: '' }, { name: 'x'.repeat(5000), city: 'c' }, { name: 12 }]) { const x = await CP('POST', b); chk(x.s < 500, 'campuses/POST', `body ${JSON.stringify(b).slice(0, 40)} -> ${x.s}`, `-> ${x.s} ${x.t.slice(0, 100)}`); if (x.j?.campus?.id) await CP('DELETE', undefined, `?id=${x.j.campus.id}`); }
  r = await CP('DELETE', undefined, `?id=${(await sb.from('campuses').select('id').eq('school_id', A).limit(1).single()).data.id}`); chk(r.s === 400 || r.s === 409, 'campuses/DELETE', `deleting last campus blocked -> ${r.s}`, `last campus delete -> ${r.s} ${r.t.slice(0, 100)}`);

  // ---------- 6. plans / billing-rules: invalid only (pre-existing rows are never modified) ----------
  const plansBefore = (await sb.from('plan_configs').select('*')).data; const brBefore = (await sb.from('platform_settings').select('*').eq('key', 'billing_rules').maybeSingle()).data;
  for (const [lab, b] of [['no tier', {}], ['bad tier', { tier: 'Gold' }], ['neg fee', { tier: 'Growth', monthly_fee_pkr: -5 }], ['fee abc', { tier: 'Growth', monthly_fee_pkr: 'abc' }], ['limit 0', { tier: 'Growth', student_limit: 0 }], ['limit 1.5', { tier: 'Growth', student_limit: 1.5 }], ['campus_limit -1', { tier: 'Growth', campus_limit: -1 }], ['highlights string', { tier: 'Growth', highlights: 'x' }], ['empty patch (tier only)', { tier: 'Growth' }]]) { const x = await J('PATCH', '/api/super-admin/plans', b, SA); if (x.s === 200) info('plans/PATCH', `${lab} -> 200 (accepted, writes updated_at only/ or stored)`); else chk(x.s >= 400 && x.s < 500, 'plans/PATCH', `${lab} -> ${x.s}`, `${lab} -> ${x.s}`); }
  for (const [lab, b] of [['no rules', {}], ['grace 0', { rules: { graceDays: 0, defaultLockoutMode: 'blur' } }], ['grace 31', { rules: { graceDays: 31, defaultLockoutMode: 'blur' } }], ['grace 2.5', { rules: { graceDays: 2.5, defaultLockoutMode: 'blur' } }], ['grace string', { rules: { graceDays: '7', defaultLockoutMode: 'blur' } }], ['bad mode', { rules: { graceDays: 7, defaultLockoutMode: 'x' } }], ['remind 2 items', { rules: { graceDays: 7, defaultLockoutMode: 'blur', remindDaysBefore: [1, 2] } }], ['trial 91', { rules: { graceDays: 7, defaultLockoutMode: 'blur', trialDays: 91 } }]]) { const x = await J('PATCH', '/api/super-admin/billing-rules', b, SA); chk(x.s >= 400 && x.s < 500, 'billing-rules/PATCH', `${lab} -> ${x.s}`, `${lab} -> ${x.s} ${x.t.slice(0, 100)}`); }
  const plansAfter = (await sb.from('plan_configs').select('*')).data;
  const changed = plansBefore.filter(p => { const a = plansAfter.find(q => q.tier === p.tier); return JSON.stringify({ ...a, updated_at: 0 }) !== JSON.stringify({ ...p, updated_at: 0 }); });
  chk(!changed.length, 'plans/PATCH', 'plan_configs content unchanged (updated_at may move on the tier-only patch)', 'plan_configs CHANGED: ' + changed.map(c => c.tier));
  const brAfter = (await sb.from('platform_settings').select('*').eq('key', 'billing_rules').maybeSingle()).data; chk(JSON.stringify(brBefore) === JSON.stringify(brAfter), 'billing-rules/PATCH', 'billing_rules row unchanged by invalid input', 'billing_rules row CHANGED');
  fs.writeFileSync(path.join(L.OUT, 'plans-before.json'), JSON.stringify(plansBefore));
  // overflow on plans: use only if accepted -> restore
  for (const v of [1e20]) { const x = await J('PATCH', '/api/super-admin/plans', { tier: 'Starter', monthly_fee_pkr: v }, SA); if (x.s >= 500) bad('plans/PATCH', `monthly_fee_pkr ${v} -> ${x.s} ${x.t.slice(0, 100)} (should be 400)`); else if (x.s === 200) { bad('plans/PATCH', `monthly_fee_pkr ${v} accepted (no upper bound)`); const o = plansBefore.find(p => p.tier === 'Starter'); await sb.from('plan_configs').update({ monthly_fee_pkr: o.monthly_fee_pkr, updated_at: o.updated_at }).eq('tier', 'Starter'); info('plans/PATCH', 'Starter row restored to original after overflow probe'); } }

  // ---------- 7. guides ----------
  const gBefore = (await sb.from('platform_settings').select('*').eq('key', 'video_guides').maybeSingle()).data; fs.writeFileSync(path.join(L.OUT, 'guides-before.json'), JSON.stringify(gBefore));
  const G = (m, b, q = '', ctx = SA) => J(m, '/api/super-admin/guides' + q, b, ctx);
  const mk = (n, extra = {}) => ({ guide: { id: 'qa-test-g' + n, role: 'parent', title: 'QA-Test guide ' + n, summary: 'QA-Test summary', duration: '1:00', ...extra } });
  r = await G('POST', mk(1)); chk(r.s === 201, 'guides/POST', 'create 201', `create -> ${r.s} ${r.t.slice(0, 100)}`);
  r = await G('POST', mk(2, { title: '<img src=x onerror=alert(1)>', videoUrl: 'javascript:alert(1)', steps: ['<script>1</script>', '=1+1'] })); chk((r.s === 201 && !r.j?.guide?.videoUrl) || r.s === 400, 'guides/POST', 'javascript: videoUrl dropped, XSS title stored as text', `js url -> ${r.s} ${JSON.stringify(r.j?.guide?.videoUrl)}`);
  r = await G('POST', mk(3, { videoUrl: 'data:text/html,x' })); chk(!r.j?.guide?.videoUrl, 'guides/POST', 'data: url dropped', 'data: url stored');
  r = await G('POST', mk(4, { role: 'hacker' })); chk(r.s === 400, 'guides/POST', 'bad role 400', `-> ${r.s}`);
  r = await G('POST', mk(5, { title: '   ' })); chk(r.s === 400, 'guides/POST', 'blank title 400', `-> ${r.s}`);
  r = await G('POST', { guide: null }); chk(r.s === 400, 'guides/POST', 'null guide 400', `-> ${r.s}`);
  r = await G('POST', mk(6, { videoPath: 'guides/../../etc/passwd' })); chk(!r.j?.guide?.videoPath, 'guides/POST', 'path-traversal videoPath dropped', `videoPath stored ${r.j?.guide?.videoPath}`);
  r = await G('POST', mk(7, { videoPath: 'guides/' + 'a'.repeat(500) })); info('guides/POST', `videoPath 500 chars -> ${r.s}`);
  r = await G('PATCH', { id: 'qa-test-g1', guide: { title: 'QA-Test guide 1 edited' } }); chk(r.s === 200 && r.j?.guide?.title.endsWith('edited'), 'guides/PATCH', 'edit 200', `-> ${r.s}`);
  r = await G('PATCH', { id: 'nope' }); chk(r.s === 404, 'guides/PATCH', 'unknown id 404', `-> ${r.s}`);
  r = await G('GET', undefined, '', C.parent); chk(r.s === 200 && r.j.guides.some(g => g.id === 'qa-test-g1'), 'guides/GET', 'parent can read guides (by design)', `parent GET ${r.s}`);
  const conc = await Promise.all([11, 12, 13, 14, 15].map(i => G('POST', mk(i)))); await new Promise(z => setTimeout(z, 500));
  const nowIds = ((await sb.from('platform_settings').select('value').eq('key', 'video_guides').single()).data.value || []).map(g => g.id); const lost = [11, 12, 13, 14, 15].filter(i => !nowIds.includes('qa-test-g' + i));
  chk(lost.length === 0, 'guides/concurrency', '5 concurrent creates all persisted', `LOST UPDATE: ${lost.length}/5 concurrent guide creates lost (read-modify-write of one JSON array in platform_settings); statuses ${conc.map(x => x.s)}`);
  const after = ((await sb.from('platform_settings').select('value').eq('key', 'video_guides').single()).data.value || []);
  const preIds = (gBefore?.value || []).map(g => g.id); chk(preIds.every(i => after.some(g => g.id === i)), 'guides/concurrency', 'pre-existing guides intact', 'PRE-EXISTING guides lost');
  // cleanup guides now: restore exact before value
  await sb.from('platform_settings').upsert({ key: 'video_guides', value: gBefore?.value ?? [], updated_at: gBefore?.updated_at ?? new Date().toISOString() }, { onConflict: 'key' }); if (!gBefore) await sb.from('platform_settings').delete().eq('key', 'video_guides');
  ok('guides', 'video_guides setting restored to its pre-run value');
  r = await J('POST', '/api/super-admin/guides/upload', { contentType: 'video/mp4', size: 51 * 1024 * 1024 }, SA); chk(r.s === 400, 'guides/upload', '51MB rejected', `-> ${r.s}`);
  r = await J('POST', '/api/super-admin/guides/upload', { contentType: 'image/svg+xml', size: 10 }, SA); chk(r.s === 400, 'guides/upload', 'svg rejected', `-> ${r.s}`);
  r = await J('POST', '/api/super-admin/guides/upload', { contentType: 'video/mp4', size: -1 }, SA); chk(r.s === 400, 'guides/upload', 'neg size rejected', `-> ${r.s}`);
  r = await J('POST', '/api/super-admin/guides/upload', { contentType: 'video/mp4', size: 1000 }, C.group); chk(r.s === 403, 'guides/upload', 'group forbidden', `-> ${r.s}`);

  // ---------- 8. storage/upload ----------
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const up = async (ctx, bucket, buf, name, type, extra = {}) => { const x = await ctx.request.post(L.APP + '/api/storage/upload', { multipart: { bucket, file: { name, mimeType: type, buffer: buf }, ...extra }, failOnStatusCode: false }); const t = await x.text(); let j = null; try { j = JSON.parse(t); } catch {} return { s: x.status(), j, t }; };
  const objs = [];
  r = await up(SA, 'logos', Buffer.concat([PNG, Buffer.alloc(20)]), 'a.png', 'image/png', { schoolId: A }); info('upload', `valid png logo as SA -> ${r.s}`); if (r.j?.path) objs.push(['logos', r.j.path]);
  r = await up(SA, 'logos', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'), 'a.svg', 'image/svg+xml', { schoolId: A }); chk(r.s === 400, 'upload', 'svg rejected', `svg -> ${r.s}`);
  r = await up(SA, 'logos', Buffer.from('<html><script>alert(1)</script></html>padpadpadpad'), 'a.png', 'image/png', { schoolId: A }); chk(r.s === 400, 'upload', 'html with png mime rejected (magic bytes)', `html-as-png -> ${r.s}`);
  r = await up(SA, 'logos', Buffer.concat([PNG, Buffer.alloc(320 * 1024)]), 'big.png', 'image/png', { schoolId: A }); chk(r.s === 400, 'upload', 'oversize rejected', `oversize -> ${r.s}`);
  r = await up(SA, 'logos', Buffer.concat([PNG, Buffer.alloc(20)]), '../../../etc/passwd.png.php', 'image/png', { schoolId: A }); info('upload', `traversal/double-ext filename -> ${r.s} stored path ${r.j?.path}`); if (r.j?.path) { objs.push(['logos', r.j.path]); chk(!/\.\.|php/.test(r.j.path), 'upload', 'server-generated filename, no traversal/ext leak', 'filename not sanitised: ' + r.j.path); }
  r = await up(SA, 'logos', Buffer.concat([PNG, Buffer.alloc(20)]), 'a.png', 'image/png', { schoolId: '../x' }); chk(r.s === 400, 'upload', 'non-uuid schoolId rejected', `-> ${r.s}`);
  r = await up(SA, 'logos', Buffer.concat([PNG, Buffer.alloc(20)]), 'a.png', 'image/png'); chk(r.s === 400, 'upload', 'missing schoolId rejected', `-> ${r.s}`);
  r = await up(SA, 'secrets', PNG, 'a.png', 'image/png'); chk(r.s === 400, 'upload', 'unknown bucket rejected', `-> ${r.s}`);
  r = await up(SA, 'receipts', Buffer.concat([PNG, Buffer.alloc(20)]), 'a.png', 'image/png'); chk(r.s === 403, 'upload', 'SA cannot use receipts bucket 403', `-> ${r.s}`);
  r = await up(C.teacher, 'logos', Buffer.concat([PNG, Buffer.alloc(20)]), 'a.png', 'image/png', { schoolId: UUID0 }); chk(r.s === 403, 'upload', 'teacher logos forbidden', `-> ${r.s}`);
  r = await up(C.group, 'logos', Buffer.concat([PNG, Buffer.alloc(20)]), 'a.png', 'image/png', { schoolId: I.A.id.replace(/.$/, '0') }); info('upload', `group with forged schoolId -> ${r.s} path ${r.j?.path?.split('/')[0]} (own school id used? ${r.j?.path?.startsWith(A)})`); if (r.j?.path) { objs.push(['logos', r.j.path]); chk(r.j.path.startsWith(A), 'upload', 'non-SA forged schoolId ignored; own school used', 'FORGED schoolId honoured by non-SA'); }
  r = await up(C.anon, 'avatars', PNG, 'a.png', 'image/png'); chk(r.s === 401, 'upload', 'anonymous 401', `-> ${r.s}`);
  r = await up(C.parent, 'avatars', Buffer.concat([PNG, Buffer.alloc(20)]), 'a.png', 'image/png'); if (r.j?.path) objs.push(['avatars', r.j.path]); info('upload', `parent avatar -> ${r.s}`);
  for (const [b, p] of objs) await sb.storage.from(b).remove([p]); info('upload', `removed ${objs.length} uploaded objects`);

  // ---------- 9. auth/me escalation + password ----------
  r = await J('PATCH', '/api/auth/me', { role: 'superadmin', school_id: UUID0, is_active: false, must_change_password: false, name: 'QA-Test admin' }, C.admin);
  const ap = (await sb.from('profiles').select('role,school_id,is_active').eq('id', I.U.admin).single()).data; chk(ap.role === 'admin' && ap.school_id === A && ap.is_active, 'security/escalation', 'PATCH /api/auth/me ignores role/school_id/is_active', 'ESCALATION: ' + JSON.stringify(ap));
  r = await J('PATCH', '/api/auth/me', { name: '<script>alert(1)</script>'.repeat(20) }, C.admin); chk(r.s === 200 && r.j.profile.full_name.length <= 120, 'auth/me', 'name sliced to 120', 'name not bounded');
  await J('PATCH', '/api/auth/me', { name: 'QA-Test admin' }, C.admin);
  r = await J('PATCH', '/api/auth/me', {}, C.admin); chk(r.s === 400, 'auth/me', 'empty 400', `-> ${r.s}`);
  r = await J('PATCH', '/api/auth/me', { avatarUrl: 'javascript:alert(1)' }, C.admin); info('auth/me', `avatarUrl javascript: -> ${r.s} stored=${r.j?.profile?.avatar_url}`); await J('PATCH', '/api/auth/me', { avatarUrl: null }, C.admin);
  r = await J('POST', '/api/auth/password', { currentPassword: 'wrong', newPassword: 'NewPass!12345' }, C.teacher); chk(r.s === 400, 'auth/password', 'wrong current 400', `-> ${r.s}`);
  r = await J('POST', '/api/auth/password', { currentPassword: L.TP, newPassword: 'short' }, C.teacher); chk(r.s === 400, 'auth/password', 'short new 400', `-> ${r.s}`);
  r = await J('POST', '/api/auth/password', { currentPassword: L.TP, newPassword: 'a'.repeat(129) }, C.teacher); chk(r.s === 400, 'auth/password', '129 chars 400', `-> ${r.s}`);
  r = await J('POST', '/api/auth/password', { currentPassword: L.TP, newPassword: L.TP }, C.teacher); chk(r.s === 400, 'auth/password', 'same password 400', `-> ${r.s}`);
  r = await J('POST', '/api/auth/password', { currentPassword: L.TP, newPassword: '        ' }, C.teacher); chk(r.s === 400, 'auth/password', 'whitespace-only new 400', `-> ${r.s}`);
  r = await J('POST', '/api/auth/password', { currentPassword: L.TP, newPassword: 'weak1234' }, C.teacher); info('auth/password', `weak 'weak1234' (no upper/special) accepted? -> ${r.s}`);
  if (r.s === 200) await sb.auth.admin.updateUserById(I.U.teacher, { password: L.TP });
  r = await J('POST', '/api/auth/password', { currentPassword: L.TP, newPassword: 'x' }, C.anon); chk(r.s === 401, 'auth/password', 'anon 401', `-> ${r.s}`);
  r = await J('POST', '/api/auth/forgot-password', { email: 'not-an-email' }, C.anon); chk(r.s === 400, 'auth/forgot', 'invalid email 400', `-> ${r.s}`);
  const rnd = i => `qa-test-nobody-${Date.now()}-${i}@ilmchain.test`;
  const f1 = await J('POST', '/api/auth/forgot-password', { email: rnd(1), schoolName: '<b>x</b>' }, C.anon); info('auth/forgot', `unknown email -> ${f1.s} body ${f1.t}`);
  const ee = rnd(2); const sts = []; for (let i = 0; i < 5; i++) sts.push((await J('POST', '/api/auth/forgot-password', { email: ee }, C.anon)).s); info('auth/forgot', `same unknown email x5 statuses ${sts} (rate limit per email 3/15min)`);
  info('auth/forgot', 'NOT RUN for a real account (would email). Code review: known account responds {sent:true,emailStatus:{...}}, unknown responds {sent:true} -> response body differs = account enumeration.');
  await browser.close();
  console.log('SUMMARY', JSON.stringify(L.res)); 
})().catch(e => { console.error('API RUN CRASH', e); process.exit(1); });
