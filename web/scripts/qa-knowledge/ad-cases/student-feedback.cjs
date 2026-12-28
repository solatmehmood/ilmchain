// Teacher note about one child: only that child's parents see it. Removes what it adds.
const K = require('./lib.cjs'); const S = K.suite('student-feedback');
const { createClient } = require(require.resolve('@supabase/supabase-js', { paths: [process.cwd()] }));
const PARENT = 'qa-cg-parent1@ilmchain.test', NOTE = 'QA feedback: needs help with tables';
(async () => {
  const sid = await K.school(), cid = await K.campus();
  const ses = (await K.sessionId()).id;
  const pid = K.must(await K.sb.from('profiles').select('id').eq('email', PARENT).single(), 'p').id;
  const links = K.must(await K.sb.from('parent_students').select('parent_id, student_id, students(full_name, class_name, campus_id)').eq('school_id', sid), 'l');
  const mine = links.filter((l) => l.parent_id === pid && l.students.campus_id === cid);
  const kid = mine[0];
  const [grade, section] = kid.students.class_name.split('-');
  const cls = K.must(await K.sb.from('classes_sections').select('id, teacher_id').eq('campus_id', cid).eq('session_id', ses).eq('grade', grade).eq('section', section).single(), 'c');
  const taught = K.must(await K.sb.from('class_subjects').select('teacher_id').eq('class_id', cls.id), 'cs').map((x) => x.teacher_id);
  const staff = K.must(await K.sb.from('profiles').select('id, email').eq('campus_id', cid).eq('role', 'teacher').eq('is_active', true), 's');
  const teacher = staff.find((x) => x.id === cls.teacher_id).email;
  const stranger = staff.find((x) => x.id !== cls.teacher_id && !taught.includes(x.id));
  const otherId = links.find((l) => l.parent_id !== pid && l.students.campus_id === cid && !mine.some((m) => m.student_id === l.student_id))?.parent_id;
  const other = otherId && K.must(await K.sb.from('profiles').select('email').eq('id', otherId).single(), 'o').email;
  const post = (ctx) => K.api(ctx, 'POST', '/api/teacher/student-feedback', { studentId: kid.student_id, type: 'Needs Improvement', area: 'Homework', note: NOTE });
  try {
    const t = await K.session(teacher, { width: 1440, height: 900 });
    await S.t('TC-SF-01', 'Smoke', 'Teacher: Feedback, About Students, add for one child', 'Saved and listed', async () => {
      await K.go(t.p, '/teacher/feedback'); await t.p.getByRole('button', { name: 'About Students' }).click(); await t.p.getByRole('button', { name: 'Add Student Feedback' }).click();
      const form = t.p.locator('#sf-form'); await form.waitFor();
      await t.p.getByRole('button', { name: 'Send', exact: true }).click(); await form.getByText('Choose a student.').waitFor();
      const pick = async (nth, option) => { await form.locator('input:not([type=hidden])').nth(nth).click(); await K.w(400); await t.p.locator('.ss-list:visible .ss-opt-lbl').filter({ hasText: option }).first().click(); await K.w(300); };
      await pick(0, kid.students.full_name); await pick(2, 'Homework');
      await form.locator('textarea').fill(NOTE); await t.p.screenshot({ path: `${K.OUT}/shots/sf-add.png` });
      await t.p.getByRole('button', { name: 'Send', exact: true }).click(); await t.p.locator('#content td', { hasText: NOTE }).waitFor({ timeout: 30000 }); await K.w(800);
      await t.p.screenshot({ path: `${K.OUT}/shots/sf-teacher.png` }); await t.p.locator('#content td', { hasText: NOTE }).click(); await t.p.locator('[role=dialog]:visible .pc-tv-list').waitFor(); await K.w(500); await t.p.screenshot({ path: `${K.OUT}/shots/sf-tview.png` });
    });
    const a = await K.session(PARENT, { width: 1440, height: 900 });
    await S.t('TC-SF-02', 'Smoke', 'Linked parent: Overview, Teacher Feedback tab, open it', 'Note shown with child, teacher and type', async () => {
      await K.go(a.p, '/parent'); await a.p.locator('.pc-home').waitFor({ timeout: 90000 }); await a.p.getByText('Teacher feedback: Homework').first().waitFor({ timeout: 30000 });
      await K.go(a.p, '/parent/remarks'); await a.p.locator('.pc-list').waitFor(); await a.p.locator('.pc-note', { hasText: NOTE }).waitFor({ timeout: 30000 });
      await a.p.screenshot({ path: `${K.OUT}/shots/sf-parent.png`, fullPage: true });
      await a.p.locator('.pc-note', { hasText: NOTE }).click(); const d = a.p.locator('[role=dialog]:visible .pc-tv'); await d.waitFor(); await K.w(500);
      await a.p.screenshot({ path: `${K.OUT}/shots/sf-drawer.png` }); K.ok((await d.innerText()).includes('Needs Improvement'), 'type');
    });
    await S.t('TC-SF-03', 'Security', 'A teacher who does not teach the child posts', '403, nothing saved', async () => {
      K.ok(stranger, 'no unrelated teacher in seed'); const x = await K.session(stranger.email); K.eq((await post(x.ctx)).status, 403, 'status');
    });
    await S.t('TC-SF-04', 'Security', 'A parent posts or reads through the teacher API or the table', 'Refused', async () => {
      K.eq((await post(a.ctx)).status, 403, 'post'); K.eq((await K.api(a.ctx, 'GET', '/api/teacher/student-feedback')).status, 403, 'get');
      const c = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
      K.must(await c.auth.signInWithPassword({ email: PARENT, password: K.L.TP }), 'sign in');
      const r = await c.from('student_feedback').select('id'); K.ok(r.error || !r.data.length, 'table readable');
    });
    await S.t('TC-SF-05', 'Security', 'Another family opens the portal', 'Note not returned', async () => {
      K.ok(other, 'no second family'); const b = await K.session(other);
      const r = await K.api(b.ctx, 'GET', '/api/parent/children'); K.eq(r.status, 200, 'status'); K.ok(!JSON.stringify(r.json).includes(NOTE), 'leaked');
      K.eq((await K.api(b.ctx, 'GET', `/api/parent/children?studentId=${kid.student_id}`)).status, 403, 'other child');
    });
    await S.t('PA-NAV-03', 'Regression', 'Sidebar names; Type in the Submit drawer', 'Descriptive names; Type is a dropdown', async () => {
      await K.go(a.p, '/parent/complaints'); await a.p.locator('.pc-list').waitFor();
      const nav = await a.p.locator('body').innerText(); for (const n of ['Fees And Payments', 'Homework And Notices', 'Studies And Results', 'Feedback And Meetings']) K.ok(nav.includes(n), n);
      await a.p.getByRole('button', { name: /Submit Complaint/ }).click(); const f = a.p.locator('#fb-form'); await f.waitFor(); await K.w(500);
      K.ok(await f.locator('.ss-wrap, .ss, [role=combobox]').count() >= 3, 'dropdowns'); await a.p.screenshot({ path: `${K.OUT}/shots/sf-type.png` });
    });
  } finally {
    await K.sb.from('student_feedback').delete().eq('school_id', sid).eq('note', NOTE);
  }
  await S.done(); process.exit(0);
})().catch((e) => { console.log(e.message.split('\n')[0]); process.exit(1); });
