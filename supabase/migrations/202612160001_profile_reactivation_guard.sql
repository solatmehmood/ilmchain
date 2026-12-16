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
