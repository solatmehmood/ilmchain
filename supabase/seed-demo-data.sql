-- =====================================================================
-- Ilmchain demo data for Beaconwood Campus 1 (DHA) — mirrors the Admin mock store (adminStore.tsx INITIAL_*).
-- Dummy data only. Idempotent (fixed ids, ON CONFLICT DO NOTHING). Run AFTER seed-tenants.sql, seed.sql and
-- `node --env-file=.env.local scripts/supabase/seed-auth-users.mjs` (needs the teacher/parent profiles).
-- =====================================================================
do $$
declare
  sch constant uuid := '11111111-1111-1111-1111-111111111101';
  cmp constant uuid := '22222222-2222-2222-2222-222222222201';
  ses constant uuid := '33333333-3333-3333-3333-333333333301';
  sarah uuid := (select id from public.profiles where email = 'sarah.ahmed@beacons.edu' limit 1);
  imran uuid := (select id from public.profiles where email = 'imran.malik@family.pk' limit 1);
begin
  insert into public.classes_sections (id, school_id, campus_id, session_id, grade, section, teacher_id, room, capacity) values
    ('44444444-4444-4444-4444-444444444401', sch, cmp, ses, 'Nursery',   'A', null,  'Room 101', 25),
    ('44444444-4444-4444-4444-444444444402', sch, cmp, ses, 'Prep',      'A', sarah, 'Room 102', 28),
    ('44444444-4444-4444-4444-444444444403', sch, cmp, ses, 'Class One', 'A', sarah, 'Room 104', 30),
    ('44444444-4444-4444-4444-444444444404', sch, cmp, ses, 'Class Two', 'A', null,  'Room 201', 30)
  on conflict (id) do nothing;

  insert into public.students (id, admission_no, school_id, campus_id, session_id, class_id, class_name, roll_no, full_name, guardian_name, guardian_phone, family_id, concession_type, concession_value, concession_unit, concession_note, admitted_on, created_at) values
    ('55555555-5555-5555-5555-555555555501', 'ST-2601', sch, cmp, ses, '44444444-4444-4444-4444-444444444403', 'Class One-A', 1, 'Ayaan Malik',  'Imran Malik', '+92 300 445 8891', 'FAM-101', 'Sibling', 10, 'pct', 'Family ID FAM-101',   '2026-08-10', '2026-08-10 09:00+00'),
    ('55555555-5555-5555-5555-555555555502', 'ST-2602', sch, cmp, ses, '44444444-4444-4444-4444-444444444403', 'Class One-A', 2, 'Hoorain Raza', 'Salman Raza', '+92 321 778 9901', null,      'None',    0,  'pct', null,                  '2026-08-12', '2026-08-12 09:00+00'),
    ('55555555-5555-5555-5555-555555555503', 'ST-2603', sch, cmp, ses, '44444444-4444-4444-4444-444444444403', 'Class One-A', 3, 'Zainab Tariq', 'Tariq Iqbal',  '+92 333 654 2210', null,      'Merit',   15, 'pct', 'Top Term 1 Score',    '2026-09-05', '2026-09-05 09:00+00'),
    ('55555555-5555-5555-5555-555555555504', 'ST-2604', sch, cmp, ses, '44444444-4444-4444-4444-444444444401', 'Nursery-A',   1, 'Zoya Malik',   'Imran Malik', '+92 300 445 8891', 'FAM-101', 'Sibling', 10, 'pct', 'Family ID FAM-101',   '2026-12-02', '2026-12-02 09:00+00')
  on conflict (id) do nothing;

  if imran is not null then
    insert into public.parent_students (parent_id, student_id, school_id) values
      (imran, '55555555-5555-5555-5555-555555555501', sch),
      (imran, '55555555-5555-5555-5555-555555555504', sch)
    on conflict do nothing;
  end if;

  insert into public.expenses (id, school_id, campus_id, session_id, expense_month, expense_date, category, title, amount_pkr, status) values
    ('66666666-6666-6666-6666-666666666601', sch, cmp, ses, '2026-12', '2026-12-03', 'Utilities',   'K-Electric Monthly Bill',     84500, 'Paid'),
    ('66666666-6666-6666-6666-666666666602', sch, cmp, ses, '2026-12', '2026-12-05', 'Events',      'Sports Week Banners & Kits',  42000, 'Paid'),
    ('66666666-6666-6666-6666-666666666603', sch, cmp, ses, '2026-11', '2026-11-22', 'Maintenance', 'Generator Service & Filters', 28000, 'Paid')
  on conflict (id) do nothing;

  insert into public.assets (id, school_id, campus_id, name, category, qty, value_pkr, condition) values
    ('77777777-7777-7777-7777-777777777701', sch, cmp, 'Computer Lab Workstations',  'IT & Labs', 24, 1680000, 'Good'),
    ('77777777-7777-7777-7777-777777777702', sch, cmp, 'Classroom Smart Projectors', 'IT & Labs', 8,  640000,  'Good'),
    ('77777777-7777-7777-7777-777777777703', sch, cmp, 'Science Lab Microscopes',    'IT & Labs', 12, 216000,  'Needs Repair')
  on conflict (id) do nothing;

  insert into public.issues (id, school_id, campus_id, type, subject, detail, reporter_id, reporter_name, reporter_role, status, official_response, created_at) values
    ('88888888-8888-8888-8888-888888888801', sch, cmp, 'Complaint',  'Gate 2 Dismissal Traffic', 'Pickup cars block the main lane around 01:40 PM. Requesting staggered primary dismissal.', imran, 'Imran Malik', 'parent', 'Open', '', '2026-12-06 09:00+00'),
    ('88888888-8888-8888-8888-888888888802', sch, cmp, 'Suggestion', 'Add Extra Reading Corner Books', 'Class One-A students finish weekly storybooks quickly and would love a refreshed Urdu & English shelf.', sarah, 'Ms. Sarah Ahmed', 'teacher', 'In Review', 'Order sent to library vendor.', '2026-12-05 09:00+00'),
    ('88888888-8888-8888-8888-888888888803', sch, cmp, 'Feedback',   'Smooth Monthly Challan WhatsApp Alerts', 'Receiving the fee due reminder 5 days ahead was very convenient.', null, 'Salman Raza', 'parent', 'Resolved', 'Thank you for the positive feedback.', '2026-12-03 09:00+00')
  on conflict (id) do nothing;

  insert into public.fee_challans (id, challan_no, school_id, campus_id, session_id, student_id, billing_month, due_date, tuition_pkr, activity_pkr, computer_pkr, discount_type, discount_reason, discount_amount_pkr, fine_pkr, paid_pkr, status) values
    ('99999999-9999-9999-9999-999999999901', 'CH-2612-01', sch, cmp, ses, '55555555-5555-5555-5555-555555555501', '2026-12', '2026-12-10', 14000, 1500, 1000, 'Sibling', 'Family ID FAM-101', 1400, 0, 0, 'Unpaid'),
    ('99999999-9999-9999-9999-999999999902', 'CH-2611-01', sch, cmp, ses, '55555555-5555-5555-5555-555555555501', '2026-11', '2026-11-10', 14000, 1500, 1000, 'Sibling', 'Family ID FAM-101', 1400, 0, 15100, 'Paid'),
    ('99999999-9999-9999-9999-999999999903', 'CH-2612-02', sch, cmp, ses, '55555555-5555-5555-5555-555555555502', '2026-12', '2026-12-05', 14000, 1500, 1000, 'None', null, 0, 500, 8000, 'Overdue'),
    ('99999999-9999-9999-9999-999999999904', 'CH-2612-03', sch, cmp, ses, '55555555-5555-5555-5555-555555555503', '2026-12', '2026-12-10', 14000, 1500, 1000, 'Merit', 'Top Term 1 Score', 2100, 0, 14400, 'Paid'),
    ('99999999-9999-9999-9999-999999999905', 'CH-2612-04', sch, cmp, ses, '55555555-5555-5555-5555-555555555504', '2026-12', '2026-12-10', 11000, 1500, 0, 'Sibling', 'Family ID FAM-101', 1100, 0, 0, 'Unpaid')
  on conflict (id) do nothing;

  insert into public.fee_payments (id, receipt_no, school_id, campus_id, session_id, challan_id, student_id, paid_date, amount_pkr, method) values
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaa01', 'RC-10041', sch, cmp, ses, '99999999-9999-9999-9999-999999999902', '55555555-5555-5555-5555-555555555501', '2026-11-08', 15100, 'Bank Transfer'),
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaa02', 'RC-10042', sch, cmp, ses, '99999999-9999-9999-9999-999999999903', '55555555-5555-5555-5555-555555555502', '2026-12-04', 8000, 'Cash'),
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaa03', 'RC-10043', sch, cmp, ses, '99999999-9999-9999-9999-999999999904', '55555555-5555-5555-5555-555555555503', '2026-12-06', 14400, 'Online (1Link)')
  on conflict (id) do nothing;
end $$;
