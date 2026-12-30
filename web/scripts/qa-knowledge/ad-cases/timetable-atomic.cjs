// A refused timetable save must store nothing (one transaction). LOCAL DB, qa-citygrammar; removes what it makes.
const K = require('./lib.cjs'); const S = K.suite('timetable-atomic'); const { randomUUID: id } = require('crypto');
(async () => {
  const U = K.users(); const { ctx } = await K.session(U.admin); const sid = await K.school(), cid = await K.campus(), ses = (await K.sessionId()).id;
  const cls = K.must(await K.sb.from('classes_sections').select('*').eq('campus_id', cid).eq('session_id', ses).eq('grade', 'Class Two').order('section'), 'cls');
  const [X, Y] = cls; K.ok(X && Y, 'need Class Two A and B');
  const teacher = K.must(await K.sb.from('classes_sections').select('teacher_id').eq('id', X.id).single(), 't').teacher_id;
  for (const t of ['timetable_slots', 'timetable_period_times', 'timetable_periods']) K.must(await K.sb.from(t).delete().eq('campus_id', cid).select('id'), 'wipe');
  const subs = K.must(await K.sb.from('class_subjects').insert([[X, 'Atomic English', teacher], [Y, 'Atomic Science', teacher], [Y, 'Atomic Art', null]].map(([c, subject, teacher_id]) => ({ school_id: sid, campus_id: cid, session_id: ses, class_id: c.id, subject, teacher_id }))).select('id,subject'), 'subs');
  const sub = (n) => subs.find((s) => s.subject === 'Atomic ' + n).id;
  const state = async () => JSON.stringify(await Promise.all(['timetable_periods', 'timetable_period_times', 'timetable_slots'].map(async (t) => K.must(await K.sb.from(t).select('*').eq('campus_id', cid).order('id'), t))));
  const post = (c, body, who = ctx) => K.api(who, 'POST', '/api/admin/timetable', { kind: 'class', classId: c.id, ...body });
  const P1 = id(), P2 = id(), P3 = id(), days = [1, 2, 3, 4, 5];
  const per = (pid, position, start, end) => ({ id: pid, position, label: 'P' + position, start, end, isBreak: false });
  const row = (periodId, start, end) => ({ periodId, start, end, skip: false });
  const week = (periodId, classSubjectId) => days.map((day) => ({ day, periodId, classSubjectId }));
  const times = (rows) => [{ day: null, rows }, { day: 5, rows: [] }, { day: 6, rows: [] }];

  await S.t('AD-TT-AT-01', 'Smoke', 'Save a whole week in one call', 'Periods, times and lessons stored', async () => {
    const r = await post(X, { newPeriods: [per(P1, 1, '23:00', '23:01')], times: times([row(P1, '08:00', '08:40')]), deleteSlots: [], slots: week(P1, sub('English')) });
    K.eq(r.status, 200, 'status ' + JSON.stringify(r.json)); const s = JSON.parse(await state()); K.eq(s[2].length, 5, 'lessons');
  });
  const refused = (n, steps, fn) => S.t(n, 'Regression', steps, 'Refused; database identical before and after', async () => { const before = await state(); const r = await fn(); K.ok(r.status >= 400, 'accepted ' + r.status); K.eq(await state() === before, true, 'database changed'); return `${r.status} ${r.json?.error ?? ''}`; });
  await refused('AD-TT-AT-02', 'Week save whose last lesson clashes with the teacher', () => post(Y, { newPeriods: [per(P2, 2, '23:02', '23:03'), per(P3, 3, '23:04', '23:05')], times: times([row(P1, '08:00', '08:40'), row(P2, '08:40', '09:20'), row(P3, '09:20', '10:00')]), deleteSlots: [], slots: [...week(P2, sub('Art')), { day: 5, periodId: P1, classSubjectId: sub('Science') }] }));
  await refused('AD-TT-AT-03', 'Week save whose times overlap', () => post(X, { newPeriods: [], times: times([row(P1, '08:00', '08:40'), row(P1, '08:00', '08:40')]), deleteSlots: [], slots: [] }));
  await S.t('AD-TT-AT-04', 'Regression', 'Second class saves without a clash', 'Stored', async () => { const r = await post(Y, { newPeriods: [per(P2, 2, '23:02', '23:03')], times: times([row(P1, '08:00', '08:40'), row(P2, '08:40', '09:20')]), deleteSlots: [], slots: week(P2, sub('Art')) }); K.eq(r.status, 200, JSON.stringify(r.json)); });
  const mine = async () => K.must(await K.sb.from('timetable_slots').select('*').eq('class_id', Y.id), 'y');
  const P4 = id();
  await refused('AD-TT-AT-10', 'Week save with two different periods at overlapping times', () => post(X, { newPeriods: [per(P4, 4, '23:06', '23:07')], times: times([row(P1, '08:00', '08:40'), row(P4, '08:20', '09:00')]), deleteSlots: [], slots: [] }));
  await S.t('AD-TT-AT-11a', 'Regression', 'One-day save: the teacher takes this class in a later period', 'Stored', async () => { const r = await post(Y, { deleteSlots: [], slots: [{ day: 1, periodId: P2, classSubjectId: sub('Science') }] }); K.eq(r.status, 200, JSON.stringify(r.json)); });
  await refused('AD-TT-AT-11', 'Times-only change that moves that lesson onto the teacher\'s other class', () => post(Y, { times: times([{ periodId: P1, skip: true }, row(P2, '08:00', '08:40')]), deleteSlots: [], slots: [] }));
  await refused('AD-TT-AT-05', 'One-day save: remove a lesson and add a clashing one', async () => post(Y, { deleteSlots: (await mine()).filter((s) => s.day === 1).map((s) => s.id), slots: [{ day: 1, periodId: P1, classSubjectId: sub('Science') }] }));
  for (const [n, who, slug] of [['AD-TT-AT-06', U.admin2], ['AD-TT-AT-07', U.otherAdmin, 'qa-sunrise']]) { const o = await K.session(who, slug ? { slug } : {}); await refused(n, `${slug ? 'Another school' : 'Another campus'} admin saves this class`, () => post(X, { deleteSlots: [], slots: [] , times: times([]) }, o.ctx)); await o.ctx.close(); }
  await S.t('AD-TT-AT-08', 'Regression', 'One-day save that is valid', 'Only that day changes', async () => { const r = await post(Y, { deleteSlots: (await mine()).filter((s) => s.day === 1).map((s) => s.id), slots: [] }); K.eq(r.status, 200, JSON.stringify(r.json)); K.eq((await mine()).length, 4, 'lessons'); });
  for (const t of ['timetable_slots', 'timetable_period_times', 'timetable_periods']) await K.sb.from(t).delete().eq('campus_id', cid);
  await K.sb.from('class_subjects').delete().in('id', subs.map((s) => s.id));
  await S.done(); process.exit(0);
})();
