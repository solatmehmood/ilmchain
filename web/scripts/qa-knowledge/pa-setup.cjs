// Parent QA fixture: QA-Test tenants with parents, children and known figures. LOCAL DB ONLY, service-client inserts (no mail).
// Snapshot first (qa-db.cjs snapshot --dir=<dir>), restore + verify with the same --dir after.
// Usage: SA_OUT=<scratch dir> APP_URL=http://localhost:3014 node scripts/qa-knowledge/pa-setup.cjs  -> writes <SA_OUT>/pa.json
const fs = require('fs'), path = require('path');
const L = require('./sa-lib.cjs'); const { sb } = L;
const must = (r, what) => { if (r.error) throw new Error(what + ': ' + r.error.message); return r.data; };
const pad = n => String(n).padStart(2, '0');
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date());
const day = n => new Date(Date.parse(today + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const month = today.slice(0, 7);
const FEATURES = { campuses: true, students: true, attendance: true, fees: true, expenses: true, ptm: true, complaints: true, guides: true, online: true, diary: true, testsched: true, testreports: true, exams: true, siblings: true, portal: true };
const OFF = { ...FEATURES, fees: false, diary: false, online: false, testsched: false, testreports: false, exams: false, complaints: false, ptm: false, guides: false };
async function school(slug, name, campuses, extra = {}) {
  const s = must(await sb.from('schools').insert({ name, slug, city: 'Lahore', country: 'Pakistan', principal_email: `qa-test-${slug}@ilmchain.test`, plan: 'Growth', status: 'Active', student_limit: 800, monthly_fee_pkr: 28000,
    enabled_roles: { group: true, admin: true, teacher: true, accountant: true, parent: true }, features: FEATURES, ...extra }).select('id').single(), 'school ' + slug);
  const ses = must(await sb.from('academic_sessions').insert({ school_id: s.id, name: '2026–27', start_date: '2026-04-01', end_date: '2027-03-31', is_default: true }).select('id').single(), 'session');
  const C = [];
  for (let i = 0; i < campuses.length; i++) {
    const c = must(await sb.from('campuses').insert({ school_id: s.id, slug: `campus-${i + 1}`, name: campuses[i], city: 'Lahore', head_name: `QA-Test Head ${i + 1}`, bank_name: `QA-Test Bank ${i + 1}`, bank_account_title: `QA-Test Fees ${i + 1}`, bank_account_no: `PK00QATEST000${i + 1}` }).select('id').single(), 'campus');
    must(await sb.from('discount_rules').insert({ school_id: s.id, campus_id: c.id, late_fine_pkr: 735 }), 'rules'); C.push(c.id);
  }
  return { id: s.id, slug, session: ses.id, campuses: C };
}
async function user(email, role, name, sch, campus, extra = {}) {
  const d = must(await sb.auth.admin.createUser({ email, password: L.TP, email_confirm: true, user_metadata: { full_name: name, role } }), 'user ' + email);
  must(await sb.from('profiles').insert({ id: d.user.id, school_id: sch, campus_id: campus, role, full_name: name, email, title: role, must_change_password: false, is_active: true, ...extra }), 'profile ' + email);
  return { id: d.user.id, email };
}
(async () => {
  const A = await school('qa-test-parent', 'QA-Test Parent School', ['QA-Test East', 'QA-Test West']);
  const B = await school('qa-test-parent-b', 'QA-Test Parent Other', ['QA-Test Foreign']);
  const K = await school('qa-test-parent-lock', 'QA-Test Parent Locked', ['QA-Test Locked Campus'], { status: 'Locked', lockout_mode: 'blur' });
  const O = await school('qa-test-parent-off', 'QA-Test Parent Modules Off', ['QA-Test Off Campus'], { features: OFF });
  const P = await school('qa-test-parent-noportal', 'QA-Test Parent No Portal', ['QA-Test NoPortal Campus'], { features: { ...FEATURES, portal: false } });
  const [c1, c2] = A.campuses, U = {};
  const add = async (k, ...a) => { U[k] = await user(...a); };
  await add('admin', 'qa-test-pa-admin@ilmchain.test', 'admin', 'QA-Test Admin East', A.id, c1);
  await add('accountant', 'qa-test-pa-acct@ilmchain.test', 'accountant', 'QA-Test Cashier Zed', A.id, c1);
  await add('teacher', 'qa-test-pa-teacher@ilmchain.test', 'teacher', 'QA-Test Teacher Noor', A.id, c1);
  await add('group', 'qa-test-pa-group@ilmchain.test', 'group', 'QA-Test Principal', A.id, null);
  await add('p1', 'qa-test-pa-p1@ilmchain.test', 'parent', 'QA-Test Parent One', A.id, c1);
  await add('p2', 'qa-test-pa-p2@ilmchain.test', 'parent', 'QA-Test Parent Two', A.id, c1);
  await add('pNone', 'qa-test-pa-none@ilmchain.test', 'parent', 'QA-Test Parent Nochild', A.id, c1);
  await add('pForced', 'qa-test-pa-forced@ilmchain.test', 'parent', 'QA-Test Parent Forced', A.id, c1, { must_change_password: true });
  await add('pInactive', 'qa-test-pa-inactive@ilmchain.test', 'parent', 'QA-Test Parent Inactive', A.id, c1, { is_active: false });
  await add('pB', 'qa-test-pa-b@ilmchain.test', 'parent', 'QA-Test Parent Foreign', B.id, B.campuses[0]);
  await add('pLock', 'qa-test-pa-lock@ilmchain.test', 'parent', 'QA-Test Parent Lock', K.id, K.campuses[0]);
  await add('pOff', 'qa-test-pa-off@ilmchain.test', 'parent', 'QA-Test Parent Off', O.id, O.campuses[0]);
  await add('pNoPortal', 'qa-test-pa-noportal@ilmchain.test', 'parent', 'QA-Test Parent NoPortal', P.id, P.campuses[0]);
  must(await sb.from('classes_sections').insert([
    { school_id: A.id, campus_id: c1, session_id: A.session, grade: 'Class One', section: 'A', room: 'R-1', capacity: 30, teacher_id: U.teacher.id },
    { school_id: A.id, campus_id: c2, session_id: A.session, grade: 'Class Two', section: 'W', room: 'R-9', capacity: 30 },
  ]), 'classes');
  const S = {};
  const stu = async (k, sch, campus, cls, roll, name, extra = {}) => {
    S[k] = must(await sb.from('students').insert({ admission_no: `QAPA-${k}`, school_id: sch.id, campus_id: campus, session_id: sch.session, class_name: cls, roll_no: roll, full_name: name, guardian_name: 'QA-Test Guardian ' + k, guardian_phone: '+92 300 2220000', ...extra }).select('id,admission_no,campus_id,class_name,full_name').single(), 'student ' + k);
  };
  await stu('S1', A, c1, 'Class One-A', 7, 'QA-Test Ayaan One');
  await stu('S2', A, c2, 'Class Two-W', 3, 'QA-Test Bisma Two');
  await stu('S3', A, c1, 'Class Ten-A', 4, 'QA-Test Danish Passedout', { is_active: false, status: 'passed_out' });
  await stu('S4', A, c1, 'Class One-A', 5, 'QA-Test Esha LEFTSCHOOL', { is_active: false, status: 'left' });
  await stu('S5', A, c1, 'Class One-A', 6, 'QA-Test Farhan OTHERFAMILY');
  await stu('SB', B, B.campuses[0], 'Class One-A', 1, 'QA-Test FOREIGN Child');
  await stu('SK', K, K.campuses[0], 'Class One-A', 1, 'QA-Test Locked Child');
  await stu('SO', O, O.campuses[0], 'Class One-A', 1, 'QA-Test Off Child');
  await stu('SP', P, P.campuses[0], 'Class One-A', 1, 'QA-Test NoPortal Child');
  const link = (p, k, sch) => ({ parent_id: U[p].id, student_id: S[k].id, school_id: sch.id });
  must(await sb.from('parent_students').insert([link('p1', 'S1', A), link('p1', 'S2', A), link('p1', 'S3', A), link('p1', 'S4', A), link('p2', 'S5', A), link('pB', 'SB', B), link('pLock', 'SK', K), link('pOff', 'SO', O), link('pNoPortal', 'SP', P), link('pForced', 'S1', A), link('pInactive', 'S1', A)]), 'links');
  const scope = (k) => ({ school_id: A.id, campus_id: S[k].campus_id, session_id: A.session, student_id: S[k].id });
  // S1 attendance this month: 10 rows = 7 Present, 1 Late, 2 Absent -> 80%. Dates are the last 10 days that stay inside the month.
  const att = ['Present', 'Present', 'Present', 'Present', 'Present', 'Present', 'Present', 'Late', 'Absent', 'Absent'];
  must(await sb.from('attendance').insert(att.map((status, i) => ({ ...scope('S1'), att_date: `${month}-${pad(i + 1)}`, status }))), 'attendance');
  must(await sb.from('attendance').insert({ ...scope('S5'), att_date: `${month}-03`, status: 'Absent', note: 'OTHERFAMILY note' }), 'attendance S5');
  const mark = (k, term, subject, o, t, grade, remark = '') => ({ ...scope(k), term, subject, obtained_marks: o, total_marks: t, grade, remark });
  must(await sb.from('exam_marks').insert([
    mark('S1', 'First Term', 'English', 39, 100, 'F'), mark('S1', 'First Term', 'Mathematics', 40, 100, 'D'), mark('S1', 'First Term', 'Science', 49, 100, 'D', 'QA-Test real teacher remark'),
    mark('S1', 'First Term', 'Urdu', 50, 100, 'D'), mark('S1', 'Mid-Term', 'Computer', 18, 40, 'D'), mark('S1', 'Mid-Term', 'Islamiyat', 45, 50, 'A+'),
    mark('S1', 'Final Term', 'History', 25, 25, 'A+'), mark('S5', 'First Term', 'OTHERFAMILY subject', 99, 100, 'A+'),
  ]), 'marks');
  const ch = (k, n, m, due, paid, status) => ({ ...scope(k), challan_no: n, billing_month: m, due_date: due, tuition_pkr: 12345, activity_pkr: 0, computer_pkr: 0, paid_pkr: paid, status });
  const prev = day(-35).slice(0, 7);
  const C = must(await sb.from('fee_challans').insert([ch('S1', 'QAPA-CH-1', prev, prev + '-10', 12345, 'Paid'), ch('S1', 'QAPA-CH-2', month, day(9), 0, 'Unpaid'), ch('S1', 'QAPA-CH-3', day(-66).slice(0, 7), day(-55), 5000, 'Partial'), ch('S2', 'QAPA-CH-4', month, day(5), 0, 'Unpaid'), ch('S5', 'QAPA-CH-OTHER', month, day(5), 0, 'Unpaid')]).select('id,challan_no'), 'challans');
  const cid = n => C.find(x => x.challan_no === n).id;
  must(await sb.from('fee_payments').insert([{ ...scope('S1'), receipt_no: 'QAPA-RC-1', challan_id: cid('QAPA-CH-1'), paid_date: prev + '-08', amount_pkr: 12345, method: 'Cash', recorded_by: U.accountant.id }, { ...scope('S1'), receipt_no: 'QAPA-RC-2', challan_id: cid('QAPA-CH-3'), paid_date: day(-50), amount_pkr: 5000, method: 'Bank Transfer', recorded_by: U.accountant.id, reference: 'QA-REF-77' }]), 'payments');
  const cls = (campus, cn) => ({ school_id: A.id, campus_id: campus, session_id: A.session, class_name: cn });
  must(await sb.from('diary_entries').insert([
    { ...cls(c1, 'Class One-A'), subject: 'English', entry_date: today, title: 'QA-Test Homework nouns', instructions: 'QA-Test do page 42', entry_type: 'Homework', due_date: day(2), posted_by: U.teacher.id },
    { ...cls(c1, 'Class One-A'), subject: 'Science', entry_date: day(-1), title: 'QA-Test Notice lab coat', instructions: 'QA-Test bring a lab coat', entry_type: 'Notice', posted_by: U.teacher.id },
    { ...cls(c1, 'Class One-A'), subject: 'Mathematics', entry_date: day(-2), title: 'QA-Test Diary fractions', instructions: 'QA-Test we covered fractions', entry_type: 'Diary', posted_by: U.teacher.id },
    { ...cls(c2, 'Class Two-W'), subject: 'Urdu', entry_date: today, title: 'QA-Test WESTONLY diary', instructions: 'QA-Test west', entry_type: 'Homework' },
  ]), 'diary');
  const oc = (subject, date, time, status, dur) => ({ ...cls(c1, 'Class One-A'), subject, teacher_id: U.teacher.id, class_date: date, class_time: time, platform: 'Zoom', meeting_url: 'https://zoom.us/j/123456', status, duration_min: dur });
  must(await sb.from('online_classes').insert([oc('QA-Test Midnight', day(-1), '23:50', 'Scheduled', 40), oc('QA-Test Future', day(3), '10:00', 'Scheduled', 45), oc('QA-Test Past', day(-6), '10:00', 'Completed', 40), oc('QA-Test Cancelled', day(2), '11:00', 'Cancelled', 40)]), 'online');
  const tt = (subject, title, d, st, extra = {}) => ({ ...cls(c1, 'Class One-A'), subject, test_date: d, title, total_marks: 25, status: st, ...extra });
  must(await sb.from('tests').insert([tt('English', 'QA-Test Upcoming quiz', day(4), 'Scheduled', { test_type: 'Quiz', start_time: '11:15', duration_min: 35, topics: 'QA-Test topic nouns' }), tt('Mathematics', 'QA-Test Completed unit', day(-7), 'Completed', { avg_score: 19, pass_pct: 80, test_type: 'Unit Test' })]), 'tests');
  const issue = (p, name, subj, resp, st) => ({ school_id: A.id, campus_id: c1, reporter_id: U[p].id, reporter_name: name, reporter_role: 'parent', type: 'Complaint', subject: subj, detail: subj + ' detail', status: st, official_response: resp });
  must(await sb.from('issues').insert([issue('p1', 'QA-Test Parent One', 'QA-Test P1 gate traffic', 'QA-Test we will stagger pickup', 'In Review'), issue('p2', 'QA-Test Parent Two', 'QA-Test OTHERFAMILY complaint', '', 'Open')]), 'issues');
  must(await sb.from('notices').insert([
    { school_id: A.id, title: 'QA-Test Sports day for parents', summary: 'QA-Test come along', event_date: day(6), audience: 'Parents Only' },
    { school_id: A.id, title: 'QA-Test STAFFONLY meeting', summary: 'QA-Test staff', event_date: day(6), audience: 'All Staff' },
    { school_id: A.id, campus_id: c2, title: 'QA-Test WESTNOTICE', summary: 'QA-Test west campus only', event_date: day(6), audience: 'Parents Only' },
  ]), 'notices');
  const ptm = (id, cn, sids, agenda, status, mode, d) => ({ id, date: d, start: '10:00', end: '10:30', cls: cn, teacher: 'QA-Test Teacher Noor', sids, mode, venue: mode === 'Online' ? '' : 'QA-Test Room 4', link: mode === 'Online' ? 'https://meet.google.com/qa-test' : '', agenda, notes: status === 'Completed' ? 'QA-Test outcome note' : '', status });
  must(await sb.from('platform_settings').insert({ key: `ptms:${A.id}:${c1}`, value: [ptm('qa-ptm-1', 'Class One-A', ['QAPA-S1', 'QAPA-S5'], 'QA-Test online progress', 'Upcoming', 'Online', day(3)), ptm('qa-ptm-2', 'Class One-A', ['QAPA-S5'], 'QA-Test OTHERFAMILY meeting', 'Upcoming', 'In person', day(3)), ptm('qa-ptm-3', 'Class One-A', [], 'QA-Test classwide past', 'Completed', 'In person', day(-9)), ptm('qa-ptm-4', 'Class One-A', ['QAPA-S1'], 'QA-Test cancelled meet', 'Cancelled', 'In person', day(5))] }), 'ptms');
  // Modules-off school: rows that must not reach the parent once the module is off.
  const o = { school_id: O.id, campus_id: O.campuses[0], session_id: O.session, student_id: S.SO.id };
  must(await sb.from('fee_challans').insert({ ...o, challan_no: 'QAPA-CH-OFF', billing_month: month, due_date: day(5), tuition_pkr: 999, activity_pkr: 0, computer_pkr: 0, paid_pkr: 0, status: 'Unpaid' }), 'challan off');
  must(await sb.from('exam_marks').insert({ ...o, term: 'First Term', subject: 'QA-Test OFF subject', obtained_marks: 60, total_marks: 100, grade: 'C' }), 'marks off');
  const out = { app: L.APP, password: L.TP, today, month, prev, A, B, K, O, P, U, S };
  fs.writeFileSync(path.join(L.OUT, 'pa.json'), JSON.stringify(out, null, 1));
  console.log('PA SETUP OK', { today, month, users: Object.keys(U).length, students: Object.keys(S).length });
})().catch(e => { console.error('PA SETUP FAIL', e.message); process.exit(1); });
