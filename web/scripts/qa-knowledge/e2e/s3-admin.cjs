const K = require('./lib.cjs'); const { sb, must, ok, eq, state, step, w } = K;
(async () => {
  const sc = state.school; const c1 = sc.campuses[0]; const R = state.run; const st = Object.fromEntries(state.staff.map((s) => [s.key, s]));
  let A;
  await step('AD-01', 'School Admin signs in', null, async () => { A = await K.open('admin1', `/${sc.slug}/login`, st.admin1.email, st.admin1.password); ok(/\/admin/.test(A.p.url()), A.p.url()); });
  if (!A) return K.done();
  const p = A.p; const rows = async (t, f = {}) => { let q = sb.from(t).select('*').eq('school_id', sc.id); for (const [k, v] of Object.entries(f)) q = q.eq(k, v); return must(await q, t); };
  const submit = async (name) => { await p.locator(A.d).getByRole('button', { name }).last().click(); await w(3500); };
  const why = async () => `${await A.toast()} · ${(await p.locator(A.d).innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 300)}`;
  const section = async (grade, sec) => (await rows('classes_sections', { campus_id: c1.id })).find((x) => x.grade === grade && x.section === sec);
  for (const [grade, sec, teacher, fee] of [['Class One', 'A', st.t1, 4500], ['Class Two', 'A', st.t2, 5000]]) {
    await step(`AD-02-${grade.split(' ')[1]}`, `Add section ${grade}-${sec} with teacher and fee`, A, async () => {
      if (!(await section(grade, sec))) { await A.go('/admin/setup?tab=classes'); await A.click(/Add Section/); await A.pick('Grade', grade); await A.pick('Section', sec); await A.fill('room', 'R-' + fee); await A.fill('cap', 30); await A.pick('Class teacher', teacher.name); await A.fill('tuition', fee); await submit(/add section|save/i); }
      const r = await section(grade, sec); ok(r, 'not saved · ' + (await why())); eq(r.teacher_id, teacher.id, 'class teacher'); await A.go('/admin/setup?tab=classes'); await A.has(`${grade}-${sec}`); });
  }
  await step('AD-03', 'Add subject Science; assign subject teachers', A, async () => {
    await A.go('/admin/setup?tab=subjects'); if (!(await A.text()).includes('Science')) { await A.click(/Add Subject/); await p.fill('#content input[aria-label="New subject name"]', 'Science'); await A.click(/Add Subject/); await w(2000); }
    await A.go('/admin/setup?tab=subjects'); await A.has('Science');
    for (const [cls, teacher] of [['Class One-A', st.t1], ['Class Two-A', st.t2]]) for (const sub of ['English', 'Mathematics', 'Science']) { await A.go('/admin/setup?tab=subjects'); await A.click(/Subject Teachers/); await A.pick('Class', cls, '#content').catch(async () => { await p.locator('#content input.ss-input').first().click(); await p.locator('.ss-list:visible .ss-opt-lbl').filter({ hasText: cls }).first().click(); await w(600); }); if ((await A.text()).includes(sub + ' ' + (sub === 'Science' && cls === 'Class One-A' ? st.t3.name : teacher.name))) continue; await A.click(/Assign Subject/); const boxes = p.locator(`${A.d} input.ss-input`); await boxes.nth(0).click(); await w(300); const o = p.locator('.ss-list:visible .ss-opt-lbl').filter({ hasText: sub }); if (!(await o.count())) { await p.keyboard.press('Escape'); await A.click(/Cancel/, A.d).catch(() => {}); continue; } await o.first().click(); await boxes.nth(1).click(); await w(300); await p.locator('.ss-list:visible .ss-opt-lbl').filter({ hasText: sub === 'Science' && cls === 'Class One-A' ? st.t3.name : teacher.name }).first().click(); await p.getByRole('button', { name: 'Save', exact: true }).last().click(); await w(2500); }
    const n = (await rows('class_subjects', { campus_id: c1.id })).filter((x) => x.teacher_id).length; ok(n >= 6, 'assignments ' + n); return `${n} subject assignments`; });
  const dad = (i) => ({ name: ['Imran Shah', 'Tariq Mehmood', 'Asif Iqbal', 'Naveed Akhtar', 'Zahid Hussain'][i], phone: `0300${7000000 + i * 1111}`, email: `qa-bright-parent${i + 1}-${R}@gmail.com` });
  state.students ||= [['Ayesha Shah', 'Class One-A', 0, 'Female'], ['Hamza Shah', 'Class Two-A', 0, 'Male'], ['Ali Mehmood', 'Class One-A', 1, 'Male'], ['Fatima Iqbal', 'Class One-A', 2, 'Female'], ['Bilal Akhtar', 'Class One-A', 3, 'Male'], ['Zainab Hussain', 'Class Two-A', 4, 'Female'], ['Usman Iqbal', 'Class Two-A', 2, 'Male']].map(([name, cls, f, gender]) => ({ name, cls, gender, parent: dad(f) }));
  for (const [i, s] of state.students.entries()) {
    await step(`AD-04-${i + 1}`, `Admit ${s.name} to ${s.cls}`, A, async () => {
      if (!(await rows('students', { full_name: s.name })).length) { await A.go('/admin/students'); await A.click(/Add Student/); await A.fill('name', s.name); await A.pick('Class And Section', s.cls); await A.pick('Gender', s.gender).catch(() => {}); await A.fill('guardian', s.parent.name); await A.fill('phone', s.parent.phone); await A.fill('email', s.parent.email); await submit('Add Student'); await w(2000); }
      const r = await rows('students', { full_name: s.name }); eq(r.length, 1, 'saved · ' + (await why())); s.id = r[0].id; ok(r[0].roll_no > 0, 'no roll'); });
  }
  await step('AD-05', 'Students page counts 7; siblings share one parent login', A, async () => {
    await A.go('/admin/students'); await A.has('Students Enrolled 7'); const parents = await rows('profiles', { role: 'parent' }); eq(parents.length, 5, 'parent logins'); const kids = must(await sb.from('parent_students').select('parent_id,student_id').in('parent_id', parents.map((x) => x.id)), 'ps'); eq(kids.length, 7, 'links');
    state.parent = { email: state.students[0].parent.email, name: state.students[0].parent.name, password: K.tempPassword(state.students[0].parent.email) }; ok(state.parent.password, 'no parent password mail'); });
  await step('AD-06', 'Record an expense and a one-time purchase', A, async () => {
    for (const [desc, amount, asset] of [['Electricity bill December', 38500, false], ['Classroom whiteboards', 24000, true]]) { await A.go('/admin/expenses'); await A.click(/Record Expense/); if (asset) { await p.locator(`${A.d} button.rcard`, { hasText: 'One-time purchase' }).click(); await w(400); } await A.fill('desc', desc); await A.fill('amount', amount); await p.locator(`${A.d} button[type=submit], .drawer.open .drawer-foot .btn-primary`).last().click(); await w(3500); }
    const ex = await rows('expenses'); const as = await rows('assets'); ok(ex.some((x) => +x.amount_pkr === 38500), 'expense missing · ' + (await why())); ok(as.some((x) => +x.value_pkr === 24000), 'asset missing · ' + (await why())); await A.go('/admin/expenses'); await A.has('38,500'); });
  await step('AD-07', 'Add a holiday for Class Two-A on the calendar', A, async () => {
    await A.go('/admin/setup'); const day = '2026-12-31'; await p.locator(`[data-date="${day}"]`).click(); await w(1000); await A.fill('title', 'Winter Break Day'); await A.pick('Applies to', 'Selected classes'); await p.locator(A.d).getByLabel(/class two-a/i).check(); await p.locator(A.d).getByRole('button', { name: /add to calendar/i }).click(); await w(3000); await A.go('/admin/setup'); await A.has('Winter Break Day'); state.holiday = day; });
  await K.done();
})().catch((e) => { console.log('STOP', e.message.split('\n')[0]); process.exit(1); });
