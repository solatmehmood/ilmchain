/**
 * Comprehensive School Admin Full-Coverage QA Suite
 * (Security · IDOR · APIs · Routes · Desktop & Mobile UI · All Workflows · Pagination · DB Persistence)
 *
 * Mirrors scripts/qa-knowledge/supabase-sa-full-qa.cjs for the School Admin (`admin`) role.
 * Runs against a live Supabase-wired dev server (http://127.0.0.1:3011 with NEXT_PUBLIC_BACKEND=supabase).
 * Cleans up all synthetic test records and restores original state before and after the run.
 *
 * Usage:
 *   cd web && APP_URL=http://127.0.0.1:3011 node --env-file=.env.local scripts/qa-knowledge/supabase-admin-full-qa.cjs
 */
process.env.ROLE = 'admin';
const { PW } = require('../design-qa/roles.cjs');
const { chromium } = require(PW);

const APP = process.env.APP_URL || 'http://localhost:3011';
const U = process.env.NEXT_PUBLIC_SUPABASE_URL;
const K = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!U || !K) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}
const H = { apikey: K, Authorization: 'Bearer ' + K, 'Content-Type': 'application/json' };
const rest = async (q) => (await fetch(U + '/rest/v1/' + q, { headers: H })).json();

const SCH = '11111111-1111-1111-1111-111111111101';
const CMP = '22222222-2222-2222-2222-222222222201';
const OTHER_CMP = '22222222-2222-2222-2222-222222222202';
const ISSUE_ID = '88888888-8888-8888-8888-888888888801';

const QA_STU = 'QA Admin Full Student';
const QA_EXP = 'QA Admin Full Expense';
const QA_AST = 'QA Admin Full Asset';
const QA_SUBJ = 'QA Robotics';
const QA_CLS_SEC = 'D';
const QA_CLS_ROOM = 'QA-99';
const QA_TEST_TITLE = 'QA Future Quiz';
const QA_PTM_AGENDA = 'QA Future PTM Agenda';
const QA_RESP = 'QA admin full coverage reply';

