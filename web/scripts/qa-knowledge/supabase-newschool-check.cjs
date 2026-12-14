// Real-tenant check: a brand-new school (random UUIDs, no seed data) must show no demo text and no page errors in any role.
// Creates a synthetic school + users on the DEV project and deletes them afterwards.
// Usage (dev server with NEXT_PUBLIC_BACKEND=supabase on :3011): node --env-file=.env.local scripts/qa-knowledge/supabase-newschool-check.cjs
process.env.ROLE = 'superadmin';
const { PW, ROLES } = require('../design-qa/roles.cjs'); const { chromium } = require(PW);
const APP = process.env.APP_URL || 'http://127.0.0.1:3011';
const U = process.env.NEXT_PUBLIC_SUPABASE_URL, K = process.env.SUPABASE_SERVICE_ROLE_KEY;
const H = { apikey: K, Authorization: 'Bearer ' + K, 'content-type': 'application/json' };
const rest = async (q) => (await fetch(U + '/rest/v1/' + q, { headers: H })).json();
const SLUG = 'qa-newschool', PASS = 'Qa!NewSchool2026';
const DEMO = /Beaconwood|beacons\.edu|Nadia Karim|Bilal Ahmed|DHA\b|Clifton|PECHS|Sarah Ahmed|Sana Tariq|Kamran Ali|Imran Malik|K-Electric|Northfield|CedarHill|Cedar Hill/g;
const MAIL = (r) => `qa.${r}@newschool-smoke.edu`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function users() { return (await (await fetch(U + '/auth/v1/admin/users?per_page=200', { headers: H })).json()).users || []; }
async function cleanup() {
  for (const s of await rest('schools?select=id&slug=eq.' + SLUG)) await fetch(U + '/rest/v1/schools?id=eq.' + s.id, { method: 'DELETE', headers: H });
  for (const u of await users()) if (u.email.endsWith('@newschool-smoke.edu')) await fetch(U + '/auth/v1/admin/users/' + u.id, { method: 'DELETE', headers: H });
}
async function setPassword(email) {
  const u = (await users()).find((x) => x.email === email);
  if (!u) throw new Error('no auth user ' + email);
  await fetch(U + '/auth/v1/admin/users/' + u.id, { method: 'PUT', headers: H, body: JSON.stringify({ password: PASS }) });
  await fetch(U + '/rest/v1/profiles?id=eq.' + u.id, { method: 'PATCH', headers: H, body: JSON.stringify({ must_change_password: false }) });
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
    const hits = key === 'superadmin' ? [] : [...new Set(text.match(DEMO) || [])];
    const crashed = /Application error|Unhandled Runtime Error/.test(text);
    if (hits.length || errs.length || crashed) { bad++; console.log('FAIL', key, route, JSON.stringify({ hits, errs: errs.slice(0, 2), crashed })); }
    else console.log('PASS', key, route);
  }
  await ctx.close();
}
(async () => {
  await cleanup();
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
  try {
    const sa = await login(browser, '/login', 'owner@ilmchain.com', 'Ilmchain@2026', /super-admin/);
    await api(sa.page, '/api/super-admin/schools', { name: 'QA New School', slug: SLUG, city: 'Quetta', principalEmail: MAIL('principal'), principalName: 'Qa Principal', campusCount: 2, plan: 'Enterprise', status: 'Active' });
    await sa.ctx.close();
    const school = (await rest('schools?select=id&slug=eq.' + SLUG))[0];
    const campus = (await rest(`campuses?select=id&school_id=eq.${school.id}&slug=eq.campus-1`))[0];
    await setPassword(MAIL('principal'));
    const gp = await login(browser, `/${SLUG}/login`, MAIL('principal'), PASS, /executive/);
    for (const role of ['admin', 'accountant', 'teacher']) await api(gp.page, '/api/executive/staff', { full_name: 'Qa ' + role, email: MAIL(role), role, campus_id: campus.id, notify: false });
    await gp.ctx.close();
    for (const role of ['admin', 'accountant', 'teacher']) await setPassword(MAIL(role));
    const ad = await login(browser, `/${SLUG}/login`, MAIL('admin'), PASS, /\/admin/);
    await api(ad.page, '/api/admin/students', { full_name: 'Qa Student', class_name: 'Class One-A', guardian_name: 'Qa Parent', guardian_email: MAIL('parent') });
    await ad.ctx.close();
    await setPassword(MAIL('parent'));
    for (const [key, who] of [['group', 'principal'], ['admin', 'admin'], ['accountant', 'accountant'], ['teacher', 'teacher'], ['parent', 'parent']]) {
      await sweep(browser, key, MAIL(who), PASS).catch((e) => { bad++; console.log('FAIL', key, e.message.slice(0, 200)); });
    }
    await sweep(browser, 'superadmin', 'owner@ilmchain.com', 'Ilmchain@2026').catch((e) => { bad++; console.log('FAIL superadmin', e.message.slice(0, 200)); });
  } finally { await browser.close(); await cleanup(); }
  console.log(bad ? `${bad} failing pages` : 'ALL CLEAN'); process.exit(bad ? 1 : 0);
})();
