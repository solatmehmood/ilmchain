-- =====================================================================
-- Ilmchain Accountant Module: Staff Payroll (Salary Structures & Payslips)
-- Multi-Tenant · Multi-Campus · Attendance-Linked Deductions
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. TABLES
-- ---------------------------------------------------------------------
create table if not exists public.staff_salaries (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  campus_id uuid not null references public.campuses(id) on delete cascade,
  staff_id uuid not null references public.profiles(id) on delete cascade,
  base_salary_pkr integer not null default 0 check (base_salary_pkr >= 0),
  allowances_pkr integer not null default 0 check (allowances_pkr >= 0),
  default_deduction_pkr integer not null default 0 check (default_deduction_pkr >= 0),
  working_days_per_month integer not null default 26 check (working_days_per_month between 1 and 31),
  bank_name text not null default '',
  bank_account text not null default '',
  updated_at timestamptz not null default now(),
  unique (school_id, staff_id)
);

create table if not exists public.payroll_slips (
  id uuid primary key default gen_random_uuid(),
  slip_no text not null,
  school_id uuid not null references public.schools(id) on delete cascade,
  campus_id uuid not null references public.campuses(id) on delete cascade,
  session_id uuid not null references public.academic_sessions(id) on delete cascade,
  staff_id uuid not null references public.profiles(id) on delete cascade,
  payroll_month text not null, -- 'YYYY-MM'
  base_salary_pkr integer not null default 0 check (base_salary_pkr >= 0),
  allowances_pkr integer not null default 0 check (allowances_pkr >= 0),
  bonus_pkr integer not null default 0 check (bonus_pkr >= 0),
  working_days integer not null default 26 check (working_days between 1 and 31),
  absent_days integer not null default 0 check (absent_days >= 0),
  attendance_deduction_pkr integer not null default 0 check (attendance_deduction_pkr >= 0),
  other_deduction_pkr integer not null default 0 check (other_deduction_pkr >= 0),
  deduction_note text,
  net_payable_pkr integer not null default 0 check (net_payable_pkr >= 0),
  status text not null default 'Draft' check (status in ('Draft', 'Approved', 'Paid')),
  paid_date date,
  payment_method text check (payment_method is null or payment_method in ('Bank Transfer', 'Cash', 'Cheque')),
  payment_ref text,
  paid_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, slip_no),
  unique (staff_id, payroll_month)
);

create index if not exists idx_staff_salaries_scope
  on public.staff_salaries (school_id, campus_id);

create index if not exists idx_payroll_slips_scope_month
  on public.payroll_slips (school_id, campus_id, payroll_month, status);

-- ---------------------------------------------------------------------
-- 2. ROW-LEVEL SECURITY (RLS)
-- ---------------------------------------------------------------------
alter table public.staff_salaries enable row level security;
alter table public.payroll_slips enable row level security;

-- staff_salaries: accountant, admin, group (school-wide) and superadmin can read; accountant & admin write on own campus
drop policy if exists "staff_salaries_select" on public.staff_salaries;
create policy "staff_salaries_select" on public.staff_salaries
  for select using (
    public.sg_can_access_campus(school_id, campus_id)
    and public.sg_role() in ('superadmin', 'group', 'admin', 'accountant')
  );

drop policy if exists "staff_salaries_write" on public.staff_salaries;
create policy "staff_salaries_write" on public.staff_salaries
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

-- payroll_slips: accountant, admin, group, superadmin can read campus slips; staff can read their own slips; accountant & admin write
drop policy if exists "payroll_slips_select" on public.payroll_slips;
create policy "payroll_slips_select" on public.payroll_slips
  for select using (
    (
      public.sg_can_access_campus(school_id, campus_id)
      and public.sg_role() in ('superadmin', 'group', 'admin', 'accountant')
    )
    or staff_id = auth.uid()
  );

drop policy if exists "payroll_slips_write" on public.payroll_slips;
create policy "payroll_slips_write" on public.payroll_slips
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

-- ---------------------------------------------------------------------
-- 3. GRANTS (matches 202612120001_api_grants.sql)
-- ---------------------------------------------------------------------
grant all on public.staff_salaries, public.payroll_slips to service_role;
grant select, insert, update, delete on public.staff_salaries, public.payroll_slips to authenticated;
