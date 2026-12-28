// School Owner · security, payroll and staff API rules. LOCAL DB ONLY. Env: QA_SLUG, QA_PREFIX, OTHER_SLUG (second seeded school).
const K = require('../ad-cases/lib.cjs'); const S = K.suite('so-sec');
const P = process.env.QA_PREFIX || 'qa-cg';
(async () => {
  const { sb, must } = K; const G = await K.session(`${P}-owner@ilmchain.test`); const sid = await K.school(); const ses = (await K.sessionId()).id;
  const call = (who, m, r, b) => K.api(who.ctx, m, '/api/' + r, b);
  const oid = must(await sb.from('schools').select('id').eq('slug', process.env.OTHER_SLUG).single(), 'o').id;
  const ocamp = must(await sb.from('campuses').select('id,name,city').eq('school_id', oid).limit(1), 'oc')[0];
  const oses = must(await sb.from('academic_sessions').select('id').eq('school_id', oid).eq('is_default', true).single(), 'os').id;
  const camp = await K.campus();
  const mk = async (email, school, campus, role, name) => { const had = (await sb.from('profiles').select('id').eq('email', email).maybeSingle()).data; if (had) return had.id; const d = must(await sb.auth.admin.createUser({ email, password: K.L.TP, email_confirm: true, user_metadata: { full_name: name, role } }), 'u'); must(await sb.from('profiles').insert({ id: d.user.id, school_id: school, campus_id: campus, role, full_name: name, email, title: role, must_change_password: false, is_active: true }).select('id'), 'p'); return d.user.id; };
  const otherTeacher = await mk(`${P}-other-teacher@ilmchain.test`, oid, ocamp.id, 'teacher', 'QA Other Teacher');
  const slip = async (school, campus, session, staff, no) => must(await sb.from('payroll_slips').insert({ slip_no: no, school_id: school, campus_id: campus, session_id: session, staff_id: staff, payroll_month: '2026-12', base_salary_pkr: 40000, net_payable_pkr: 40000, status: 'Draft' }).select('id').single(), 'slip').id;
  await sb.from('payroll_slips').delete().like('slip_no', 'QA-SO-%');
  const teacher = must(await sb.from('profiles').select('id,email,full_name').eq('email', `${P}-t05A@ilmchain.test`).single(), 't');
  const oslip = await slip(oid, ocamp.id, oses, otherTeacher, 'QA-SO-OTHER');
  await sb.from('staff_salaries').delete().eq('staff_id', otherTeacher); must(await sb.from('staff_salaries').insert({ school_id: oid, campus_id: ocamp.id, staff_id: otherTeacher, base_salary_pkr: 40000 }).select('id'), 'osal');
  const oissue = must(await sb.from('issues').insert({ school_id: oid, campus_id: ocamp.id, type: 'Complaint', status: 'Open', subject: 'QA FOREIGN issue', detail: 'x', reporter_id: otherTeacher, reporter_name: 'QA Other', reporter_role: 'teacher', official_response: '' }).select('id').single(), 'oi').id;
  const newTest = async (school, campus, session, by) => must(await sb.from('tests').insert({ school_id: school, campus_id: campus, session_id: session, class_name: 'Class One-A', subject: 'English', test_date: '2026-12-11', title: 'QA SO sec test', total_marks: 20, status: 'Completed', test_type: 'Quiz', created_by: by }).select('id').single(), 'test').id;
  const otest = await newTest(oid, ocamp.id, oses, otherTeacher);
  const sal = async (staff) => must(await sb.from('staff_salaries').select('base_salary_pkr,allowances_pkr,default_deduction_pkr,working_days_per_month').eq('staff_id', staff), 's')[0];
  const slipRow = async (id) => must(await sb.from('payroll_slips').select('status').eq('id', id).single(), 'sr').status;
  const good = { base: 50000, allowances: 1000, deduction: 0, working_days: 26 };

  await S.t('SO-SEC-01', 'Security', 'Owner calls the APIs with another school’s ids (read, edit, delete, notify)', 'Nothing returned or changed; same calls work on own school', async () => {
    for (const r of ['overview', 'campuses', 'staff', 'attendance', 'expenses', 'issues', 'notices']) { const t = await call(G, 'GET', 'executive/' + r); K.ok(t.status === 200, r + ' ' + t.status); const body = JSON.stringify(t.json); K.ok(!body.includes('QA FOREIGN') && !body.includes(otherTeacher) && !body.includes(ocamp.id), r + ' leaks'); }
    const bad = async (name, m, r, b) => { const t = await call(G, m, r, b); K.ok(t.status >= 400, `${name} ${t.status}`); };
    await bad('patch issue', 'PATCH', 'executive/issues', { id: oissue, status: 'Resolved', official_response: 'hacked', notify: true });
    await bad('patch staff', 'PATCH', 'executive/staff', { id: otherTeacher, full_name: 'hacked' });
    await bad('delete staff', 'DELETE', 'executive/staff?id=' + otherTeacher);
    await bad('patch campus', 'PATCH', 'executive/campuses', { campusId: ocamp.id, name: 'hacked' });
    await bad('notify notice', 'POST', 'executive/notices', { title: 'x', summary: 'x', campus_id: ocamp.id, notify: true });
    await bad('expense', 'POST', 'executive/expenses', { campus_id: ocamp.id, type: 'OpEx', category: 'Utilities', description: 'x', amount: 5, date: '2026-12-01' });
    K.eq(must(await sb.from('issues').select('status').eq('id', oissue).single(), 'x').status, 'Open', 'issue'); K.eq(must(await sb.from('profiles').select('full_name').eq('id', otherTeacher).single(), 'x').full_name, 'QA Other Teacher', 'staff'); K.eq(must(await sb.from('campuses').select('name').eq('id', ocamp.id).single(), 'x').name, ocamp.name, 'campus'); K.eq(must(await sb.from('notices').select('id').eq('school_id', oid).eq('title', 'x'), 'x').length, 0, 'notice');
    const own = must(await sb.from('issues').select('id,status,official_response').eq('school_id', sid).eq('status', 'Open').limit(1), 'x')[0];
    const ok = await call(G, 'PATCH', 'executive/issues', { id: own.id, status: 'In Review', official_response: 'QA own reply', notify: false }); K.ok(ok.status === 200, 'own issue ' + ok.status + JSON.stringify(ok.json)); must(await sb.from('issues').update({ status: own.status, official_response: own.official_response }).eq('id', own.id).select('id'), 'x');
    const was = must(await sb.from('campuses').select('city').eq('id', camp).single(), 'x').city; const ed = await call(G, 'PATCH', 'executive/campuses', { campusId: camp, city: 'QA City' }); K.ok(ed.status === 200, 'own campus ' + ed.status + JSON.stringify(ed.json)); await sb.from('campuses').update({ city: was }).eq('id', camp); });
  await S.t('SO-SEC-03', 'Security', 'Owner reads, sets, approves and pays another school’s salary by id', 'Refused; nothing changed', async () => {
    for (const [n, m, b] of [['read', 'GET'], ['set', 'PATCH', { staff_id: otherTeacher, ...good }], ['approve', 'POST', { id: oslip, action: 'approve' }], ['pay', 'POST', { id: oslip, action: 'pay', method: 'Cash' }]]) { const t = await call(G, m, 'executive/accountant-pay' + (m === 'GET' ? `?staff_id=${otherTeacher}` : ''), b); K.ok(t.status >= 400, `${n} ${t.status}`); }
    K.eq((await sal(otherTeacher)).base_salary_pkr, 40000, 'salary'); K.eq(await slipRow(oslip), 'Draft', 'slip'); });
  await S.t('SO-SEC-04', 'Security', 'Owner or teacher reads or writes another school’s test marks; Owner writes own school’s marks', 'Refused; no marks stored', async () => {
    const T = await K.session(teacher.email); const stu = must(await sb.from('students').select('id').eq('school_id', oid).limit(1), 's')[0].id;
    const mine = await newTest(sid, camp, ses, teacher.id); const own = must(await sb.from('students').select('id').eq('campus_id', camp).eq('class_name', 'Class One-A').eq('is_active', true).limit(1), 's')[0].id;
    for (const [n, who] of [['owner', G], ['teacher', T]]) { const r = await call(who, 'GET', 'teacher/test-marks?testId=' + otest); K.ok(r.status >= 400, `${n} read ${r.status}`); const w = await call(who, 'POST', 'teacher/test-marks', { testId: otest, marks: [{ studentId: stu, obtained: 5 }] }); K.ok(w.status >= 400, `${n} write ${w.status}`); }
    const w = await call(G, 'POST', 'teacher/test-marks', { testId: mine, marks: [{ studentId: own, obtained: 5 }] }); K.ok(w.status >= 400, 'owner wrote own ' + w.status);
    K.eq(must(await sb.from('test_marks').select('obtained').in('test_id', [otest, mine]), 'm').length, 0, 'marks'); await sb.from('tests').delete().in('id', [mine]); await T.ctx.close(); });
  await S.t('SO-PAY-01', 'Regression', 'Payslip: pay before approval, approve, unknown method, pay, pay again', 'Only approve then pay succeeds; slip is Paid', async () => {
    const id = await slip(sid, camp, ses, teacher.id, 'QA-SO-PAY'); const step = async (action, method) => (await call(G, 'POST', 'executive/accountant-pay', { id, action, method })).status;
    K.ok(await step('pay', 'Cash') >= 400, 'paid before approval'); K.eq(await slipRow(id), 'Draft', 'draft'); K.ok(await step('approve') < 300, 'approve'); K.ok(await step('pay', 'Bitcoin') >= 400, 'unknown method'); K.eq(await slipRow(id), 'Approved', 'approved'); K.ok(await step('pay', 'Cash') < 300, 'pay'); K.ok(await step('pay', 'Cash') >= 400, 'paid twice'); K.eq(await slipRow(id), 'Paid', 'paid'); });
  await S.t('SO-PAY-02', 'Regression', 'Save salary with negative, decimal, text, huge value, 0 or 32 working days', 'All refused; saved salary unchanged', async () => {
    const set = async (o) => (await call(G, 'PATCH', 'executive/accountant-pay', { staff_id: teacher.id, ...good, ...o })).status;
    K.ok(await set({}) < 300, 'valid save'); const before = JSON.stringify(await sal(teacher.id));
    for (const o of [{ base: -1 }, { base: 10.5 }, { base: 'abc' }, { base: 1e12 }, { working_days: 0 }, { working_days: 32 }]) { const s = await set(o); K.ok(s >= 400 && s < 500, `${JSON.stringify(o)} ${s}`); }
    K.eq(JSON.stringify(await sal(teacher.id)), before, 'salary changed'); });
  await S.t('SO-STAFF-12', 'Regression', 'Add Staff Member with an email already used, in this school or another', 'Refused with a message; no second account', async () => {
    for (const email of [teacher.email, `${P}-other-teacher@ilmchain.test`]) { const r = await call(G, 'POST', 'executive/staff', { full_name: 'QA Dup', email, role: 'teacher', campus_id: camp, notify: false }); K.ok(r.status >= 400 && r.status < 500 && (r.json?.error || r.json?.message), `${email} ${r.status} ${JSON.stringify(r.json)}`); K.eq(must(await sb.from('profiles').select('id').eq('email', email), 'x').length, 1, email); } });
  await S.t('SO-STAFF-06', 'Regression', 'Delete the only School Admin of a campus', 'Refused', async () => { const a = must(await sb.from('profiles').select('id').eq('email', `${P}-admin1@ilmchain.test`).single(), 'a').id; const r = await call(G, 'DELETE', 'executive/staff?id=' + a); K.ok(r.status >= 400, 'status ' + r.status); K.eq(must(await sb.from('profiles').select('id').eq('id', a).eq('is_active', true), 'x').length, 1, 'gone'); });
  await sb.from('payroll_slips').delete().like('slip_no', 'QA-SO-%'); await sb.from('issues').delete().eq('id', oissue); await sb.from('tests').delete().eq('id', otest);
  await S.done(); process.exit(0);
})().catch((e) => { console.log(e.message.split('\n')[0]); process.exit(1); });
