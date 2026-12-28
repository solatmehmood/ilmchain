// Parent Timetable and Syllabus use the Teacher layout. Adds subjects, periods, lessons and topics, then removes them.
const K = require('./lib.cjs'); const S = K.suite('parent-week');
const PARENT = 'qa-cg-parent1@ilmchain.test';
(async () => {
  const sid = await K.school(), cid = await K.campus();
  const ses = K.must(await K.sb.from('academic_sessions').select('id').eq('school_id', sid).eq('is_default', true).single(), 's').id;
  const cls = K.must(await K.sb.from('classes_sections').select('id, teacher_id').eq('campus_id', cid).eq('session_id', ses).eq('grade', 'Class Three').eq('section', 'A').single(), 'c');
  const teacher = K.must(await K.sb.from('profiles').select('email').eq('id', cls.teacher_id).single(), 't').email;
  const base = { school_id: sid, campus_id: cid, session_id: ses };
  const made = [];
  const add = async (table, row) => { const id = K.must(await K.sb.from(table).insert({ ...base, ...row }).select('id').single(), table).id; made.push([table, id]); return id; };
  try {
    const subs = [];
    for (const subject of ['English', 'Mathematics', 'Science']) subs.push(await add('class_subjects', { class_id: cls.id, subject, teacher_id: cls.teacher_id }));
    const periods = [];
    // Own periods (positions 21+), so periods left on the campus by other runs do not matter.
    periods.push(await add('timetable_periods', { position: 21, label: 'Period 1', start_time: '08:00', end_time: '08:40' }));
    periods.push(await add('timetable_periods', { position: 22, label: 'Period 2', start_time: '08:40', end_time: '09:20' }));
    await add('timetable_periods', { position: 23, label: 'Break', start_time: '09:20', end_time: '09:40', is_break: true });
    periods.push(await add('timetable_periods', { position: 24, label: 'Period 3', start_time: '09:40', end_time: '10:20' }));
    for (let day = 1; day <= 5; day++) for (let i = 0; i < periods.length; i++) await add('timetable_slots', { class_id: cls.id, day, period_id: periods[i], class_subject_id: subs[(day + i) % 3] });
    for (const [i, title] of ['Nouns', 'Verbs', 'Reading'].entries()) await add('syllabus_topics', { class_subject_id: subs[0], unit: 'Unit 1', title, position: i + 1 });
    for (const [who, base2, tag] of [[PARENT, '/parent', 'parent'], [teacher, '/teacher', 'teacher']]) {
      const { p, log } = await K.session(who, { width: 1440, height: 900 });
      for (const [r, sel] of [['timetable', 'table.t-week'], ['syllabus', '.sy-plain']]) {
        await S.t(`PA-WEEK-${tag}-${r}`, 'Smoke', `${tag} ${r}`, 'Grid or subject list shows, no sideways scroll or console error', async () => {
          log.console.length = 0; await K.go(p, `${base2}/${r}`); await p.locator(sel).waitFor({ timeout: 40000 }); await K.w(2000);
          await p.screenshot({ path: `${K.OUT}/shots/wk-${tag}-${r}.png`, fullPage: true });
          await p.setViewportSize({ width: 390, height: 900 }); await K.w(500); await p.screenshot({ path: `${K.OUT}/shots/wk-${tag}-${r}-m.png` });
          const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); await p.setViewportSize({ width: 1440, height: 900 });
          K.ok(wide <= 0, `overflow ${wide}`); K.ok(!log.console.length, log.console[0]);
          if (r === 'syllabus') { await p.locator('.sy-row', { hasText: 'English' }).click(); await K.w(400); K.ok(await p.locator('.sy-chapter').count() > 0, 'chapters'); }
        });
      }
    }
  } finally {
    for (const [table, id] of made.reverse()) await K.sb.from(table).delete().eq('id', id);
  }
  await S.done(); process.exit(0);
})().catch((e) => { console.log(e.message.split('\n')[0]); process.exit(1); });
