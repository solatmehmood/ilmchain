-- Student promotion, pass-out and alumni.
-- Each School Admin confirms the plan of their own campus. Once every campus with students is confirmed,
-- a School Admin of the school starts the new year, which moves every campus at once. The Principal has no part in it.
-- All writes to the promotion tables go through the SECURITY DEFINER functions below; there are no write policies.
-- Additive and idempotent.

alter table public.students
  add column if not exists status text not null default 'active',
  add column if not exists left_on date;
do $$ begin
  alter table public.students add constraint students_status_check check (status in ('active', 'passed_out', 'left'));
exception when duplicate_object then null; end $$;

create unique index if not exists academic_sessions_one_default on public.academic_sessions (school_id) where is_default;

create table if not exists public.promotion_batches (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  campus_id uuid not null references public.campuses(id) on delete cascade,
  session_id uuid not null references public.academic_sessions(id) on delete cascade,
  status text not null default 'draft' check (status in ('draft', 'submitted', 'approved', 'rejected', 'applied')),
  reject_reason text,
  created_by uuid references public.profiles(id) on delete set null,
  approved_by uuid references public.profiles(id) on delete set null,
  submitted_at timestamptz,
  approved_at timestamptz,
  applied_at timestamptz,
  created_at timestamptz not null default now(),
  unique (campus_id, session_id)
);

