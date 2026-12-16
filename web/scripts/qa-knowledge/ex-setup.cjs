// Executive Principal QA fixture: two QA-Test tenants with users and known figures, LOCAL DB ONLY, direct service-client inserts (no mail).
// Take a snapshot first (qa-db.cjs snapshot) and restore it after. Usage: SA_OUT=<scratch dir> node scripts/qa-knowledge/ex-setup.cjs  -> writes <SA_OUT>/ex.json
const fs = require('fs'), path = require('path');
const L = require('./sa-lib.cjs'); const { sb } = L;
const must = (r, what) => { if (r.error) throw new Error(what + ': ' + r.error.message); return r.data; };
const today = new Date().toISOString().slice(0, 10), month = today.slice(0, 7);
const prev = (() => { const d = new Date(today + 'T12:00:00Z'); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - 1); return d.toISOString().slice(0, 7); })();
async function school(slug, name, campuses) {
  const s = must(await sb.from('schools').insert({ name, slug, city: 'Lahore', country: 'Pakistan', principal_email: `qa-test-${slug}@ilmchain.test`, plan: 'Growth', status: 'Active', student_limit: 800, monthly_fee_pkr: 28000,
    enabled_roles: { group: true, admin: true, teacher: true, accountant: true, parent: true }, features: { campuses: true, students: true, attendance: true, fees: true, expenses: true, ptm: true, complaints: true, guides: true, online: true, diary: true, testsched: true, testreports: true, exams: true, siblings: true } }).select('id').single(), 'school');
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
  const A = await school('qa-test-exec', 'QA-Test Exec School', ['QA-Test North', 'QA-Test South']);
  const B = await school('qa-test-exec-b', 'QA-Test Other School', ['QA-Test Foreign']);
  const [c1, c2] = A.campuses, U = {};
  const add = async (k, ...a) => { U[k] = await user(...a); };
  await add('group', 'qa-test-ex-group@ilmchain.test', 'group', 'QA-Test Principal', A.id, null);
  await add('admin', 'qa-test-ex-admin1@ilmchain.test', 'admin', 'QA-Test Admin North', A.id, c1);
  await add('admin2', 'qa-test-ex-admin2@ilmchain.test', 'admin', 'QA-Test Admin South', A.id, c2);
  await add('accountant', 'qa-test-ex-acct@ilmchain.test', 'accountant', 'QA-Test Accountant', A.id, c1);
  await add('teacher', 'qa-test-ex-teacher@ilmchain.test', 'teacher', 'QA-Test Teacher', A.id, c1);
  await add('parent', 'qa-test-ex-parent@ilmchain.test', 'parent', 'QA-Test Parent', A.id, c1);
  await add('forced', 'qa-test-ex-forced@ilmchain.test', 'group', 'QA-Test Principal Forced', A.id, null, { must_change_password: true });
  await add('groupB', 'qa-test-ex-group-b@ilmchain.test', 'group', 'QA-Test Principal B', B.id, null);
  await add('teacherB', 'qa-test-ex-teacher-b@ilmchain.test', 'teacher', 'QA-Test Teacher B', B.id, B.campuses[0]);
  const students = [];
  for (let i = 0; i < 15; i++) students.push({ admission_no: `QAEX-${i + 1}`, school_id: A.id, campus_id: i < 10 ? c1 : c2, session_id: A.session, class_name: 'Class One-A', roll_no: i + 1, full_name: `QA-Test Student ${i + 1}`, guardian_name: 'QA-Test Guardian', guardian_email: `qa-test-guardian${i + 1}@ilmchain.test` });
  const S = must(await sb.from('students').insert(students).select('id,campus_id'), 'students');
  must(await sb.from('parent_students').insert({ parent_id: U.parent.id, student_id: S[0].id, school_id: A.id }), 'link');
  // current month: every student billed 10,000; North: 6 of 10 paid in full, South: 2 of 5. Previous month: North only, 3 students, all paid.
  const ch = S.map((s, i) => { const paid = s.campus_id === c1 ? i < 6 : i < 12; return { challan_no: `QAEX-CH-${i + 1}`, school_id: A.id, campus_id: s.campus_id, session_id: A.session, student_id: s.id, billing_month: month, due_date: month + '-28', tuition_pkr: 10000, activity_pkr: 0, computer_pkr: 0, paid_pkr: paid ? 10000 : 0, status: paid ? 'Paid' : 'Unpaid' }; });
  for (let i = 0; i < 3; i++) ch.push({ challan_no: `QAEX-CH-P${i + 1}`, school_id: A.id, campus_id: c1, session_id: A.session, student_id: S[i].id, billing_month: prev, due_date: prev + '-10', tuition_pkr: 7000, activity_pkr: 0, computer_pkr: 0, paid_pkr: 7000, status: 'Paid' });
  must(await sb.from('fee_challans').insert(ch), 'challans');
  must(await sb.from('attendance').insert(S.map((s, i) => ({ school_id: A.id, campus_id: s.campus_id, session_id: A.session, student_id: s.id, att_date: today, status: i === 9 || i === 14 ? 'Absent' : 'Present' }))), 'attendance');
  const ex = (c, m, t, amt) => ({ school_id: A.id, campus_id: c, session_id: A.session, expense_month: m, expense_date: m + '-05', category: 'Utilities', title: t, amount_pkr: amt, status: 'Paid' });
  must(await sb.from('expenses').insert([ex(c1, month, 'QA-Test Electricity North', 40000), ex(c2, month, 'QA-Test Electricity South', 15000), ex(c1, prev, 'QA-Test Electricity North previous', 9000)]), 'expenses');
  must(await sb.from('assets').insert({ school_id: A.id, campus_id: c1, name: 'QA-Test Projector', category: 'Electronics', qty: 1, value_pkr: 120000 }), 'asset');
  const is = (c, u, role, type, subj, st) => ({ school_id: A.id, campus_id: c, reporter_id: u.id, reporter_name: 'QA-Test ' + role, reporter_role: role, type, subject: subj, detail: subj + ' detail text', status: st });
  must(await sb.from('issues').insert([is(c1, U.parent, 'parent', 'Complaint', 'QA-Test Gate congestion', 'Open'), is(c1, U.teacher, 'teacher', 'Suggestion', 'QA-Test Lab slot', 'In Review'), is(c2, U.admin2, 'admin', 'Feedback', 'QA-Test Good buses', 'Resolved')]), 'issues');
  const bi = must(await sb.from('issues').insert({ school_id: B.id, campus_id: B.campuses[0], reporter_id: U.teacherB.id, reporter_name: 'QA-Test foreign', reporter_role: 'teacher', type: 'Complaint', subject: 'QA-Test FOREIGN issue', detail: 'must never be visible to school A', status: 'Open' }).select('id').single(), 'issue B');
  must(await sb.from('notices').insert([{ school_id: A.id, campus_id: null, kind: 'Notice', title: 'QA-Test All campus notice', event_date: today, audience: 'All Staff', summary: 'seed all' }, { school_id: B.id, campus_id: null, kind: 'Notice', title: 'QA-Test FOREIGN notice', event_date: today, audience: 'All Staff', summary: 'must never be visible to school A' }]), 'notices');
  const out = { app: L.APP, password: L.TP, today, month, prev, A, B, U, foreignIssue: bi.id };
  fs.writeFileSync(path.join(L.OUT, 'ex.json'), JSON.stringify(out, null, 1));
  console.log('EX SETUP OK', { today, month, prev, students: S.length, challans: ch.length });
})().catch(e => { console.error('EX SETUP FAIL', e.message); process.exit(1); });
