-- =====================================================================
-- Ilmchain Backend Module B1: Core Multi-Tenant PostgreSQL Schema
-- Target: Supabase Free Tier (100% Standard PostgreSQL — Zero Lock-In)
-- Default Academic Session: 2026–27
-- =====================================================================

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------
-- 1. ENUM TYPES
-- ---------------------------------------------------------------------
do $$ begin
  create type public.user_role as enum (
    'superadmin', 'group', 'admin', 'accountant', 'teacher', 'parent'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.plan_tier as enum ('Starter', 'Growth', 'Enterprise');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.billing_state as enum ('Trial', 'Active', 'Grace', 'Locked');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.lockout_mode as enum ('blur', 'force_signout');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.fee_discount_type as enum (
    'None', 'Sibling', 'Merit', 'Teacher Child', 'Reference', 'Custom'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.challan_status as enum ('Paid', 'Partial', 'Unpaid', 'Overdue');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.attendance_status as enum ('Present', 'Late', 'Absent');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.issue_type as enum ('Complaint', 'Suggestion', 'Feedback');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.issue_status as enum ('Open', 'In Review', 'Resolved');
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------
-- 2. PLATFORM & TENANT GOVERNANCE (B1.1)
-- ---------------------------------------------------------------------
create table if not exists public.plan_configs (
  tier public.plan_tier primary key,
  monthly_fee_pkr integer not null check (monthly_fee_pkr >= 0),
  student_limit integer, -- null = unlimited
  campus_limit integer,  -- null = unlimited
  tagline text not null default '',
  highlights jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.schools (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  city text not null default 'Karachi',
  country text not null default 'Pakistan',
  principal_email text not null,
  plan public.plan_tier not null default 'Growth',
  monthly_fee_pkr integer not null check (monthly_fee_pkr >= 0),
  student_limit integer,
  status public.billing_state not null default 'Trial',
  lockout_mode public.lockout_mode not null default 'blur',
  accent_color text not null default '#162B4D',
  logo_url text,
  assistant_name text not null default 'SkolBuddy',
  enabled_roles jsonb not null default '{"admin":true,"teacher":true,"group":false,"accountant":true,"parent":true}'::jsonb,
  features jsonb not null default '{"campuses":false,"students":true,"siblings":true,"attendance":true,"online":true,"diary":true,"testsched":true,"testreports":true,"exams":true,"fees":true,"expenses":true,"ptm":true,"complaints":true,"guides":true}'::jsonb,
  whatsapp_config jsonb not null default '{"enabled":false,"phone_number_id":null}'::jsonb,
  next_invoice_date date not null default (current_date + interval '30 days')::date,
  trial_ends_at date,
  deleted_at timestamptz,
  delete_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.campuses (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  slug text not null,
  name text not null,
  city text not null default 'Karachi',
  head_name text not null default '',
  features jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (school_id, slug)
);

create table if not exists public.academic_sessions (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  name text not null, -- e.g. '2026–27'
  term text not null default 'Term 2',
  start_date date not null,
  end_date date not null,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  unique (school_id, name)
);

-- ---------------------------------------------------------------------
-- 3. IDENTITIES, CLASSES & STUDENTS (B1.2)
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key, -- matches auth.users.id in Supabase Auth
  school_id uuid references public.schools(id) on delete cascade,
  campus_id uuid references public.campuses(id) on delete set null,
  role public.user_role not null,
  full_name text not null,
  email text not null unique,
  phone text not null default '',
  avatar_url text,
  title text not null default '',
  assignment text not null default '',
  is_active boolean not null default true,
  must_change_password boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.classes_sections (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  campus_id uuid not null references public.campuses(id) on delete cascade,
  session_id uuid not null references public.academic_sessions(id) on delete cascade,
  grade text not null,
  section text not null default 'A',
  teacher_id uuid references public.profiles(id) on delete set null,
  room text not null default '',
  capacity integer not null default 28 check (capacity > 0),
  created_at timestamptz not null default now(),
  unique (campus_id, session_id, grade, section)
);

create table if not exists public.students (
  id uuid primary key default gen_random_uuid(),
  admission_no text not null,
  school_id uuid not null references public.schools(id) on delete cascade,
  campus_id uuid not null references public.campuses(id) on delete cascade,
  session_id uuid not null references public.academic_sessions(id) on delete cascade,
  class_id uuid references public.classes_sections(id) on delete set null,
  class_name text not null,
  roll_no integer not null default 1,
  full_name text not null,
  photo_url text,
  guardian_name text not null,
  guardian_email text,
  guardian_phone text not null default '',
  family_id text,
  concession_type public.fee_discount_type not null default 'None',
  concession_value numeric(10,2) not null default 0,
  concession_unit text not null default 'pct' check (concession_unit in ('pct', 'pkr')),
  concession_note text,
  admitted_on date not null default current_date,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (school_id, admission_no)
);

create table if not exists public.parent_students (
  parent_id uuid not null references public.profiles(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  school_id uuid not null references public.schools(id) on delete cascade,
  primary key (parent_id, student_id)
);

-- ---------------------------------------------------------------------
-- 4. FINANCE: DISCOUNT RULES, ACTIVITIES, CHALLANS & PAYMENTS (B1.3)
-- ---------------------------------------------------------------------
create table if not exists public.discount_rules (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  campus_id uuid not null references public.campuses(id) on delete cascade,
  sibling_second_child_pct numeric(5,2) not null default 10,
  sibling_third_plus_pct numeric(5,2) not null default 15,
  teacher_child_pct numeric(5,2) not null default 50,
  merit_default_pct numeric(5,2) not null default 15,
  reference_default_pct numeric(5,2) not null default 10,
  reference_max_pct numeric(5,2) not null default 25,
  custom_max_pct numeric(5,2) not null default 30,
  late_fine_pkr integer not null default 500 check (late_fine_pkr >= 0),
  require_reason_for_custom_and_ref boolean not null default true,
  updated_at timestamptz not null default now(),
  unique (school_id, campus_id)
);

create table if not exists public.fee_structures (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  campus_id uuid not null references public.campuses(id) on delete cascade,
  session_id uuid not null references public.academic_sessions(id) on delete cascade,
  grade text not null,
  tuition_pkr integer not null default 0 check (tuition_pkr >= 0),
  activity_pkr integer not null default 0 check (activity_pkr >= 0),
  computer_pkr integer not null default 0 check (computer_pkr >= 0),
  updated_at timestamptz not null default now(),
  unique (campus_id, session_id, grade)
);

create table if not exists public.monthly_activities (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  campus_id uuid not null references public.campuses(id) on delete cascade,
  session_id uuid not null references public.academic_sessions(id) on delete cascade,
  billing_month text not null, -- 'YYYY-MM'
  target_class text not null default 'All', -- 'All' or class_name
  label text not null, -- e.g. 'Sports Week'
  amount_pkr integer not null check (amount_pkr > 0),
  created_at timestamptz not null default now()
);

create table if not exists public.fee_challans (
  id uuid primary key default gen_random_uuid(),
  challan_no text not null,
  school_id uuid not null references public.schools(id) on delete cascade,
  campus_id uuid not null references public.campuses(id) on delete cascade,
  session_id uuid not null references public.academic_sessions(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  billing_month text not null, -- 'YYYY-MM'
  due_date date not null,
  tuition_pkr integer not null default 0,
  activity_pkr integer not null default 0,
  computer_pkr integer not null default 0,
  extra_charges jsonb not null default '[]'::jsonb,
  discount_type public.fee_discount_type not null default 'None',
  discount_reason text,
  discount_amount_pkr integer not null default 0 check (discount_amount_pkr >= 0),
  fine_pkr integer not null default 0 check (fine_pkr >= 0),
  installments jsonb not null default '[]'::jsonb,
  paid_pkr integer not null default 0 check (paid_pkr >= 0),
  status public.challan_status not null default 'Unpaid',
  created_at timestamptz not null default now(),
  unique (school_id, challan_no),
  unique (student_id, billing_month)
);

create table if not exists public.fee_payments (
  id uuid primary key default gen_random_uuid(),
  receipt_no text not null,
  school_id uuid not null references public.schools(id) on delete cascade,
  campus_id uuid not null references public.campuses(id) on delete cascade,
  session_id uuid not null references public.academic_sessions(id) on delete cascade,
  challan_id uuid not null references public.fee_challans(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  paid_date date not null default current_date,
  amount_pkr integer not null check (amount_pkr > 0),
  method text not null check (method in ('Bank Transfer', 'Cash', 'Online (1Link)', 'Card', 'Cheque')),
  recorded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (school_id, receipt_no)
);

-- ---------------------------------------------------------------------
-- 5. ACADEMICS, OPERATIONS, COMPLAINTS & NOTIFICATIONS
-- ---------------------------------------------------------------------
create table if not exists public.attendance (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  campus_id uuid not null references public.campuses(id) on delete cascade,
  session_id uuid not null references public.academic_sessions(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  att_date date not null,
  status public.attendance_status not null default 'Present',
  note text,
  marked_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (student_id, att_date)
);

create table if not exists public.diary_entries (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  campus_id uuid not null references public.campuses(id) on delete cascade,
  session_id uuid not null references public.academic_sessions(id) on delete cascade,
  class_name text not null,
  subject text not null,
  entry_date date not null default current_date,
  title text not null,
  instructions text not null,
  posted_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.online_classes (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  campus_id uuid not null references public.campuses(id) on delete cascade,
  session_id uuid not null references public.academic_sessions(id) on delete cascade,
  class_name text not null,
  subject text not null,
  teacher_id uuid references public.profiles(id) on delete set null,
  class_date date not null,
  class_time text not null,
  platform text not null check (platform in ('Zoom', 'Google Meet')),
  meeting_url text not null,
  attendees_count integer not null default 0,
  status text not null default 'Scheduled' check (status in ('Scheduled', 'Completed')),
  created_at timestamptz not null default now()
);

create table if not exists public.tests (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  campus_id uuid not null references public.campuses(id) on delete cascade,
  session_id uuid not null references public.academic_sessions(id) on delete cascade,
  class_name text not null,
  subject text not null,
  test_date date not null,
  title text not null,
  total_marks integer not null check (total_marks > 0),
  avg_score numeric(6,2),
  pass_pct numeric(5,2),
  status text not null default 'Scheduled' check (status in ('Scheduled', 'Completed')),
  created_at timestamptz not null default now()
);

create table if not exists public.exam_marks (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  campus_id uuid not null references public.campuses(id) on delete cascade,
  session_id uuid not null references public.academic_sessions(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  term text not null default 'Term 2',
  subject text not null,
  obtained_marks numeric(6,2) not null check (obtained_marks >= 0),
  total_marks numeric(6,2) not null default 100 check (total_marks > 0),
  grade text not null default 'A',
  remark text,
  updated_at timestamptz not null default now(),
  unique (student_id, session_id, term, subject)
);

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  campus_id uuid not null references public.campuses(id) on delete cascade,
  session_id uuid not null references public.academic_sessions(id) on delete cascade,
  expense_month text not null, -- 'YYYY-MM'
  expense_date date not null default current_date,
  category text not null,
  title text not null,
  amount_pkr integer not null check (amount_pkr > 0),
  status text not null default 'Paid' check (status in ('Paid', 'Pending')),
  created_at timestamptz not null default now()
);

create table if not exists public.assets (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  campus_id uuid not null references public.campuses(id) on delete cascade,
  name text not null,
  category text not null,
  qty integer not null default 1 check (qty > 0),
  value_pkr integer not null check (value_pkr >= 0),
  condition text not null default 'Good' check (condition in ('Good', 'Needs Repair')),
  created_at timestamptz not null default now()
);

create table if not exists public.notices (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  campus_id uuid references public.campuses(id) on delete cascade, -- null = All Campuses
  kind text not null default 'Notice' check (kind in ('Notice', 'PTM')),
  title text not null,
  event_date date not null,
  audience text not null default 'Parents & Staff',
  summary text not null,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.issues (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  campus_id uuid not null references public.campuses(id) on delete cascade,
  type public.issue_type not null,
  subject text not null,
  detail text not null,
  reporter_id uuid references public.profiles(id) on delete set null,
  reporter_name text not null,
  reporter_role public.user_role not null,
  status public.issue_status not null default 'Open',
  official_response text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.video_guides (
  id uuid primary key default gen_random_uuid(),
  target_role public.user_role not null,
  title text not null,
  summary text not null,
  category text not null default 'Walkthrough',
  duration text not null default '03:00',
  video_url text, -- Supabase Storage or YouTube/Vimeo unlisted embed URL
  created_at timestamptz not null default now()
);

create table if not exists public.notification_logs (
  id uuid primary key default gen_random_uuid(),
  school_id uuid references public.schools(id) on delete cascade,
  campus_id uuid references public.campuses(id) on delete set null,
  channel text not null check (channel in ('email', 'whatsapp')),
  event_type text not null, -- 'credentials', 'fee_voucher', 'payment_receipt', 'overdue_reminder', 'meeting_link', 'event_notice', 'absence_alert'
  recipient text not null,
  template_key text not null,
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'queued' check (status in ('queued', 'sent', 'failed')),
  error_message text,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 6. PERFORMANCE INDEXES (MULTI-TENANT COMPOSITE INDEXES)
-- ---------------------------------------------------------------------
create index if not exists idx_campuses_school on public.campuses (school_id);
create index if not exists idx_profiles_scope on public.profiles (school_id, campus_id, role);
create index if not exists idx_students_scope on public.students (school_id, campus_id, session_id);
create index if not exists idx_challans_scope_month on public.fee_challans (school_id, campus_id, billing_month, status);
create index if not exists idx_payments_scope_date on public.fee_payments (school_id, campus_id, paid_date desc);
create index if not exists idx_attendance_scope_date on public.attendance (school_id, campus_id, att_date);
create index if not exists idx_diary_scope_date on public.diary_entries (school_id, campus_id, entry_date desc);
create index if not exists idx_issues_scope_status on public.issues (school_id, campus_id, status);
create index if not exists idx_notif_logs_school on public.notification_logs (school_id, created_at desc);
-- =====================================================================
-- Ilmchain Backend Module B2: Multi-Tenant Row-Level Security (RLS)
-- & Database-Level Security Guard Triggers
-- Guarantees strict school_id, campus_id, role, and lockout isolation.
-- =====================================================================

-- ---------------------------------------------------------------------
-- B2.1 SECURITY DEFINER HELPER FUNCTIONS
-- ---------------------------------------------------------------------
create or replace function public.sg_role()
returns public.user_role
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid() and is_active = true limit 1;
$$;

create or replace function public.sg_school_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select school_id from public.profiles where id = auth.uid() and is_active = true limit 1;
$$;

create or replace function public.sg_campus_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select campus_id from public.profiles where id = auth.uid() and is_active = true limit 1;
$$;

create or replace function public.sg_is_superadmin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.sg_role() = 'superadmin', false);
$$;

create or replace function public.sg_is_school_writable(target_school_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.schools s
    where s.id = target_school_id
      and s.deleted_at is null
      and s.status <> 'Locked'
      and not (s.status = 'Trial' and s.trial_ends_at is not null and s.trial_ends_at < current_date)
  );
$$;

create or replace function public.sg_parent_owns_student(target_student_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.parent_students ps
    where ps.parent_id = auth.uid()
      and ps.student_id = target_student_id
  );
$$;

-- Helper: checks whether user has campus-level access (Executive sees all campuses in school)
create or replace function public.sg_can_access_campus(target_school_id uuid, target_campus_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    public.sg_is_superadmin()
    or (
      public.sg_school_id() = target_school_id
      and (
        public.sg_role() = 'group'
        or public.sg_campus_id() = target_campus_id
      )
    );
$$;

-- ---------------------------------------------------------------------
-- B2.2 ENABLE RLS ON ALL 24 TABLES
-- ---------------------------------------------------------------------
alter table public.plan_configs enable row level security;
alter table public.schools enable row level security;
alter table public.campuses enable row level security;
alter table public.academic_sessions enable row level security;
alter table public.profiles enable row level security;
alter table public.classes_sections enable row level security;
alter table public.students enable row level security;
alter table public.parent_students enable row level security;
alter table public.discount_rules enable row level security;
alter table public.fee_structures enable row level security;
alter table public.monthly_activities enable row level security;
alter table public.fee_challans enable row level security;
alter table public.fee_payments enable row level security;
alter table public.attendance enable row level security;
alter table public.diary_entries enable row level security;
alter table public.online_classes enable row level security;
alter table public.tests enable row level security;
alter table public.exam_marks enable row level security;
alter table public.expenses enable row level security;
alter table public.assets enable row level security;
alter table public.notices enable row level security;
alter table public.issues enable row level security;
alter table public.video_guides enable row level security;
alter table public.notification_logs enable row level security;

-- ---------------------------------------------------------------------
-- PLATFORM & TENANT GOVERNANCE POLICIES
-- ---------------------------------------------------------------------
drop policy if exists "plan_configs_read_all" on public.plan_configs;
create policy "plan_configs_read_all" on public.plan_configs
  for select using (auth.uid() is not null);

drop policy if exists "plan_configs_sa_write" on public.plan_configs;
create policy "plan_configs_sa_write" on public.plan_configs
  for all using (public.sg_is_superadmin()) with check (public.sg_is_superadmin());

-- Schools: Super Admin full access; authenticated school members read own school; anon can read basic branding via view/RPC
drop policy if exists "schools_select_scoped" on public.schools;
create policy "schools_select_scoped" on public.schools
  for select using (
    public.sg_is_superadmin()
    or id = public.sg_school_id()
  );

drop policy if exists "schools_sa_all" on public.schools;
create policy "schools_sa_all" on public.schools
  for all using (public.sg_is_superadmin()) with check (public.sg_is_superadmin());

-- Column-level secret protection: revoke table-level SELECT and grant ONLY non-secret columns
-- so browser JWTs can never read schools.whatsapp_config (Meta access_token)
revoke select on public.schools from anon, authenticated;
grant select (
  id, slug, name, city, country, principal_email, plan, monthly_fee_pkr,
  student_limit, status, lockout_mode, accent_color, logo_url,
  assistant_name, enabled_roles, features, next_invoice_date,
  trial_ends_at, deleted_at, delete_reason, created_at, updated_at
) on public.schools to authenticated;

-- Campuses
drop policy if exists "campuses_select_scoped" on public.campuses;
create policy "campuses_select_scoped" on public.campuses
  for select using (public.sg_can_access_campus(school_id, id));

drop policy if exists "campuses_write_admin" on public.campuses;
create policy "campuses_write_admin" on public.campuses
  for all using (
    public.sg_is_superadmin()
    or (school_id = public.sg_school_id() and public.sg_role() = 'group' and public.sg_is_school_writable(school_id))
  ) with check (
    public.sg_is_superadmin()
    or (school_id = public.sg_school_id() and public.sg_role() = 'group' and public.sg_is_school_writable(school_id))
  );

-- Academic Sessions
drop policy if exists "sessions_select_scoped" on public.academic_sessions;
create policy "sessions_select_scoped" on public.academic_sessions
  for select using (public.sg_is_superadmin() or school_id = public.sg_school_id());

drop policy if exists "sessions_write_scoped" on public.academic_sessions;
create policy "sessions_write_scoped" on public.academic_sessions
  for all using (
    public.sg_is_superadmin()
    or (school_id = public.sg_school_id() and public.sg_role() in ('group', 'admin') and public.sg_is_school_writable(school_id))
  ) with check (
    public.sg_is_superadmin()
    or (school_id = public.sg_school_id() and public.sg_role() in ('group', 'admin') and public.sg_is_school_writable(school_id))
  );

-- Profiles
drop policy if exists "profiles_select_scoped" on public.profiles;
create policy "profiles_select_scoped" on public.profiles
  for select using (
    id = auth.uid()
    or public.sg_is_superadmin()
    or (school_id = public.sg_school_id() and public.sg_role() = 'group')
    or (school_id = public.sg_school_id() and campus_id = public.sg_campus_id() and public.sg_role() in ('admin', 'accountant', 'teacher'))
  );

drop policy if exists "profiles_update_self_or_admin" on public.profiles;
create policy "profiles_update_self_or_admin" on public.profiles
  for update using (
    public.sg_is_superadmin()
    or (id = auth.uid() and (school_id is null or public.sg_is_school_writable(school_id)))
    or (school_id = public.sg_school_id() and public.sg_role() = 'group' and public.sg_is_school_writable(school_id))
    or (school_id = public.sg_school_id() and campus_id = public.sg_campus_id() and public.sg_role() = 'admin' and public.sg_is_school_writable(school_id))
  ) with check (
    public.sg_is_superadmin()
    or (id = auth.uid() and (school_id is null or public.sg_is_school_writable(school_id)))
    or (school_id = public.sg_school_id() and public.sg_role() = 'group' and public.sg_is_school_writable(school_id))
    or (school_id = public.sg_school_id() and campus_id = public.sg_campus_id() and public.sg_role() = 'admin' and public.sg_is_school_writable(school_id))
  );

-- Classes & Sections
drop policy if exists "classes_select_scoped" on public.classes_sections;
create policy "classes_select_scoped" on public.classes_sections
  for select using (public.sg_can_access_campus(school_id, campus_id));

drop policy if exists "classes_write_admin" on public.classes_sections;
create policy "classes_write_admin" on public.classes_sections
  for all using (
    public.sg_can_access_campus(school_id, campus_id)
    and public.sg_role() in ('group', 'admin')
    and public.sg_is_school_writable(school_id)
  ) with check (
    public.sg_can_access_campus(school_id, campus_id)
    and public.sg_role() in ('group', 'admin')
    and public.sg_is_school_writable(school_id)
  );

-- Students & Parent-Student Links
drop policy if exists "students_select_scoped" on public.students;
create policy "students_select_scoped" on public.students
  for select using (
    (public.sg_can_access_campus(school_id, campus_id) and public.sg_role() in ('superadmin', 'group', 'admin', 'accountant', 'teacher'))
    or (public.sg_role() = 'parent' and public.sg_parent_owns_student(id))
  );

drop policy if exists "students_write_admin" on public.students;
create policy "students_write_admin" on public.students
  for all using (
    public.sg_can_access_campus(school_id, campus_id)
    and public.sg_role() in ('group', 'admin')
    and public.sg_is_school_writable(school_id)
  ) with check (
    public.sg_can_access_campus(school_id, campus_id)
    and public.sg_role() in ('group', 'admin')
    and public.sg_is_school_writable(school_id)
  );

drop policy if exists "parent_students_select_scoped" on public.parent_students;
create policy "parent_students_select_scoped" on public.parent_students
  for select using (
    parent_id = auth.uid()
    or (school_id = public.sg_school_id() and public.sg_role() in ('group', 'admin', 'accountant'))
  );

-- Finance: Discount Rules, Fee Structures, Monthly Activities, Challans, Payments
drop policy if exists "discount_rules_select_scoped" on public.discount_rules;
create policy "discount_rules_select_scoped" on public.discount_rules
  for select using (public.sg_can_access_campus(school_id, campus_id) and public.sg_role() in ('group', 'admin', 'accountant'));

drop policy if exists "discount_rules_write_scoped" on public.discount_rules;
create policy "discount_rules_write_scoped" on public.discount_rules
  for all using (
    public.sg_can_access_campus(school_id, campus_id)
    and public.sg_role() in ('group', 'admin')
    and public.sg_is_school_writable(school_id)
  ) with check (
    public.sg_can_access_campus(school_id, campus_id)
    and public.sg_role() in ('group', 'admin')
    and public.sg_is_school_writable(school_id)
  );

drop policy if exists "fee_structures_select_scoped" on public.fee_structures;
create policy "fee_structures_select_scoped" on public.fee_structures
  for select using (public.sg_can_access_campus(school_id, campus_id) and public.sg_role() in ('group', 'admin', 'accountant'));

drop policy if exists "fee_structures_write_scoped" on public.fee_structures;
create policy "fee_structures_write_scoped" on public.fee_structures
  for all using (
    public.sg_can_access_campus(school_id, campus_id)
    and public.sg_role() in ('group', 'admin', 'accountant')
    and public.sg_is_school_writable(school_id)
  ) with check (
    public.sg_can_access_campus(school_id, campus_id)
    and public.sg_role() in ('group', 'admin', 'accountant')
    and public.sg_is_school_writable(school_id)
  );

drop policy if exists "monthly_activities_select_scoped" on public.monthly_activities;
create policy "monthly_activities_select_scoped" on public.monthly_activities
  for select using (public.sg_can_access_campus(school_id, campus_id) and public.sg_role() in ('group', 'admin', 'accountant'));

drop policy if exists "monthly_activities_write_scoped" on public.monthly_activities;
create policy "monthly_activities_write_scoped" on public.monthly_activities
  for all using (
    public.sg_can_access_campus(school_id, campus_id)
    and public.sg_role() in ('admin', 'accountant')
    and public.sg_is_school_writable(school_id)
  ) with check (
    public.sg_can_access_campus(school_id, campus_id)
    and public.sg_role() in ('admin', 'accountant')
    and public.sg_is_school_writable(school_id)
  );

drop policy if exists "challans_select_scoped" on public.fee_challans;
create policy "challans_select_scoped" on public.fee_challans
  for select using (
    (public.sg_can_access_campus(school_id, campus_id) and public.sg_role() in ('group', 'admin', 'accountant'))
    or (public.sg_role() = 'parent' and public.sg_parent_owns_student(student_id))
  );

drop policy if exists "challans_write_scoped" on public.fee_challans;
create policy "challans_write_scoped" on public.fee_challans
  for all using (
    public.sg_can_access_campus(school_id, campus_id)
    and public.sg_role() in ('admin', 'accountant')
    and public.sg_is_school_writable(school_id)
  ) with check (
    public.sg_can_access_campus(school_id, campus_id)
    and public.sg_role() in ('admin', 'accountant')
    and public.sg_is_school_writable(school_id)
  );

drop policy if exists "payments_select_scoped" on public.fee_payments;
create policy "payments_select_scoped" on public.fee_payments
  for select using (
    (public.sg_can_access_campus(school_id, campus_id) and public.sg_role() in ('group', 'admin', 'accountant'))
    or (public.sg_role() = 'parent' and public.sg_parent_owns_student(student_id))
  );

drop policy if exists "payments_write_scoped" on public.fee_payments;
create policy "payments_write_scoped" on public.fee_payments
  for insert with check (
    public.sg_can_access_campus(school_id, campus_id)
    and public.sg_role() in ('admin', 'accountant')
    and public.sg_is_school_writable(school_id)
  );

-- Academics: Attendance, Diary, Online Classes, Tests, Exam Marks
drop policy if exists "attendance_select_scoped" on public.attendance;
create policy "attendance_select_scoped" on public.attendance
  for select using (
    (public.sg_can_access_campus(school_id, campus_id) and public.sg_role() in ('group', 'admin', 'teacher'))
    or (public.sg_role() = 'parent' and public.sg_parent_owns_student(student_id))
  );

drop policy if exists "attendance_write_scoped" on public.attendance;
create policy "attendance_write_scoped" on public.attendance
  for all using (
    public.sg_can_access_campus(school_id, campus_id)
    and public.sg_role() in ('admin', 'teacher')
    and public.sg_is_school_writable(school_id)
  ) with check (
    public.sg_can_access_campus(school_id, campus_id)
    and public.sg_role() in ('admin', 'teacher')
    and public.sg_is_school_writable(school_id)
  );

drop policy if exists "diary_select_scoped" on public.diary_entries;
create policy "diary_select_scoped" on public.diary_entries
  for select using (public.sg_can_access_campus(school_id, campus_id));

drop policy if exists "diary_write_scoped" on public.diary_entries;
create policy "diary_write_scoped" on public.diary_entries
  for all using (
    public.sg_can_access_campus(school_id, campus_id)
    and public.sg_role() in ('admin', 'teacher')
    and public.sg_is_school_writable(school_id)
  ) with check (
    public.sg_can_access_campus(school_id, campus_id)
    and public.sg_role() in ('admin', 'teacher')
    and public.sg_is_school_writable(school_id)
  );

drop policy if exists "online_select_scoped" on public.online_classes;
create policy "online_select_scoped" on public.online_classes
  for select using (public.sg_can_access_campus(school_id, campus_id));

drop policy if exists "online_write_teacher" on public.online_classes;
create policy "online_write_teacher" on public.online_classes
  for all using (
    public.sg_can_access_campus(school_id, campus_id)
    and public.sg_role() in ('teacher', 'admin')
    and public.sg_is_school_writable(school_id)
  ) with check (
    public.sg_can_access_campus(school_id, campus_id)
    and public.sg_role() in ('teacher', 'admin')
    and public.sg_is_school_writable(school_id)
  );

drop policy if exists "tests_select_scoped" on public.tests;
create policy "tests_select_scoped" on public.tests
  for select using (public.sg_can_access_campus(school_id, campus_id));

drop policy if exists "tests_write_scoped" on public.tests;
create policy "tests_write_scoped" on public.tests
  for all using (
    public.sg_can_access_campus(school_id, campus_id)
    and public.sg_role() in ('admin', 'teacher')
    and public.sg_is_school_writable(school_id)
  ) with check (
    public.sg_can_access_campus(school_id, campus_id)
    and public.sg_role() in ('admin', 'teacher')
    and public.sg_is_school_writable(school_id)
  );

drop policy if exists "exam_marks_select_scoped" on public.exam_marks;
create policy "exam_marks_select_scoped" on public.exam_marks
  for select using (
    (public.sg_can_access_campus(school_id, campus_id) and public.sg_role() in ('group', 'admin', 'teacher'))
    or (public.sg_role() = 'parent' and public.sg_parent_owns_student(student_id))
  );

drop policy if exists "exam_marks_write_scoped" on public.exam_marks;
create policy "exam_marks_write_scoped" on public.exam_marks
  for all using (
    public.sg_can_access_campus(school_id, campus_id)
    and public.sg_role() in ('admin', 'teacher')
    and public.sg_is_school_writable(school_id)
  ) with check (
    public.sg_can_access_campus(school_id, campus_id)
    and public.sg_role() in ('admin', 'teacher')
    and public.sg_is_school_writable(school_id)
  );

-- Operations, Notices, Issues, Video Guides, Notification Logs
drop policy if exists "expenses_scoped" on public.expenses;
drop policy if exists "expenses_select_scoped" on public.expenses;
create policy "expenses_select_scoped" on public.expenses
  for select using (
    public.sg_can_access_campus(school_id, campus_id)
    and public.sg_role() in ('group', 'admin', 'accountant')
  );

drop policy if exists "expenses_insert_scoped" on public.expenses;
create policy "expenses_insert_scoped" on public.expenses
  for insert with check (
    public.sg_can_access_campus(school_id, campus_id)
    and public.sg_role() in ('admin', 'accountant')
    and public.sg_is_school_writable(school_id)
  );

drop policy if exists "expenses_update_scoped" on public.expenses;
create policy "expenses_update_scoped" on public.expenses
  for update using (
    public.sg_can_access_campus(school_id, campus_id)
    and public.sg_role() in ('admin', 'accountant')
    and public.sg_is_school_writable(school_id)
  ) with check (
    public.sg_can_access_campus(school_id, campus_id)
    and public.sg_role() in ('admin', 'accountant')
    and public.sg_is_school_writable(school_id)
  );

drop policy if exists "expenses_delete_scoped" on public.expenses;
create policy "expenses_delete_scoped" on public.expenses
  for delete using (
    public.sg_can_access_campus(school_id, campus_id)
    and public.sg_role() in ('admin', 'accountant')
    and public.sg_is_school_writable(school_id)
  );

drop policy if exists "assets_scoped" on public.assets;
drop policy if exists "assets_select_scoped" on public.assets;
create policy "assets_select_scoped" on public.assets
  for select using (
    public.sg_can_access_campus(school_id, campus_id)
    and public.sg_role() in ('group', 'admin')
  );

drop policy if exists "assets_insert_scoped" on public.assets;
create policy "assets_insert_scoped" on public.assets
  for insert with check (
    public.sg_can_access_campus(school_id, campus_id)
    and public.sg_role() = 'admin'
    and public.sg_is_school_writable(school_id)
  );

drop policy if exists "assets_update_scoped" on public.assets;
create policy "assets_update_scoped" on public.assets
  for update using (
    public.sg_can_access_campus(school_id, campus_id)
    and public.sg_role() = 'admin'
    and public.sg_is_school_writable(school_id)
  ) with check (
    public.sg_can_access_campus(school_id, campus_id)
    and public.sg_role() = 'admin'
    and public.sg_is_school_writable(school_id)
  );

drop policy if exists "assets_delete_scoped" on public.assets;
create policy "assets_delete_scoped" on public.assets
  for delete using (
    public.sg_can_access_campus(school_id, campus_id)
    and public.sg_role() = 'admin'
    and public.sg_is_school_writable(school_id)
  );

drop policy if exists "notices_select_scoped" on public.notices;
create policy "notices_select_scoped" on public.notices
  for select using (
    school_id = public.sg_school_id()
    and (campus_id is null or campus_id = public.sg_campus_id() or public.sg_role() = 'group')
  );

drop policy if exists "notices_write_scoped" on public.notices;
create policy "notices_write_scoped" on public.notices
  for all using (
    school_id = public.sg_school_id()
    and public.sg_is_school_writable(school_id)
    and (
      public.sg_role() = 'group'
      or (public.sg_role() = 'admin' and campus_id = public.sg_campus_id())
    )
  ) with check (
    school_id = public.sg_school_id()
    and public.sg_is_school_writable(school_id)
    and (
      public.sg_role() = 'group'
      or (public.sg_role() = 'admin' and campus_id = public.sg_campus_id())
    )
  );

drop policy if exists "issues_select_scoped" on public.issues;
create policy "issues_select_scoped" on public.issues
  for select using (
    (public.sg_can_access_campus(school_id, campus_id) and public.sg_role() in ('group', 'admin'))
    or reporter_id = auth.uid()
  );

drop policy if exists "issues_insert_scoped" on public.issues;
create policy "issues_insert_scoped" on public.issues
  for insert with check (
    public.sg_can_access_campus(school_id, campus_id)
    and reporter_id = auth.uid()
    and public.sg_is_school_writable(school_id)
  );

drop policy if exists "issues_update_admin" on public.issues;
create policy "issues_update_admin" on public.issues
  for update using (
    public.sg_can_access_campus(school_id, campus_id)
    and public.sg_role() in ('group', 'admin')
    and public.sg_is_school_writable(school_id)
  );

-- Video Guides: All authenticated users read their own role; ONLY Super Admin writes (BUG-015 DB Lock)
drop policy if exists "guides_select_role" on public.video_guides;
create policy "guides_select_role" on public.video_guides
  for select using (public.sg_is_superadmin() or target_role = public.sg_role());

drop policy if exists "guides_write_sa_only" on public.video_guides;
create policy "guides_write_sa_only" on public.video_guides
  for all using (public.sg_is_superadmin()) with check (public.sg_is_superadmin());

-- Notification Logs (campus-scoped for admin/accountant; school-wide for group)
drop policy if exists "notif_logs_select_scoped" on public.notification_logs;
create policy "notif_logs_select_scoped" on public.notification_logs
  for select using (
    public.sg_is_superadmin()
    or (
      school_id = public.sg_school_id()
      and (
        public.sg_role() = 'group'
        or (
          public.sg_role() in ('admin', 'accountant')
          and campus_id = public.sg_campus_id()
        )
      )
    )
  );

-- ---------------------------------------------------------------------
-- B2.3 DATABASE-LEVEL GUARD TRIGGERS
-- ---------------------------------------------------------------------

-- Guard 1: Privilege Escalation Lock, Self-Role Immutability & Last-Active-Admin Lock
create or replace function public.enforce_profile_guards()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  active_admin_count integer;
  caller_role public.user_role;
begin
  -- Allow Super Admin or service_role bypass
  if auth.uid() is null or public.sg_is_superadmin() then
    return new;
  end if;

  caller_role := public.sg_role();

  -- Never allow non-superadmin to touch or escalate to superadmin
  if old.role = 'superadmin' or new.role = 'superadmin' then
    raise exception 'Privilege escalation blocked: only Super Admin can manage superadmin profiles.';
  end if;

  -- Campus admin cannot touch Executive Principal ('group'), promote to 'group', or change tenant/campus boundaries
  if caller_role = 'admin' then
    if old.role = 'group' or new.role = 'group' then
      raise exception 'Privilege escalation blocked: School Admin cannot modify or assign Executive Principal role.';
    end if;
    if new.school_id is distinct from old.school_id or new.campus_id is distinct from old.campus_id then
      raise exception 'Boundary lock: School Admin cannot move profiles across schools or campuses.';
    end if;
  end if;

  -- Executive Principal cannot move profiles across schools
  if caller_role = 'group' and new.school_id is distinct from old.school_id then
    raise exception 'Boundary lock: Executive Principal cannot move profiles to another school.';
  end if;

  -- Self-role, boundary, email & mandatory password-rotation immutability
  if old.id = auth.uid() then
    if new.role <> old.role or new.school_id is distinct from old.school_id or new.campus_id is distinct from old.campus_id then
      raise exception 'Self-role immutability: you cannot alter your own role, school, or campus.';
    end if;
    if new.must_change_password is distinct from old.must_change_password then
      raise exception 'Password rotation lock: must_change_password can only be cleared via /api/auth/password.';
    end if;
    if new.email is distinct from old.email then
      raise exception 'Email immutability: email cannot be altered directly on profiles.';
    end if;
    if old.is_active = true and new.is_active = false then
      raise exception 'You cannot deactivate your own active account.';
    end if;
  end if;

  -- Last-active-admin lock per campus
  if old.role = 'admin' and old.is_active = true and (new.role <> 'admin' or new.is_active = false) then
    select count(*) into active_admin_count
    from public.profiles
    where school_id = old.school_id
      and campus_id = old.campus_id
      and role = 'admin'
      and is_active = true
      and id <> old.id;

    if active_admin_count < 1 then
      raise exception 'Last-active-admin lock: each campus must keep at least one active School Admin.';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enforce_profile_guards on public.profiles;
create trigger trg_enforce_profile_guards
  before update on public.profiles
  for each row execute function public.enforce_profile_guards();

-- Guard 2: Plan Student-Cap Enforcement (INSERT + Reactivation/Transfer UPDATE)
create or replace function public.enforce_student_cap()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  cap integer;
  current_count integer;
begin
  if new.is_active = false then
    return new;
  end if;

  if tg_op = 'UPDATE' and old.is_active = true and old.school_id is not distinct from new.school_id then
    return new;
  end if;

  select student_limit into cap from public.schools where id = new.school_id;
  if cap is not null then
    select count(*) into current_count
    from public.students
    where school_id = new.school_id
      and is_active = true
      and (tg_op = 'INSERT' or id <> new.id);

    if current_count >= cap then
      raise exception 'Plan student limit (%) reached for this school. Upgrade plan to admit more students.', cap;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_enforce_student_cap on public.students;
create trigger trg_enforce_student_cap
  before insert or update of is_active, school_id on public.students
  for each row execute function public.enforce_student_cap();
-- =====================================================================
-- Ilmchain B6 — Supabase Storage Buckets & Multi-Tenant RLS Policies
-- Enforces strict compressed file size caps & allowed MIME types
-- =====================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('logos', 'logos', true, 307200, array['image/webp', 'image/png', 'image/jpeg']),
  ('avatars', 'avatars', true, 204800, array['image/webp', 'image/jpeg', 'image/png']),
  ('student-photos', 'student-photos', false, 204800, array['image/webp', 'image/jpeg', 'image/png']),
  ('receipts', 'receipts', false, 512000, array['image/webp', 'image/jpeg', 'image/png', 'application/pdf']),
  ('video-guides', 'video-guides', false, 52428800, array['video/mp4', 'video/webm'])
on conflict (id) do update set
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Logos: public read; Super Admin, Executive Principal, or School Admin write under <school_id>/...
drop policy if exists "logos_public_read" on storage.objects;
create policy "logos_public_read" on storage.objects
  for select using (bucket_id = 'logos');

drop policy if exists "logos_tenant_write" on storage.objects;
create policy "logos_tenant_write" on storage.objects
  for all using (
    bucket_id = 'logos'
    and (
      public.sg_is_superadmin()
      or (
        public.sg_role() in ('group', 'admin')
        and (storage.foldername(name))[1] = public.sg_school_id()::text
        and public.sg_is_school_writable(public.sg_school_id())
      )
    )
  ) with check (
    bucket_id = 'logos'
    and (
      public.sg_is_superadmin()
      or (
        public.sg_role() in ('group', 'admin')
        and (storage.foldername(name))[1] = public.sg_school_id()::text
        and public.sg_is_school_writable(public.sg_school_id())
      )
    )
  );

-- Avatars: public read; authenticated user writes strictly under <auth.uid()>/...
drop policy if exists "avatars_public_read" on storage.objects;
create policy "avatars_public_read" on storage.objects
  for select using (bucket_id = 'avatars');

drop policy if exists "avatars_self_write" on storage.objects;
create policy "avatars_self_write" on storage.objects
  for all using (
    bucket_id = 'avatars'
    and auth.uid() is not null
    and (storage.foldername(name))[1] = auth.uid()::text
    and (public.sg_school_id() is null or public.sg_is_school_writable(public.sg_school_id()))
  ) with check (
    bucket_id = 'avatars'
    and auth.uid() is not null
    and (storage.foldername(name))[1] = auth.uid()::text
    and (public.sg_school_id() is null or public.sg_is_school_writable(public.sg_school_id()))
  );

-- Student Photos: private; campus staff only read under <school_id>/<campus_id>/... (never expose other children to parent role); School Admin writes
drop policy if exists "student_photos_tenant_read" on storage.objects;
create policy "student_photos_tenant_read" on storage.objects
  for select using (
    bucket_id = 'student-photos'
    and (
      public.sg_is_superadmin()
      or (
        public.sg_role() in ('group', 'admin', 'accountant', 'teacher')
        and (storage.foldername(name))[1] = public.sg_school_id()::text
        and (
          public.sg_role() = 'group'
          or (storage.foldername(name))[2] = public.sg_campus_id()::text
        )
      )
    )
  );

drop policy if exists "student_photos_admin_write" on storage.objects;
create policy "student_photos_admin_write" on storage.objects
  for all using (
    bucket_id = 'student-photos'
    and public.sg_role() = 'admin'
    and (storage.foldername(name))[1] = public.sg_school_id()::text
    and (storage.foldername(name))[2] = public.sg_campus_id()::text
    and public.sg_is_school_writable(public.sg_school_id())
  ) with check (
    bucket_id = 'student-photos'
    and public.sg_role() = 'admin'
    and (storage.foldername(name))[1] = public.sg_school_id()::text
    and (storage.foldername(name))[2] = public.sg_campus_id()::text
    and public.sg_is_school_writable(public.sg_school_id())
  );

-- Receipts: private; Accountant/Admin/Group read; Accountant/Admin write under <school_id>/<campus_id>/...
drop policy if exists "receipts_tenant_read" on storage.objects;
create policy "receipts_tenant_read" on storage.objects
  for select using (
    bucket_id = 'receipts'
    and (
      public.sg_is_superadmin()
      or (
        public.sg_role() in ('group', 'admin', 'accountant')
        and (storage.foldername(name))[1] = public.sg_school_id()::text
        and (
          public.sg_role() = 'group'
          or (storage.foldername(name))[2] = public.sg_campus_id()::text
        )
      )
    )
  );

drop policy if exists "receipts_accountant_write" on storage.objects;
create policy "receipts_accountant_write" on storage.objects
  for all using (
    bucket_id = 'receipts'
    and public.sg_role() in ('admin', 'accountant')
    and (storage.foldername(name))[1] = public.sg_school_id()::text
    and (storage.foldername(name))[2] = public.sg_campus_id()::text
    and public.sg_is_school_writable(public.sg_school_id())
  ) with check (
    bucket_id = 'receipts'
    and public.sg_role() in ('admin', 'accountant')
    and (storage.foldername(name))[1] = public.sg_school_id()::text
    and (storage.foldername(name))[2] = public.sg_campus_id()::text
    and public.sg_is_school_writable(public.sg_school_id())
  );

-- Video Guides: authenticated read; ONLY Super Admin writes (BUG-015 Storage Lock)
drop policy if exists "video_guides_auth_read" on storage.objects;
create policy "video_guides_auth_read" on storage.objects
  for select using (bucket_id = 'video-guides' and auth.uid() is not null);

drop policy if exists "video_guides_sa_write" on storage.objects;
create policy "video_guides_sa_write" on storage.objects
  for all using (bucket_id = 'video-guides' and public.sg_is_superadmin())
  with check (bucket_id = 'video-guides' and public.sg_is_superadmin());
-- GENERATED by web/scripts/supabase/gen-seed-tenants.mts from src/lib/services/mockData.ts. Do not hand-edit; regenerate.

insert into public.schools (id, slug, name, city, country, principal_email, plan, monthly_fee_pkr, student_limit, status, lockout_mode, accent_color, assistant_name, enabled_roles, features, next_invoice_date, trial_ends_at)
values
  ('11111111-1111-1111-1111-111111111101', 'beacons', 'Beaconwood Academy', 'Karachi', 'Pakistan', 'principal@beacons.edu', 'Growth', 30000, 800, 'Active', 'blur', '#162B4D', 'SkolBuddy', '{"admin":true,"teacher":true,"group":true,"accountant":true,"parent":true}'::jsonb, '{"campuses":true,"students":true,"siblings":true,"attendance":true,"online":true,"diary":true,"testsched":true,"testreports":true,"exams":true,"fees":true,"expenses":true,"ptm":true,"complaints":true,"guides":true}'::jsonb, '2026-12-12', null),
  ('11111111-1111-1111-1111-111111111102', 'northfield', 'Northfield Grammar School', 'Lahore', 'Pakistan', 'it@northfield.edu.pk', 'Enterprise', 60000, null, 'Active', 'blur', '#065F46', 'SkolBuddy', '{"admin":true,"teacher":true,"group":true,"accountant":true,"parent":true}'::jsonb, '{"campuses":true,"students":true,"siblings":true,"attendance":true,"online":true,"diary":true,"testsched":true,"testreports":true,"exams":true,"fees":true,"expenses":false,"ptm":true,"complaints":true,"guides":true}'::jsonb, '2026-12-15', null),
  ('11111111-1111-1111-1111-111111111103', 'cedarhill', 'Cedar Hill International', 'Dubai', 'UAE', 'ops@cedarhill.ae', 'Enterprise', 60000, null, 'Grace', 'blur', '#312E81', 'SkolBuddy', '{"admin":true,"teacher":true,"group":false,"accountant":true,"parent":true}'::jsonb, '{"campuses":true,"students":true,"siblings":true,"attendance":true,"online":true,"diary":true,"testsched":true,"testreports":true,"exams":true,"fees":true,"expenses":false,"ptm":true,"complaints":true,"guides":true}'::jsonb, '2026-12-06', null),
  ('11111111-1111-1111-1111-111111111104', 'riverside', 'Riverside Montessori', 'Islamabad', 'Pakistan', 'office@riverside.edu.pk', 'Starter', 15000, 300, 'Active', 'blur', '#0F766E', 'SkolBuddy', '{"admin":true,"teacher":true,"group":false,"accountant":false,"parent":true}'::jsonb, '{"campuses":false,"students":true,"siblings":true,"attendance":true,"online":false,"diary":true,"testsched":true,"testreports":false,"exams":false,"fees":true,"expenses":false,"ptm":true,"complaints":true,"guides":true}'::jsonb, '2026-12-09', null),
  ('11111111-1111-1111-1111-111111111105', 'alnoor', 'Al-Noor Public School', 'Peshawar', 'Pakistan', 'principal@alnoor.edu.pk', 'Starter', 15000, 300, 'Locked', 'force_signout', '#7F1D1D', 'SkolBuddy', '{"admin":true,"teacher":true,"group":false,"accountant":false,"parent":false}'::jsonb, '{"campuses":false,"students":true,"siblings":false,"attendance":true,"online":true,"diary":true,"testsched":true,"testreports":true,"exams":true,"fees":true,"expenses":false,"ptm":false,"complaints":true,"guides":true}'::jsonb, '2026-10-05', null)
on conflict (slug) do nothing;

insert into public.campuses (id, school_id, slug, name, city, head_name)
values
  ('22222222-2222-2222-2222-222222222201', '11111111-1111-1111-1111-111111111101', 'campus-1', 'Campus 1 — DHA', 'Karachi', 'Dr. Nadia Karim'),
  ('22222222-2222-2222-2222-222222222202', '11111111-1111-1111-1111-111111111101', 'campus-2', 'Campus 2 — Clifton', 'Karachi', 'Mr. Tariq Mahmood'),
  ('22222222-2222-2222-2222-222222222203', '11111111-1111-1111-1111-111111111101', 'campus-3', 'Campus 3 — PECHS', 'Karachi', 'Ms. Hina Qureshi'),
  ('22222222-2222-2222-2222-222222222204', '11111111-1111-1111-1111-111111111102', 'main', 'Main Campus', 'Lahore', 'Mrs. Rabia Salman'),
  ('22222222-2222-2222-2222-222222222206', '11111111-1111-1111-1111-111111111102', 'campus-2', 'Campus 2 — Model Town', 'Lahore', 'Mr. Adeel Raza'),
  ('22222222-2222-2222-2222-222222222207', '11111111-1111-1111-1111-111111111102', 'campus-3', 'Campus 3 — Gulberg', 'Lahore', 'Ms. Sana Iqbal'),
  ('22222222-2222-2222-2222-222222222208', '11111111-1111-1111-1111-111111111102', 'campus-4', 'Campus 4 — Johar Town', 'Lahore', 'Mr. Bilal Sheikh'),
  ('22222222-2222-2222-2222-222222222209', '11111111-1111-1111-1111-111111111102', 'campus-5', 'Campus 5 — DHA', 'Lahore', 'Mrs. Amna Tariq'),
  ('22222222-2222-2222-2222-222222222205', '11111111-1111-1111-1111-111111111103', 'main', 'Main Campus', 'Dubai', 'Mr. Kamran Javed'),
  ('22222222-2222-2222-2222-222222222210', '11111111-1111-1111-1111-111111111104', 'main', 'Main Campus', 'Islamabad', 'Ms. Hina Qureshi'),
  ('22222222-2222-2222-2222-222222222211', '11111111-1111-1111-1111-111111111104', 'campus-2', 'Campus 2 — F-7', 'Islamabad', 'Mr. Danish Ali'),
  ('22222222-2222-2222-2222-222222222212', '11111111-1111-1111-1111-111111111105', 'main', 'Main Campus', 'Peshawar', 'Mr. Ihsan Ullah')
on conflict (school_id, slug) do nothing;

insert into public.academic_sessions (id, school_id, name, term, start_date, end_date, is_default)
values
  ('33333333-3333-3333-3333-333333333301', '11111111-1111-1111-1111-111111111101', '2026–27', 'Term 2', '2026-08-03', '2027-05-28', true),
  ('33333333-3333-3333-3333-333333333302', '11111111-1111-1111-1111-111111111102', '2026–27', 'Term 2', '2026-08-03', '2027-05-28', true),
  ('33333333-3333-3333-3333-333333333303', '11111111-1111-1111-1111-111111111103', '2026–27', 'Term 2', '2026-08-03', '2027-05-28', true),
  ('33333333-3333-3333-3333-333333333304', '11111111-1111-1111-1111-111111111104', '2026–27', 'Term 2', '2026-08-03', '2027-05-28', true),
  ('33333333-3333-3333-3333-333333333305', '11111111-1111-1111-1111-111111111105', '2026–27', 'Term 2', '2026-08-03', '2027-05-28', true)
on conflict (school_id, name) do nothing;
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
-- Newer Supabase projects do not auto-grant table privileges to the API roles.
-- service_role: full access (server only, bypasses RLS). authenticated: CRUD, restricted by the RLS policies. anon: none.
grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant all on all functions in schema public to service_role;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on all functions in schema public to authenticated;

alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
alter default privileges in schema public grant all on functions to service_role;
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant usage, select on sequences to authenticated;
alter default privileges in schema public grant execute on functions to authenticated;

-- ==== 202612160001_profile_reactivation_guard.sql ====
-- Executive Principal QA run 1 (2026-12-16).
-- 1. A deactivated user could set their own profiles.is_active back to true over PostgREST.
-- 2. "On Leave" is an HR status. It was stored as is_active = false, which locked the person out.

alter table public.profiles add column if not exists on_leave boolean not null default false;

create or replace function public.enforce_profile_guards()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  active_admin_count integer;
  caller_role public.user_role;
begin
  -- Allow Super Admin or service_role bypass
  if auth.uid() is null or public.sg_is_superadmin() then
    return new;
  end if;

  -- A deactivated account must not be able to edit itself back in (sg_role() is null for it).
  if old.id = auth.uid() and old.is_active = false then
    raise exception 'Account is deactivated: you cannot modify this profile.';
  end if;

  caller_role := public.sg_role();

  -- Never allow non-superadmin to touch or escalate to superadmin
  if old.role = 'superadmin' or new.role = 'superadmin' then
    raise exception 'Privilege escalation blocked: only Super Admin can manage superadmin profiles.';
  end if;

  -- Campus admin cannot touch Executive Principal ('group'), promote to 'group', or change tenant/campus boundaries
  if caller_role = 'admin' then
    if old.role = 'group' or new.role = 'group' then
      raise exception 'Privilege escalation blocked: School Admin cannot modify or assign Executive Principal role.';
    end if;
    if new.school_id is distinct from old.school_id or new.campus_id is distinct from old.campus_id then
      raise exception 'Boundary lock: School Admin cannot move profiles across schools or campuses.';
    end if;
  end if;

  -- Executive Principal cannot move profiles across schools
  if caller_role = 'group' and new.school_id is distinct from old.school_id then
    raise exception 'Boundary lock: Executive Principal cannot move profiles to another school.';
  end if;

  -- Self-role, boundary, email & mandatory password-rotation immutability
  if old.id = auth.uid() then
    if new.role <> old.role or new.school_id is distinct from old.school_id or new.campus_id is distinct from old.campus_id then
      raise exception 'Self-role immutability: you cannot alter your own role, school, or campus.';
    end if;
    if new.must_change_password is distinct from old.must_change_password then
      raise exception 'Password rotation lock: must_change_password can only be cleared via /api/auth/password.';
    end if;
    if new.email is distinct from old.email then
      raise exception 'Email immutability: email cannot be altered directly on profiles.';
    end if;
    if old.is_active = false then
      raise exception 'Account is deactivated: you cannot modify this profile.';
    end if;
    if new.is_active is distinct from old.is_active or new.on_leave is distinct from old.on_leave then
      raise exception 'You cannot change the active or leave status of your own account.';
    end if;
  end if;

  -- Last-active-admin lock per campus
  if old.role = 'admin' and old.is_active = true and (new.role <> 'admin' or new.is_active = false) then
    select count(*) into active_admin_count
    from public.profiles
    where school_id = old.school_id
      and campus_id = old.campus_id
      and role = 'admin'
      and is_active = true
      and id <> old.id;

    if active_admin_count < 1 then
      raise exception 'Last-active-admin lock: each campus must keep at least one active School Admin.';
    end if;
  end if;

  return new;
end;
$$;

-- 3. Staff attendance had an API but no table, so marks stayed in one browser.
create table if not exists public.staff_attendance (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  campus_id uuid references public.campuses(id) on delete cascade,
  staff_id uuid not null references public.profiles(id) on delete cascade,
  attendance_date date not null,
  status text not null check (status in ('P', 'A', 'L', 'Lv')),
  note text,
  marked_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (school_id, staff_id, attendance_date)
);

alter table public.staff_attendance enable row level security;

drop policy if exists "staff_attendance_select_scoped" on public.staff_attendance;
create policy "staff_attendance_select_scoped" on public.staff_attendance
  for select using (
    school_id = public.sg_school_id()
    and (
      public.sg_role() = 'group'
      or (public.sg_role() in ('admin', 'accountant') and campus_id = public.sg_campus_id())
    )
  );

drop policy if exists "staff_attendance_write_scoped" on public.staff_attendance;
create policy "staff_attendance_write_scoped" on public.staff_attendance
  for all using (
    school_id = public.sg_school_id()
    and public.sg_is_school_writable(school_id)
    and (public.sg_role() = 'group' or (public.sg_role() = 'admin' and campus_id = public.sg_campus_id()))
  ) with check (
    school_id = public.sg_school_id()
    and public.sg_is_school_writable(school_id)
    and (public.sg_role() = 'group' or (public.sg_role() = 'admin' and campus_id = public.sg_campus_id()))
    and exists (
      select 1 from public.profiles p
      where p.id = staff_id and p.school_id = staff_attendance.school_id and p.campus_id is not distinct from staff_attendance.campus_id
    )
  );

grant select, insert, update, delete on public.staff_attendance to authenticated, service_role;

-- 4. Parents must not read staff-only announcements.
drop policy if exists "notices_select_scoped" on public.notices;
create policy "notices_select_scoped" on public.notices
  for select using (
    school_id = public.sg_school_id()
    and (campus_id is null or campus_id = public.sg_campus_id() or public.sg_role() = 'group')
    and (public.sg_role() <> 'parent' or audience in ('Parents & Staff', 'Parents Only', 'All', 'Parents'))
  );