create table if not exists public.promotion_items (
  batch_id uuid not null references public.promotion_batches(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  from_class text not null,
  action text not null check (action in ('promote', 'repeat', 'pass_out', 'left')),
  to_class text,
  primary key (batch_id, student_id)
);

create table if not exists public.promotion_recommendations (
  student_id uuid not null references public.students(id) on delete cascade,
  session_id uuid not null references public.academic_sessions(id) on delete cascade,
  school_id uuid not null references public.schools(id) on delete cascade,
  campus_id uuid not null references public.campuses(id) on delete cascade,
  teacher_id uuid references public.profiles(id) on delete set null,
  action text not null check (action in ('promote', 'repeat')),
  note text,
  updated_at timestamptz not null default now(),
  primary key (student_id, session_id)
);

create table if not exists public.student_enrollments (
  student_id uuid not null references public.students(id) on delete cascade,
  session_id uuid not null references public.academic_sessions(id) on delete cascade,
  school_id uuid not null references public.schools(id) on delete cascade,
  campus_id uuid not null references public.campuses(id) on delete cascade,
  class_name text not null,
  outcome text not null check (outcome in ('promote', 'repeat', 'pass_out', 'left')),
  created_at timestamptz not null default now(),
  primary key (student_id, session_id)
);

alter table public.promotion_batches enable row level security;
alter table public.promotion_items enable row level security;
alter table public.promotion_recommendations enable row level security;
alter table public.student_enrollments enable row level security;

revoke all on public.promotion_batches, public.promotion_items, public.promotion_recommendations, public.student_enrollments from anon, authenticated;
grant select on public.promotion_batches, public.promotion_items, public.promotion_recommendations, public.student_enrollments to authenticated;
grant all on public.promotion_batches, public.promotion_items, public.promotion_recommendations, public.student_enrollments to service_role;

drop policy if exists "promotion_batches_select" on public.promotion_batches;
create policy "promotion_batches_select" on public.promotion_batches
  for select using (public.sg_can_access_campus(school_id, campus_id) and public.sg_role() = 'admin');

drop policy if exists "promotion_items_select" on public.promotion_items;
create policy "promotion_items_select" on public.promotion_items
  for select using (exists (
    select 1 from public.promotion_batches b
    where b.id = batch_id and public.sg_can_access_campus(b.school_id, b.campus_id) and public.sg_role() = 'admin'
  ));

drop policy if exists "promotion_recommendations_select" on public.promotion_recommendations;
create policy "promotion_recommendations_select" on public.promotion_recommendations
  for select using (public.sg_can_access_campus(school_id, campus_id) and public.sg_role() in ('admin', 'teacher'));

drop policy if exists "student_enrollments_select" on public.student_enrollments;
create policy "student_enrollments_select" on public.student_enrollments
  for select using (
    (public.sg_can_access_campus(school_id, campus_id) and public.sg_role() in ('group', 'admin', 'accountant', 'teacher'))
    or (public.sg_role() = 'parent' and public.sg_parent_owns_student(student_id))
  );

-- Names of the campuses that have active students but no confirmed plan for the running session.
create or replace function public.sg_promotion_pending()
returns text[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(c.name order by c.name), '{}')
  from public.campuses c
  join public.academic_sessions a on a.school_id = c.school_id and a.is_default
  where c.school_id = public.sg_school_id() and public.sg_role() = 'admin'
    and exists (select 1 from public.students s where s.campus_id = c.id and s.is_active)
    and not exists (select 1 from public.promotion_batches b where b.campus_id = c.id and b.session_id = a.id and b.status = 'approved');
$$;

create or replace function public.sg_promotion_recommend(p_student uuid, p_action text, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  st public.students%rowtype;
  ses uuid;
begin
  select * into st from public.students where id = p_student and is_active;
  if not found or coalesce(public.sg_role()::text, '') <> 'teacher' or st.school_id is distinct from public.sg_school_id() then
    raise exception 'Student not found in your class.' using errcode = 'P0002';
  end if;
  select id into ses from public.academic_sessions where school_id = st.school_id and is_default;
  if not exists (
    select 1 from public.classes_sections c
    where c.campus_id = st.campus_id and c.session_id = ses and c.teacher_id = auth.uid() and c.grade || '-' || c.section = st.class_name
  ) then
    raise exception 'Only the class teacher can recommend for this student.' using errcode = '42501';
  end if;
  if not public.sg_is_school_writable(st.school_id) then
    raise exception 'School account is in Read-Only Lockout. Writes are disabled.' using errcode = '42501';
  end if;
  if p_action is null or p_action not in ('promote', 'repeat') then
    raise exception 'Recommend Promote or Repeat.' using errcode = '22023';
  end if;
  insert into public.promotion_recommendations (student_id, session_id, school_id, campus_id, teacher_id, action, note)
  values (st.id, ses, st.school_id, st.campus_id, auth.uid(), p_action, nullif(left(btrim(coalesce(p_note, '')), 300), ''))
  on conflict (student_id, session_id) do update
    set action = excluded.action, note = excluded.note, teacher_id = excluded.teacher_id, updated_at = now();
end;
$$;

-- p_items: [{ "student_id": uuid, "action": "promote|repeat|pass_out|left", "to_class": "Class Two-A" }]
create or replace function public.sg_promotion_save(p_items jsonb, p_submit boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_school uuid := public.sg_school_id();
  v_campus uuid := public.sg_campus_id();
  ses uuid;
  b public.promotion_batches%rowtype;
  it record;
  st public.students%rowtype;
  missing integer;
begin
  if coalesce(public.sg_role()::text, '') <> 'admin' or v_school is null or v_campus is null then
    raise exception 'Only the School Admin can prepare a promotion.' using errcode = '42501';
  end if;
  if not public.sg_is_school_writable(v_school) then
    raise exception 'School account is in Read-Only Lockout. Writes are disabled.' using errcode = '42501';
  end if;
  select id into ses from public.academic_sessions where school_id = v_school and is_default;
  if ses is null then
    raise exception 'No current academic session is configured for this school.' using errcode = '22023';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'items must be a list.' using errcode = '22023';
  end if;

  insert into public.promotion_batches (school_id, campus_id, session_id, created_by)
  values (v_school, v_campus, ses, auth.uid())
  on conflict (campus_id, session_id) do nothing;
  select * into b from public.promotion_batches where campus_id = v_campus and session_id = ses for update;
  if b.status not in ('draft', 'rejected') then
    raise exception 'This plan is already %. It can be changed only after it is sent back.', b.status using errcode = '22023';
  end if;

  delete from public.promotion_items where batch_id = b.id;
  for it in select * from jsonb_to_recordset(p_items) as x(student_id uuid, action text, to_class text) loop
    select * into st from public.students where id = it.student_id and school_id = v_school and campus_id = v_campus and is_active;
    if not found then
      raise exception 'A student in the plan is not an active student of your campus.' using errcode = 'P0002';
    end if;
    if it.action is null or it.action not in ('promote', 'repeat', 'pass_out', 'left') then
      raise exception 'Choose Promote, Repeat, Pass Out or Left School for %.', st.full_name using errcode = '22023';
    end if;
    if it.action = 'promote' and not exists (
      select 1 from public.classes_sections c
      where c.campus_id = v_campus and c.session_id = ses and c.grade || '-' || c.section = it.to_class
    ) then
      raise exception 'Choose the next class for %.', st.full_name using errcode = '22023';
    end if;
    if it.action = 'repeat' and not exists (
      select 1 from public.classes_sections c
      where c.campus_id = v_campus and c.session_id = ses and c.grade || '-' || c.section = st.class_name
    ) then
      raise exception '% is in %, which is not a section of this campus. Fix the class first.', st.full_name, st.class_name using errcode = '22023';
    end if;
    insert into public.promotion_items (batch_id, student_id, from_class, action, to_class)
    values (b.id, st.id, st.class_name, it.action,
            case it.action when 'promote' then it.to_class when 'repeat' then st.class_name end);
  end loop;

  if p_submit then
    select count(*) into missing from public.students s
    where s.campus_id = v_campus and s.is_active
      and not exists (select 1 from public.promotion_items i where i.batch_id = b.id and i.student_id = s.id);
    if missing > 0 then
      raise exception '% student(s) have no decision yet. Refresh and review them.', missing using errcode = '22023';
    end if;
    if not exists (select 1 from public.promotion_items where batch_id = b.id) then
      raise exception 'There are no students to promote on this campus.' using errcode = '22023';
    end if;
  end if;

  update public.promotion_batches
     set status = case when p_submit then 'approved' else 'draft' end,
         submitted_at = case when p_submit then now() end,
         reject_reason = null,
         approved_by = case when p_submit then auth.uid() end,
         approved_at = case when p_submit then now() end
   where id = b.id returning * into b;
  return to_jsonb(b);
end;
$$;

-- Takes a confirmed plan of the caller's campus back to draft, as long as the new year has not been started.
create or replace function public.sg_promotion_reopen()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_school uuid := public.sg_school_id();
  b public.promotion_batches%rowtype;
begin
  if coalesce(public.sg_role()::text, '') <> 'admin' or v_school is null then
    raise exception 'Only the School Admin can change a promotion plan.' using errcode = '42501';
  end if;
  if not public.sg_is_school_writable(v_school) then
    raise exception 'School account is in Read-Only Lockout. Writes are disabled.' using errcode = '42501';
  end if;
  perform 1 from public.schools where id = v_school for update;
  update public.promotion_batches p
     set status = 'draft', approved_by = null, approved_at = null, submitted_at = null
    from public.academic_sessions a
   where a.id = p.session_id and a.is_default
     and p.school_id = v_school and p.campus_id = public.sg_campus_id() and p.status = 'approved'
  returning p.* into b;
  if b.id is null then
    raise exception 'There is no confirmed plan to edit.' using errcode = '22023';
  end if;
  return to_jsonb(b);
end;
$$;

create or replace function public.sg_promotion_start_year(p_name text, p_start date, p_end date)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_school uuid := public.sg_school_id();
  r text := coalesce(public.sg_role()::text, '');
  old_ses public.academic_sessions%rowtype;
  new_ses uuid;
  bad text;
  counts jsonb;
begin
  if v_school is null or r <> 'admin' then
    raise exception 'Only the School Admin can start the new year.' using errcode = '42501';
  end if;
  if not public.sg_is_school_writable(v_school) then
    raise exception 'School account is in Read-Only Lockout. Writes are disabled.' using errcode = '42501';
  end if;
  perform 1 from public.schools where id = v_school for update;

  select * into old_ses from public.academic_sessions where school_id = v_school and is_default for update;
  if not found then
    raise exception 'No current academic session is configured for this school.' using errcode = '22023';
  end if;
  p_name := btrim(coalesce(p_name, ''));
  if p_name = '' or length(p_name) > 40 then
    raise exception 'Enter a name for the new session, for example 2027-28.' using errcode = '22023';
  end if;
  if p_start is null or p_end is null or p_end <= p_start or p_start <= old_ses.start_date then
    raise exception 'The new session must start after the current one and end after it starts.' using errcode = '22023';
  end if;
  if exists (select 1 from public.academic_sessions where school_id = v_school and name = p_name) then
    raise exception 'A session named % already exists.', p_name using errcode = '22023';
  end if;

  select string_agg(c.name, ', ' order by c.name) into bad
  from public.campuses c
  where c.school_id = v_school
    and exists (select 1 from public.students s where s.campus_id = c.id and s.is_active)
    and not exists (select 1 from public.promotion_batches b where b.campus_id = c.id and b.session_id = old_ses.id and b.status = 'approved');
  if bad is not null then
    raise exception 'These campuses have not confirmed their promotion yet: %.', bad using errcode = '22023';
  end if;
  if not exists (select 1 from public.promotion_batches where school_id = v_school and session_id = old_ses.id and status = 'approved') then
    raise exception 'There is no confirmed promotion plan to apply.' using errcode = '22023';
  end if;

  select string_agg(s.full_name, ', ' order by s.full_name) into bad
  from public.students s
  where s.school_id = v_school and s.is_active
    and not exists (
      select 1 from public.promotion_items i join public.promotion_batches b on b.id = i.batch_id
      where b.session_id = old_ses.id and b.status = 'approved' and b.campus_id = s.campus_id
        and i.student_id = s.id and i.from_class = s.class_name);
  if bad is not null then
    raise exception 'These students were admitted or moved after the plan was confirmed. Edit the plan and review them: %.', left(bad, 400) using errcode = '22023';
  end if;

  update public.academic_sessions set is_default = false where id = old_ses.id;
  insert into public.academic_sessions (school_id, name, term, start_date, end_date, is_default)
  values (v_school, p_name, 'Term 1', p_start, p_end, true) returning id into new_ses;

  insert into public.classes_sections (school_id, campus_id, session_id, grade, section, room, capacity, teacher_id)
  select school_id, campus_id, new_ses, grade, section, room, capacity, teacher_id
  from public.classes_sections where school_id = v_school and session_id = old_ses.id;

  insert into public.fee_structures (school_id, campus_id, session_id, grade, tuition_pkr, activity_pkr, computer_pkr)
  select school_id, campus_id, new_ses, grade, tuition_pkr, activity_pkr, computer_pkr
  from public.fee_structures where school_id = v_school and session_id = old_ses.id;

  insert into public.student_enrollments (student_id, session_id, school_id, campus_id, class_name, outcome)
  select i.student_id, old_ses.id, b.school_id, b.campus_id, i.from_class, i.action
  from public.promotion_items i
  join public.promotion_batches b on b.id = i.batch_id
  join public.students s on s.id = i.student_id and s.is_active
  where b.school_id = v_school and b.session_id = old_ses.id and b.status = 'approved'
  on conflict do nothing;

  update public.students s
     set is_active = false,
         status = case e.outcome when 'pass_out' then 'passed_out' else 'left' end,
         left_on = (now() at time zone 'Asia/Karachi')::date
    from public.student_enrollments e
   where e.student_id = s.id and e.session_id = old_ses.id and s.school_id = v_school
     and s.is_active and e.outcome in ('pass_out', 'left');

  with moved as (
    select i.student_id, i.to_class,
           row_number() over (partition by b.campus_id, i.to_class order by s.full_name, s.id) as roll
    from public.promotion_items i
    join public.promotion_batches b on b.id = i.batch_id
    join public.students s on s.id = i.student_id and s.is_active
    where b.school_id = v_school and b.session_id = old_ses.id and b.status = 'approved' and i.action in ('promote', 'repeat')
  )
  update public.students s
     set session_id = new_ses, class_name = m.to_class, roll_no = m.roll,
         class_id = (select c.id from public.classes_sections c
                     where c.campus_id = s.campus_id and c.session_id = new_ses and c.grade || '-' || c.section = m.to_class)
    from moved m
   where s.id = m.student_id;

  select coalesce(jsonb_object_agg(outcome, n), '{}'::jsonb) into counts
  from (select outcome, count(*) n from public.student_enrollments where school_id = v_school and session_id = old_ses.id group by outcome) t;

  update public.promotion_batches set status = 'applied', applied_at = now()
   where school_id = v_school and session_id = old_ses.id and status = 'approved';

  return jsonb_build_object('session_id', new_ses, 'name', p_name, 'counts', counts);
end;
$$;

revoke all on function public.sg_promotion_pending() from public, anon;
revoke all on function public.sg_promotion_recommend(uuid, text, text) from public, anon;
revoke all on function public.sg_promotion_save(jsonb, boolean) from public, anon;
revoke all on function public.sg_promotion_reopen() from public, anon;
revoke all on function public.sg_promotion_start_year(text, date, date) from public, anon;
grant execute on function public.sg_promotion_pending() to authenticated;
grant execute on function public.sg_promotion_recommend(uuid, text, text) to authenticated;
grant execute on function public.sg_promotion_save(jsonb, boolean) to authenticated;
grant execute on function public.sg_promotion_reopen() to authenticated;
grant execute on function public.sg_promotion_start_year(text, date, date) to authenticated;

-- Attendance percentages belong to the running session: last year's marks must not count against this year.
create or replace function public.campus_attendance_summary(p_school uuid, p_campus uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_object_agg(student_id, pct), '{}'::jsonb)
  from (
    select a.student_id,
           round(100.0 * count(*) filter (where a.status in ('Present', 'Late')) / count(*), 1) as pct
    from public.attendance a
    where a.school_id = p_school and a.campus_id = p_campus
      and (select public.sg_can_access_campus(p_school, p_campus) and public.sg_role() in ('group', 'admin', 'teacher'))
      and not exists (select 1 from public.academic_sessions x where x.id = a.session_id and not x.is_default)
    group by a.student_id
  ) t;
$$;
