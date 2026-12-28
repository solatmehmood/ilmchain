// Teacher rules and security through the API and the database. Run after seed.cjs.
const K = require('./lib.cjs'); const { F, sb, pkt, hm } = K;
const S = K.suite('api');
const is = (r, codes, what) => K.ok([].concat(codes).includes(r.status), `${what}: ${r.status} ${JSON.stringify(r.json?.error ?? '').slice(0, 140)}`);
(async () => {
  const P = {}; for (const k of ['t1', 't2', 't3', 't4', 't5', 'x', 'p1', 'acct', 'owner', 'admin2']) P[k] = await K.as(k);
  const A = (k, m, u, b) => K.api(P[k].ctx, m, u, b);
  const c5A = F.c['5A'].name, c5B = F.c['5B'].name, s5A = F.s['5A'], s5B = F.s['5B'];
  const test = (o = {}) => ({ class_name: c5A, subject: 'Mathematics', title: 'Chapter quiz', test_date: pkt(3), total_marks: 20, test_type: 'Quiz', start_time: '11:30', duration_min: 30, ...o });
  const online = (o = {}) => ({ class_name: c5A, subject: 'Mathematics', class_date: pkt(2), class_time: '10:00 AM', platform: 'Zoom', meeting_url: 'https://zoom.us/j/222', duration_min: 40, ...o });
  const diary = (o = {}) => ({ class_name: c5A, subject: 'Mathematics', title: 'Exercise 4', instructions: 'Do page 4', entry_type: 'Homework', due_date: pkt(2), ...o });
  const att = (date, entries) => ({ att_date: date, entries });
  const mark = (student, o = {}) => ({ term: 'Final Term', subject: 'Mathematics', entries: [{ student_id: student, obtained_marks: 70, total_marks: 100, written_marks: 50, practical_marks: 20, ...o }] });

  await S.t('TC-SEC-01', 'Security', 'Signed out: every Teacher read and write API', 'All refused (401/403)', async () => {
    const b = await require(K.L.PW).chromium.launch({ executablePath: '/usr/bin/google-chrome' }); const c = await b.newContext(); const bad = [];
    for (const [m, u] of [['GET', '/api/teacher/attendance'], ['POST', '/api/teacher/attendance'], ['GET', '/api/teacher/diary'], ['POST', '/api/teacher/diary'], ['DELETE', '/api/teacher/diary?id=' + F.diary], ['GET', '/api/teacher/online-classes'], ['POST', '/api/teacher/online-classes'], ['PATCH', '/api/teacher/online-classes'], ['DELETE', '/api/teacher/online-classes?id=' + F.online], ['GET', '/api/teacher/tests'], ['POST', '/api/teacher/tests'], ['PATCH', '/api/teacher/tests'], ['DELETE', '/api/teacher/tests?id=' + F.tests[0].id], ['GET', '/api/teacher/exam-marks'], ['POST', '/api/teacher/exam-marks'], ['GET', '/api/teacher/test-marks?testId=' + F.tests[0].id], ['PUT', '/api/teacher/test-marks'], ['POST', '/api/teacher/syllabus-progress'], ['GET', '/api/promotion'], ['POST', '/api/promotion'], ['GET', '/api/admin/ptms'], ['PUT', '/api/admin/ptms'], ['GET', '/api/schedule'], ['GET', '/api/admin/students']]) { const r = await K.api(c, m, u, m === 'GET' || m === 'DELETE' ? undefined : {}); if (![401, 403].includes(r.status)) bad.push(`${m} ${u} ${r.status}`); }
    await b.close(); K.ok(!bad.length, bad.join('; '));
  });
  await S.t('TC-SEC-02', 'Security', 'Parent, Accountant, School Owner: every Teacher write API', 'All refused; no rows added', async () => {
    const n = async () => (await K.row('diary_entries', { school_id: F.school })).length + (await K.row('tests', { school_id: F.school })).length + (await K.row('online_classes', { school_id: F.school })).length;
    const before = await n(), bad = [];
    for (const who of ['p1', 'acct', 'owner']) for (const [m, u, b] of [['POST', '/api/teacher/attendance', att(pkt(), [{ student_id: s5A[0].id, status: 'Absent' }])], ['POST', '/api/teacher/diary', diary()], ['POST', '/api/teacher/tests', test()], ['POST', '/api/teacher/online-classes', online()], ['POST', '/api/teacher/exam-marks', mark(s5A[0].id)], ['PUT', '/api/teacher/test-marks', { testId: F.tests[0].id, marks: [] }], ['POST', '/api/teacher/syllabus-progress', { topicId: F.topics[0].id }]]) { const r = await A(who, m, u, b); if (![401, 403].includes(r.status)) bad.push(`${who} ${u} ${r.status}`); }
    K.ok(!bad.length, bad.join('; ')); K.eq(await n(), before, 'rows');
  });
  await S.t('TC-SEC-03', 'Security', 'A teacher calls School Admin, Accountant and Owner write APIs', 'All refused', async () => {
    const bad = [];
    for (const [m, u] of [['POST', '/api/admin/students'], ['PATCH', '/api/admin/students'], ['POST', '/api/admin/classes'], ['DELETE', '/api/admin/classes'], ['POST', '/api/admin/staff'], ['POST', '/api/admin/calendar'], ['POST', '/api/accountant/payments'], ['POST', '/api/accountant/challans'], ['POST', '/api/accountant/payroll'], ['POST', '/api/executive/staff'], ['POST', '/api/executive/campuses']]) { const r = await A('t1', m, u, {}); if (![401, 403, 404, 405].includes(r.status)) bad.push(`${m} ${u} ${r.status}`); }
    K.ok(!bad.length, bad.join('; '));
  });

  await S.t('TC-ATT-10', 'Security', 'Mark attendance for another class, another campus class, and from a teacher with no class', 'Each refused; nothing stored', async () => {
    is(await A('t1', 'POST', '/api/teacher/attendance', att(pkt(), [{ student_id: s5B[0].id, status: 'Absent' }])), 403, 'other class');
    is(await A('t1', 'POST', '/api/teacher/attendance', att(pkt(), [{ student_id: F.s.N5[0].id, status: 'Absent' }])), 403, 'other campus');
    is(await A('t4', 'POST', '/api/teacher/attendance', att(pkt(), [{ student_id: s5A[0].id, status: 'Absent' }])), 403, 'no class');
    is(await A('t3', 'POST', '/api/teacher/attendance', att(pkt(), [{ student_id: s5A[0].id, status: 'Absent' }])), 403, 'subject teacher');
    K.eq((await K.row('attendance', { att_date: pkt(), school_id: F.school })).length, 0, 'rows');
  });
  await S.t('TC-ATT-11', 'Regression', 'Attendance with a future date, a date before the session, a bad status, no entries', 'Each refused (400)', async () => {
    for (const [b, w] of [[att(pkt(1), [{ student_id: s5A[0].id, status: 'Present' }]), 'future'], [att('2020-01-01', [{ student_id: s5A[0].id, status: 'Present' }]), 'old'], [att(pkt(), [{ student_id: s5A[0].id, status: 'Sick' }]), 'status'], [att(pkt(), []), 'empty']]) is(await A('t1', 'POST', '/api/teacher/attendance', b), 400, w);
  });
  await S.t('TC-ATT-12', 'Regression', 'Save the same day twice with a changed status', 'One row per student; latest status kept', async () => {
    for (const st of ['Absent', 'Late']) is(await A('t1', 'POST', '/api/teacher/attendance', att(pkt(), [{ student_id: s5A[0].id, status: st }])), 201, st);
    const r = await K.row('attendance', { student_id: s5A[0].id, att_date: pkt() }); K.eq(r.length, 1, 'rows'); K.eq(r[0].status, 'Late', 'status');
  });
  await S.t('TC-ATT-13', 'Security', 'Teacher reads attendance and exam marks', 'Only students of own classes', async () => {
    for (const u of ['/api/teacher/attendance', '/api/teacher/exam-marks']) { const r = await A('t2', 'GET', u); is(r, 200, u); K.eq((r.json.attendance ?? r.json.marks).length, 0, 't2 sees other class rows'); }
  });

  await S.t('TC-STU-01', 'Security', 'Teacher reads the student list', 'Only own classes; no address, date of birth or concession; none for a teacher with no class', async () => {
    const r = await A('t1', 'GET', '/api/admin/students'); is(r, 200, 'students'); const list = r.json.students; K.eq(list.length, 38, 'own students');
    K.ok(!/QA secret address|2015-01-01/.test(JSON.stringify(list)) && !list.some((x) => x.concession_type || x.guardian_email), 'private columns sent');
    K.eq(((await A('t4', 'GET', '/api/admin/students')).json.students ?? []).length, 0, 't4');
  });
  await S.t('TC-STU-02', 'Security', 'Teacher reads the students table directly in the database', 'No rows', async () => { const c = await K.db('t1'); const r = await c.from('students').select('id'); K.eq((r.data ?? []).length, 0, 'rows'); });

  let own = {};
  await S.t('TC-DRY-10', 'Regression', 'Post Homework, Diary and Notice for own class', 'Each stored with its type; due date only on Homework', async () => {
    for (const t of ['Homework', 'Diary', 'Notice']) { const r = await A('t1', 'POST', '/api/teacher/diary', diary({ entry_type: t, title: 'T ' + t, subject: t === 'Notice' ? '' : 'Mathematics' })); is(r, 201, t); K.eq(r.json.entry.due_date, t === 'Homework' ? pkt(2) : null, t + ' due'); own.diary = r.json.entry.id; }
  });
  await S.t('TC-DRY-11', 'Regression', 'Diary with no title, no details, a bad type, a long title, a class that does not exist, another class', 'Each refused; nothing stored', async () => {
    const before = (await K.row('diary_entries', { school_id: F.school })).length;
    for (const [o, c] of [[{ title: ' ' }, 400], [{ instructions: '' }, 400], [{ entry_type: 'Chat' }, 400], [{ title: 'x'.repeat(161) }, 400], [{ class_name: 'Class Nine-Z' }, 400], [{ class_name: c5B }, 403], [{ due_date: 'soon' }, 400]]) is(await A('t1', 'POST', '/api/teacher/diary', diary(o)), c, JSON.stringify(o).slice(0, 40));
    K.eq((await K.row('diary_entries', { school_id: F.school })).length, before, 'rows');
  });
  await S.t('TC-DRY-12', 'Security', 'Teacher reads the diary', 'Only own posts', async () => { const r = await A('t1', 'GET', '/api/teacher/diary'); K.ok(r.json.diary.length >= 3 && r.json.diary.every((d) => d.posted_by === F.u.t1.id), 'others sent: ' + r.json.diary.filter((d) => d.posted_by !== F.u.t1.id).length); });
  await S.t('TC-DRY-13', 'Regression', 'A teacher with many campus posts newer than their own still sees their own', 'Own entry listed', async () => {
    const filler = Array.from({ length: 120 }, (_, i) => ({ school_id: F.school, campus_id: F.campus, session_id: F.session, class_name: c5B, subject: 'x', entry_date: pkt(1), title: 'filler ' + i, instructions: 'x', posted_by: F.u.t2.id, entry_type: 'Diary' }));
    K.must(await sb.from('diary_entries').insert(filler), 'filler');
    const r = await A('t1', 'GET', '/api/teacher/diary'); K.must(await sb.from('diary_entries').delete().like('title', 'filler %').eq('school_id', F.school), 'cleanup');
    K.ok(r.json.diary.some((d) => d.id === own.diary), 'own entry missing');
  });
  await S.t('TC-DRY-14', 'Security', 'Delete another teacher’s diary entry by API and directly', 'Refused; entry stays', async () => {
    is(await A('t1', 'DELETE', '/api/teacher/diary?id=' + F.diary), 404, 'api'); const c = await K.db('t1'); await c.from('diary_entries').delete().eq('id', F.diary); await c.from('diary_entries').update({ title: 'hacked' }).eq('id', F.diary);
    K.eq((await K.row('diary_entries', { id: F.diary }))[0]?.title, 'Five B homework', 'row');
  });

  await S.t('TC-ONL-10', 'Regression', 'Schedule with a past date, bad time, http or script link, bad platform, other class', 'Each refused; nothing stored', async () => {
    for (const [o, c] of [[{ class_date: pkt(-1) }, 400], [{ class_time: 'banana' }, 400], [{ meeting_url: 'http://zoom.us/j/1' }, 400], [{ meeting_url: 'javascript:alert(1)' }, 400], [{ platform: 'Skype' }, 400], [{ duration_min: 3 }, 400], [{ class_name: c5B }, 403]]) is(await A('t1', 'POST', '/api/teacher/online-classes', online(o)), c, JSON.stringify(o));
    K.eq((await K.row('online_classes', { teacher_id: F.u.t1.id })).length, 0, 'rows');
  });
  await S.t('TC-ONL-11', 'Security', 'Teacher reads online classes; changes or deletes another teacher’s', 'Only own listed; change and delete refused', async () => {
    const r = await A('t1', 'POST', '/api/teacher/online-classes', online()); is(r, 201, 'own'); own.online = r.json.onlineClass.id;
    const g = await A('t1', 'GET', '/api/teacher/online-classes'); K.ok(g.json.onlineClasses.every((o) => o.teacher_id === F.u.t1.id), 'others sent');
    is(await A('t1', 'PATCH', '/api/teacher/online-classes', { id: F.online, status: 'Cancelled' }), 404, 'patch'); is(await A('t1', 'DELETE', '/api/teacher/online-classes?id=' + F.online), [404, 409], 'delete');
    const c = await K.db('t1'); await c.from('online_classes').update({ meeting_url: 'https://evil.test' }).eq('id', F.online); K.eq((await K.row('online_classes', { id: F.online }))[0].meeting_url, 'https://zoom.us/j/111', 'row');
  });

  await S.t('TC-TST-10', 'Regression', 'Schedule with a past date, no title, total 0, 7.5, 1001, bad time, other class', 'Each refused; nothing stored', async () => {
    for (const [o, c] of [[{ test_date: pkt(-1) }, 400], [{ title: ' ' }, 400], [{ total_marks: 0 }, 400], [{ total_marks: 7.5 }, 400], [{ total_marks: 1001 }, 400], [{ start_time: '25:00' }, 400], [{ class_name: c5B }, 403]]) is(await A('t1', 'POST', '/api/teacher/tests', test(o)), c, JSON.stringify(o));
    K.eq((await K.row('tests', { created_by: F.u.t1.id })).length, 0, 'rows');
  });
  await S.t('TC-TST-11', 'Regression', 'Schedule a test, then another for the same class at an overlapping time', 'First stored; second refused (409)', async () => {
    const r = await A('t1', 'POST', '/api/teacher/tests', test()); is(r, 201, 'first'); own.test = r.json.test.id; is(await A('t1', 'POST', '/api/teacher/tests', test({ title: 'Clash', start_time: '11:45' })), 409, 'clash');
  });
  await S.t('TC-TST-12', 'Security', 'Teacher reads tests', 'Own classes and own tests only', async () => { const r = await A('t1', 'GET', '/api/teacher/tests'); const mine = [c5A, F.c['6A'].name]; K.ok(r.json.tests.length && r.json.tests.every((t) => mine.includes(t.class_name) || t.created_by === F.u.t1.id), 'other classes sent: ' + r.json.tests.filter((t) => !mine.includes(t.class_name)).map((t) => t.class_name)); });
  await S.t('TC-TST-13', 'Security', 'Edit or delete a colleague’s test for my class', 'Refused (404)', async () => { is(await A('t1', 'PATCH', '/api/teacher/tests', { id: F.tests[0].id, title: 'hacked' }), 404, 'patch'); is(await A('t1', 'DELETE', '/api/teacher/tests?id=' + F.tests[0].id), 404, 'delete'); K.eq((await K.row('tests', { id: F.tests[0].id }))[0].title, 'Colleague quiz', 'row'); });
  await S.t('TC-TST-14', 'Regression', 'Edit own upcoming test into the past', 'Refused; date unchanged', async () => { is(await A('t1', 'PATCH', '/api/teacher/tests', { id: own.test, test_date: pkt(-3) }), 400, 'past'); K.eq((await K.row('tests', { id: own.test }))[0].test_date, pkt(3), 'date'); });
  let marked;
  await S.t('TC-TM-10', 'Regression', 'Marks before the test day, above total, negative, text, student of another class', 'Each refused', async () => {
    is(await A('t1', 'PUT', '/api/teacher/test-marks', { testId: own.test, marks: [{ studentId: s5A[0].id, obtained: 10 }] }), 400, 'before day');
    const r = await A('t1', 'POST', '/api/teacher/tests', test({ title: 'Today quiz', test_date: pkt(), start_time: '23:30', duration_min: 20 })); is(r, 201, 'today'); marked = r.json.test.id;
    for (const [m, w] of [[{ studentId: s5A[0].id, obtained: 21 }, 'above'], [{ studentId: s5A[0].id, obtained: -1 }, 'negative'], [{ studentId: s5A[0].id, obtained: '5' }, 'text'], [{ studentId: s5B[0].id, obtained: 5 }, 'other class']]) is(await A('t1', 'PUT', '/api/teacher/test-marks', { testId: marked, marks: [m] }), 400, w);
    is(await A('t2', 'PUT', '/api/teacher/test-marks', { testId: marked, marks: [{ studentId: s5A[0].id, obtained: 5 }] }), 403, 'other teacher');
    is(await A('t2', 'GET', '/api/teacher/test-marks?testId=' + marked), 404, 'other teacher reads');
  });
  await S.t('TC-TM-11', 'Regression', 'Save marks 7.9 and 20 of 20', 'Average 13.95, pass rate 50%, test Completed', async () => {
    is(await A('t1', 'PUT', '/api/teacher/test-marks', { testId: marked, marks: [{ studentId: s5A[0].id, obtained: 7.9 }, { studentId: s5A[1].id, obtained: 20 }] }), 200, 'save');
    const t = (await K.row('tests', { id: marked }))[0]; K.eq(+t.avg_score, 13.95, 'avg'); K.eq(+t.pass_pct, 50, 'pass'); K.eq(t.status, 'Completed', 'status');
  });
  await S.t('TC-TST-15', 'Regression', 'Lower the total below a saved mark, or move a marked test to another class', 'Refused; test unchanged', async () => {
    is(await A('t1', 'PATCH', '/api/teacher/tests', { id: marked, total_marks: 10 }), [400, 409], 'total'); is(await A('t1', 'PATCH', '/api/teacher/tests', { id: marked, class_name: F.c['6A'].name }), [400, 409], 'class');
    const t = (await K.row('tests', { id: marked }))[0]; K.eq(t.total_marks, 20, 'total'); K.eq(t.class_name, c5A, 'class');
  });
  await S.t('TC-TST-03', 'Security', 'DELETE a completed test, a past test, a marked upcoming test', 'Refused (409); rows stay', async () => {
    is(await A('t1', 'DELETE', '/api/teacher/tests?id=' + marked), 409, 'completed');
    const past = K.must(await sb.from('tests').insert({ school_id: F.school, campus_id: F.campus, session_id: F.session, class_name: c5A, subject: 'Urdu', test_date: pkt(-2), title: 'Past', total_marks: 10, status: 'Scheduled', created_by: F.u.t1.id, start_time: '09:00' }).select().single(), 'past').id;
    is(await A('t1', 'DELETE', '/api/teacher/tests?id=' + past), 409, 'past');
    K.must(await sb.from('test_marks').insert({ test_id: own.test, student_id: s5A[0].id, school_id: F.school, campus_id: F.campus, obtained: 5 }), 'mark');
    is(await A('t1', 'DELETE', '/api/teacher/tests?id=' + own.test), 409, 'marked'); K.must(await sb.from('test_marks').delete().eq('test_id', own.test), 'x');
    is(await A('t1', 'DELETE', '/api/teacher/tests?id=' + own.test), 200, 'control: upcoming unmarked');
  });
  await S.t('TC-TM-12', 'Regression', 'Clear every saved mark of a test', 'Average and pass rate emptied; test back to Scheduled', async () => { is(await A('t1', 'PUT', '/api/teacher/test-marks', { testId: marked, marks: [{ studentId: s5A[0].id, obtained: null }, { studentId: s5A[1].id, obtained: null }] }), 200, 'clear'); const t = (await K.row('tests', { id: marked }))[0]; K.eq(t.avg_score, null, 'avg'); K.eq(t.status, 'Scheduled', 'status'); });

  await S.t('TC-MRK-10', 'Regression', 'Exam marks: bad term, over total, parts not adding up, unknown subject', 'Each refused; nothing stored', async () => {
    for (const b of [{ ...mark(s5A[0].id), term: 'Spring' }, mark(s5A[0].id, { obtained_marks: 101 }), mark(s5A[0].id, { written_marks: 10 }), { ...mark(s5A[0].id), subject: 'Alchemy' }]) is(await A('t1', 'POST', '/api/teacher/exam-marks', b), 400, b.term + b.subject);
    K.eq((await K.row('exam_marks', { school_id: F.school })).length, 0, 'rows');
  });
  await S.t('TC-MRK-11', 'Security', 'Exam marks for another class, or by a teacher with no class', 'Refused (403)', async () => { is(await A('t1', 'POST', '/api/teacher/exam-marks', mark(s5B[0].id)), 403, 'other'); is(await A('t4', 'POST', '/api/teacher/exam-marks', mark(s5A[0].id)), 403, 'none'); });
  await S.t('TC-MRK-12', 'Regression', 'Save a mark, then clear it (both boxes empty) and save', 'The mark is removed', async () => {
    is(await A('t1', 'POST', '/api/teacher/exam-marks', mark(s5A[0].id)), 201, 'save'); is(await A('t1', 'POST', '/api/teacher/exam-marks', { term: 'Final Term', subject: 'Mathematics', entries: [], clear: [s5A[0].id] }), 201, 'clear');
    K.eq((await K.row('exam_marks', { student_id: s5A[0].id })).length, 0, 'rows');
  });

  await S.t('TC-SYL-10', 'Security', 'Teacher marks a topic of a subject they do not teach, and a future date', 'Refused', async () => {
    is(await A('t1', 'POST', '/api/teacher/syllabus-progress', { topicId: F.topics.find((t) => t.title === 'Tenses').id }), 403, 'colleague subject');
    is(await A('t1', 'POST', '/api/teacher/syllabus-progress', { topicId: F.topics.find((t) => t.title === 'Other class topic').id }), 403, 'other class');
    is(await A('t1', 'POST', '/api/teacher/syllabus-progress', { topicId: F.topics[0].id, coveredOn: pkt(1) }), 400, 'future');
    is(await A('t1', 'POST', '/api/teacher/syllabus-progress', { topicId: F.topics[0].id, note: 'staff only note' }), 200, 'control: own');
  });
  await S.t('TC-SYL-02', 'Security', 'Parent reads the topic note through the API and directly in the database', 'Note not returned', async () => {
    const r = await A('p1', 'GET', '/api/schedule'); is(r, 200, 'api'); K.ok(!JSON.stringify(r.json).includes('staff only note'), 'API sends the note');
    const c = await K.db('p1'); const d = await c.from('topic_progress').select('note'); K.ok(!(d.data ?? []).some((x) => x.note), 'database returns the note to the parent');
  });

  const meeting = (o = {}) => ({ id: 'qa-ptm-1', date: pkt(4), start: '10:00', end: '10:30', cls: c5A, teacher: F.u.t1.name, sids: [s5A[0].adm], mode: 'In person', venue: 'Room 1', agenda: 'Progress', status: 'Upcoming', ...o });
  await S.t('TC-PTM-10', 'Security', 'A teacher saves a list that drops and rewrites a colleague’s meeting', 'Colleague’s meeting unchanged', async () => {
    is(await A('t2', 'PUT', '/api/admin/ptms', { ptms: [meeting({ id: 'col', cls: c5B, teacher: F.u.t2.name, sids: [s5B[0].adm], agenda: 'B meeting' })] }), 200, 'colleague');
    is(await A('t1', 'PUT', '/api/admin/ptms', { ptms: [meeting(), meeting({ id: 'col', agenda: 'hijack' })] }), 200, 'mine');
    const l = (await A('t1', 'GET', '/api/admin/ptms')).json.ptms; K.eq(l.find((p) => p.id === 'col')?.agenda, 'B meeting', 'colleague'); K.eq(l.filter((p) => p.id === 'col').length, 1, 'ids');
  });
  await S.t('TC-PTM-11', 'Security', 'Teacher invites a student of a class that is not theirs', 'Refused; that family sees nothing', async () => {
    is(await A('t1', 'PUT', '/api/admin/ptms', { ptms: [meeting({ id: 'bad', cls: c5B, sids: [s5B[0].adm], agenda: 'not my class' })] }), [400, 403], 'save');
    K.ok(!(await A('p1', 'GET', '/api/admin/ptms')).json.ptms.some((p) => p.agenda === 'not my class'), 'p1');
    const p2 = await K.as('p2'); K.ok(!(await K.api(p2.ctx, 'GET', '/api/admin/ptms')).json.ptms.some((p) => p.agenda === 'not my class'), 'p2 sees it'); await p2.ctx.close();
  });

  const rec = (id, a = 'promote') => ({ action: 'recommend', student_id: id, recommendation: a });
  await S.t('TC-PRM-10', 'Security', 'Recommend for another class’s student, one by one and in bulk; 501 items; save or submit as teacher', 'Refused; nothing stored for those students', async () => {
    is(await A('t1', 'POST', '/api/promotion', rec(s5B[0].id)), 403, 'single');
    is(await A('t1', 'POST', '/api/promotion', { action: 'recommend', recommendation: 'promote', items: [{ student_id: s5B[0].id }] }), 403, 'bulk');
    is(await A('t1', 'POST', '/api/promotion', { action: 'recommend', recommendation: 'promote', items: Array(501).fill({ student_id: s5A[0].id }) }), 400, '501');
    for (const a of ['save', 'submit', 'reopen', 'start_year']) is(await A('t1', 'POST', '/api/promotion', { action: a, items: [] }), [400, 403], a);
    K.eq((await K.row('promotion_recommendations', { student_id: s5B[0].id })).length, 0, 'rows');
  });
  await S.t('TC-FBK-10', 'Regression', 'Feedback with no subject, a bad type, a long subject, then a valid one with category', 'Bad ones refused; valid one stored as Open with the category', async () => {
    for (const b of [{ subject: '', detail: 'x' }, { type: 'Rant', subject: 'a', detail: 'x' }, { subject: 'x'.repeat(161), detail: 'x' }]) is(await A('t1', 'POST', '/api/parent/feedback', b), 400, JSON.stringify(b).slice(0, 40));
    is(await A('t1', 'POST', '/api/parent/feedback', { type: 'Feedback', subject: 'Fans', detail: 'Broken', category: 'Facilities' }), 201, 'valid'); const r = await K.row('issues', { reporter_id: F.u.t1.id }); K.eq(r.length, 1, 'rows'); K.eq(r[0].category, 'Facilities', 'category'); K.eq(r[0].status, 'Open', 'status');
  });
  await S.t('TC-SEC-04', 'Security', 'A teacher with no class writes attendance, exam marks and test marks directly in the database', 'No row added or changed', async () => {
    const c = await K.db('t4'); const base = { school_id: F.school, campus_id: F.campus };
    await c.from('attendance').insert({ ...base, session_id: F.session, student_id: s5A[2].id, att_date: pkt(), status: 'Absent' }); await c.from('exam_marks').insert({ ...base, session_id: F.session, student_id: s5A[2].id, term: 'Final Term', subject: 'Urdu', obtained_marks: 1, total_marks: 100 }); await c.from('test_marks').insert({ ...base, test_id: marked, student_id: s5A[2].id, obtained: 1 }); await c.from('tests').update({ avg_score: 1 }).eq('id', marked);
    K.eq((await K.row('attendance', { student_id: s5A[2].id, att_date: pkt() })).length, 0, 'att'); K.eq((await K.row('exam_marks', { student_id: s5A[2].id })).length, 0, 'marks'); K.eq((await K.row('test_marks', { test_id: marked })).length, 0, 'test marks'); K.eq((await K.row('tests', { id: marked }))[0].avg_score, null, 'avg');
  });
  await S.t('TC-SEC-05', 'Security', 'Teacher of another school and of another campus reads and writes this school’s records', 'Nothing read or changed', async () => {
    for (const who of ['x', 't5']) { is(await A(who, 'POST', '/api/teacher/diary', diary({ class_name: c5B })), [400, 403], who); is(await A(who, 'PATCH', '/api/teacher/tests', { id: F.tests[0].id, title: 'h' }), 404, who); const t = (await A(who, 'GET', '/api/teacher/tests')).json.tests; K.ok(!t.some((x) => x.title === 'Colleague quiz'), who + ' reads'); is(await A(who, 'GET', '/api/teacher/test-marks?testId=' + F.tests[0].id), 404, who + ' marks'); }
  });
  await S.done(); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
