-- Flat pricing: no plans or size limits; each school has an agreed amount billed monthly or yearly.
-- schools.monthly_fee_pkr now holds the amount per billing cycle. The plan column and plan_configs stay unused.
alter table public.schools
  add column if not exists billing_cycle text not null default 'monthly'
  check (billing_cycle in ('monthly', 'yearly'));

update public.schools set student_limit = null where student_limit is not null;

-- Admissions is always available (it used to be tied to the Parent role).
update public.schools
set features = coalesce(features, '{}'::jsonb) || '{"students": true}'::jsonb
where features->>'students' = 'false';

-- Modules the old Starter plan locked are part of every school now.
update public.schools
set features = coalesce(features, '{}'::jsonb) || '{"expenses": true, "online": true, "testreports": true}'::jsonb
where plan = 'Starter';
