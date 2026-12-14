// Teacher Module API Contract, Input Validation, RBAC, Ownership, Campus Isolation & Lockout Security Suite.
// Tests /api/teacher/{attendance,exam-marks,diary,online-classes,tests} + /api/parent/feedback + route RBAC.
// Cleans up all synthetic test rows and restores school billing status in finally().
// Usage:
//   APP_URL=http://127.0.0.1:3010 node --env-file=.env.local scripts/qa-knowledge/supabase-teacher-security-check.cjs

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
const restPost = (q, b) => fetch(U + '/rest/v1/' + q, { method: 'POST', headers: { ...H, Prefer: 'return=representation' }, body: JSON.stringify(b) });
const restPatch = (q, b) => fetch(U + '/rest/v1/' + q, { method: 'PATCH', headers: H, body: JSON.stringify(b) });
const restDel = (q) => fetch(U + '/rest/v1/' + q, { method: 'DELETE', headers: H });

const SCH1 = '11111111-1111-1111-1111-111111111101';
const CMP1 = '22222222-2222-2222-2222-222222222201';
const ST1 = '55555555-5555-5555-5555-555555555501';
const ST2 = '55555555-5555-5555-5555-555555555502';
const NON_EXISTENT_UUID = '99999999-9999-9999-9999-999999999999';
const PAST_DATE = '2026-12-03';
const TAG = 'QA-SEC-TEACHER';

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
const createdIds = { diary: [], tests: [], online: [], feedback: [] };

