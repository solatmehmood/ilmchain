// DB-created school login E2E (Supabase backend). Creates synthetic schools + users via service role, tests the public login flow, cleans up.
// Usage: node --env-file=.env.local scripts/qa-knowledge/supabase-login-check.cjs   (dev server with NEXT_PUBLIC_BACKEND=supabase on :3011)
process.env.ROLE = 'superadmin';
const { PW } = require('../design-qa/roles.cjs'); const { chromium } = require(PW);
const APP = process.env.APP_URL || 'http://127.0.0.1:3011';
const U = process.env.NEXT_PUBLIC_SUPABASE_URL, K = process.env.SUPABASE_SERVICE_ROLE_KEY;
const H = { apikey: K, Authorization: 'Bearer ' + K, 'Content-Type': 'application/json', Prefer: 'return=representation' };
const rest = (m, q, b) => fetch(U + '/rest/v1/' + q, { method: m, headers: H, body: b && JSON.stringify(b) }).then(r => r.json());
const res = []; const rec = (n, ok, d = '') => { res.push(ok); console.log((ok ? 'PASS ' : 'FAIL ') + n + (d ? ' :: ' + d : '')); };
const PW1 = 'QaLogin@2026';
const EM = { live: 'qa.live@qa-live.edu', trial: 'qa.trial@qa-trial.edu', del: 'qa.del@qa-del.edu' };
async function mkUser(email, schoolId, campusId) {
  const r = await (await fetch(U + '/auth/v1/admin/users', { method: 'POST', headers: H, body: JSON.stringify({ email, password: PW1, email_confirm: true }) })).json();
  await rest('POST', 'profiles', { id: r.id, email, role: 'admin', full_name: 'QA Admin', school_id: schoolId, campus_id: campusId, is_active: true, must_change_password: false });
}
async function cleanup() {
  for (const slug of ['qa-live', 'qa-trial', 'qa-del']) await fetch(U + '/rest/v1/schools?slug=eq.' + slug, { method: 'DELETE', headers: H });
  const users = await (await fetch(U + '/auth/v1/admin/users?per_page=200', { headers: H })).json();
  for (const u of users.users || []) if (Object.values(EM).includes(u.email)) await fetch(U + '/auth/v1/admin/users/' + u.id, { method: 'DELETE', headers: H });
}
async function mkSchool(slug, name, extra) {
  const [s] = await rest('POST', 'schools', { slug, name, principal_email: 'p@' + slug + '.edu', plan: 'Growth', monthly_fee_pkr: 1, ...extra });
  const [c] = await rest('POST', 'campuses', { school_id: s.id, slug: 'campus-1', name: 'Campus 1 — QA', city: 'X' });
  return { s, c };
}
async function login(page, path, email, pw) {
  await page.goto(APP + path, { waitUntil: 'networkidle', timeout: 90000 }).catch(() => {});
  await page.waitForSelector('input[type=email]', { timeout: 15000 }).catch(() => {});
  if (!(await page.locator('input[type=email]').count())) return false;
  for (let i = 0; i < 8; i++) { await page.fill('input[type=email]', email); await page.waitForTimeout(250); if (await page.inputValue('input[type=email]') === email) break; }
  await page.fill('input[type=password]', pw); await page.keyboard.press('Enter'); return true;
}
(async () => {
  await cleanup();
  const live = await mkSchool('qa-live', 'QA Live School', { status: 'Active' }); await mkUser(EM.live, live.s.id, live.c.id);
  const trial = await mkSchool('qa-trial', 'QA Trial School', { status: 'Trial', trial_ends_at: '2026-12-01' }); await mkUser(EM.trial, trial.s.id, trial.c.id);
  const del = await mkSchool('qa-del', 'QA Deleted School', { status: 'Active', deleted_at: new Date().toISOString() }); await mkUser(EM.del, del.s.id, del.c.id);
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
  const newPage = async () => { const c = await b.newContext(); return c.newPage(); };
  let p = await newPage();
  await login(p, '/qa-live/login', EM.live, PW1);
  let ok = true; try { await p.waitForURL(/\/admin/, { timeout: 40000 }); } catch { ok = false; }
  rec('DB-created school: admin login lands on /admin', ok, p.url());
  if (ok) { await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(2500); rec('reload keeps session + portal renders', /\/admin/.test(p.url()) && (await p.locator('#content').count()) > 0, p.url()); }
  p = await newPage(); await login(p, '/qa-live/campus-1/login', EM.live, PW1);
  ok = true; try { await p.waitForURL(/\/admin/, { timeout: 40000 }); } catch { ok = false; }
  rec('campus login URL works for DB campus', ok, p.url());
  p = await newPage(); await p.goto(APP + '/qa-live/campus-9/login', { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
  rec('unknown campus -> not found card', /not found|does not exist|no school|couldn/i.test(await p.evaluate(() => document.body.innerText)));
  p = await newPage(); await p.goto(APP + '/no-such-school/login', { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
  rec('unknown slug -> not found card', /not found|does not exist|no school|couldn/i.test(await p.evaluate(() => document.body.innerText)));
  p = await newPage(); await p.goto(APP + '/qa-del/login', { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
  rec('soft-deleted school -> not found', /not found|does not exist|no school|couldn/i.test(await p.evaluate(() => document.body.innerText)) && !(await p.locator('input[type=password]').count()));
  p = await newPage(); await login(p, '/qa-trial/login', EM.trial, PW1); await p.waitForTimeout(3500);
  rec('expired trial school: sign-in blocked with trial message', !/\/admin/.test(p.url()) && /15-Day Free Trial/.test(await p.evaluate(() => document.body.innerText)), p.url());
  const api = await (await fetch(APP + '/api/public/school?slug=qa-live')).json();
  rec('public API exposes no principal email / fees / limits', api.ok && api.school.principal_email === '' && api.school.monthly_fee_pkr === 0 && api.school.student_limit === null, JSON.stringify(api.school).slice(0, 80));
  const bad = await fetch(APP + '/api/public/school?slug=A_B'); rec('public API rejects bad slug (400)', bad.status === 400, String(bad.status));
  await cleanup(); await b.close();
  console.log(`\n${res.filter(Boolean).length}/${res.length} passed`);
})();
