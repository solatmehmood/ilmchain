-- School Admin forms collected these values but had nowhere to store them (QA run 1, M9 and M10).
-- Additive and idempotent: nullable columns only, existing rows are not changed.
alter table public.tests
  add column if not exists test_type text,
  add column if not exists start_time text,
  add column if not exists duration_min integer,
  add column if not exists topics text;

alter table public.students
  add column if not exists gender text,
  add column if not exists date_of_birth date,
  add column if not exists guardian_relation text,
  add column if not exists address text;

-- Per-student attendance percent for one campus, as a single JSON object (no row limit).
-- security definer: access is checked once for the campus; the per-row RLS check times out on a year of marks.
create or replace function public.campus_attendance_summary(p_school uuid, p_campus uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_object_agg(student_id, pct), '{}'::jsonb)
  from (
    select student_id,
           round(100.0 * count(*) filter (where status in ('Present', 'Late')) / count(*), 1) as pct
    from public.attendance
    where school_id = p_school and campus_id = p_campus
      and (select public.sg_can_access_campus(p_school, p_campus) and public.sg_role() in ('group', 'admin', 'teacher'))
    group by student_id
  ) t;
$$;

revoke all on function public.campus_attendance_summary(uuid, uuid) from public, anon;
grant execute on function public.campus_attendance_summary(uuid, uuid) to authenticated, service_role;

-- Set on parent access granted through Sibling Links, so unlinking a child can revoke exactly that access.
-- Rows from admission (a child's own guardian) stay null and are never revoked by an unlink.
alter table public.parent_students add column if not exists family_id text;

-- The database clock is UTC; an admission between midnight and 05:00 Pakistan time must not be dated yesterday.
alter table public.students alter column admitted_on set default ((now() at time zone 'Asia/Karachi')::date);

-- Expense / asset form fields that were shown but never stored.
alter table public.expenses
  add column if not exists vendor text,
  add column if not exists payment_method text,
  add column if not exists invoice_no text;
alter table public.assets
  add column if not exists vendor text,
  add column if not exists payment_method text,
  add column if not exists invoice_no text,
  add column if not exists location text,
  add column if not exists useful_life_years integer;
