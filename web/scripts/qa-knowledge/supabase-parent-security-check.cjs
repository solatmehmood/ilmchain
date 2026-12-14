// Parent Module API Contract, Input Validation, RBAC, Child/Family Isolation & Lockout Security Suite.
// Tests /api/parent/children, /api/parent/feedback, cross-role API denial, and portal route RBAC.
// Cleans up all synthetic test rows and restores school billing status in finally().
// Usage:
//   APP_URL=http://127.0.0.1:3010 node --env-file=.env.local scripts/qa-knowledge/supabase-parent-security-check.cjs

const { PW } = require('../design-qa/roles.cjs');
const { chromium } = require(PW);

const APP = process.env.APP_URL || 'http://127.0.0.1:3010';
const U = process.env.NEXT_PUBLIC_SUPABASE_URL;
const K = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!U || !K) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in env.');
  process.exit(2);
}

const H = { apikey: K, Authorization: 'Bearer ' + K, 'Content-Type': 'application/json' };
const rest = async (q) => (await fetch(U + '/rest/v1/' + q, { headers: H })).json();
const restPatch = (q, b) => fetch(U + '/rest/v1/' + q, { method: 'PATCH', headers: H, body: JSON.stringify(b) });
const restDel = (q) => fetch(U + '/rest/v1/' + q, { method: 'DELETE', headers: H });

const SCH1 = '11111111-1111-1111-1111-111111111101';
const NON_EXISTENT_UUID = '99999999-9999-9999-9999-999999999999';
const TAG = 'QA-SEC-PARENT';

const results = [];
const rec = (name, ok, detail = '') => {
  results.push(ok);
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' :: ' + detail : ''));
};

async function apiReq(ctx, method, path, body) {
  const res = await ctx.request.fetch(APP + path, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    data: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => null);
  return { status: res.status(), json };
}

async function loginCtx(browser, loginPath, email, password) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto(APP + loginPath, { waitUntil: 'networkidle', timeout: 90000 });
  for (let i = 0; i < 8; i++) {
    await page.fill('input[type=email]', email);
    await page.waitForTimeout(200);
    if ((await page.inputValue('input[type=email]')) === email) break;
  }
  await page.fill('input[type=password]', password);
  await page.keyboard.press('Enter');
  await page.waitForURL((u) => !new URL(u).pathname.endsWith('/login'), { timeout: 30000 });
  await page.close();
  return ctx;
}

let origSchoolStatus = null;
let origLockoutMode = null;

