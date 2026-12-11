-- =====================================================================
-- Ilmchain Backend Module B1: Initial Seed Data (Session 2026–27)
-- Safe idempotent seed (plans, Beaconwood campus-1 fee/discount defaults). Tenants come from seed-tenants.sql
-- =====================================================================

insert into public.plan_configs (tier, monthly_fee_pkr, student_limit, campus_limit, tagline, highlights)
values
  ('Starter', 14000, 300, 1, 'Single-campus schools getting started with core academics & fees.',
    '["Up to 300 active students","1 campus · Core Attendance, Diary & Fees","School Admin, Teacher & Parent portals"]'::jsonb),
  ('Growth', 28000, 800, 2, 'Growing schools needing Online Classes, Expenses & Test Reports.',
    '["Up to 800 active students","Up to 2 campuses · Sibling Discounts & Expenses","Dedicated Accountant & Online Classes"]'::jsonb),
  ('Enterprise', 48000, null, null, 'Multi-campus school networks with Executive Principal oversight.',
    '["Unlimited students & unlimited campuses","Executive Principal 3-level Campus Selector","Custom branded login URLs & SkolBuddy customization"]'::jsonb)
on conflict (tier) do nothing;

-- Schools, campuses and sessions: see seed-tenants.sql (generated from the app's mock tenants; loaded first).

-- Seed Default Discount & Concession Rules for Beaconwood Campus 1
insert into public.discount_rules (school_id, campus_id, sibling_second_child_pct, sibling_third_plus_pct, teacher_child_pct, merit_default_pct, reference_default_pct, reference_max_pct, custom_max_pct, late_fine_pkr)
values
  ('11111111-1111-1111-1111-111111111101', '22222222-2222-2222-2222-222222222201', 10, 15, 50, 15, 10, 25, 30, 500)
on conflict (school_id, campus_id) do nothing;

-- Seed Class Fee Structure for Beaconwood Campus 1 (2026–27)
insert into public.fee_structures (school_id, campus_id, session_id, grade, tuition_pkr, activity_pkr, computer_pkr)
values
  ('11111111-1111-1111-1111-111111111101', '22222222-2222-2222-2222-222222222201', '33333333-3333-3333-3333-333333333301', 'Nursery', 11000, 1500, 0),
  ('11111111-1111-1111-1111-111111111101', '22222222-2222-2222-2222-222222222201', '33333333-3333-3333-3333-333333333301', 'Prep', 12000, 1500, 0),
  ('11111111-1111-1111-1111-111111111101', '22222222-2222-2222-2222-222222222201', '33333333-3333-3333-3333-333333333301', 'Class One', 14000, 1500, 1000),
  ('11111111-1111-1111-1111-111111111101', '22222222-2222-2222-2222-222222222201', '33333333-3333-3333-3333-333333333301', 'Class Two', 14500, 1500, 1000)
on conflict (campus_id, session_id, grade) do nothing;