async function cleanup() {
  if (origSchoolStatus) {
    await restPatch(`schools?id=eq.${SCH1}`, { status: origSchoolStatus, lockout_mode: origLockoutMode });
  }
  await restDel(`attendance?att_date=eq.${PAST_DATE}&student_id=in.(${ST1},${ST2})`);
  await restDel(`exam_marks?term=eq.${encodeURIComponent(TAG)}`);
  for (const id of createdIds.diary) await restDel(`diary_entries?id=eq.${id}`);
  for (const id of createdIds.tests) await restDel(`tests?id=eq.${id}`);
  for (const id of createdIds.online) await restDel(`online_classes?id=eq.${id}`);
  for (const id of createdIds.feedback) await restDel(`issues?id=eq.${id}`);
  await restDel(`diary_entries?title=like.${encodeURIComponent(TAG + '*')}`);
  await restDel(`tests?title=like.${encodeURIComponent(TAG + '*')}`);
  await restDel(`online_classes?subject=like.${encodeURIComponent(TAG + '*')}`);
  await restDel(`issues?subject=like.${encodeURIComponent(TAG + '*')}`);
}

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
  const anonCtx = await browser.newContext();
  let teacherCtx, parentCtx, accountantCtx, adminCtx;

  try {
    const probe = await apiReq(anonCtx, 'GET', '/api/teacher/attendance');
    if (probe.status === 200 && probe.json?.mode === 'mock') {
      console.error(`Target server at ${APP} is running in MOCK mode (NEXT_PUBLIC_BACKEND != supabase). Start the server with NEXT_PUBLIC_BACKEND=supabase to run live API & security checks.`);
      process.exit(2);
    }

    const [school] = await rest(`schools?select=status,lockout_mode&id=eq.${SCH1}`);
    origSchoolStatus = school?.status ?? 'Active';
    origLockoutMode = school?.lockout_mode ?? 'blur';

    const [adminProfile] = await rest('profiles?select=id&email=eq.admin.c1@beacons.edu');
    const [sess] = await rest(`academic_sessions?select=id&school_id=eq.${SCH1}&is_default=eq.true&limit=1`);
    const otherCampusStudents = await rest(`students?select=id&school_id=eq.${SCH1}&campus_id=neq.${CMP1}&limit=1`);
    const foreignStudentId = otherCampusStudents[0]?.id || NON_EXISTENT_UUID;

    // 1. Unauthenticated API protection (401)
    for (const [method, path] of [
      ['GET', '/api/teacher/attendance'],
      ['POST', '/api/teacher/attendance'],
      ['GET', '/api/teacher/exam-marks'],
      ['POST', '/api/teacher/exam-marks'],
      ['GET', '/api/teacher/diary'],
      ['POST', '/api/teacher/diary'],
      ['DELETE', '/api/teacher/diary?id=' + NON_EXISTENT_UUID],
      ['GET', '/api/teacher/online-classes'],
      ['POST', '/api/teacher/online-classes'],
      ['PATCH', '/api/teacher/online-classes'],
      ['GET', '/api/teacher/tests'],
      ['POST', '/api/teacher/tests'],
      ['PATCH', '/api/teacher/tests'],
    ]) {
      const r = await apiReq(anonCtx, method, path, method === 'GET' || method === 'DELETE' ? undefined : {});
      rec(`unauth ${method} ${path.split('?')[0]} -> 401`, r.status === 401, `got ${r.status}`);
    }

    // Sign in sessions
    teacherCtx = await loginCtx(browser, '/beacons/login', 'sarah.ahmed@beacons.edu', 'Beacons@2026');
    parentCtx = await loginCtx(browser, '/beacons/login', 'imran.malik@family.pk', 'Beacons@2026');
    accountantCtx = await loginCtx(browser, '/beacons/login', 'accounts.c1@beacons.edu', 'Beacons@2026');
    adminCtx = await loginCtx(browser, '/beacons/login', 'admin.c1@beacons.edu', 'Beacons@2026');

    // 2. Role RBAC on APIs (parent & accountant must get 403)
    for (const [label, ctx] of [['parent', parentCtx], ['accountant', accountantCtx]]) {
      for (const path of ['/api/teacher/attendance', '/api/teacher/exam-marks', '/api/teacher/diary', '/api/teacher/online-classes', '/api/teacher/tests']) {
        const r = await apiReq(ctx, 'GET', path);
        rec(`RBAC ${label} GET ${path} -> 403`, r.status === 403, `got ${r.status}`);
      }
    }

    // 3. Portal route RBAC (teacher cannot open other role prefixes)
    const rPage = await teacherCtx.newPage();
    for (const forbidden of ['/super-admin', '/executive', '/admin', '/accountant', '/parent']) {
      await rPage.goto(APP + forbidden, { waitUntil: 'domcontentloaded', timeout: 30000 });
      await rPage.waitForURL(/\/teacher/, { timeout: 15000 }).catch(() => {});
      const landed = new URL(rPage.url()).pathname;
      rec(`route RBAC teacher ${forbidden} -> /teacher`, landed.startsWith('/teacher'), `landed ${landed}`);
    }
    await rPage.close();

    // 4. Attendance validation, deduplication, past-date & Leave persistence
    const badMonth1 = await apiReq(teacherCtx, 'GET', '/api/teacher/attendance?month=2026-13');
    rec('attendance GET month=2026-13 -> 400', badMonth1.status === 400, `got ${badMonth1.status}`);
    const badMonth2 = await apiReq(teacherCtx, 'GET', '/api/teacher/attendance?month=2026-00');
    rec('attendance GET month=2026-00 -> 400', badMonth2.status === 400, `got ${badMonth2.status}`);

    const dupAtt = await apiReq(teacherCtx, 'POST', '/api/teacher/attendance', {
      att_date: PAST_DATE,
      entries: [
        { student_id: ST1, status: 'Present', note: null },
        { student_id: ST1, status: 'Late', note: null },
        { student_id: ST2, status: 'Absent', note: 'Leave' },
      ],
    });
    rec('attendance POST duplicate student_id deduped + past date + Leave -> 201', dupAtt.status === 201 && dupAtt.json?.savedCount === 2, `status=${dupAtt.status} saved=${dupAtt.json?.savedCount}`);

    const savedPast = await rest(`attendance?select=student_id,status,note&att_date=eq.${PAST_DATE}&student_id=in.(${ST1},${ST2})`);
    const st1Row = savedPast.find((x) => x.student_id === ST1);
    const st2Row = savedPast.find((x) => x.student_id === ST2);
    rec('attendance DB verifies last-entry-wins + Leave note', st1Row?.status === 'Late' && st2Row?.status === 'Absent' && st2Row?.note === 'Leave', JSON.stringify(savedPast));

    const crossAtt = await apiReq(teacherCtx, 'POST', '/api/teacher/attendance', {
      att_date: PAST_DATE,
      entries: [{ student_id: foreignStudentId, status: 'Present' }],
    });
    rec('attendance POST foreign campus student_id -> 403', crossAtt.status === 403, `got ${crossAtt.status}`);

    // 5. Exam marks deduplication & validation
    const dupMarks = await apiReq(teacherCtx, 'POST', '/api/teacher/exam-marks', {
      term: TAG,
      subject: 'Mathematics',
      entries: [
        { student_id: ST1, obtained_marks: 70, total_marks: 100 },
        { student_id: ST1, obtained_marks: 88, total_marks: 100 },
      ],
    });
    rec('exam-marks POST duplicate student_id deduped -> 201', dupMarks.status === 201 && dupMarks.json?.savedCount === 1, `status=${dupMarks.status} saved=${dupMarks.json?.savedCount}`);

    const badMarks = await apiReq(teacherCtx, 'POST', '/api/teacher/exam-marks', {
      term: TAG,
      subject: 'Mathematics',
      entries: [{ student_id: ST1, obtained_marks: 120, total_marks: 100 }],
    });
    rec('exam-marks POST obtained > total -> 400', badMarks.status === 400, `got ${badMarks.status}`);

    const crossMarks = await apiReq(teacherCtx, 'POST', '/api/teacher/exam-marks', {
      term: TAG,
      subject: 'Mathematics',
      entries: [{ student_id: foreignStudentId, obtained_marks: 50, total_marks: 100 }],
    });
    rec('exam-marks POST foreign campus student_id -> 403', crossMarks.status === 403, `got ${crossMarks.status}`);

    // 6. Diary DELETE ownership & 404 on missing row
    const delMissing = await apiReq(teacherCtx, 'DELETE', `/api/teacher/diary?id=${NON_EXISTENT_UUID}`);
    rec('diary DELETE non-existent id -> 404', delMissing.status === 404, `got ${delMissing.status}`);

    const adminDiaryRes = await restPost('diary_entries', {
      school_id: SCH1,
      campus_id: CMP1,
      session_id: sess.id,
      class_name: 'Class One-A',
      subject: 'English',
      entry_date: '2026-12-08',
      title: TAG + ' Admin Post',
      instructions: 'Owned by admin.',
      posted_by: adminProfile.id,
    });
    const [adminDiary] = await adminDiaryRes.json();
    if (adminDiary?.id) {
      createdIds.diary.push(adminDiary.id);
      const delOthers = await apiReq(teacherCtx, 'DELETE', `/api/teacher/diary?id=${adminDiary.id}`);
      rec('diary DELETE another user post as teacher -> 404', delOthers.status === 404, `got ${delOthers.status}`);
    }

    // 7. Online classes URL validation & PATCH ownership
    const badUrl1 = await apiReq(teacherCtx, 'POST', '/api/teacher/online-classes', {
      class_name: 'Class One-A',
      subject: TAG + ' BadHttp',
      class_date: '2026-12-20',
      class_time: '11:00 AM',
      platform: 'Zoom',
      meeting_url: 'http://zoom.us/j/12345',
    });
    rec('online-classes POST http:// URL -> 400', badUrl1.status === 400, `got ${badUrl1.status}`);

    const badUrl2 = await apiReq(teacherCtx, 'POST', '/api/teacher/online-classes', {
      class_name: 'Class One-A',
      subject: TAG + ' BadJs',
      class_date: '2026-12-20',
      class_time: '11:00 AM',
      platform: 'Zoom',
      meeting_url: 'javascript:alert(1)',
    });
    rec('online-classes POST javascript: URL -> 400', badUrl2.status === 400, `got ${badUrl2.status}`);

    const adminOcRes = await restPost('online_classes', {
      school_id: SCH1,
      campus_id: CMP1,
      session_id: sess.id,
      class_name: 'Class One-A',
      subject: TAG + ' Admin Hosted',
      teacher_id: adminProfile.id,
      class_date: '2026-12-21',
      class_time: '11:00 AM',
      platform: 'Zoom',
      meeting_url: 'https://zoom.us/j/555666777',
      status: 'Scheduled',
    });
    const [adminOc] = await adminOcRes.json();
    if (adminOc?.id) {
      createdIds.online.push(adminOc.id);
      const patchOthers = await apiReq(teacherCtx, 'PATCH', '/api/teacher/online-classes', { id: adminOc.id, status: 'Completed' });
      rec('online-classes PATCH another teacher class -> 404', patchOthers.status === 404, `got ${patchOthers.status}`);
      const adminPatch = await apiReq(adminCtx, 'PATCH', '/api/teacher/online-classes', { id: adminOc.id, status: 'Completed' });
      rec('online-classes PATCH by admin -> 200', adminPatch.status === 200, `got ${adminPatch.status}`);
    }

    // 8. Tests PATCH strict validation & edit persistence
    const createdTest = await apiReq(teacherCtx, 'POST', '/api/teacher/tests', {
      class_name: 'Class One-A',
      subject: 'English',
      test_date: '2026-12-22',
      title: TAG + ' Initial Title',
      total_marks: 25,
    });
    const tid = createdTest.json?.test?.id;
    rec('tests POST valid -> 201', createdTest.status === 201 && Boolean(tid), `status=${createdTest.status}`);
    if (tid) {
      createdIds.tests.push(tid);
      const badAvgStr = await apiReq(teacherCtx, 'PATCH', '/api/teacher/tests', { id: tid, avg_score: '' });
      rec('tests PATCH avg_score="" -> 400', badAvgStr.status === 400, `got ${badAvgStr.status}`);
      const badAvgBool = await apiReq(teacherCtx, 'PATCH', '/api/teacher/tests', { id: tid, avg_score: false });
      rec('tests PATCH avg_score=false -> 400', badAvgBool.status === 400, `got ${badAvgBool.status}`);
      const badPassPct = await apiReq(teacherCtx, 'PATCH', '/api/teacher/tests', { id: tid, pass_pct: 120 });
      rec('tests PATCH pass_pct=120 -> 400', badPassPct.status === 400, `got ${badPassPct.status}`);
      const goodEdit = await apiReq(teacherCtx, 'PATCH', '/api/teacher/tests', {
        id: tid,
        title: TAG + ' Updated Title',
        total_marks: 30,
        test_date: '2026-12-23',
      });
      rec('tests PATCH valid edit -> 200', goodEdit.status === 200 && goodEdit.json?.test?.title === TAG + ' Updated Title' && goodEdit.json?.test?.total_marks === 30, `status=${goodEdit.status}`);
    }

    // 9. Read-only Lockout enforcement (reads allowed, writes blocked with 403)
    await restPatch(`schools?id=eq.${SCH1}`, { status: 'Locked', lockout_mode: 'blur' });
    const lockRead = await apiReq(teacherCtx, 'GET', '/api/teacher/tests');
    rec('lockout (blur) teacher GET -> 200', lockRead.status === 200, `got ${lockRead.status}`);
    const lockWrite = await apiReq(teacherCtx, 'POST', '/api/teacher/diary', {
      class_name: 'Class One-A',
      subject: 'English',
      title: TAG + ' Locked Write',
      instructions: 'Should be blocked.',
    });
    rec('lockout (blur) teacher POST -> 403', lockWrite.status === 403, `got ${lockWrite.status}`);
  } finally {
    await cleanup().catch((e) => console.error('Cleanup error:', e.message));
    await Promise.all([anonCtx, teacherCtx, parentCtx, accountantCtx, adminCtx].filter(Boolean).map((c) => c.close().catch(() => {})));
    await browser.close();
  }

  const failed = results.filter((x) => !x).length;
  console.log(`\nTEACHER SECURITY & API SUITE: ${results.length - failed}/${results.length} passed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => {
  console.error('CRASH:', e);
  process.exit(2);
});
