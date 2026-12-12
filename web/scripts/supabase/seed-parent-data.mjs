// Seeds the Parent portal demo rows (same data as the mock parentStore) through the REST API with the service role.
// Run after seed-demo-data.mjs. Idempotent: fixed ids, duplicates ignored. Usage: node --env-file=.env.local scripts/supabase/seed-parent-data.mjs
const U = process.env.NEXT_PUBLIC_SUPABASE_URL, K = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!U || !K) throw new Error('NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY missing');
const H = { apikey: K, Authorization: 'Bearer ' + K, 'Content-Type': 'application/json' };
const sch = '11111111-1111-1111-1111-111111111101', cmp = '22222222-2222-2222-2222-222222222201', ses = '33333333-3333-3333-3333-333333333301';
const base = { school_id: sch, campus_id: cmp, session_id: ses };
const id = (p, n) => `${p.repeat(8)}-${p.repeat(4)}-${p.repeat(4)}-${p.repeat(4)}-${p.repeat(10)}${String(n).padStart(2, '0')}`;
const up = async (table, rows, conflict = 'id') => {
  const r = await fetch(`${U}/rest/v1/${table}?on_conflict=${conflict}`, { method: 'POST', headers: { ...H, Prefer: 'resolution=ignore-duplicates,return=minimal' }, body: JSON.stringify(rows) });
  console.log(table.padEnd(16), r.ok ? 'ok' : 'FAIL ' + r.status + ' ' + (await r.text()));
  if (!r.ok) process.exitCode = 1;
};
const ayaan = '55555555-5555-5555-5555-555555555501', zoya = '55555555-5555-5555-5555-555555555504';
const att = (student_id, att_date, status = 'Present', note = null) => ({ school_id: sch, campus_id: cmp, session_id: ses, student_id, att_date, status, note });
await up('attendance', [
  att(ayaan, '2026-12-08'), att(ayaan, '2026-12-07'), att(ayaan, '2026-12-04', 'Late', 'Arrived 10 mins after assembly'), att(ayaan, '2026-12-03'), att(ayaan, '2026-12-02'),
  att(zoya, '2026-12-08'), att(zoya, '2026-12-07'), att(zoya, '2026-12-04'), att(zoya, '2026-12-03'),
], 'student_id,att_date');
const diary = (n, class_name, subject, title, instructions) => ({ id: id('b', n), ...base, class_name, subject, entry_date: '2026-12-08', title, instructions });
await up('diary_entries', [
  diary(1, 'Class One-A', 'English', 'Workbook Page 42 — Nouns & Verbs', 'Complete Exercises A & B neatly and read the short passage aloud.'),
  diary(2, 'Class One-A', 'Mathematics', '2-Digit Addition Practice', 'Solve questions 1 to 10 on page 58.'),
  diary(3, 'Nursery-A', 'Phonics', 'Letter Sounds M, N, O', 'Trace the letters and color the matching pictures.'),
]);
const sarah = (await (await fetch(`${U}/rest/v1/profiles?select=id&email=eq.sarah.ahmed@beacons.edu`, { headers: H })).json())[0]?.id ?? null;
const oc = (n, class_name, subject, teacher_id, class_time, meeting_url) => ({ id: id('c', n), ...base, class_name, subject, teacher_id, class_date: '2026-12-09', class_time, platform: 'Zoom', meeting_url, status: 'Scheduled' });
await up('online_classes', [
  oc(1, 'Class One-A', 'English Grammar', sarah, '10:00 AM', 'https://zoom.us/j/8849201122'),
  oc(2, 'Nursery-A', 'Phonics Circle', null, '09:30 AM', 'https://zoom.us/j/7744112233'),
]);
const test = (n, class_name, subject, test_date, title, status) => ({ id: id('d', n), ...base, class_name, subject, test_date, title, total_marks: 25, status });
await up('tests', [
  test(1, 'Class One-A', 'English', '2026-12-12', 'Reading Comprehension Quiz', 'Scheduled'),
  test(2, 'Class One-A', 'Mathematics', '2026-12-04', 'Chapter 5 Addition Quiz', 'Completed'),
  test(3, 'Nursery-A', 'Phonics', '2026-12-11', 'Oral Letter Recognition', 'Scheduled'),
]);
const mark = (student_id, subject, obtained_marks, grade, remark) => ({ school_id: sch, campus_id: cmp, session_id: ses, student_id, term: 'First Term', subject, obtained_marks, total_marks: 100, grade, remark });
await up('exam_marks', [
  mark(ayaan, 'English', 88, 'A', 'Very good reading fluency'), mark(ayaan, 'Mathematics', 92, 'A+', 'Strong mental arithmetic'),
  mark(ayaan, 'General Science', 85, 'A', 'Curious and participates well'), mark(ayaan, 'Urdu', 84, 'A', 'Neat handwriting'),
  mark(zoya, 'Phonics & Reading', 94, 'A+', 'Bright and cheerful learner'), mark(zoya, 'Early Numbers', 90, 'A+', 'Counts confidently'),
  mark(zoya, 'Art & Craft', 96, 'A+', 'Very creative'),
], 'student_id,session_id,term,subject');
