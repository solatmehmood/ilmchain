-- Campus salary-cut rules and the type of each fixed salary deduction (user, 2026-12-26). Idempotent.

alter table public.staff_salaries
  add column if not exists deduction_type text check (deduction_type is null or char_length(deduction_type) <= 80);

create table if not exists public.campus_salary_rules (
  campus_id uuid primary key references public.campuses(id) on delete cascade,
  school_id uuid not null references public.schools(id) on delete cascade,
  -- [{when: late|absent|leave, every: n, cut: days|pkr|dayPct|basicPct, value: n}]
  rules jsonb not null default '[]'::jsonb check (jsonb_typeof(rules) = 'array' and jsonb_array_length(rules) <= 20),
  free_absences integer not null default 0 check (free_absences between 0 and 31),
  updated_at timestamptz not null default now()
);

alter table public.campus_salary_rules enable row level security;

drop policy if exists "campus_salary_rules_select" on public.campus_salary_rules;
create policy "campus_salary_rules_select" on public.campus_salary_rules
  for select using (
    public.sg_can_access_campus(school_id, campus_id)
    and public.sg_role() in ('superadmin', 'group', 'admin', 'accountant')
  );

drop policy if exists "campus_salary_rules_write" on public.campus_salary_rules;
create policy "campus_salary_rules_write" on public.campus_salary_rules
  for all using (
    public.sg_is_school_writable(school_id)
    and public.sg_school_id() = school_id
    and public.sg_campus_id() = campus_id
    and public.sg_role() in ('accountant', 'admin')
  )
  with check (
    public.sg_is_school_writable(school_id)
    and public.sg_school_id() = school_id
    and public.sg_campus_id() = campus_id
    and public.sg_role() in ('accountant', 'admin')
  );

notify pgrst, 'reload schema';
