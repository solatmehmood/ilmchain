-- Production seed: platform reference data only. No schools, users or demo rows. Run after supabase/migrations/*.sql.
insert into public.plan_configs (tier, monthly_fee_pkr, student_limit, campus_limit, tagline, highlights)
values
  ('Starter', 14000, 300, 1, 'Single-campus schools getting started with core academics & fees.',
    '["Up to 300 active students","1 campus · Core Attendance, Diary & Fees","School Admin, Teacher & Parent portals"]'::jsonb),
  ('Growth', 28000, 800, 2, 'Growing schools needing Online Classes, Expenses & Test Reports.',
    '["Up to 800 active students","Up to 2 campuses · Sibling Discounts & Expenses","Dedicated Accountant & Online Classes"]'::jsonb),
  ('Enterprise', 48000, null, null, 'Multi-campus school networks with Executive Principal oversight.',
    '["Unlimited students & unlimited campuses","Executive Principal 3-level Campus Selector","Custom branded login URLs & SkolBuddy customization"]'::jsonb)
on conflict (tier) do nothing;
