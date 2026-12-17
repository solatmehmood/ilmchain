// School Admin QA fixture: QA-Test tenants with users and known figures, LOCAL DB ONLY, direct service-client inserts (no mail).
// Take a snapshot first (qa-db.cjs snapshot) and restore it after. Usage: SA_OUT=<scratch dir> node scripts/qa-knowledge/ad-setup.cjs  -> writes <SA_OUT>/ad.json
const fs = require('fs'), path = require('path');
const L = require('./sa-lib.cjs'); const { sb } = L;
const must = (r, what) => { if (r.error) throw new Error(what + ': ' + r.error.message); return r.data; };
const pad = n => String(n).padStart(2, '0');
const now = new Date(), today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`, month = today.slice(0, 7);
const prev = (() => { const d = new Date(now.getFullYear(), now.getMonth() - 1, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; })();
const FEATURES = { campuses: true, students: true, attendance: true, fees: true, expenses: true, ptm: true, complaints: true, guides: true, online: true, diary: true, testsched: true, testreports: true, exams: true, siblings: true };
async function school(slug, name, campuses, extra = {}) {
  const s = must(await sb.from('schools').insert({ name, slug, city: 'Lahore', country: 'Pakistan', principal_email: `qa-test-${slug}@ilmchain.test`, plan: 'Growth', status: 'Active', student_limit: 800, monthly_fee_pkr: 28000,
    enabled_roles: { group: true, admin: true, teacher: true, accountant: true, parent: true }, features: FEATURES, ...extra }).select('id').single(), 'school ' + slug);
  const ses = must(await sb.from('academic_sessions').insert({ school_id: s.id, name: '2026–27', start_date: '2026-04-01', end_date: '2027-03-31', is_default: true }).select('id').single(), 'session');
  const C = [];
  for (let i = 0; i < campuses.length; i++) {
    const c = must(await sb.from('campuses').insert({ school_id: s.id, slug: `campus-${i + 1}`, name: campuses[i], city: 'Lahore', head_name: `QA-Test Head ${i + 1}`, created_at: new Date(Date.now() - 100000 + i * 1000).toISOString() }).select('id').single(), 'campus');
    must(await sb.from('discount_rules').insert({ school_id: s.id, campus_id: c.id }), 'rules'); C.push(c.id);
  }
  return { id: s.id, slug, session: ses.id, campuses: C };
}
async function user(email, role, name, sch, campus, extra = {}) {
  const d = must(await sb.auth.admin.createUser({ email, password: L.TP, email_confirm: true, user_metadata: { full_name: name, role } }), 'user ' + email);
  must(await sb.from('profiles').insert({ id: d.user.id, school_id: sch, campus_id: campus, role, full_name: name, email, title: role, must_change_password: false, is_active: true, ...extra }), 'profile ' + email);
  return { id: d.user.id, email };
}
(async () => {
  const A = await school('qa-test-admin', 'QA-Test Admin School', ['QA-Test East', 'QA-Test West']);
  const B = await school('qa-test-admin-b', 'QA-Test Other School', ['QA-Test Foreign']);
  const K = await school('qa-test-admin-lock', 'QA-Test Locked School', ['QA-Test Locked Campus'], { status: 'Locked', lockout_mode: 'blur' });
  const O = await school('qa-test-admin-off', 'QA-Test Modules Off', ['QA-Test Off Campus'], { features: { ...FEATURES, expenses: false, complaints: false, siblings: false, testsched: false, ptm: false, students: false } });
  const E = await school('qa-test-admin-new', 'QA-Test Empty School', ['QA-Test Empty Campus']);
  const [c1, c2] = A.campuses, U = {};
  const add = async (k, ...a) => { U[k] = await user(...a); };
  await add('admin', 'qa-test-ad-admin1@ilmchain.test', 'admin', 'QA-Test Admin East', A.id, c1);
  await add('admin2', 'qa-test-ad-admin2@ilmchain.test', 'admin', 'QA-Test Admin West', A.id, c2);
  await add('accountant', 'qa-test-ad-acct@ilmchain.test', 'accountant', 'QA-Test Accountant', A.id, c1);
  await add('teacher', 'qa-test-ad-teacher@ilmchain.test', 'teacher', 'QA-Test Teacher', A.id, c1);
  await add('teacher2', 'qa-test-ad-teacher2@ilmchain.test', 'teacher', 'QA-Test Teacher West', A.id, c2);
  await add('parent', 'qa-test-ad-parent@ilmchain.test', 'parent', 'QA-Test Parent', A.id, c1);
  await add('group', 'qa-test-ad-group@ilmchain.test', 'group', 'QA-Test Principal', A.id, null);
  await add('forced', 'qa-test-ad-forced@ilmchain.test', 'admin', 'QA-Test Admin Forced', A.id, c1, { must_change_password: true });
  await add('inactive', 'qa-test-ad-inactive@ilmchain.test', 'admin', 'QA-Test Admin Inactive', A.id, c1, { is_active: false });
  await add('adminB', 'qa-test-ad-admin-b@ilmchain.test', 'admin', 'QA-Test Admin B', B.id, B.campuses[0]);
  await add('teacherB', 'qa-test-ad-teacher-b@ilmchain.test', 'teacher', 'QA-Test Teacher B', B.id, B.campuses[0]);
  await add('adminLock', 'qa-test-ad-admin-lock@ilmchain.test', 'admin', 'QA-Test Admin Locked', K.id, K.campuses[0]);
  await add('adminOff', 'qa-test-ad-admin-off@ilmchain.test', 'admin', 'QA-Test Admin Off', O.id, O.campuses[0]);
  await add('adminNew', 'qa-test-ad-admin-new@ilmchain.test', 'admin', 'QA-Test Admin New', E.id, E.campuses[0]);
  const cls = must(await sb.from('classes_sections').insert([
    { school_id: A.id, campus_id: c1, session_id: A.session, grade: 'Class One', section: 'A', room: 'R-1', capacity: 30, teacher_id: U.teacher.id },
    { school_id: A.id, campus_id: c1, session_id: A.session, grade: 'Class Two', section: 'A', room: 'R-2', capacity: 30 },
    { school_id: A.id, campus_id: c2, session_id: A.session, grade: 'Class One', section: 'W', room: 'R-9', capacity: 30, teacher_id: U.teacher2.id },
  ]).select('id,campus_id'), 'classes');
  must(await sb.from('fee_structures').insert([c1, c1, c2].map((c, i) => ({ school_id: A.id, campus_id: c, session_id: A.session, grade: i === 1 ? 'Class Two' : 'Class One', tuition_pkr: 10000, activity_pkr: 0, computer_pkr: 0 }))), 'fees');
  const students = [];
  for (let i = 0; i < 17; i++) {
    const east = i < 12, ci = i < 8 ? 0 : i < 12 ? 1 : 2;
    students.push({ admission_no: `QAAD-${i + 1}`, school_id: A.id, campus_id: east ? c1 : c2, session_id: A.session, class_id: cls[ci].id, class_name: ['Class One-A', 'Class Two-A', 'Class One-W'][ci], roll_no: i + 1, full_name: `QA-Test Student ${pad(i + 1)}${east ? '' : ' WESTONLY'}`, guardian_name: i < 2 ? 'QA-Test Shared Guardian' : `QA-Test Guardian ${i + 1}`, guardian_phone: i < 2 ? '+92 300 1112233' : `+92 300 22200${pad(i)}`, guardian_email: `qa-test-guardian${i + 1}@ilmchain.test`, admitted_on: month + '-02' });
  }
  const S = must(await sb.from('students').insert(students).select('id,campus_id'), 'students');
  must(await sb.from('parent_students').insert({ parent_id: U.parent.id, student_id: S[0].id, school_id: A.id }), 'link');
  // East, current month: 12 challans x 10,000 = 120,000 billed; 7 paid in full + 1 partial 4,000 = 74,000 collected. West: 5 x 10,000, 2 paid.
  const ch = S.map((s, i) => { const paid = i < 7 || i === 12 || i === 13 ? 10000 : i === 7 ? 4000 : 0; return { challan_no: `QAAD-CH-${i + 1}`, school_id: A.id, campus_id: s.campus_id, session_id: A.session, student_id: s.id, billing_month: month, due_date: month + '-28', tuition_pkr: 10000, activity_pkr: 0, computer_pkr: 0, paid_pkr: paid, status: paid === 10000 ? 'Paid' : paid ? 'Partial' : 'Unpaid' }; });
  must(await sb.from('fee_challans').insert(ch), 'challans');
  // Today: East 10 present, 2 absent. West 5 present.
  must(await sb.from('attendance').insert(S.map((s, i) => ({ school_id: A.id, campus_id: s.campus_id, session_id: A.session, student_id: s.id, att_date: today, status: i === 10 || i === 11 ? 'Absent' : 'Present' }))), 'attendance');
  const ex = (c, m, t, amt) => ({ school_id: A.id, campus_id: c, session_id: A.session, expense_month: m, expense_date: m + '-05', category: 'Utilities', title: t, amount_pkr: amt, status: 'Paid' });
  must(await sb.from('expenses').insert([ex(c1, month, 'QA-Test Electricity East', 40000), ex(c1, month, 'QA-Test Water East', 5000), ex(c1, prev, 'QA-Test Electricity East previous', 9000), ex(c2, month, 'QA-Test Electricity WESTONLY', 15000)]), 'expenses');
  must(await sb.from('assets').insert([{ school_id: A.id, campus_id: c1, name: 'QA-Test Projector East', category: 'Electronics', qty: 1, value_pkr: 120000 }, { school_id: A.id, campus_id: c2, name: 'QA-Test Bus WESTONLY', category: 'Vehicles', qty: 1, value_pkr: 900000 }]), 'assets');
  const day = n => { const d = new Date(now.getTime() + n * 864e5); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const tt = (c, cn, t, d, st, extra = {}) => ({ school_id: A.id, campus_id: c, session_id: A.session, class_name: cn, subject: 'Mathematics', test_date: d, title: t, total_marks: 25, status: st, ...extra });
  must(await sb.from('tests').insert([tt(c1, 'Class One-A', 'QA-Test Quiz Upcoming', day(2), 'Scheduled'), tt(c1, 'Class Two-A', 'QA-Test Quiz Done', day(-5), 'Completed', { avg_score: 20, pass_pct: 75 }), tt(c2, 'Class One-W', 'QA-Test Quiz WESTONLY', day(2), 'Scheduled')]), 'tests');
  must(await sb.from('exam_marks').insert([0, 1, 2].map(i => ({ school_id: A.id, campus_id: c1, session_id: A.session, student_id: S[i].id, term: 'Term 1', subject: 'Mathematics', obtained_marks: [90, 70, 40][i], total_marks: 100 }))), 'marks');
  // Online classes today: one started 10 minutes ago (should be Live), one starting in 3 hours (should be Scheduled).
  const at = min => { const d = new Date(now.getTime() + min * 6e4), h = d.getHours(); return `${pad(h % 12 || 12)}:${pad(d.getMinutes())} ${h < 12 ? 'AM' : 'PM'}`; };
  const oc = (subj, min) => ({ school_id: A.id, campus_id: c1, session_id: A.session, class_name: 'Class One-A', subject: subj, teacher_id: U.teacher.id, class_date: today, class_time: at(min), platform: 'Zoom', meeting_url: 'https://zoom.us/j/123', attendees_count: 6, status: 'Scheduled' });
  must(await sb.from('online_classes').insert([oc('QA-Test Started 10 min ago', -10), oc('QA-Test Starts in 3 hours', 180)]), 'online');
  const is = (c, u, role, type, subj, st) => ({ school_id: A.id, campus_id: c, reporter_id: u.id, reporter_name: 'QA-Test ' + role, reporter_role: role, type, subject: subj, detail: subj + ' detail text', status: st });
  const I = must(await sb.from('issues').insert([is(c1, U.parent, 'parent', 'Complaint', 'QA-Test Gate congestion', 'Open'), is(c1, U.teacher, 'teacher', 'Suggestion', 'QA-Test Lab slot', 'In Review'), is(c2, U.admin2, 'admin', 'Feedback', 'QA-Test Good buses WESTONLY', 'Open')]).select('id,campus_id'), 'issues');
  must(await sb.from('students').insert({ admission_no: 'QAADB-1', school_id: B.id, campus_id: B.campuses[0], session_id: B.session, class_name: 'Class One-A', roll_no: 1, full_name: 'QA-Test FOREIGN Student', guardian_name: 'QA-Test FOREIGN Guardian', guardian_phone: '+92 300 9990000' }), 'student B');
  const bi = must(await sb.from('issues').insert({ school_id: B.id, campus_id: B.campuses[0], reporter_id: U.teacherB.id, reporter_name: 'QA-Test foreign', reporter_role: 'teacher', type: 'Complaint', subject: 'QA-Test FOREIGN issue', detail: 'must never be visible to school A', status: 'Open' }).select('id').single(), 'issue B');
  const out = { app: L.APP, password: L.TP, today, month, prev, A, B, K, O, E, U, students: S, classes: cls, issues: I, foreignIssue: bi.id };
  fs.writeFileSync(path.join(L.OUT, 'ad.json'), JSON.stringify(out, null, 1));
  console.log('AD SETUP OK', { today, month, prev, students: S.length, challans: ch.length });
})().catch(e => { console.error('AD SETUP FAIL', e.message); process.exit(1); });
