// Teacher QA fixture. LOCAL DB ONLY (sa-lib guard). Creates two throwaway schools; `node seed.cjs down` removes exactly them.
const fs = require('fs'), path = require('path');
const L = require('../sa-lib.cjs'); const { sb } = L;
const F = path.join(L.OUT, 'fixture.json');
const must = (r, w) => { if (r.error) throw new Error(w + ': ' + r.error.message); return r.data; };
const pkt = (off = 0) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date(Date.now() + off * 864e5));
const FEATURES = { campuses: true, students: true, attendance: true, fees: true, expenses: true, ptm: true, complaints: true, guides: true, online: true, diary: true, testsched: true, testreports: true, exams: true, siblings: true, timetable: true, syllabus: true, assistant: true };
const ins = async (t, rows) => must(await sb.from(t).insert(rows).select(), t);

async function down() {
  if (!fs.existsSync(F)) return console.log('nothing to remove');
  const f = JSON.parse(fs.readFileSync(F, 'utf8'));
  for (const id of f.schools) {
    await sb.from('platform_settings').delete().like('key', `%${id}%`);
    must(await sb.from('schools').delete().eq('id', id), 'delete school');
  }
  for (const id of f.users) await sb.auth.admin.deleteUser(id);
  fs.unlinkSync(F); console.log('removed', f.schools.length, 'schools', f.users.length, 'users');
}