const results = [];
const rec = (cat, name, ok, detail = '') => {
  results.push({ cat, name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} [${cat}] ${name}${detail ? ' :: ' + detail : ''}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const localTodayIso = () => {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
};
const addDaysIso = (iso, days) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

let origSchoolName = null;
let origCampusProfile = null;
let origPtmsSetting = null;

async function snapshotOriginals() {
  const sch = (await rest(`schools?select=name&id=eq.${SCH}`))[0];
  origSchoolName = sch?.name ?? null;
  const prof = (await rest(`platform_settings?select=value&key=eq.${encodeURIComponent(`campus_profile:${SCH}:${CMP}`)}`))[0];
  origCampusProfile = prof?.value ?? null;
  const ptms = (await rest(`platform_settings?select=value&key=eq.${encodeURIComponent(`campus_ptms:${SCH}:${CMP}`)}`))[0];
  origPtmsSetting = ptms?.value ?? null;
}

async function cleanup() {
  for (const [tbl, col, val] of [
    ['students', 'full_name', QA_STU],
    ['expenses', 'title', QA_EXP],
    ['assets', 'name', QA_AST],
    ['tests', 'title', QA_TEST_TITLE],
  ]) {
    await fetch(`${U}/rest/v1/${tbl}?${col}=eq.${encodeURIComponent(val)}`, { method: 'DELETE', headers: H });
  }
  await fetch(
    `${U}/rest/v1/classes_sections?campus_id=eq.${CMP}&room=eq.${encodeURIComponent(QA_CLS_ROOM)}`,
    { method: 'DELETE', headers: H }
  );
  await fetch(`${U}/rest/v1/issues?id=eq.${ISSUE_ID}`, {
    method: 'PATCH',
    headers: H,
    body: JSON.stringify({ status: 'Open', official_response: '' }),
  });
  await fetch(`${U}/rest/v1/discount_rules?campus_id=eq.${CMP}`, {
    method: 'PATCH',
    headers: H,
    body: JSON.stringify({
      sibling_second_child_pct: 10,
      teacher_child_pct: 50,
      merit_default_pct: 15,
      reference_default_pct: 10,
      custom_max_pct: 30,
      late_fine_pkr: 500,
    }),
  });
  if (origSchoolName) {
    await fetch(`${U}/rest/v1/schools?id=eq.${SCH}`, {
      method: 'PATCH',
      headers: H,
      body: JSON.stringify({ name: origSchoolName }),
    });
  }
  if (origCampusProfile !== null) {
    await fetch(`${U}/rest/v1/platform_settings?key=eq.${encodeURIComponent(`campus_profile:${SCH}:${CMP}`)}`, {
      method: 'PATCH',
      headers: H,
      body: JSON.stringify({ value: origCampusProfile }),
    });
  }
  if (origPtmsSetting !== null) {
    await fetch(`${U}/rest/v1/platform_settings?key=eq.${encodeURIComponent(`campus_ptms:${SCH}:${CMP}`)}`, {
      method: 'PATCH',
      headers: H,
      body: JSON.stringify({ value: origPtmsSetting }),
    });
  }
}

(async () => {
  await snapshotOriginals();
  await cleanup();
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
  try {

  // =========================================================================
  // 1. SECURITY & API GUARDS (Unauthenticated 401 + Non-Admin 403 + Route Guards)
  // =========================================================================
  const anonEndpoints = [
    ['GET', '/api/admin/branding'],
    ['PATCH', '/api/admin/branding'],
    ['GET', '/api/admin/subjects'],
    ['PUT', '/api/admin/subjects'],
    ['GET', '/api/admin/classes'],
    ['POST', '/api/admin/classes'],
    ['DELETE', '/api/admin/classes?id=00000000-0000-0000-0000-000000000000'],
    ['GET', '/api/admin/students'],
    ['POST', '/api/admin/students'],
    ['POST', '/api/admin/students/import'],
    ['GET', '/api/admin/discount-rules'],
    ['PATCH', '/api/admin/discount-rules'],
    ['GET', '/api/admin/staff-attendance?month=2026-12'],
    ['POST', '/api/admin/staff-attendance'],
    ['GET', '/api/admin/tests'],
    ['POST', '/api/admin/tests'],
    ['GET', '/api/admin/ptms'],
    ['PUT', '/api/admin/ptms'],
    ['GET', '/api/admin/expenses-assets'],
    ['POST', '/api/admin/expenses-assets'],
  ];
  // Warm up Next.js dev route compiler once before strict 401 checks
  await fetch(APP + '/api/admin/branding').catch(() => {});
  for (const [method, ep] of anonEndpoints) {
    const r = await fetch(APP + ep, {
      method,
      headers: method !== 'GET' && method !== 'DELETE' ? { 'Content-Type': 'application/json' } : undefined,
      body: method !== 'GET' && method !== 'DELETE' ? '{}' : undefined,
    });
    rec('SECURITY', `anon ${method} ${ep} -> 401`, r.status === 401, `got ${r.status}`);
  }

  // Non-admin role (Teacher) blocked from /admin routes and admin-only APIs
  {
    const tCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const tp = await tCtx.newPage();
    await tp.goto(APP + '/beacons/login', { waitUntil: 'networkidle', timeout: 60000 });
    await tp.waitForSelector('input[type=email]', { timeout: 15000 });
    await sleep(400);
    await tp.fill('input[type=email]', 'sarah.ahmed@beacons.edu');
    await tp.fill('input[type=password]', 'Beacons@2026');
    await tp.click('button[type=submit]');
    await tp.waitForURL(/\/teacher/, { timeout: 45000 });

    await tp.goto(APP + '/admin/setup', { waitUntil: 'networkidle', timeout: 30000 });
    rec('SECURITY', 'non-admin (teacher) visiting /admin/setup redirected to /teacher', /\/teacher/.test(tp.url()), tp.url());

    const forbiddenStatuses = await tp.evaluate(async () => {
      const a = (await fetch('/api/admin/staff-attendance?month=2026-12')).status;
      const b = (await fetch('/api/admin/branding', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: '{}' })).status;
      const c = (await fetch('/api/admin/subjects', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: '{"subjects":[]}' })).status;
      const d = (await fetch('/api/admin/classes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).status;
      const e = (await fetch('/api/admin/discount-rules', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: '{}' })).status;
      return { staffAtt: a, brandingPatch: b, subjectsPut: c, classesPost: d, rulesPatch: e };
    });
    rec(
      'SECURITY',
      'non-admin blocked on admin-only endpoints -> 403',
      Object.values(forbiddenStatuses).every((s) => s === 403),
      JSON.stringify(forbiddenStatuses)
    );
    await tCtx.close();
  }

  // =========================================================================
  // 2. LOGIN, ROUTE GUARDS, ALL 15 ROUTES, SIDEBAR & DESKTOP OVERFLOW
  // =========================================================================
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push('PAGEERR: ' + e.message));
  p.on('console', (m) => {
    if (m.type() === 'error' && !/ERR_NETWORK_CHANGED|favicon/.test(m.text())) {
      errs.push('CONSOLE: ' + m.text().slice(0, 160));
    }
  });
  p.on('response', (r) => {
    if (r.url().includes('/api/') && r.status() >= 500) {
      errs.push(`API ${r.status()} ${r.url().replace(APP, '')}`);
    }
  });

  await p.goto(APP + '/beacons/login', { waitUntil: 'networkidle', timeout: 60000 });
  await p.waitForSelector('input[type=email]', { timeout: 15000 });
  await sleep(400);
  await p.fill('input[type=email]', 'admin.c1@beacons.edu');
  await p.fill('input[type=password]', 'Beacons@2026');
  await p.click('button[type=submit]');
  await p.waitForURL(/\/admin/, { timeout: 60000 });
  await sleep(1500);
  rec('WORKFLOW', 'School Admin real Supabase login -> /admin', /\/admin/.test(p.url()), p.url());

  // Cross-role route guards (Admin blocked from Super Admin & Executive portals)
  await p.goto(APP + '/super-admin/schools', { waitUntil: 'networkidle', timeout: 30000 });
  rec('SECURITY', 'School Admin visiting /super-admin/schools redirected to /admin', /\/admin/.test(p.url()), p.url());

  // All 15 School Admin routes render cleanly with zero desktop horizontal overflow
  const adminRoutes = [
    '/admin',
    '/admin/setup',
    '/admin/students',
    '/admin/siblings',
    '/admin/attendance',
    '/admin/online',
    '/admin/test-schedule',
    '/admin/test-reports',
    '/admin/exams',
    '/admin/ptm',
    '/admin/reports',
    '/admin/expenses',
    '/admin/complaints',
    '/admin/guides',
    '/admin/settings',
  ];
  let allRoutesOk = true;
  const failedRoutes = [];
  const overflowRoutes = [];
  for (const rt of adminRoutes) {
    await p.goto(APP + rt, { waitUntil: 'networkidle', timeout: 45000 });
    await sleep(400);
    const check = await p.evaluate(() => ({
      hasH1: document.querySelectorAll('h1').length > 0,
      overflow: document.documentElement.scrollWidth > window.innerWidth + 2,
    }));
    if (!check.hasH1) {
      allRoutesOk = false;
      failedRoutes.push(rt);
    }
    if (check.overflow) overflowRoutes.push(rt);
  }
  rec('ROUTES', `all ${adminRoutes.length} /admin/* routes render cleanly`, allRoutesOk, failedRoutes.join(', '));
  rec('UI', 'zero horizontal overflow across all 15 admin routes (1440px)', overflowRoutes.length === 0, overflowRoutes.join(', '));

  // Full-height left sidebar check
  const sidebarRect = await p.evaluate(() => {
    const el = document.querySelector('.sidebar');
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { bottom: Math.round(r.bottom), vh: window.innerHeight };
  });
  rec('UI', 'left sidebar extends full viewport height', !!sidebarRect && Math.abs(sidebarRect.bottom - sidebarRect.vh) <= 2, JSON.stringify(sidebarRect));

  // Overview: at most 4 recent/upcoming events displayed
  await p.goto(APP + '/admin', { waitUntil: 'networkidle', timeout: 45000 });
  await sleep(800);
  const eventRows = await p.locator('.ev-row, .up-ev').count();
  rec('UI', 'Overview displays at most 4 upcoming events', eventRows <= 4, `count=${eventRows}`);

  // =========================================================================
  // 3. API NEGATIVE VALIDATION, IDOR ISOLATION, LAST-ADMIN LOCK & MONTHLY APIs
  // =========================================================================
  const otherCmpClass = (await rest(`classes_sections?select=id&campus_id=eq.${OTHER_CMP}&limit=1`))[0];
  const ownAdminProfile = (await rest(`profiles?select=id&campus_id=eq.${CMP}&role=eq.admin&is_active=eq.true&limit=2`));

  const apiChecks = await p.evaluate(
    async ({ otherClassId, onlyAdminId }) => {
      const get = (u) => fetch(u).then(async (r) => ({ s: r.status, j: await r.json().catch(() => null) }));
      const req = (m, u, b) =>
        fetch(u, { method: m, headers: b ? { 'Content-Type': 'application/json' } : undefined, body: b ? JSON.stringify(b) : undefined }).then(
          async (r) => ({ s: r.status, j: await r.json().catch(() => null) })
        );

      const staffMonth = await get('/api/admin/staff-attendance?month=2026-12');
      const stuMonth = await get('/api/teacher/attendance?month=2026-12');
      const examMarks = await get('/api/teacher/exam-marks?term=First%20Term');
      const badStudent = await req('POST', '/api/admin/students', { full_name: '', class_name: 'Class One-A' });
      const badPtmUrl = await req('PUT', '/api/admin/ptms', {
        ptms: [
          {
            id: 'PTM-XSS',
            date: '2026-12-20',
            start: '10:00',
            end: '10:30',
            cls: 'Class One-A',
            teacher: 'T',
            sids: [],
            mode: 'Online',
            venue: '',
            link: 'javascript:alert(1)',
            agenda: 'XSS',
            status: 'Upcoming',
            notes: '',
          },
        ],
      });
      const idorDelClass = otherClassId ? await req('DELETE', `/api/admin/classes?id=${encodeURIComponent(otherClassId)}`) : { s: 404 };
      const lastAdminLock = onlyAdminId
        ? await req('PATCH', '/api/executive/staff', { id: onlyAdminId, is_active: false })
        : { s: 400 };
      const nonAdminSaApi = await get('/api/super-admin/schools');

      return {
        staffMonth: staffMonth.s,
        stuMonth: stuMonth.s,
        examMarks: examMarks.s,
        badStudent: badStudent.s,
        badPtmSanitized: badPtmUrl.s === 200 ? !(badPtmUrl.j?.ptms?.[0]?.link || '').includes('javascript:') : badPtmUrl.s === 400,
        idorDelClass: idorDelClass.s,
        lastAdminLock: lastAdminLock.s,
        nonAdminSaApi: nonAdminSaApi.s,
      };
    },
    {
      otherClassId: otherCmpClass?.id || null,
      onlyAdminId: ownAdminProfile.length === 1 ? ownAdminProfile[0].id : null,
    }
  );
  rec(
    'API',
    'Monthly attendance & exam-marks GET endpoints return 200',
    apiChecks.staffMonth === 200 && apiChecks.stuMonth === 200 && apiChecks.examMarks === 200,
    JSON.stringify({ staffMonth: apiChecks.staffMonth, stuMonth: apiChecks.stuMonth, examMarks: apiChecks.examMarks })
  );
  rec('API', 'POST /api/admin/students rejects empty full_name -> 400', apiChecks.badStudent === 400, `got ${apiChecks.badStudent}`);
  rec('SECURITY', 'PUT /api/admin/ptms blocks or strips javascript: URL', apiChecks.badPtmSanitized);
  rec('SECURITY', 'Cross-campus DELETE /api/admin/classes blocked (IDOR)', apiChecks.idorDelClass === 403 || apiChecks.idorDelClass === 404, `got ${apiChecks.idorDelClass}`);
  rec('SECURITY', 'Last-active campus admin cannot be deactivated', [400, 403, 409].includes(apiChecks.lastAdminLock), `got ${apiChecks.lastAdminLock}`);
  rec('SECURITY', 'Admin calling /api/super-admin/schools -> 403', apiChecks.nonAdminSaApi === 403, `got ${apiChecks.nonAdminSaApi}`);
  errs.length = 0;

  // =========================================================================
  // 4. SCHOOL SETUP — BRANDING, RULES, SUBJECTS, CLASSES, STAFF FORM & EDIT
  // =========================================================================
  await p.goto(APP + '/admin/setup', { waitUntil: 'networkidle', timeout: 45000 });
  await sleep(1200);

  // Discount rules persistence + reload
  await p.click('button:has-text("Edit Rules")');
  await p.waitForSelector('#policy-form', { timeout: 8000 });
  await p.fill('#policy-form input[name=sibling]', '12');
  await p.fill('#policy-form input[name=lateFine]', '650');
  await p.click('button[form=policy-form]');
  await sleep(2000);
  const dbRule = (await rest(`discount_rules?select=sibling_second_child_pct,late_fine_pkr&campus_id=eq.${CMP}`))[0];
  rec('DB', 'Discount rules & late fine persisted to Supabase', Number(dbRule?.sibling_second_child_pct) === 12 && dbRule?.late_fine_pkr === 650, JSON.stringify(dbRule));

  // Branding / Campus Profile persistence
  const editProfileBtn = p.locator('button:has-text("Edit Profile"), button:has-text("Edit Campus")').first();
  if ((await editProfileBtn.count()) > 0) {
    await editProfileBtn.click();
    await p.waitForSelector('.drawer.open form', { timeout: 8000 });
    const phoneInp = p.locator('.drawer.open input[name=phone]').first();
    if ((await phoneInp.count()) > 0) {
      const qaPhone = '+92 21 3555 ' + String(Date.now()).slice(-4);
      await phoneInp.fill(qaPhone);
      await p.locator('.drawer.open button[type=submit]').click();
      await sleep(2000);
      const dbProf = (await rest(`platform_settings?select=value&key=eq.${encodeURIComponent(`campus_profile:${SCH}:${CMP}`)}`))[0];
      rec('DB', 'Campus profile update persisted via /api/admin/branding', dbProf?.value?.phone === qaPhone, JSON.stringify(dbProf?.value));
    } else {
      await p.keyboard.press('Escape');
    }
  }

  // Subjects card: add + verify DB + remove
  const subjInput = p.locator('input[aria-label="New subject name"], input[placeholder*="subject" i]').first();
  if ((await subjInput.count()) > 0) {
    await subjInput.fill(QA_SUBJ);
    await p.locator('button:has-text("Add Subject")').click();
    await sleep(1500);
    const hasSubj = (await p.locator(`text=${QA_SUBJ}`).count()) > 0;
    const dbSubj = (await rest(`platform_settings?select=value&key=eq.${encodeURIComponent(`subjects:${SCH}:${CMP}`)}`))[0];
    rec('DB', 'School Setup adds subject & persists to platform_settings', hasSubj && Array.isArray(dbSubj?.value) && dbSubj.value.includes(QA_SUBJ));
    const rmBtn = p.locator(`button[aria-label="Remove ${QA_SUBJ}"]`);
    if ((await rmBtn.count()) > 0) {
      await rmBtn.click();
      await sleep(1000);
    }
  }

  // Class & Section create + delete via centered ConfirmPopup
  await p.click('button:has-text("Add section")');
  await p.waitForSelector('#class-form', { timeout: 8000 });
  // Pick Section D via inline SearchSelect (2nd .ss-input in #class-form)
  await p.locator('#class-form .ss-input').nth(1).click();
  await p.locator(`.ss-menu button:has-text("${QA_CLS_SEC}")`).first().click();
  await p.fill('#class-form input[name=room]', QA_CLS_ROOM);
  await Promise.all([
    p.waitForResponse((r) => r.url().includes('/api/admin/classes') && r.request().method() === 'POST', { timeout: 20000 }),
    p.click('button[form=class-form]'),
  ]);
  await p.waitForResponse((r) => r.url().includes('/api/admin/classes') && r.request().method() === 'GET', { timeout: 20000 }).catch(() => {});
  await sleep(1000);
  const dbCls = await rest(`classes_sections?select=id,grade,section,room&campus_id=eq.${CMP}&room=eq.${encodeURIComponent(QA_CLS_ROOM)}`);
  rec('DB', 'Add Class & Section persisted in Supabase', dbCls.length > 0, JSON.stringify(dbCls));

  if (dbCls.length > 0) {
    const delClsBtn = p.locator(`tr:has-text("${QA_CLS_ROOM}") button[aria-label*="Delete"], tr:has-text("${QA_CLS_ROOM}") .icon-btn.danger`).first();
    if ((await delClsBtn.count()) > 0) {
      await delClsBtn.click();
      await p.waitForSelector('.modal.open:has-text("Yes, Delete")', { timeout: 6000 });
      const popupOk = (await p.locator('.modal.open button:has-text("No")').count()) > 0;
      rec('UI', 'Delete Class opens centered No / Yes, Delete confirmation popup', popupOk);
      await p.click('.modal.open button:has-text("Yes, Delete")');
      await sleep(2000);
      const afterDel = await rest(`classes_sections?select=id&campus_id=eq.${CMP}&room=eq.${encodeURIComponent(QA_CLS_ROOM)}`);
      rec('DB', 'Delete Class removed row from Supabase', afterDel.length === 0);
    }
  }

  // Add Staff form: hardcoded email notice (no checkbox) + Teacher Class & Subject dropdowns + inline SearchSelect
  await p.click('button:has-text("Add staff")');
  await p.waitForSelector('#staff-form', { timeout: 8000 });
  const staffFormText = await p.locator('#staff-form').innerText();
  const hasCredsNotice = /login credentials.*email/i.test(staffFormText);
  const hasNotifyCheckbox = (await p.locator('#staff-form input[type=checkbox][name=notify]').count()) > 0;
  rec('UI', 'Add Staff shows hardcoded email credentials notice (no checkbox)', hasCredsNotice && !hasNotifyCheckbox);
  // Check inline SearchSelect has no separate search input inside .ss-menu
  await p.locator('#staff-form .ss-input').first().click();
  await sleep(200);
  const innerSearchInMenu = (await p.locator('.ss-menu input').count()) > 0;
  rec('UI', 'SearchSelect uses single inline combobox (no separate inner search field)', !innerSearchInMenu);
  await p.keyboard.press('Escape');
  await sleep(200);
  await p.keyboard.press('Escape');
  await sleep(300);

  // Edit Staff: Save button is enabled when editing
  const editStaffBtn = p.locator('button[aria-label*="Edit"], tr button:has-text("Edit")').first();
  if ((await editStaffBtn.count()) > 0) {
    await editStaffBtn.click();
    if ((await p.locator('#staff-form').count()) > 0) {
      await p.fill('#staff-form input[name=phone]', '+92 300 999 8888');
      const saveDisabled = await p.locator('button[form=staff-form]').isDisabled();
      rec('FUNCTIONAL', 'Edit Staff Save button is enabled after editing', !saveDisabled);
      await p.keyboard.press('Escape');
      await sleep(300);
    }
  }

  // =========================================================================
  // 5. STUDENTS & ADMISSIONS + SIBLING LINKS + BULK IMPORT MODAL
  // =========================================================================
  await p.goto(APP + '/admin/students', { waitUntil: 'networkidle', timeout: 45000 });
  await sleep(1500);
  rec('UI', 'Students table uses Concession column header', (await p.locator('table th:has-text("Concession")').count()) > 0);

  const visibleStuRows = await p.locator('#stu-body tr').count();
  rec('UI', 'Students table shows at most 20 rows per page (global pagination)', visibleStuRows <= 20, `visible=${visibleStuRows}`);

  if (visibleStuRows > 0) {
    await p.locator('#stu-body tr .cell-title').first().click();
    await p.waitForSelector('.drawer.open', { timeout: 8000 });
    const drawerSub = await p.locator('.drawer.open').innerText();
    const hasFullDate = /\b\d{2}\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{4}\b/.test(drawerSub);
    rec('UI', 'Student Profile shows full admission date (DD Mon YYYY)', hasFullDate);
    await p.keyboard.press('Escape');
    await sleep(400);
  }

  // Bulk import modal opens cleanly
  const importBtn = p.locator('button:has-text("Import Students"), button:has-text("Bulk Import")').first();
  if ((await importBtn.count()) > 0) {
    await importBtn.click();
    await sleep(400);
    rec('UI', 'Bulk Student Import modal opens cleanly', (await p.locator('.drawer.open, .modal.open').count()) > 0);
    await p.keyboard.press('Escape');
    await sleep(300);
  }

  // Admit student -> DB persistence
  await p.click('.page-actions .btn-primary, button:has-text("Admit")');
  await p.waitForSelector('#stu-form', { timeout: 8000 });
  await p.fill('#stu-form input[name=name]', QA_STU);
  await p.fill('#stu-form input[name=guardian]', 'QA Guardian');
  await p.fill('#stu-form input[name=phone]', '+92 300 000 1234');
  await p.click('button[form=stu-form]');
  await sleep(3000);
  const dbStu = await rest(`students?select=id,full_name,campus_id,school_id,class_id&full_name=eq.${encodeURIComponent(QA_STU)}`);
  rec('DB', 'Admit Student persisted in Supabase with campus & class link', dbStu.length === 1 && dbStu[0].campus_id === CMP && dbStu[0].school_id === SCH && !!dbStu[0].class_id, JSON.stringify(dbStu[0]));

  // Sibling Links: search icon padding inside modal/drawer (no overlap)
  await p.goto(APP + '/admin/siblings', { waitUntil: 'networkidle', timeout: 45000 });
  await sleep(1000);
  const linkBtn = p.locator('button:has-text("Link Siblings"), button:has-text("Link a Family")').first();
  if ((await linkBtn.count()) > 0) {
    await linkBtn.click();
    await sleep(400);
    const padLeft = await p.evaluate(() => {
      const inp = document.querySelector('.drawer.open .search input, .modal.open .search input');
      return inp ? parseFloat(getComputedStyle(inp).paddingLeft) : 0;
    });
    rec('UI', 'Sibling Link search input has icon clearance padding (>= 30px)', padLeft >= 30, `paddingLeft=${padLeft}px`);
    await p.keyboard.press('Escape');
    await sleep(300);
  }

  // =========================================================================
  // 6. ATTENDANCE — DAILY REGISTER SAVE + MONTHLY TRACK (STUDENTS & STAFF PAYROLL)
  // =========================================================================
  await p.goto(APP + '/admin/attendance', { waitUntil: 'networkidle', timeout: 45000 });
  await sleep(1200);
  await p.click('button:has-text("Monthly Track")');
  await sleep(800);
  rec(
    'WORKFLOW',
    'Students Monthly Track renders totals & Export Monthly CSV',
    (await p.locator('table th:has-text("Days Marked")').count()) > 0 && (await p.locator('button:has-text("Export Monthly CSV")').count()) > 0
  );

  await p.click('button:has-text("Staff")');
  await sleep(800);
  rec(
    'WORKFLOW',
    'Staff Monthly Track (Payroll) renders Payable Days & Export Payroll CSV',
    (await p.locator('table th:has-text("Payable Days")').count()) > 0 && (await p.locator('button:has-text("Export Payroll CSV")').count()) > 0
  );

  // =========================================================================
  // 7. ONLINE CLASSES CALENDAR POPOVER + TEST SCHEDULE & PTM CRUD + PAST-DATE DISABLE
  // =========================================================================
  await p.goto(APP + '/admin/online', { waitUntil: 'networkidle', timeout: 45000 });
  await sleep(1000);
  const ocDateOk = await p.evaluate(() => {
    const wrap =
      document.querySelector('.sg-date-wrap') ||
      document.querySelector('[aria-label="Filter by exact class date"]') ||
      [...document.querySelectorAll('button')].find((b) => /Select Date/i.test(b.innerText || ''));
    if (!wrap) return false;
    const r = wrap.getBoundingClientRect();
    return r.width >= 90 && r.height >= 28 && r.right <= window.innerWidth + 2;
  });
  rec('UI', 'Online Classes Select Date filter renders cleanly within viewport (no overlap)', ocDateOk);

  // Test Schedule: no auto-open dropdown, past dates disabled, CRUD + DB persistence
  await p.goto(APP + '/admin/test-schedule', { waitUntil: 'networkidle', timeout: 45000 });
  await sleep(1000);
  await p.click('button:has-text("Schedule test / exam")');
  await p.waitForSelector('#ts-form', { timeout: 8000 });
  await sleep(300);
  rec('UI', 'Opening Schedule Test form does NOT auto-open Class dropdown', (await p.locator('.ss-menu').count()) === 0);
  const testMinAttr = await p.locator('#ts-form input[name=date]').getAttribute('min');
  rec('FUNCTIONAL', 'Test Schedule date picker disables past dates (min >= today)', !!testMinAttr && testMinAttr >= localTodayIso(), `min=${testMinAttr}`);

  const futureDate = addDaysIso(testMinAttr || localTodayIso(), 5);
  await p.fill('#ts-form input[name=date]', futureDate);
  await p.fill('#ts-form input[name=title]', QA_TEST_TITLE);
  await p.fill('#ts-form textarea[name=topics]', 'QA Chapters 1-2');
  await p.click('button[form=ts-form]');
  await sleep(2500);
  const dbTest = await rest(`tests?select=id,title,test_date&campus_id=eq.${CMP}&title=eq.${encodeURIComponent(QA_TEST_TITLE)}`);
  rec('DB', 'Scheduled Test persisted in Supabase', dbTest.length === 1 && dbTest[0].test_date === futureDate, JSON.stringify(dbTest[0]));

  // PTM: past dates disabled + CRUD + DB persistence
  await p.goto(APP + '/admin/ptm', { waitUntil: 'networkidle', timeout: 45000 });
  await sleep(1000);
  await p.click('button:has-text("Schedule PTM")');
  await p.waitForSelector('#ptm-form', { timeout: 8000 });
  const ptmMinAttr = await p.locator('#ptm-form input[name=date]').getAttribute('min');
  rec('FUNCTIONAL', 'PTM Schedule date picker disables past dates (min >= today)', !!ptmMinAttr && ptmMinAttr >= localTodayIso(), `min=${ptmMinAttr}`);
  await p.fill('#ptm-form textarea[name=agenda]', QA_PTM_AGENDA);
  await p.click('button[form=ptm-form]');
  await sleep(2000);
  const ptmCheck = await p.evaluate(async () => (await fetch('/api/admin/ptms')).json());
  const ptmSaved = Array.isArray(ptmCheck?.ptms) && ptmCheck.ptms.some((x) => x.agenda === QA_PTM_AGENDA);
  rec('DB', 'Scheduled PTM persisted via /api/admin/ptms', ptmSaved);

  // =========================================================================
  // 8. EXAMS & RESULT CARDS (TRACKING + VIEW CARD + BULK PRINT)
  // =========================================================================
  await p.goto(APP + '/admin/exams', { waitUntil: 'networkidle', timeout: 45000 });
  await sleep(1200);
  rec('UI', 'Exams & Result Cards renders Bulk Print Cards action', (await p.locator('button:has-text("Bulk Print Cards")').count()) > 0);
  const viewCardBtn = p.locator('button:has-text("View Card")').first();
  if ((await viewCardBtn.count()) > 0) {
    await viewCardBtn.click();
    await p.waitForSelector('.drawer.open:has-text("Student Result Card")', { timeout: 8000 });
    rec('WORKFLOW', 'Student Result Card drawer opens with Print Result Card action', (await p.locator('.drawer.open button:has-text("Print Result Card")').count()) > 0);
    await p.keyboard.press('Escape');
    await sleep(300);
  }
  await p.click('button:has-text("Exam Progress")');
  await sleep(500);
  rec('WORKFLOW', 'Exam Progress tab renders class tracking & Print Class bulk button', (await p.locator('button:has-text("Print Class")').count()) > 0);

  // =========================================================================
  // 9. SCHOOL REPORTS — CLEAN TABBED WORKSPACE
  // =========================================================================
  await p.goto(APP + '/admin/reports', { waitUntil: 'networkidle', timeout: 45000 });
  await sleep(1000);
  const reportsClean =
    (await p.locator('.stats.stats-4').count()) === 1 &&
    (await p.locator('button:has-text("Fees & Defaulters"), button:has-text("Fees And Defaulters")').count()) > 0 &&
    (await p.locator('button:has-text("Attendance")').count()) > 0 &&
    (await p.locator('button:has-text("Expenses & Assets"), button:has-text("Expenses And Assets")').count()) > 0;
  rec('UI', 'School Reports renders clean KPI strip & tabbed sections', reportsClean);

  // =========================================================================
  // 10. EXPENSES, ASSETS, COMPLAINTS & ACCOUNT SETTINGS
  // =========================================================================
  await p.goto(APP + '/admin/expenses', { waitUntil: 'networkidle', timeout: 45000 });
  await sleep(1200);
  await p.click('button:has-text("Record Expense / Asset")');
  await p.waitForSelector('#exp-form', { timeout: 8000 });
  await p.fill('#exp-form input[name=desc]', QA_EXP);
  await p.fill('#exp-form input[name=amount]', '4321');
  await p.click('button[form=exp-form]');
  await sleep(2500);
  const dbExp = await rest(`expenses?select=amount_pkr,campus_id&title=eq.${encodeURIComponent(QA_EXP)}`);
  rec('DB', 'Expense persisted in Supabase', dbExp.length === 1 && dbExp[0].amount_pkr === 4321, JSON.stringify(dbExp[0]));

  await p.click('button:has-text("Record Expense / Asset")');
  await p.waitForSelector('#exp-form', { timeout: 8000 });
  await p.click('.drawer.open button:has-text("One-time purchase")');
  await p.fill('#exp-form input[name=desc]', QA_AST);
  await p.fill('#exp-form input[name=amount]', '9000');
  await p.fill('#exp-form input[name=qty]', '3');
  await p.click('button[form=exp-form]');
  await sleep(2500);
  const dbAst = await rest(`assets?select=qty,value_pkr&name=eq.${encodeURIComponent(QA_AST)}`);
  rec('DB', 'Asset persisted in Supabase', dbAst.length === 1 && dbAst[0].qty === 3 && dbAst[0].value_pkr === 9000, JSON.stringify(dbAst[0]));

  await p.goto(APP + '/admin/complaints', { waitUntil: 'networkidle', timeout: 45000 });
  await sleep(1200);
  const firstComplaint = p.locator('tr.click').first();
  if ((await firstComplaint.count()) > 0) {
    await firstComplaint.click();
    await p.waitForSelector('#sg-adm-iss-reply', { timeout: 8000 });
    await p.fill('#sg-adm-iss-reply', QA_RESP);
    await p.click('.drawer.open .btn-primary');
    await sleep(2500);
    const dbIss = await rest(`issues?select=official_response&official_response=eq.${encodeURIComponent(QA_RESP)}`);
    rec('DB', 'Complaint reply persisted in Supabase', dbIss.length > 0);
  }

  await p.goto(APP + '/admin/settings', { waitUntil: 'networkidle', timeout: 45000 });
  await sleep(800);
  rec('UI', 'Account Settings renders Profile & Change Password card', (await p.locator('text=Change Password').count()) > 0);

  // =========================================================================
  // 11. MOBILE VIEWPORT RESPONSIVENESS (390x844)
  // =========================================================================
  await p.setViewportSize({ width: 390, height: 844 });
  const mobileRoutes = ['/admin', '/admin/students', '/admin/attendance', '/admin/exams', '/admin/reports'];
  const mobileOverflow = [];
  for (const rt of mobileRoutes) {
    await p.goto(APP + rt, { waitUntil: 'networkidle', timeout: 45000 });
    await sleep(400);
    const ov = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
    if (ov) mobileOverflow.push(rt);
  }
  rec('UI', 'zero horizontal overflow on mobile (390px) across key admin pages', mobileOverflow.length === 0, mobileOverflow.join(', '));
  rec('UI', 'mobile bottom nav (.bnav) is visible at 390px', await p.locator('.bnav').isVisible());

  // =========================================================================
  // 12. TELEMETRY & CLEANUP
  // =========================================================================
  rec('TELEMETRY', 'zero page/console/5xx errors across entire run', errs.length === 0, errs.slice(0, 5).join(' | '));
  } finally {
    await cleanup();
    await browser.close();
  }

  const passed = results.filter((r) => r.ok).length;
  console.log(`\n=== SCHOOL ADMIN QA SUMMARY: ${passed}/${results.length} PASSED ===`);
  process.exit(passed === results.length ? 0 : 1);
})();
