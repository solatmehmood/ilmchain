// Month calendar: School Admin adds class-wise off days; teacher attendance is closed for those classes only.
const K = require('./lib.cjs'); const S = K.suite('calendar');
(async () => {
  const sid = await K.school(), cid = await K.campus(), key = `ui:admin:${sid}:${cid}`;
  const before = K.must(await K.sb.from('platform_settings').select('value').eq('key', key).maybeSingle(), 'ui');
  const email = async (id) => K.must(await K.sb.from('profiles').select('email').eq('id', id).single(), 'p').email;
  const cls = K.must(await K.sb.from('classes_sections').select('grade, section, teacher_id, session_id').eq('campus_id', cid).not('teacher_id', 'is', null), 'cls');
  const session = K.must(await K.sb.from('academic_sessions').select('id').eq('school_id', sid).eq('is_default', true).single(), 'sess').id;
  let mine, kid;
  for (const c of cls.filter((c) => c.session_id === session)) {
    kid = K.must(await K.sb.from('students').select('id').eq('campus_id', cid).eq('session_id', session).eq('class_name', `${c.grade}-${c.section}`).eq('is_active', true).limit(1), 'kid')[0];
    if (kid) { mine = c; break; }
  }
  const name = `${mine.grade}-${mine.section}`, teacher = await email(mine.teacher_id);
  const admin = K.users().admin;
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date());
  const had = K.must(await K.sb.from('attendance').select('*').eq('student_id', kid.id).eq('att_date', today), 'had');
  const events = async () => (K.must(await K.sb.from('platform_settings').select('value').eq('key', key).maybeSingle(), 'ev')?.value?.admin?.events) ?? [];
  const put = async (list) => K.must(await K.sb.from('platform_settings').upsert({ key, value: { ...(before?.value ?? {}), admin: { ...(before?.value?.admin ?? {}), events: list, delEvents: [] } } }, { onConflict: 'key' }), 'put');
  try {
    await put([]);
    const A = await K.session(admin, { width: 1440, height: 1000 });
    const p = A.p, drawer = () => p.locator('[role=dialog]', { has: p.locator('#event-form') }).last();
    const openDay = async () => { await K.go(p, '/admin/setup'); await p.locator(`[data-date="${today}"]`).click(); await drawer().locator('[name=title]').waitFor(); };
    await S.t('AD-CAL-01', 'Smoke', 'Click a day in the month calendar, pick Holiday for one class', 'Saved for that class and listed under the month', async () => {
      await openDay(); await drawer().locator('[name=title]').fill('QA Class Off');
      await K.choose(p, p.locator('.field', { has: p.locator('.lbl', { hasText: 'Applies to' }) }).locator('input.ss-input'), 'Selected classes');
      await drawer().getByLabel(name, { exact: true }).check(); await drawer().getByRole('button', { name: /add to calendar/i }).click(); await K.w(2500);
      const e = await events(); K.eq(e.length, 1, 'saved'); K.eq(e[0].classes.join(), name, 'classes'); K.eq(e[0].date, today, 'date');
      K.ok((await p.locator('.cal-entries').innerText()).includes('QA Class Off'), 'list'); await p.screenshot({ path: K.OUT + '/shots/calendar.png', fullPage: true });
    });
    await S.t('AD-CAL-02', 'Regression', 'Selected classes with none ticked', 'Refused', async () => { await openDay(); await drawer().locator('[name=title]').fill('QA None'); await K.choose(p, p.locator('.field', { has: p.locator('.lbl', { hasText: 'Applies to' }) }).locator('input.ss-input'), 'Selected classes'); await drawer().getByRole('button', { name: /add to calendar/i }).click(); await K.w(800); K.ok((await drawer().innerText()).includes('Pick at least one class'), 'no error'); });
    const T = await K.session(teacher, { width: 1440, height: 900 });
    const mark = () => K.api(T.ctx, 'POST', '/api/teacher/attendance', { att_date: today, entries: [{ student_id: kid.id, status: 'Present' }] });
    await S.t('TC-CAL-01', 'Security', 'Teacher saves attendance for a class that is off', 'API refuses with 409', async () => { const r = await mark(); K.eq(r.status, 409, JSON.stringify(r.json)); });
    await S.t('TC-CAL-02', 'Smoke', 'Teacher opens Daily Attendance on the off day', 'Banner names the holiday', async () => { await K.go(T.p, '/teacher/attendance'); await T.p.locator('[data-off-day]').waitFor({ timeout: 20000 }); K.ok((await T.p.locator('[data-off-day]').innerText()).includes('QA Class Off'), 'banner'); });
    await S.t('TC-CAL-03', 'Regression', 'Off day set for a different class', 'Attendance saves', async () => { await put([{ id: 'qa-other', date: today, title: 'QA Other', who: '', type: 'Holiday', classes: ['No Such-Z'] }]); const r = await mark(); K.ok(r.status < 300, r.status + ' ' + JSON.stringify(r.json)); });
    await S.t('TC-CAL-04', 'Regression', 'Holiday for all classes', 'Attendance refused', async () => { await put([{ id: 'qa-all', date: today, title: 'QA All', who: '', type: 'Holiday', classes: [] }]); K.eq((await mark()).status, 409, 'status'); });
  } finally {
    if (before) await K.sb.from('platform_settings').update({ value: before.value }).eq('key', key); else await K.sb.from('platform_settings').delete().eq('key', key);
    await K.sb.from('attendance').delete().eq('student_id', kid.id).eq('att_date', today);
    if (had.length) await K.sb.from('attendance').insert(had);
  }
  await S.done(); process.exit(0);
})();