async function up() {
  if (fs.existsSync(F)) throw new Error('fixture exists; run down first');
  fs.mkdirSync(L.OUT, { recursive: true });
  const f = { schools: [], users: [], u: {}, c: {}, s: {}, today: pkt() };
  const save = () => fs.writeFileSync(F, JSON.stringify(f, null, 1));
  const school = async (slug, name) => { const s = (await ins('schools', { name, slug, city: 'Lahore', country: 'Pakistan', principal_email: `${slug}@ilmchain.test`, plan: 'Growth', status: 'Active', student_limit: 500, monthly_fee_pkr: 10000, enabled_roles: { group: true, admin: true, teacher: true, accountant: true, parent: true }, features: FEATURES }))[0]; f.schools.push(s.id); save(); return s.id; };
  const campus = async (sid, slug, name) => { const c = (await ins('campuses', { school_id: sid, slug, name, city: 'Lahore', head_name: 'Head' }))[0].id; await ins('discount_rules', { school_id: sid, campus_id: c }); return c; };
  const user = async (key, sid, cid, role, name) => {
    const email = `qa-tc-${key}@ilmchain.test`;
    const d = must(await sb.auth.admin.createUser({ email, password: L.TP, email_confirm: true, user_metadata: { full_name: name, role } }), 'user ' + email);
    f.users.push(d.user.id); save();
    await ins('profiles', { id: d.user.id, school_id: sid, campus_id: cid, role, full_name: name, email, title: role, must_change_password: false, is_active: true });
    f.u[key] = { id: d.user.id, email, name };
    return d.user.id;
  };
  const sid = await school('qa-teacher', 'QA Teacher School'); f.school = sid;
  const main = await campus(sid, 'campus-1', 'Main Campus'), other = await campus(sid, 'campus-2', 'North Campus'); f.campus = main; f.campus2 = other;
  const ses = (await ins('academic_sessions', { school_id: sid, name: '2026–27', start_date: '2026-04-01', end_date: '2027-03-31', is_default: true }))[0].id; f.session = ses;
  await user('owner', sid, null, 'group', 'Owner Qazi');
  await user('admin', sid, main, 'admin', 'Admin Saima');
  await user('admin2', sid, other, 'admin', 'Admin North');
  await user('acct', sid, main, 'accountant', 'Accounts Naveed');
  const t1 = await user('t1', sid, main, 'teacher', 'Tahira One');
  const t2 = await user('t2', sid, main, 'teacher', 'Tariq Two');
  const t3 = await user('t3', sid, main, 'teacher', 'Tooba Subject');
  await user('t4', sid, main, 'teacher', 'Talal Nothing');
  const t5 = await user('t5', sid, other, 'teacher', 'Tania North');
  const cls = async (key, cid, grade, section, teacher) => { const c = (await ins('classes_sections', { school_id: sid, campus_id: cid, session_id: ses, grade, section, room: `R-${key}`, capacity: 45, teacher_id: teacher }))[0]; f.c[key] = { id: c.id, name: `${grade}-${section}`, campus: cid }; return c.id; };
  await cls('5A', main, 'Class Five', 'A', t1); await cls('6A', main, 'Class Six', 'A', t1); await cls('5B', main, 'Class Five', 'B', t2); await cls('N5', other, 'Class Five', 'A', t5);
  let adm = 9000;
  for (const [key, n] of [['5A', 32], ['6A', 6], ['5B', 5], ['N5', 4]]) {
    const c = f.c[key];
    f.s[key] = (await ins('students', Array.from({ length: n }, (_, i) => ({ admission_no: `QAT-${++adm}`, school_id: sid, campus_id: c.campus, session_id: ses, class_id: c.id, class_name: c.name, roll_no: i + 1, full_name: `QA ${key} Student ${String(i + 1).padStart(2, '0')}`, guardian_name: `Guardian ${key} ${i + 1}`, guardian_phone: '+92 300 1234567', guardian_email: `qa-tc-g${adm}@ilmchain.test`, admitted_on: '2026-04-05', address: 'QA secret address', date_of_birth: '2015-01-01' })))).map((s) => ({ id: s.id, name: s.full_name, adm: s.admission_no })).sort((a, b) => a.adm.localeCompare(b.adm));
  }
  for (const [key, kid, cid] of [['p1', f.s['5A'][0], main], ['p2', f.s['5B'][0], main], ['p6', f.s['6A'][0], main]]) {
    const id = await user(key, sid, cid, 'parent', `Parent ${key}`);
    await ins('parent_students', { parent_id: id, student_id: kid.id, school_id: sid });
  }
  // subjects and who teaches them
  const subj = async (key, subject, teacher) => { const c = f.c[key]; return (await ins('class_subjects', { school_id: sid, campus_id: c.campus, session_id: ses, class_id: c.id, subject, teacher_id: teacher }))[0].id; };
  const m5 = await subj('5A', 'Mathematics', t1), u5 = await subj('5A', 'Urdu', t1), e5 = await subj('5A', 'English', t3), m6 = await subj('6A', 'Mathematics', t1), s6 = await subj('6A', 'Science', t2), m5b = await subj('5B', 'Mathematics', t2);
  f.cs = { m5, u5, e5, m6, s6, m5b };
  // timetable: 4 periods, Monday to Saturday
  const periods = await ins('timetable_periods', [['08:00', '08:40'], ['08:40', '09:20'], ['09:40', '10:20'], ['10:20', '11:00']].map(([a, b], i) => ({ school_id: sid, campus_id: main, session_id: ses, position: i + 1, label: `Period ${i + 1}`, start_time: a, end_time: b, is_break: false })));
  periods.sort((a, b) => a.position - b.position);
  const slot = (key, day, p, cs) => ({ school_id: sid, campus_id: main, session_id: ses, class_id: f.c[key].id, day, period_id: periods[p].id, class_subject_id: cs });
  await ins('timetable_slots', [1, 2, 3, 4, 5, 6].flatMap((d) => [slot('5A', d, 0, m5), slot('5A', d, 1, e5), slot('6A', d, 2, m6), slot('5A', d, 3, u5), slot('5B', d, 0, m5b), slot('6A', d, 1, s6)]));
  // syllabus
  const topic = (key, cs, title, position) => ({ school_id: sid, campus_id: f.c[key].campus, session_id: ses, class_subject_id: cs, term: 'Term 2', unit: 'Unit 1', title, position });
  f.topics = (await ins('syllabus_topics', [topic('5A', m5, 'Fractions', 1), topic('5A', m5, 'Decimals', 2), topic('5A', u5, 'Poem', 1), topic('5A', e5, 'Tenses', 1), topic('6A', m6, 'Algebra', 1), topic('5B', m5b, 'Other class topic', 1)])).map((t) => ({ id: t.id, title: t.title, cs: t.class_subject_id }));
  // other people's records, to prove T1 cannot see or change them
  const test = (key, subject, title, date, by, extra = {}) => ({ school_id: sid, campus_id: f.c[key].campus, session_id: ses, class_name: f.c[key].name, subject, test_date: date, title, total_marks: 20, status: 'Scheduled', test_type: 'Quiz', start_time: '09:00', duration_min: 30, topics: 'x', created_by: by, ...extra });
  f.tests = (await ins('tests', [test('5A', 'English', 'Colleague quiz', pkt(5), t3), test('5B', 'Mathematics', 'Five B quiz', pkt(5), t2)])).map((t) => ({ id: t.id, title: t.title }));
  f.diary = (await ins('diary_entries', { school_id: sid, campus_id: main, session_id: ses, class_name: f.c['5B'].name, subject: 'Mathematics', entry_date: f.today, title: 'Five B homework', instructions: 'x', posted_by: t2, entry_type: 'Homework' }))[0].id;
  f.online = (await ins('online_classes', { school_id: sid, campus_id: main, session_id: ses, class_name: f.c['5B'].name, subject: 'Mathematics', teacher_id: t2, class_date: pkt(3), class_time: '10:00', platform: 'Zoom', meeting_url: 'https://zoom.us/j/111', status: 'Scheduled', duration_min: 40 }))[0].id;
  // attendance history for 5A: last 6 school days, one absentee
  const rows = [];
  for (let off = -8, n = 0; off < 0; off++) { const d = pkt(off); if (new Date(d + 'T00:00:00Z').getUTCDay() === 0) continue; for (const [i, s] of f.s['5A'].entries()) rows.push({ school_id: sid, campus_id: main, session_id: ses, student_id: s.id, att_date: d, status: i === 1 && n % 2 === 0 ? 'Absent' : 'Present', marked_by: t1 }); n++; }
  await ins('attendance', rows);
  // second school, for isolation
  const s2 = await school('qa-teacher2', 'QA Other School'); const c2 = await campus(s2, 'campus-1', 'Only Campus'); f.school2 = s2;
  await user('x', s2, c2, 'teacher', 'Xavier Other');
  save(); console.log('seeded', f.users.length, 'users', Object.values(f.s).flat().length, 'students');
}
(process.argv[2] === 'down' ? down() : up()).catch((e) => { console.error(e.message); process.exit(1); });
