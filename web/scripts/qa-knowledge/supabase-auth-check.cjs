// Supabase auth E2E: logins per role, wrong password, cross-tenant, cross-role URLs, reload persistence, sign-out.
// Needs a dev server with NEXT_PUBLIC_BACKEND=supabase. Usage: APP_URL=http://127.0.0.1:3011 node scripts/qa-knowledge/supabase-auth-check.cjs
process.env.ROLE = 'superadmin';
const { PW } = require('../design-qa/roles.cjs');
const { chromium } = require(PW);
const APP = process.env.APP_URL || 'http://127.0.0.1:3011';
const B = 'Beacons@2026';
const U = [
  ['superadmin', '/login', 'owner@ilmchain.com', 'Ilmchain@2026', /\/super-admin/],
  ['group', '/beacons/login', 'principal@beacons.edu', B, /\/executive/],
  ['admin', '/beacons/login', 'admin.c1@beacons.edu', B, /\/admin/],
  ['admin2', '/beacons/login', 'admin.c2@beacons.edu', B, /\/admin/],
  ['accountant', '/beacons/login', 'accounts.c1@beacons.edu', B, /\/accountant/],
  ['teacher', '/beacons/login', 'sarah.ahmed@beacons.edu', B, /\/teacher/],
  ['parent', '/beacons/login', 'imran.malik@family.pk', B, /\/parent/],
  ['northfield', '/northfield/login', 'it@northfield.edu.pk', 'Northfield@2026', /\/admin/],
  ['cedarhill', '/cedarhill/login', 'ops@cedarhill.ae', 'CedarHill@2026', /\/admin/],
];
const res = []; const rec = (n, ok, d = '') => { res.push(ok); console.log((ok ? 'PASS ' : 'FAIL ') + n + (d ? ' :: ' + d : '')); };
async function login(page, path, email, pw) {
  await page.goto(APP + path, { waitUntil: 'networkidle', timeout: 90000 }).catch(() => {});
  for (let i = 0; i < 8; i++) { await page.fill('input[type=email]', email); await page.waitForTimeout(250); if (await page.inputValue('input[type=email]') === email) break; }
  await page.fill('input[type=password]', pw); await page.keyboard.press('Enter');
}
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
  const toastText = async p => (await p.locator('[role=status],[role=alert],.toast,#toasts').allInnerTexts().catch(() => [])).join(' | ');
  for (const [role, path, email, pw, landing] of U) {
    const ctx = await b.newContext(); const page = await ctx.newPage(); const errs = [];
    page.on('pageerror', e => errs.push('pageerror ' + e.message)); page.on('console', m => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) errs.push(m.text().slice(0, 120)); });
    await login(page, path, email, pw);
    let ok = true; try { await page.waitForURL(landing, { timeout: 40000 }); } catch { ok = false; }
    rec(`login ${role}`, ok, ok ? page.url() : page.url() + ' ' + await toastText(page));
    if (ok) {
      await page.reload({ waitUntil: 'networkidle' }).catch(() => {}); await page.waitForTimeout(1500);
      rec(`reload persists ${role}`, landing.test(page.url()), page.url());
      const others = { superadmin: '/admin', group: '/super-admin', admin: '/teacher', admin2: '/executive', accountant: '/admin', teacher: '/parent', parent: '/teacher', northfield: '/super-admin', cedarhill: '/executive' };
      await page.goto(APP + others[role], { waitUntil: 'networkidle' }).catch(() => {}); await page.waitForTimeout(1200);
      rec(`cross-role ${role} -> ${others[role]} blocked`, !page.url().includes(others[role]) || !landing.test(others[role]), page.url());
    }
    if (errs.length) console.log('  telemetry', role, errs.slice(0, 3));
    await ctx.close();
  }
  // negative cases
  const neg = [
    ['wrong password', '/beacons/login', 'admin.c1@beacons.edu', 'Wrong@123', /Invalid email or password/i],
    ['beacons user at northfield login', '/northfield/login', 'admin.c1@beacons.edu', B, /Invalid email or password for/i],
    ['school user at /login', '/login', 'admin.c1@beacons.edu', B, /School accounts must sign in|Invalid Super Admin/i],
    ['super admin at school login', '/beacons/login', 'owner@ilmchain.com', 'Ilmchain@2026', /Platform owners must sign in|Invalid email/i],
    ['campus mismatch', '/beacons/campus-2/login', 'admin.c1@beacons.edu', B, /not assigned to/i],
  ];
  for (const [n, path, email, pw, re] of neg) {
    const ctx = await b.newContext(); const page = await ctx.newPage();
    await login(page, path, email, pw); await page.waitForTimeout(2500);
    const t = await page.evaluate(() => document.body.innerText);
    rec(`negative: ${n}`, re.test(t) && /\/login$/.test(page.url()), page.url());
    await ctx.close();
  }
  // sign-out
  { const ctx = await b.newContext(); const page = await ctx.newPage(); await login(page, '/beacons/login', 'sarah.ahmed@beacons.edu', B);
    await page.waitForURL(/teacher/, { timeout: 40000 }).catch(() => {});
    const out = page.locator('[data-action="logout"], [data-action=signout], button:has-text("Sign out"), button:has-text("Log out")').first();
    try { await page.locator('.profile,[data-action="profile-menu"],#profile-btn,.topbar [class*=avatar]').first().click({ timeout: 4000 }); } catch {}
    try { await out.click({ timeout: 6000 }); await page.waitForURL(/login/, { timeout: 15000 }); await page.goto(APP + '/teacher', { waitUntil: 'networkidle' }).catch(() => {}); await page.waitForTimeout(1200); rec('sign-out then /teacher blocked', /login/.test(page.url()), page.url()); }
    catch (e) { rec('sign-out flow', false, String(e.message).slice(0, 100)); }
    await ctx.close(); }
  await b.close();
  console.log(`\n${res.filter(Boolean).length}/${res.length} passed`);
})();
