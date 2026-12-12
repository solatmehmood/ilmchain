// Seeds the Teacher portal demo rows (same data as the mock teacherStore). Run after seed-demo-data.mjs and seed-parent-data.mjs.
// Idempotent: duplicates ignored. Usage: node --env-file=.env.local scripts/supabase/seed-teacher-data.mjs
const U = process.env.NEXT_PUBLIC_SUPABASE_URL, K = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!U || !K) throw new Error('NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY missing');
const H = { apikey: K, Authorization: 'Bearer ' + K, 'Content-Type': 'application/json' };
const sch = '11111111-1111-1111-1111-111111111101', cmp = '22222222-2222-2222-2222-222222222201', ses = '33333333-3333-3333-3333-333333333301';
const base = { school_id: sch, campus_id: cmp, session_id: ses };
const sid = (n) => `55555555-5555-5555-5555-5555555555${n}`;
const send = async (label, url, init) => {
  const r = await fetch(`${U}/rest/v1/${url}`, init);
  console.log(label.padEnd(16), r.ok ? 'ok' : 'FAIL ' + r.status + ' ' + (await r.text()));
  if (!r.ok) process.exitCode = 1;
};
const up = (table, rows, conflict) => send(table, `${table}?on_conflict=${conflict}`, { method: 'POST', headers: { ...H, Prefer: 'resolution=ignore-duplicates,return=minimal' }, body: JSON.stringify(rows) });
// the class-teacher class is read from the profile title
await send('profiles', 'profiles?email=eq.sarah.ahmed@beacons.edu&title=eq.', { method: 'PATCH', headers: H, body: JSON.stringify({ title: 'Class One-A (Class Teacher) · Prep-A' }) });
await send('tests', 'tests?id=eq.dddddddd-dddd-dddd-dddd-dddddddddd02&avg_score=is.null', { method: 'PATCH', headers: H, body: JSON.stringify({ avg_score: 21.4 }) });
await up('attendance', [['02', 'Present'], ['03', 'Late']].map(([n, status]) => ({ ...base, student_id: sid(n), att_date: '2026-12-08', status, note: null })), 'student_id,att_date');
await up('exam_marks', [['01', 'Mathematics', 88, 'A'], ['02', 'Mathematics', 79, 'B'], ['03', 'Mathematics', 92, 'A+'], ['04', 'Phonics', 85, 'A']]
  .map(([n, subject, obtained_marks, grade]) => ({ ...base, student_id: sid(n), term: 'Mid-Term', subject, obtained_marks, total_marks: 100, grade })), 'student_id,session_id,term,subject');
