// Adds School Owner test data to a throwaway school seeded by ad-cases/seed.cjs. LOCAL DB ONLY. Env: QA_SLUG.
const K = require('../ad-cases/lib.cjs'); const { sb, must } = K;
if (!/^qa-/.test(K.SLUG)) throw new Error('qa- schools only');
(async () => {
  const sid = await K.school(); const ses = (await K.sessionId()).id; const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });
  const camps = must(await sb.from('campuses').select('id,name').eq('school_id', sid).order('created_at'), 'c');
  if (must(await sb.from('expenses').select('id').eq('school_id', sid).limit(1), 'e').length) throw new Error('already seeded');
  for (const [i, c] of camps.entries()) {
    must(await sb.from('assets').insert([['2026-12-04', 'QA Projector', 65000], ['2026-11-10', 'QA Fans', 24000]].map(([d, name, value_pkr]) => ({ school_id: sid, campus_id: c.id, name: `${name} ${i + 1}`, category: 'Electronics', qty: 1, value_pkr, condition: 'Good', created_at: `${d}T08:00:00Z` }))).select('id'), 'assets');
    const base = { school_id: sid, campus_id: c.id }; const b = { ...base, session_id: ses };
    const ex = (date, category, title, amount_pkr, status = 'Paid') => ({ ...b, expense_month: date.slice(0, 7), expense_date: date, category, title: `QA ${title} ${i + 1}`, amount_pkr, status });
    must(await sb.from('expenses').insert([ex('2026-12-05', 'Utilities', 'Electricity', 40000 + i * 1000), ex('2026-12-06', 'Furniture', 'Desks', 75000), ex('2026-12-07', 'Utilities', 'Water', 9000, 'Pending'), ex('2026-11-05', 'Utilities', 'Gas', 22000), ex('2026-10-05', 'Utilities', 'Internet', 8000)]), 'expenses');
    const people = must(await sb.from('profiles').select('id,role,full_name').eq('campus_id', c.id).in('role', ['teacher', 'admin', 'accountant']), 'p');
    const who = people.find((p) => p.role === 'teacher');
    const issue = (type, status, subject) => ({ ...base, type, status, subject: `QA ${subject} ${i + 1}`, detail: `${subject} detail text`, reporter_id: who.id, reporter_name: who.full_name, reporter_role: 'teacher', official_response: status === 'Resolved' ? 'QA done' : '' });
    must(await sb.from('issues').insert([issue('Complaint', 'Open', 'Gate crowding'), issue('Complaint', 'Resolved', 'Broken fan'), issue('Suggestion', 'In Review', 'Library hours'), issue('Feedback', 'Open', 'Good sports day')]), 'issues');
    must(await sb.from('notices').insert({ ...base, kind: 'Notice', title: `QA ${c.name} notice`, event_date: today, audience: 'All Staff', summary: 'one campus' }), 'notice');
    // Staff attendance today and payslips.
    must(await sb.from('staff_attendance').insert(people.map((p, k) => ({ ...base, staff_id: p.id, attendance_date: today, status: k % 7 === 1 ? 'A' : k % 7 === 2 ? 'L' : 'P' }))), 'staff att');
    // Exam marks: two terms for two classes, one student under 40%.
    const studs = must(await sb.from('students').select('id,class_name').eq('campus_id', c.id).eq('is_active', true).in('class_name', ['Class One-A', 'Class Two-A']).order('admission_no'), 's');
    const marks = [];
    for (const term of ['Mid-Term', 'Final Term']) for (const [k, s] of studs.entries()) for (const [j, subject] of ['English', 'Mathematics'].entries()) marks.push({ ...b, student_id: s.id, term, subject, obtained_marks: k === 0 ? 25 : 45 + ((k * 7 + j * 11 + (term === 'Final Term' ? 5 : 0)) % 50), total_marks: 100 });
    for (let at = 0; at < marks.length; at += 500) must(await sb.from('exam_marks').insert(marks.slice(at, at + 500)), 'marks');
    for (const [n, type] of ['Quiz', 'Class Test'].entries()) {
      const t = must(await sb.from('tests').insert({ ...b, class_name: 'Class One-A', subject: 'English', test_date: `2026-12-1${n}`, title: `QA ${type} ${i + 1}`, total_marks: 20, status: 'Completed', test_type: type, created_by: who.id }).select('id').single(), 'test');
      must(await sb.from('test_marks').insert(studs.filter((s) => s.class_name === 'Class One-A').map((s, k) => ({ ...base, test_id: t.id, student_id: s.id, obtained: k === 0 ? 5 : 10 + ((k + n) % 10) }))), 'test marks');
    }
    // Alumni: one passed out, one left, taken from the last class list.
    const gone = must(await sb.from('students').select('id').eq('campus_id', c.id).eq('class_name', 'Class Five-A').eq('is_active', true).order('admission_no').limit(2), 'al');
    for (const [n, g] of gone.entries()) must(await sb.from('students').update({ is_active: false, status: n ? 'left' : 'passed_out', left_on: today }).eq('id', g.id), 'alumni');
    must(await sb.from('platform_settings').upsert({ key: `ptms:${sid}:${c.id}`, value: [
      { id: `qa-ptm-${i}-1`, date: '2026-12-30', start: '10:00', end: '10:30', cls: 'Class One-A', teacher: who.full_name, sids: [], mode: 'Online', venue: '', link: 'https://meet.example.com/qa', agenda: `QA online meeting ${i + 1}`, notes: '', status: 'Upcoming' },
      { id: `qa-ptm-${i}-2`, date: '2026-12-10', start: '11:00', end: '11:30', cls: 'Class Two-A', teacher: who.full_name, sids: [], mode: 'In person', venue: 'Hall', link: '', agenda: `QA past meeting ${i + 1}`, notes: '', status: 'Completed' }] }), 'ptm');
  }
  must(await sb.from('notices').insert({ school_id: sid, campus_id: null, kind: 'Notice', title: 'QA All campus notice', event_date: today, audience: 'All Staff', summary: 'all' }), 'all notice');
  console.log('extra seeded', camps.length, 'campuses');
})().catch((e) => { console.error(e.message); process.exit(1); });
