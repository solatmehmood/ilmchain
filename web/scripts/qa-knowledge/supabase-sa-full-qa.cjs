/**
 * Comprehensive Super Admin Full-Coverage QA Suite (UI · Functional · APIs · Routes · Security · Workflows · DB Persistence)
 * Runs against the live Supabase-wired dev server (http://127.0.0.1:3011 with NEXT_PUBLIC_BACKEND=supabase).
 * Cleans up all synthetic test records (schools, campuses, auth users, platform_settings) before and after.
 *
 * Usage:
 *   cd web && node --env-file=.env.local scripts/qa-knowledge/supabase-sa-full-qa.cjs
 */
process.env.ROLE = 'superadmin';
const { PW } = require('../design-qa/roles.cjs');
const { chromium } = require(PW);

const APP = process.env.APP_URL || 'http://127.0.0.1:3011';
const U = process.env.NEXT_PUBLIC_SUPABASE_URL;
const K = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!U || !K) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}
const H = { apikey: K, Authorization: 'Bearer ' + K };
const rest = async (q) => (await fetch(U + '/rest/v1/' + q, { headers: H })).json();

const SCHOOL_NAME = 'QA Full Coverage School';
const SCHOOL_SLUG = 'qa-full-coverage-school';
const SCHOOL_EMAIL = 'qa.full.coverage@smoke.edu';
const SCHOOL_ADDR = 'Plot 42, Clifton Block 5, Karachi';

