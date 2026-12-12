// Seeds the Admin demo rows (same data as supabase/seed-demo-data.sql) through the REST API with the service role.
// Idempotent: fixed ids, duplicates ignored. Usage: node --env-file=.env.local scripts/supabase/seed-demo-data.mjs
const U = process.env.NEXT_PUBLIC_SUPABASE_URL, K = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!U || !K) throw new Error('NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY missing');
const H = { apikey: K, Authorization: 'Bearer ' + K, 'Content-Type': 'application/json' };
const sch = '11111111-1111-1111-1111-111111111101', cmp = '22222222-2222-2222-2222-222222222201', ses = '33333333-3333-3333-3333-333333333301';
const get = async (q) => (await fetch(`${U}/rest/v1/${q}`, { headers: H })).json();
const up = async (table, rows, conflict = 'id') => {
  const r = await fetch(`${U}/rest/v1/${table}?on_conflict=${conflict}`, { method: 'POST', headers: { ...H, Prefer: 'resolution=ignore-duplicates,return=minimal' }, body: JSON.stringify(rows) });
  console.log(table.padEnd(16), r.ok ? 'ok' : 'FAIL ' + r.status + ' ' + (await r.text()));
};
const sarah = (await get('profiles?select=id&email=eq.sarah.ahmed@beacons.edu'))[0]?.id ?? null;
const imran = (await get('profiles?select=id&email=eq.imran.malik@family.pk'))[0]?.id ?? null;
const base = { school_id: sch, campus_id: cmp };
const cid = (n) => `44444444-4444-4444-4444-4444444444${n}`, sid = (n) => `55555555-5555-5555-5555-5555555555${n}`;
await up('classes_sections', [
  { id: cid('01'), ...base, session_id: ses, grade: 'Nursery', section: 'A', teacher_id: null, room: 'Room 101', capacity: 25 },
  { id: cid('02'), ...base, session_id: ses, grade: 'Prep', section: 'A', teacher_id: sarah, room: 'Room 102', capacity: 28 },
  { id: cid('03'), ...base, session_id: ses, grade: 'Class One', section: 'A', teacher_id: sarah, room: 'Room 104', capacity: 30 },
  { id: cid('04'), ...base, session_id: ses, grade: 'Class Two', section: 'A', teacher_id: null, room: 'Room 201', capacity: 30 },
]);
const stu = (n, adm, cls, cn, roll, name, g, ph, fam, ct, cv, note, on) => ({ id: sid(n), admission_no: adm, ...base, session_id: ses, class_id: cid(cls), class_name: cn, roll_no: roll, full_name: name, guardian_name: g, guardian_phone: ph, family_id: fam, concession_type: ct, concession_value: cv, concession_unit: 'pct', concession_note: note, admitted_on: on, created_at: on + 'T09:00:00Z' });
await up('students', [
  stu('01', 'ST-2601', '03', 'Class One-A', 1, 'Ayaan Malik', 'Imran Malik', '+92 300 445 8891', 'FAM-101', 'Sibling', 10, 'Family ID FAM-101', '2026-08-10'),
  stu('02', 'ST-2602', '03', 'Class One-A', 2, 'Hoorain Raza', 'Salman Raza', '+92 321 778 9901', null, 'None', 0, null, '2026-08-12'),
  stu('03', 'ST-2603', '03', 'Class One-A', 3, 'Zainab Tariq', 'Tariq Iqbal', '+92 333 654 2210', null, 'Merit', 15, 'Top Term 1 Score', '2026-09-05'),
  stu('04', 'ST-2604', '01', 'Nursery-A', 1, 'Zoya Malik', 'Imran Malik', '+92 300 445 8891', 'FAM-101', 'Sibling', 10, 'Family ID FAM-101', '2026-12-02'),
]);
if (imran) await up('parent_students', [{ parent_id: imran, student_id: sid('01'), school_id: sch }, { parent_id: imran, student_id: sid('04'), school_id: sch }], 'parent_id,student_id');
const ex = (n, m, d, c, t, a) => ({ id: `66666666-6666-6666-6666-6666666666${n}`, ...base, session_id: ses, expense_month: m, expense_date: d, category: c, title: t, amount_pkr: a, status: 'Paid' });
await up('expenses', [ex('01', '2026-12', '2026-12-03', 'Utilities', 'K-Electric Monthly Bill', 84500), ex('02', '2026-12', '2026-12-05', 'Events', 'Sports Week Banners & Kits', 42000), ex('03', '2026-11', '2026-11-22', 'Maintenance', 'Generator Service & Filters', 28000)]);
const as = (n, name, qty, v, cond) => ({ id: `77777777-7777-7777-7777-7777777777${n}`, ...base, name, category: 'IT & Labs', qty, value_pkr: v, condition: cond });
await up('assets', [as('01', 'Computer Lab Workstations', 24, 1680000, 'Good'), as('02', 'Classroom Smart Projectors', 8, 640000, 'Good'), as('03', 'Science Lab Microscopes', 12, 216000, 'Needs Repair')]);
const is = (n, type, subject, detail, rid, rname, rrole, status, resp, day) => ({ id: `88888888-8888-8888-8888-8888888888${n}`, ...base, type, subject, detail, reporter_id: rid, reporter_name: rname, reporter_role: rrole, status, official_response: resp, created_at: day + 'T09:00:00Z' });
await up('issues', [
  is('01', 'Complaint', 'Gate 2 Dismissal Traffic', 'Pickup cars block the main lane around 01:40 PM. Requesting staggered primary dismissal.', imran, 'Imran Malik', 'parent', 'Open', '', '2026-12-06'),
  is('02', 'Suggestion', 'Add Extra Reading Corner Books', 'Class One-A students finish weekly storybooks quickly and would love a refreshed Urdu & English shelf.', sarah, 'Ms. Sarah Ahmed', 'teacher', 'In Review', 'Order sent to library vendor.', '2026-12-05'),
  is('03', 'Feedback', 'Smooth Monthly Challan WhatsApp Alerts', 'Receiving the fee due reminder 5 days ahead was very convenient.', null, 'Salman Raza', 'parent', 'Resolved', 'Thank you for the positive feedback.', '2026-12-03'),
]);
const ch = (n, no, s, m, due, t, a, c, dt, why, d, f, paid, status) => ({ id: `99999999-9999-9999-9999-9999999999${n}`, challan_no: no, ...base, session_id: ses, student_id: sid(s), billing_month: m, due_date: due, tuition_pkr: t, activity_pkr: a, computer_pkr: c, discount_type: dt, discount_reason: why, discount_amount_pkr: d, fine_pkr: f, paid_pkr: paid, status });
await up('fee_challans', [
  ch('01', 'CH-2612-01', '01', '2026-12', '2026-12-10', 14000, 1500, 1000, 'Sibling', 'Family ID FAM-101', 1400, 0, 0, 'Unpaid'),
  ch('02', 'CH-2611-01', '01', '2026-11', '2026-11-10', 14000, 1500, 1000, 'Sibling', 'Family ID FAM-101', 1400, 0, 15100, 'Paid'),
  ch('03', 'CH-2612-02', '02', '2026-12', '2026-12-05', 14000, 1500, 1000, 'None', null, 0, 500, 8000, 'Overdue'),
  ch('04', 'CH-2612-03', '03', '2026-12', '2026-12-10', 14000, 1500, 1000, 'Merit', 'Top Term 1 Score', 2100, 0, 14400, 'Paid'),
  ch('05', 'CH-2612-04', '04', '2026-12', '2026-12-10', 11000, 1500, 0, 'Sibling', 'Family ID FAM-101', 1100, 0, 0, 'Unpaid'),
]);
const pay = (n, no, c, s, date, amt, method) => ({ id: `aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaa${n}`, receipt_no: no, ...base, session_id: ses, challan_id: `99999999-9999-9999-9999-9999999999${c}`, student_id: sid(s), paid_date: date, amount_pkr: amt, method });
await up('fee_payments', [
  pay('01', 'RC-10041', '02', '01', '2026-11-08', 15100, 'Bank Transfer'),
  pay('02', 'RC-10042', '03', '02', '2026-12-04', 8000, 'Cash'),
  pay('03', 'RC-10043', '04', '03', '2026-12-06', 14400, 'Online (1Link)'),
]);
