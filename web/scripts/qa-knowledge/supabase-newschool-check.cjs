// Real-tenant check: a brand-new school (random UUIDs, no seed data) must show no demo text and no page errors in any role.
// Creates a synthetic school + users on the DEV project and deletes them afterwards.
// Usage (`npm run dev:local` on :3011): node --env-file=.env.localdb.local scripts/qa-knowledge/supabase-newschool-check.cjs
process.env.ROLE = 'superadmin';
const { PW, ROLES } = require('../design-qa/roles.cjs'); const { chromium } = require(PW);
const APP = process.env.APP_URL || 'http://127.0.0.1:3011';
const U = process.env.NEXT_PUBLIC_SUPABASE_URL, K = process.env.SUPABASE_SERVICE_ROLE_KEY;
const H = { apikey: K, Authorization: 'Bearer ' + K, 'content-type': 'application/json' };
const rest = async (q) => (await fetch(U + '/rest/v1/' + q, { headers: H })).json();
const SLUG = 'qa-newschool', PASS = 'Qa!NewSchool2026';
const BROKEN = /\bNaN\b|\bundefined\b|Infinity|Invalid Date/g;
const DEMO = /Beaconwood|beacons\.edu|Nadia Karim|Bilal Ahmed|DHA\b|Clifton|PECHS|Sarah Ahmed|Sana Tariq|Kamran Ali|Imran Malik|K-Electric|Northfield|CedarHill|Cedar Hill/g;
const MAIL = (r) => `qa.${r}@newschool-smoke.edu`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const SA = 'qa.sa@newschool-smoke.edu';
async function users() { return (await (await fetch(U + '/auth/v1/admin/users?per_page=200', { headers: H })).json()).users || []; }
async function cleanup() {
  for (const s of await rest('schools?select=id&slug=eq.' + SLUG)) await fetch(U + '/rest/v1/schools?id=eq.' + s.id, { method: 'DELETE', headers: H });
  await fetch(U + '/rest/v1/profiles?email=like.*@newschool-smoke.edu', { method: 'DELETE', headers: H });
  for (const u of await users()) if (u.email.endsWith('@newschool-smoke.edu')) await fetch(U + '/auth/v1/admin/users/' + u.id, { method: 'DELETE', headers: H });
}
async function setPassword(email) {
  const u = (await users()).find((x) => x.email === email);
  if (!u) throw new Error('no auth user ' + email);
  await fetch(U + '/auth/v1/admin/users/' + u.id, { method: 'PUT', headers: H, body: JSON.stringify({ password: PASS }) });
  await fetch(U + '/rest/v1/profiles?id=eq.' + u.id, { method: 'PATCH', headers: H, body: JSON.stringify({ must_change_password: false }) });
}
async function makeSuperAdmin() {
  const u = await (await fetch(U + '/auth/v1/admin/users', { method: 'POST', headers: H, body: JSON.stringify({ email: SA, password: PASS, email_confirm: true }) })).json();
  const r = await fetch(U + '/rest/v1/profiles', { method: 'POST', headers: { ...H, Prefer: 'resolution=merge-duplicates' }, body: JSON.stringify({ id: u.id, email: SA, full_name: 'Qa Super', role: 'superadmin', is_active: true, must_change_password: false }) });
  if (!r.ok) throw new Error('superadmin profile ' + r.status + ' ' + (await r.text()));
}
const check = (ok, what, extra) => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', what, ok ? '' : JSON.stringify(extra).slice(0, 300)); };
// Saved data must come back after reload, be shared where it should be, and stay inside its own role/tenant.
async function persistence(browser) {
  const open = (who, landing) => login(browser, `/${SLUG}/login`, MAIL(who), PASS, landing);
  const get = async (pg, url) => (await pg.request.get(APP + url)).json();
  const put = (pg, url, data) => pg.request.put(APP + url, { data });
  const ptm = (id, teacher, cls) => ({ id, date: '2027-01-10', start: '10:00', end: '11:00', cls, teacher, sids: [], mode: 'In person', venue: 'School', link: '', agenda: id, notes: '', status: 'Upcoming' });
  const ad = await open('admin', /\/admin/);
  check((await put(ad.page, '/api/ui-state', { value: { admin: { events: [{ id: 'ev-1', title: 'QA' }] } } })).ok(), 'admin saves screen data');
  check((await get(ad.page, '/api/ui-state')).value?.admin?.events?.[0]?.title === 'QA', 'admin screen data survives reload');
  check((await put(ad.page, '/api/admin/ptms', { ptms: [ptm('PTM-301', 'Office', 'All classes'), ptm('PTM-302', 'Office', 'Class Nine-Z')] })).ok(), 'admin saves meetings');
  await ad.ctx.close();
  const tc = await open('teacher', /teacher/);
  check((await get(tc.page, '/api/ui-state')).value === null, 'teacher cannot read admin screen data');
  check((await get(tc.page, '/api/admin/ptms')).ptms?.length === 2, 'teacher reads campus meetings');
  const saved = await (await put(tc.page, '/api/admin/ptms', { ptms: [ptm('PTM-303', 'Qa teacher', 'Class One-A'), ptm('PTM-301', 'Qa teacher', 'All classes')] })).json();
  check(saved.ptms?.length === 3 && saved.ptms.find((x) => x.id === 'PTM-301').teacher === 'Office', 'teacher adds own meeting but cannot remove or take over others', saved);
  await tc.ctx.close();
  const pa = await open('parent', /parent/);
  const seen = ((await get(pa.page, '/api/admin/ptms')).ptms || []).map((x) => x.id).sort().join();
  check(seen === 'PTM-301,PTM-303', 'parent sees only meetings for their own child', seen);
  check((await put(pa.page, '/api/admin/ptms', { ptms: [] })).status() === 403, 'parent cannot write meetings');
  await pa.page.goto(APP + '/parent/ptm', { waitUntil: 'networkidle' }); await sleep(1500);
  check(/PTM-303/.test(await pa.page.innerText('body')), 'parent page lists the teacher meeting');
  await pa.ctx.close();
}
async function login(browser, path, email, pw, landing) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } }); const page = await ctx.newPage();
  await page.goto(APP + path, { waitUntil: 'networkidle', timeout: 120000 });
  for (let i = 0; i < 8; i++) { await page.fill('input[type=email]', email); await sleep(250); if (await page.inputValue('input[type=email]') === email) break; }
  await page.fill('input[type=password]', pw); await page.keyboard.press('Enter');
  await page.waitForURL(landing, { timeout: 90000 });
  return { ctx, page };
}
async function api(page, url, data) {
  const r = await page.request.post(APP + url, { data }); const body = await r.json().catch(() => ({}));
  if (!r.ok()) throw new Error(url + ' ' + r.status() + ' ' + JSON.stringify(body));
  return body;
}
let bad = 0;
async function sweep(browser, key, email, pw) {
  const R = ROLES[key];
  const { ctx, page } = await login(browser, key === 'superadmin' ? '/login' : `/${SLUG}/login`, email, pw, R.landing);
  let errs = []; page.on('pageerror', (e) => errs.push(e.message));
  const routes = [...Object.values(R.pages).map((s) => R.base + s), ...Object.values(R.appOnly || {}), R.base + '/settings'];
  for (const route of [...new Set(routes)]) {
    errs = [];
    await page.goto(APP + route, { waitUntil: 'networkidle', timeout: 120000 }).catch((e) => errs.push(e.message.slice(0, 80)));
    await sleep(1500);
    const text = await page.evaluate(() => document.body.innerText + ' ' + [...document.querySelectorAll('input,textarea')].map((i) => i.value + ' ' + i.placeholder).join(' '));
    const hits = [...new Set([...(key === 'superadmin' ? [] : text.match(DEMO) || []), ...(text.match(BROKEN) || [])])];
    const crashed = /Application error|Unhandled Runtime Error/.test(text);
    if (hits.length || errs.length || crashed) { bad++; console.log('FAIL', key, route, JSON.stringify({ hits, errs: errs.slice(0, 2), crashed })); }
    else console.log('PASS', key, route);
  }
  await ctx.close();
}
(async () => {
  await cleanup();
  await makeSuperAdmin();
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
  try {
    const sa = await login(browser, '/login', SA, PASS, /super-admin/);
    await api(sa.page, '/api/super-admin/schools', { name: 'QA New School', slug: SLUG, city: 'Quetta', principalEmail: MAIL('principal'), principalName: 'Qa Principal', campusCount: Number(process.env.CAMPUSES || 2), plan: 'Enterprise', status: 'Active' });
    await sa.ctx.close();
    const school = (await rest('schools?select=id&slug=eq.' + SLUG))[0];
    const campus = (await rest(`campuses?select=id&school_id=eq.${school.id}&order=created_at`))[0];
    await setPassword(MAIL('principal'));
    const gp = await login(browser, `/${SLUG}/login`, MAIL('principal'), PASS, /executive/);
    for (const role of ['admin', 'accountant', 'teacher']) await api(gp.page, '/api/executive/staff', { full_name: 'Qa ' + role, email: MAIL(role), role, campus_id: campus.id, notify: false });
    await gp.page.goto(APP + '/executive', { waitUntil: 'networkidle' }); await sleep(1500);
    await gp.page.waitForFunction(() => /Staff Directory/.test(document.body.innerText), null, { timeout: 30000 }).catch(() => {});
    const nav = await gp.page.evaluate(() => [...document.querySelectorAll('aside a, aside button, nav a, nav button')].map((e) => e.innerText).join(' | '));
    if (/Staff Directory/.test(nav)) console.log('PASS principal sidebar has Staff Directory'); else { bad++; console.log('FAIL principal sidebar', nav.slice(0, 300)); }
    await gp.ctx.close();
    for (const role of ['admin', 'accountant', 'teacher']) await setPassword(MAIL(role));
    const ad = await login(browser, `/${SLUG}/login`, MAIL('admin'), PASS, /\/admin/);
    await api(ad.page, '/api/admin/students', { full_name: 'Qa Student', class_name: 'Class One-A', guardian_name: 'Qa Parent', guardian_email: MAIL('parent') });
    await ad.ctx.close();
    await setPassword(MAIL('parent'));
    await persistence(browser);
    for (const [key, who] of [['group', 'principal'], ['admin', 'admin'], ['accountant', 'accountant'], ['teacher', 'teacher'], ['parent', 'parent']]) {
      await sweep(browser, key, MAIL(who), PASS).catch((e) => { bad++; console.log('FAIL', key, e.message.slice(0, 200)); });
    }
    await sweep(browser, 'superadmin', SA, PASS).catch((e) => { bad++; console.log('FAIL superadmin', e.message.slice(0, 200)); });
  } finally { await browser.close(); await cleanup(); }
  console.log(bad ? `${bad} failing pages` : 'ALL CLEAN'); process.exit(bad ? 1 : 0);
})();