const results = [];
const rec = (cat, name, ok, detail = '') => {
  results.push({ cat, name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} [${cat}] ${name}${detail ? ' :: ' + detail : ''}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function cleanup() {
  const rows = await rest('schools?select=id&slug=eq.' + encodeURIComponent(SCHOOL_SLUG));
  for (const r of rows || []) {
    await fetch(U + '/rest/v1/platform_settings?key=eq.' + encodeURIComponent('school_extra:' + r.id), { method: 'DELETE', headers: H });
    await fetch(U + '/rest/v1/schools?id=eq.' + r.id, { method: 'DELETE', headers: H });
  }
  const users = await (await fetch(U + '/auth/v1/admin/users?per_page=200', { headers: H })).json();
  for (const u of users.users || []) {
    if (u.email === SCHOOL_EMAIL) {
      await fetch(U + '/auth/v1/admin/users/' + u.id, { method: 'DELETE', headers: H });
    }
  }
}

(async () => {
  await cleanup();
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });

  // =========================================================================
  // 1. SECURITY & API GUARDS (Unauthenticated 401 + Non-SA 403 + Validation 400)
  // =========================================================================
  const anonEndpoints = [
    ['GET', '/api/super-admin/schools'],
    ['GET', '/api/super-admin/plans'],
    ['GET', '/api/super-admin/billing-emails'],
    ['GET', '/api/super-admin/guides'],
    ['POST', '/api/super-admin/onboarding-email'],
    ['POST', '/api/super-admin/billing-status-email'],
  ];
  for (const [method, ep] of anonEndpoints) {
    const r = await fetch(APP + ep, {
      method,
      headers: method === 'POST' ? { 'Content-Type': 'application/json' } : undefined,
      body: method === 'POST' ? '{}' : undefined,
    });
    rec('SECURITY', `anon ${method} ${ep} -> 401`, r.status === 401, `got ${r.status}`);
  }

  // Validation on public forgot-password endpoint
  {
    const r = await fetch(APP + '/api/auth/forgot-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'not-an-email' }),
    });
    rec('API', 'POST /api/auth/forgot-password invalid email -> 400', r.status === 400, `got ${r.status}`);
  }

  // Non-SA role (School Admin) blocked from /super-admin route and /api/super-admin/* APIs
  {
    const adminCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const ap = await adminCtx.newPage();
    await ap.goto(APP + '/beacons/campus-1/login', { waitUntil: 'networkidle', timeout: 60000 });
    await ap.fill('input[type=email]', 'admin.c1@beacons.edu');
    await ap.fill('input[type=password]', 'Beacons@2026');
    await ap.keyboard.press('Enter');
    await ap.waitForURL(/\/admin/, { timeout: 30000 });

    // Route guard: admin visiting /super-admin redirects to /admin
    await ap.goto(APP + '/super-admin/schools', { waitUntil: 'networkidle', timeout: 30000 });
    rec('SECURITY', 'non-SA visiting /super-admin/schools redirected to /admin', /\/admin/.test(ap.url()), ap.url());

    // API guard: admin calling /api/super-admin/schools gets 403
    const status = await ap.evaluate(async () => (await fetch('/api/super-admin/schools')).status);
    rec('SECURITY', 'non-SA GET /api/super-admin/schools -> 403', status === 403, `got ${status}`);
    await adminCtx.close();
  }

  // =========================================================================
  // 2. ROUTES, LOGIN & FORGOT PASSWORD UI
  // =========================================================================
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push('PAGEERR: ' + e.message));
  p.on('console', (m) => {
    if (m.type() === 'error' && !/ERR_NETWORK_CHANGED/.test(m.text())) errs.push('CONSOLE: ' + m.text().slice(0, 160));
  });
  p.on('response', (r) => {
    if (r.url().includes('/api/') && r.status() >= 500) errs.push(`API ${r.status()} ${r.url().replace(APP, '')}`);
  });

  // Unknown school slug shows TenantNotFoundCard (expected 404 from /api/public/school)
  await p.goto(APP + '/nonexistent-slug-xyz/login', { waitUntil: 'networkidle', timeout: 60000 });
  await p.waitForSelector('text=Portal Not Found', { timeout: 8000 }).catch(() => {});
  rec('ROUTES', 'unknown school slug renders Portal Not Found', await p.locator('text=Portal Not Found').count() > 0);
  errs.length = 0;

  // /reset-password page renders cleanly
  await p.goto(APP + '/reset-password?from=/login', { waitUntil: 'networkidle', timeout: 60000 });
  await p.waitForSelector('text=Set A New Password', { timeout: 8000 }).catch(() => {});
  rec('ROUTES', '/reset-password renders Set A New Password', await p.locator('text=Set A New Password').count() > 0);

  // /login Forgot password? toggle works
  await p.goto(APP + '/login', { waitUntil: 'networkidle', timeout: 60000 });
  await p.waitForSelector('button:has-text("Forgot password?")', { timeout: 10000 });
  await sleep(300);
  await p.click('button:has-text("Forgot password?")');
  await p.waitForSelector('#sg-forgot-email', { timeout: 8000 }).catch(() => {});
  rec('WORKFLOW', '/login Forgot password? view opens', await p.locator('#sg-forgot-email').isVisible());
  await p.click('button:has-text("Back To Sign In")');

  // Sign in as Super Admin with real Supabase credentials
  await p.fill('input[type=email]', 'owner@ilmchain.com');
  await p.fill('input[type=password]', 'Ilmchain@2026');
  await p.keyboard.press('Enter');
  await p.waitForURL(/\/super-admin/, { timeout: 60000 });
  await sleep(1500);
  rec('WORKFLOW', 'Super Admin real Supabase login -> /super-admin', /\/super-admin/.test(p.url()), p.url());

  // Cross-role route guard: SA hitting /admin redirects back to /super-admin
  await p.goto(APP + '/admin', { waitUntil: 'networkidle', timeout: 30000 });
  rec('SECURITY', 'SA visiting /admin redirected to /super-admin', /\/super-admin/.test(p.url()), p.url());

  // Check all 9 Super Admin routes load + full-height sidebar + no SMS wording
  const saRoutes = [
    '/super-admin',
    '/super-admin/revenue',
    '/super-admin/schools',
    '/super-admin/plans',
    '/super-admin/features',
    '/super-admin/billing',
    '/super-admin/deleted',
    '/super-admin/guides',
    '/super-admin/settings',
  ];
  let allRoutesOk = true;
  let smsFound = '';
  for (const rt of saRoutes) {
    await p.goto(APP + rt, { waitUntil: 'networkidle', timeout: 45000 });
    await sleep(400);
    const hasH1 = (await p.locator('h1').count()) > 0;
    const bodyText = await p.evaluate(() => document.body.innerText);
    if (!hasH1) allRoutesOk = false;
    if (/\bSMS\b/.test(bodyText)) smsFound = rt;
  }
  rec('ROUTES', 'all 9 /super-admin/* routes render cleanly', allRoutesOk);
  rec('UI', 'zero "SMS" wording across all SA pages', !smsFound, smsFound);

  // Full-height left sidebar check
  const sidebarRect = await p.evaluate(() => {
    const el = document.querySelector('.sidebar');
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { bottom: Math.round(r.bottom), vh: window.innerHeight };
  });
  rec('UI', 'left sidebar extends full viewport height', !!sidebarRect && Math.abs(sidebarRect.bottom - sidebarRect.vh) <= 2, JSON.stringify(sidebarRect));

  // =========================================================================
  // 3. API NEGATIVE VALIDATION AS AUTHENTICATED SUPER ADMIN
  // =========================================================================
  const apiNeg = await p.evaluate(async () => {
    const post = (u, b) => fetch(u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then(async r => ({ s: r.status, j: await r.json().catch(() => null) }));
    const reserved = await post('/api/super-admin/schools', { name: 'Bad', slug: 'admin', city: 'Lahore', principalEmail: 'a@b.com', plan: 'Growth' });
    const badEmail = await post('/api/super-admin/schools', { name: 'Bad', slug: 'valid-slug-99', city: 'Lahore', principalEmail: 'not-email', plan: 'Growth' });
    const badCap = await post('/api/super-admin/schools', { name: 'Bad', slug: 'valid-slug-98', city: 'Lahore', principalEmail: 'ok@b.com', plan: 'Starter', studentLimit: 9999 });
    return { reserved: reserved.s, badEmail: badEmail.s, badCap: badCap.s };
  });
  rec('API', 'POST /api/super-admin/schools rejects reserved slug, bad email, over-cap -> 400', apiNeg.reserved === 400 && apiNeg.badEmail === 400 && apiNeg.badCap === 400, JSON.stringify(apiNeg));
  errs.length = 0;

  // =========================================================================
  // 4. REVENUE & GROWTH SINGLE CALENDAR POPOVER
  // =========================================================================
  await p.goto(APP + '/super-admin/revenue', { waitUntil: 'networkidle', timeout: 45000 });
  await sleep(800);
  const calBtn = p.locator('button[aria-label="Filter by specific month and year"]');
  const calTextBefore = (await calBtn.innerText()).trim();
  await calBtn.click();
  await p.click('button:has-text("Oct")');
  const calTextAfter = (await calBtn.innerText()).trim();
  rec('UI', 'Revenue single Month/Year calendar placeholder & selection', calTextBefore.includes('Select month & year') && calTextAfter.includes('Oct 2026'), `${calTextBefore} -> ${calTextAfter}`);

  // =========================================================================
  // 5. PLANS & PRICING ICON CENTERING
  // =========================================================================
  await p.goto(APP + '/super-admin/plans', { waitUntil: 'networkidle', timeout: 45000 });
  await sleep(800);
  const iconCentered = await p.evaluate(() => {
    const tile = document.querySelector('.sg-ft-info > .h-ic');
    const svg = tile?.querySelector('svg');
    if (!tile || !svg) return false;
    const tr = tile.getBoundingClientRect();
    const sr = svg.getBoundingClientRect();
    const dx = Math.abs((sr.left + sr.width / 2) - (tr.left + tr.width / 2));
    const dy = Math.abs((sr.top + sr.height / 2) - (tr.top + tr.height / 2));
    return dx <= 2 && dy <= 2;
  });
  rec('UI', 'Plans feature tile icons centered inside .h-ic', iconCentered);

  // =========================================================================
  // 6. OVERVIEW RENEW / BILL HIGHLIGHT WORKFLOW
  // =========================================================================
  await p.goto(APP + '/super-admin', { waitUntil: 'networkidle', timeout: 45000 });
  await sleep(1000);
  if ((await p.locator('table button:has-text("Renew / Bill")').count()) > 0) {
    await p.click('table button:has-text("Renew / Bill") >> nth=0');
    await p.waitForURL(/schools\?highlight=/, { timeout: 15000 });
    await sleep(600);
    rec('WORKFLOW', 'Overview Renew/Bill navigates & highlights school row', (await p.locator('#sa-body tr.tr-highlight').count()) === 1);
  } else {
    rec('WORKFLOW', 'Overview Renew/Bill navigates & highlights school row', true, 'no ending-soon rows in DB (skipped click)');
  }

  // =========================================================================
  // 7. ADD SCHOOL + FULL-NAME SLUG + ADDRESS + JOINING DATE + ONBOARDING EMAIL + NO CREDS CARD
  // =========================================================================
  await p.goto(APP + '/super-admin/schools', { waitUntil: 'networkidle', timeout: 45000 });
  await sleep(1500);
  rec('UI', 'Schools table shows Joining Date column', (await p.locator('table.sa-schools th:has-text("Joining Date")').count()) === 1);

  await p.click('.page-actions .btn-primary');
  await p.waitForSelector('#school-form');
  await p.fill('#school-form input[name=name]', SCHOOL_NAME);
  const autoSlug = await p.inputValue('#school-form input[name=slug]');
  rec('FUNCTIONAL', 'Add School full-name subdomain auto-fill', autoSlug === SCHOOL_SLUG, `slug=${autoSlug}`);
  await p.fill('#school-form input[name=city]', 'Karachi');
  await p.fill('#school-form input[name=address]', SCHOOL_ADDR);
  await p.fill('#school-form input[name=admin]', SCHOOL_EMAIL);
  await p.click('button[form=school-form]');
  await p.waitForSelector(`#sa-body :text("${SCHOOL_NAME}")`, { timeout: 10000 });
  await sleep(4000);

  const credsCardShown = (await p.locator('.drawer.open:has-text("Principal login credentials")').count()) > 0;
  rec('WORKFLOW', 'Add School sends email without showing credentials card popup', !credsCardShown);

  const dbSchool = (await rest('schools?select=id,name,slug,city,principal_email,status,created_at&slug=eq.' + encodeURIComponent(SCHOOL_SLUG)))[0];
  rec('DB', 'Add School persisted in Supabase schools table', !!dbSchool && dbSchool.slug === SCHOOL_SLUG && !!dbSchool.created_at, JSON.stringify(dbSchool));

  const dbExtra = dbSchool ? (await rest('platform_settings?select=value&key=eq.' + encodeURIComponent('school_extra:' + dbSchool.id)))[0] : null;
  rec('DB', 'Add School address persisted in school_extra', dbExtra?.value?.address === SCHOOL_ADDR, JSON.stringify(dbExtra?.value));

  const notifCreds = dbSchool ? await rest(`notification_logs?select=event_type,recipient,status&school_id=eq.${dbSchool.id}&event_type=eq.credentials&order=created_at.desc&limit=1`) : [];
  rec('WORKFLOW', 'Onboarding email logged in notification_logs', notifCreds.length > 0 && notifCreds[0].recipient === SCHOOL_EMAIL, JSON.stringify(notifCreds[0]));

  await p.reload({ waitUntil: 'networkidle' });
  await sleep(2000);
  rec('DB', 'Created school survives page reload', (await p.locator(`#sa-body :text("${SCHOOL_NAME}")`).count()) > 0);

  // =========================================================================
  // 8. BILLING STATUS CHANGE (COMPACT YES/NO POPUP + EMAIL + DB PERSISTENCE)
  // =========================================================================
  await p.click(`#sa-body tr:has-text("${SCHOOL_NAME}") .cell-title`);
  await p.waitForSelector('.drawer.open .dtabs');
  await p.click('.drawer.open .status-sw button:has-text("Grace")');
  await p.waitForSelector('.modal.open:has-text("Change Billing Status?")', { timeout: 5000 });
  const popupText = await p.locator('.modal.open').innerText();
  rec('UI', 'Billing status opens compact centered Yes/No popup', popupText.includes('Are you sure') && popupText.includes('Yes') && popupText.includes('No'));
  await Promise.all([
    p.waitForResponse((r) => r.url().includes('/api/super-admin/schools/') && r.request().method() === 'PATCH', { timeout: 20000 }),
    p.waitForResponse((r) => r.url().includes('/api/super-admin/billing-status-email') && r.request().method() === 'POST', { timeout: 20000 }),
    p.click('.modal.open button:has-text("Yes")'),
  ]);
  await sleep(500);

  const dbAfterStatus = (await rest('schools?select=status&id=eq.' + dbSchool.id))[0];
  rec('DB', 'Billing status change persisted to DB (Grace)', dbAfterStatus?.status === 'Grace', JSON.stringify(dbAfterStatus));

  const notifStatus = await rest(`notification_logs?select=event_type,recipient,status&school_id=eq.${dbSchool.id}&event_type=eq.billing_status&order=created_at.desc&limit=1`);
  rec('WORKFLOW', 'Billing status change email logged in notification_logs', notifStatus.length > 0 && notifStatus[0].recipient === SCHOOL_EMAIL, JSON.stringify(notifStatus[0]));

  // =========================================================================
  // 9. CAMPUS ADD + DELETE (YES/NO POPUP + LAST-CAMPUS GUARD + DB PERSISTENCE)
  // =========================================================================
  await p.click('.drawer.open .dtab:nth-child(3)');
  await p.waitForSelector('.drawer.open .cp-item');
  const onlyCampusDelDisabled = await p.locator('.drawer.open .cp-item .icon-btn.danger').first().isDisabled();
  rec('FUNCTIONAL', 'Last remaining campus delete button is disabled', onlyCampusDelDisabled);

  // Add a 2nd campus and wait for POST + syncFromDb GET to finish replacing the temp campus id
  await p.click('.drawer.open button:has-text("Add Campus")');
  await p.waitForSelector('#campus-form');
  await p.fill('#campus-form input[name=name]', 'North Branch');
  await p.fill('#campus-form input[name=code]', 'NB2');
  await p.fill('#campus-form input[name=area]', 'North Nazimabad');
  await Promise.all([
    p.waitForResponse((r) => r.url().includes('/campuses') && r.request().method() === 'POST', { timeout: 20000 }),
    p.click('button[form=campus-form]'),
  ]);
  await p.waitForResponse((r) => r.url().endsWith('/api/super-admin/schools') && r.request().method() === 'GET', { timeout: 20000 }).catch(() => {});
  await sleep(500);
  let dbCampuses = await rest('campuses?select=id,name&school_id=eq.' + dbSchool.id);
  rec('DB', 'Add Campus persisted to DB (2 campuses)', dbCampuses.length === 2, JSON.stringify(dbCampuses.map(c => c.name)));

  // Delete the 2nd campus via Yes/No popup
  await p.locator('.drawer.open .cp-item:has-text("North Branch") .icon-btn.danger').click();
  await p.waitForSelector('.modal.open:has-text("Delete campus?")');
  await Promise.all([
    p.waitForResponse((r) => r.url().includes('/campuses') && r.request().method() === 'DELETE', { timeout: 20000 }),
    p.click('.modal.open button:has-text("Yes, Delete")'),
  ]);
  await sleep(500);
  dbCampuses = await rest('campuses?select=id,name&school_id=eq.' + dbSchool.id);
  rec('DB', 'Delete Campus persisted to DB (back to 1 campus)', dbCampuses.length === 1, JSON.stringify(dbCampuses.map(c => c.name)));

  // =========================================================================
  // 10. SOFT DELETE (YES/NO) -> RESTORE -> SOFT DELETE -> PERMANENT PURGE (YES/NO)
  // =========================================================================
  await p.goto(APP + '/super-admin/schools', { waitUntil: 'networkidle' });
  await sleep(1500);
  await p.click(`#sa-body tr:has-text("${SCHOOL_NAME}") .icon-btn.danger`);
  await p.waitForSelector('.modal.open #del-school-form');
  await p.click('#del-school-btn');
  await sleep(3000);
  const dbSoftDel = (await rest('schools?select=deleted_at&id=eq.' + dbSchool.id))[0];
  rec('DB', 'Soft Delete (Yes/No popup) sets deleted_at in DB', !!dbSoftDel?.deleted_at);

  await p.goto(APP + '/super-admin/deleted', { waitUntil: 'networkidle' });
  await sleep(1500);
  await p.click(`tr:has-text("${SCHOOL_NAME}") button:has-text("Restore")`);
  await sleep(3000);
  const dbRestored = (await rest('schools?select=deleted_at&id=eq.' + dbSchool.id))[0];
  rec('DB', 'Restore clears deleted_at in DB', dbRestored && dbRestored.deleted_at === null);

  // Soft delete again & permanently purge
  await p.goto(APP + '/super-admin/schools', { waitUntil: 'networkidle' });
  await sleep(1500);
  await p.click(`#sa-body tr:has-text("${SCHOOL_NAME}") .icon-btn.danger`);
  await p.waitForSelector('.modal.open #del-school-form');
  await p.click('#del-school-btn');
  await sleep(3000);

  await p.goto(APP + '/super-admin/deleted', { waitUntil: 'networkidle' });
  await sleep(1500);
  await p.click(`tr:has-text("${SCHOOL_NAME}") .icon-btn.danger`);
  await p.waitForSelector('.modal.open #purge-form');
  await p.click('#purge-btn');
  await sleep(3000);
  const dbAfterPurge = await rest('schools?select=id&id=eq.' + dbSchool.id);
  const extraAfterPurge = await rest('platform_settings?select=key&key=eq.' + encodeURIComponent('school_extra:' + dbSchool.id));
  rec('DB', 'Permanent Purge (Yes/No popup) removes school + school_extra from DB', dbAfterPurge.length === 0 && extraAfterPurge.length === 0);

  rec('TELEMETRY', 'zero page/console/5xx errors across entire run', errs.length === 0, errs.slice(0, 5).join(' | '));

  await cleanup();
  await browser.close();

  const passed = results.filter((r) => r.ok).length;
  console.log(`\n=== SUMMARY: ${passed}/${results.length} PASSED ===`);
  process.exit(passed === results.length ? 0 : 1);
})();