async function cleanup() {
  if (origSchoolStatus) {
    await restPatch(`schools?id=eq.${SCH1}`, { status: origSchoolStatus, lockout_mode: origLockoutMode });
  }
  await restDel(`issues?subject=like.${encodeURIComponent(TAG + '*')}`);
}

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
  const anonCtx = await browser.newContext();
  let parentCtx, teacherCtx, adminCtx, accountantCtx;

  try {
    const probe = await apiReq(anonCtx, 'GET', '/api/parent/children');
    if (probe.status === 200 && probe.json?.mode === 'mock') {
      console.error(`Target server at ${APP} is running in MOCK mode (NEXT_PUBLIC_BACKEND != supabase). Start with NEXT_PUBLIC_BACKEND=supabase to run live API & security checks.`);
      process.exit(2);
    }

    const [school] = await rest(`schools?select=status,lockout_mode&id=eq.${SCH1}`);
    origSchoolStatus = school?.status ?? 'Active';
    origLockoutMode = school?.lockout_mode ?? 'blur';

    const [parentProfile] = await rest('profiles?select=id&email=eq.imran.malik@family.pk');
    const links = await rest(`parent_students?select=student_id&parent_id=eq.${parentProfile.id}`);
    const linkedIds = links.map((l) => l.student_id);
    const allStudents = await rest(`students?select=id&school_id=eq.${SCH1}&limit=50`);
    const unlinkedStudent = allStudents.find((s) => !linkedIds.includes(s.id));

    // 1. Unauthenticated API protection (401)
    for (const [method, path] of [
      ['GET', '/api/parent/children'],
      ['GET', '/api/parent/feedback'],
      ['POST', '/api/parent/feedback'],
    ]) {
      const r = await apiReq(anonCtx, method, path, method === 'POST' ? {} : undefined);
      rec(`unauth ${method} ${path} -> 401`, r.status === 401, `got ${r.status}`);
    }

    // Sign in sessions
    parentCtx = await loginCtx(browser, '/beacons/login', 'imran.malik@family.pk', 'Beacons@2026');
    teacherCtx = await loginCtx(browser, '/beacons/login', 'sarah.ahmed@beacons.edu', 'Beacons@2026');
    adminCtx = await loginCtx(browser, '/beacons/login', 'admin.c1@beacons.edu', 'Beacons@2026');
    accountantCtx = await loginCtx(browser, '/beacons/login', 'accounts.c1@beacons.edu', 'Beacons@2026');

    // 2. Role RBAC on parent APIs
    for (const [label, ctx] of [['teacher', teacherCtx], ['admin', adminCtx], ['accountant', accountantCtx]]) {
      const r = await apiReq(ctx, 'GET', '/api/parent/children');
      rec(`RBAC ${label} GET /api/parent/children -> 403`, r.status === 403, `got ${r.status}`);
    }
    for (const [label, ctx] of [['admin', adminCtx], ['accountant', accountantCtx]]) {
      const r1 = await apiReq(ctx, 'GET', '/api/parent/feedback');
      const r2 = await apiReq(ctx, 'POST', '/api/parent/feedback', { type: 'Feedback', subject: TAG, detail: 'Nope' });
      rec(`RBAC ${label} GET /api/parent/feedback -> 403`, r1.status === 403, `got ${r1.status}`);
      rec(`RBAC ${label} POST /api/parent/feedback -> 403`, r2.status === 403, `got ${r2.status}`);
    }

    // 3. Parent cannot access staff APIs
    for (const path of ['/api/teacher/attendance', '/api/teacher/exam-marks', '/api/teacher/diary', '/api/admin/students', '/api/accountant/challans']) {
      const r = await apiReq(parentCtx, 'GET', path);
      rec(`RBAC parent GET ${path} -> 403`, r.status === 403, `got ${r.status}`);
    }

    // 4. Portal route RBAC (parent cannot visit other role prefixes)
    const rPage = await parentCtx.newPage();
    for (const forbidden of ['/super-admin', '/executive', '/admin', '/accountant', '/teacher']) {
      await rPage.goto(APP + forbidden, { waitUntil: 'domcontentloaded', timeout: 30000 });
      await rPage.waitForURL(/\/parent/, { timeout: 15000 }).catch(() => {});
      const landed = new URL(rPage.url()).pathname;
      rec(`route RBAC parent ${forbidden} -> /parent`, landed.startsWith('/parent'), `landed ${landed}`);
    }
    await rPage.close();

    // 5. Strict child/family isolation on /api/parent/children
    const ownChildren = await apiReq(parentCtx, 'GET', '/api/parent/children');
    const returnedIds = (ownChildren.json?.children ?? []).map((c) => c.id);
    rec('children GET returns only linked children', ownChildren.status === 200 && returnedIds.length > 0 && returnedIds.every((id) => linkedIds.includes(id)), `count=${returnedIds.length}`);

    if (linkedIds[0]) {
      const byOwnId = await apiReq(parentCtx, 'GET', `/api/parent/children?studentId=${linkedIds[0]}`);
      rec('children GET with linked studentId -> 200', byOwnId.status === 200 && byOwnId.json?.activeChild?.id === linkedIds[0], `status=${byOwnId.status}`);
    }
    if (unlinkedStudent?.id) {
      const byOtherId = await apiReq(parentCtx, 'GET', `/api/parent/children?studentId=${unlinkedStudent.id}`);
      rec('children GET with unlinked studentId -> 403', byOtherId.status === 403, `got ${byOtherId.status}`);
    }
    const byFakeId = await apiReq(parentCtx, 'GET', `/api/parent/children?studentId=${NON_EXISTENT_UUID}`);
    rec('children GET with non-existent studentId -> 403', byFakeId.status === 403, `got ${byFakeId.status}`);

    // 6. Feedback validation, persistence & reporter isolation
    const badType = await apiReq(parentCtx, 'POST', '/api/parent/feedback', { type: 'Urgent', subject: TAG, detail: 'Bad type' });
    rec('feedback POST invalid type -> 400', badType.status === 400, `got ${badType.status}`);

    const emptySub = await apiReq(parentCtx, 'POST', '/api/parent/feedback', { type: 'Complaint', subject: '   ', detail: 'Missing subject' });
    rec('feedback POST empty subject -> 400', emptySub.status === 400, `got ${emptySub.status}`);

    const emptyDetail = await apiReq(parentCtx, 'POST', '/api/parent/feedback', { type: 'Complaint', subject: TAG, detail: '' });
    rec('feedback POST empty detail -> 400', emptyDetail.status === 400, `got ${emptyDetail.status}`);

    const created = await apiReq(parentCtx, 'POST', '/api/parent/feedback', {
      type: 'Complaint',
      subject: TAG + ' Transport Delay',
      detail: 'Bus arrived 20 minutes late.',
    });
    rec('feedback POST valid complaint -> 201', created.status === 201 && created.json?.issue?.status === 'Open', `status=${created.status}`);

    const teacherCreated = await apiReq(teacherCtx, 'POST', '/api/parent/feedback', {
      type: 'Feedback',
      subject: TAG + ' Teacher Private',
      detail: 'Teacher-only feedback.',
    });
    rec('feedback POST by teacher -> 201', teacherCreated.status === 201, `status=${teacherCreated.status}`);

    const parentList = await apiReq(parentCtx, 'GET', '/api/parent/feedback');
    const parentSubjects = (parentList.json?.issues ?? []).map((x) => x.subject);
    rec(
      'feedback GET isolates reporter_id (parent sees own, never teacher)',
      parentList.status === 200 && parentSubjects.includes(TAG + ' Transport Delay') && !parentSubjects.includes(TAG + ' Teacher Private'),
      JSON.stringify(parentSubjects.slice(0, 5))
    );

    // 7. Read-Only Lockout enforcement (reads 200, writes 403)
    await restPatch(`schools?id=eq.${SCH1}`, { status: 'Locked', lockout_mode: 'blur' });
    const lockRead = await apiReq(parentCtx, 'GET', '/api/parent/children');
    rec('lockout (blur) parent GET /api/parent/children -> 200', lockRead.status === 200, `got ${lockRead.status}`);
    const lockWrite = await apiReq(parentCtx, 'POST', '/api/parent/feedback', {
      type: 'Complaint',
      subject: TAG + ' Locked',
      detail: 'Should be blocked.',
    });
    rec('lockout (blur) parent POST /api/parent/feedback -> 403', lockWrite.status === 403, `got ${lockWrite.status}`);
  } finally {
    await cleanup().catch((e) => console.error('Cleanup error:', e.message));
    await Promise.all([anonCtx, parentCtx, teacherCtx, adminCtx, accountantCtx].filter(Boolean).map((c) => c.close().catch(() => {})));
    await browser.close();
  }

  const failed = results.filter((x) => !x).length;
  console.log(`\nPARENT SECURITY & API SUITE: ${results.length - failed}/${results.length} passed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => {
  console.error('CRASH:', e);
  process.exit(2);
});
