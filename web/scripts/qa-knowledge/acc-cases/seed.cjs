// Small school with round figures so every expected number can be worked out by hand.
// Usage: SA_OUT=<dir> node scripts/qa-knowledge/acc-cases/seed.cjs   (remove with cleanup.cjs)
const fs = require('fs'), path = require('path');
const { L, sb, must, SLUG } = require('./lib.cjs');
const FEATURES = { campuses: true, students: true, attendance: true, fees: true, expenses: true, ptm: true, complaints: true, guides: true, assistant: true };
(async () => {
  const s = must(await sb.from('schools').insert({ name: 'QA Accounts School', slug: SLUG, city: 'Lahore', country: 'Pakistan', principal_email: 'qa-acc-office@ilmchain.test', status: 'Active', monthly_fee_pkr: 1000,
    enabled_roles: { group: true, admin: true, teacher: true, accountant: true, parent: true }, features: FEATURES }).select('id').single(), 'school');
  const ses = must(await sb.from('academic_sessions').insert({ school_id: s.id, name: '2026–27', start_date: '2026-04-01', end_date: '2027-03-31', is_default: true }).select('id').single(), 'session');
  const out = { school: s.id, session: ses.id, campus: [], users: {}, students: {} };
  for (const [i, name] of ['Main Campus', 'Second Campus'].entries()) {
    const c = must(await sb.from('campuses').insert({ school_id: s.id, slug: `campus-${i + 1}`, name, city: 'Lahore' }).select('id').single(), 'campus');
    must(await sb.from('discount_rules').insert({ school_id: s.id, campus_id: c.id }), 'rules'); out.campus.push(c.id);
  }
  const [c1, c2] = out.campus;
  const users = [['owner', 'group', 'Owner QA', null], ['acct', 'accountant', 'Accountant QA', c1], ['acct2', 'accountant', 'Other Accountant', c2], ['admin', 'admin', 'Admin QA', c1],
    ['t1', 'teacher', 'Teacher One', c1], ['t2', 'teacher', 'Teacher Two', c1], ['t3', 'teacher', 'Teacher Far', c2], ['parent', 'parent', 'Guardian One', c1]];
  for (const [key, role, name, campus] of users) {
    const email = `qa-acc-${key}@ilmchain.test`;
    const u = must(await sb.auth.admin.createUser({ email, password: L.TP, email_confirm: true, user_metadata: { full_name: name, role } }), 'user ' + key);
    must(await sb.from('profiles').insert({ id: u.user.id, school_id: s.id, campus_id: campus, role, full_name: name, email, title: role, must_change_password: false, is_active: true }), 'profile ' + key);
    out.users[key] = { id: u.user.id, email, name };
  }
  const classes = [[c1, 'Class One', 'A', 't1', 4], [c1, 'Class Two', 'A', 't2', 3], [c2, 'Class One', 'A', 't3', 2]];
  must(await sb.from('fee_structures').insert([[c1, 'Class One', 5000, 500, 0], [c1, 'Class Two', 6000, 500, 400], [c2, 'Class One', 4000, 0, 0]].map(([campus_id, grade, tuition_pkr, activity_pkr, computer_pkr]) => ({ school_id: s.id, campus_id, session_id: ses.id, grade, tuition_pkr, activity_pkr, computer_pkr }))), 'fees');
  let n = 0;
  for (const [campus, grade, section, teacher, count] of classes) {
    const cls = must(await sb.from('classes_sections').insert({ school_id: s.id, campus_id: campus, session_id: ses.id, grade, section, capacity: 30, teacher_id: out.users[teacher].id }).select('id').single(), 'class');
    for (let r = 1; r <= count; r++) {
      n++;
      const st = must(await sb.from('students').insert({ admission_no: `ACC-${n}`, school_id: s.id, campus_id: campus, session_id: ses.id, class_id: cls.id, class_name: `${grade}-${section}`, roll_no: r, full_name: `Student ${n}`, guardian_name: `Guardian ${n}`, guardian_phone: '+92 300 0000000', guardian_email: `qa-acc-g${n}@ilmchain.test`, admitted_on: '2026-04-05' }).select('id').single(), 'student');
      out.students[`ACC-${n}`] = st.id;
    }
  }
  must(await sb.from('parent_students').insert({ parent_id: out.users.parent.id, student_id: out.students['ACC-1'], school_id: s.id }), 'link');
  // Teacher One, this month: 3 absent, 4 late, 1 leave, 5 present.
  const marks = ['A', 'A', 'A', 'L', 'L', 'L', 'L', 'Lv', 'P', 'P', 'P', 'P', 'P'];
  must(await sb.from('staff_attendance').insert(marks.map((status, i) => ({ school_id: s.id, campus_id: c1, staff_id: out.users.t1.id, attendance_date: `2026-12-${String(i + 1).padStart(2, '0')}`, status }))), 'attendance');
  fs.mkdirSync(L.OUT, { recursive: true });
  fs.writeFileSync(path.join(L.OUT, 'acc.json'), JSON.stringify(out, null, 1));
  console.log('seeded', s.id, 'students', n);
})().catch((e) => { console.error('SEED FAIL', e.message); process.exit(1); });
