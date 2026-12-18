-- Class-wise timetable timings: per-class and per-weekday overrides of the campus period times (Friday short day, shorter
-- periods for the youngest classes, staggered breaks, "no period" for a class/day). Additive: existing periods and slots keep working.
-- Resolution for a class on a weekday, most specific first: class+day, class, day, campus default.

create table if not exists public.timetable_period_times (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  campus_id uuid not null references public.campuses(id) on delete cascade,
  session_id uuid not null references public.academic_sessions(id) on delete cascade,
  period_id uuid not null references public.timetable_periods(id) on delete cascade,
  class_id uuid references public.classes_sections(id) on delete cascade,
  day smallint check (day between 1 and 6),
  start_time time not null,
  end_time time not null,
  skip boolean not null default false,
  created_at timestamptz not null default now(),
  check (skip or end_time > start_time)
);
create unique index if not exists uq_timetable_period_times_scope
  on public.timetable_period_times (period_id, coalesce(class_id, '00000000-0000-0000-0000-000000000000'::uuid), coalesce(day, 0));
create index if not exists idx_timetable_period_times_campus on public.timetable_period_times (campus_id, session_id);

-- ---------------------------------------------------------------------
-- Effective times of a period for one class on one weekday.
-- ---------------------------------------------------------------------
create or replace function public.sg_effective_time(p_period uuid, p_class uuid, p_day integer)
returns table (start_time time, end_time time, skip boolean)
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(o.start_time, p.start_time), coalesce(o.end_time, p.end_time), coalesce(o.skip, false)
  from public.timetable_periods p
  left join lateral (
    select t.start_time, t.end_time, t.skip
    from public.timetable_period_times t
    where t.period_id = p.id
      and (t.class_id = p_class or t.class_id is null)
      and (t.day = p_day or t.day is null)
    order by (t.class_id is not null) desc, (t.day is not null) desc
    limit 1
  ) o on true
  where p.id = p_period;
$$;

-- ---------------------------------------------------------------------
-- Whole-schedule check for a campus (optionally one class and/or one weekday).
-- Raises period_overlap, period_off or teacher_clash.
-- ---------------------------------------------------------------------
create or replace function public.sg_assert_schedule_ok(p_campus uuid, p_session uuid, p_class uuid, p_day integer)
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
begin
  if exists (
    select 1
    from public.classes_sections c
    cross join generate_series(1, 6) d
    join public.timetable_periods a on a.campus_id = c.campus_id and a.session_id = p_session
    join public.timetable_periods b on b.campus_id = a.campus_id and b.session_id = a.session_id and b.position > a.position
    cross join lateral public.sg_effective_time(a.id, c.id, d) ea
    cross join lateral public.sg_effective_time(b.id, c.id, d) eb
    where c.campus_id = p_campus
      and (p_class is null or c.id = p_class)
      and (p_day is null or d = p_day)
      and not ea.skip and not eb.skip
      and ea.start_time < eb.end_time and eb.start_time < ea.end_time
  ) then
    raise exception 'period_overlap: two periods of a class would overlap' using errcode = 'P0001';
  end if;

  if exists (
    select 1
    from public.timetable_slots s
    cross join lateral public.sg_effective_time(s.period_id, s.class_id, s.day) e
    where s.campus_id = p_campus and s.session_id = p_session
      and (p_class is null or s.class_id = p_class)
      and (p_day is null or s.day = p_day)
      and e.skip
  ) then
    raise exception 'period_off: a lesson is still placed in a period that is switched off' using errcode = 'P0001';
  end if;

  if exists (
    select 1
    from public.timetable_slots a
    join public.class_subjects ca on ca.id = a.class_subject_id
    join public.timetable_slots b
      on b.campus_id = a.campus_id and b.session_id = a.session_id and b.day = a.day and b.id <> a.id
    join public.class_subjects cb on cb.id = b.class_subject_id and cb.teacher_id = ca.teacher_id
    cross join lateral public.sg_effective_time(a.period_id, a.class_id, a.day) ea
    cross join lateral public.sg_effective_time(b.period_id, b.class_id, b.day) eb
    where a.campus_id = p_campus and a.session_id = p_session
      and ca.teacher_id is not null
      and (p_class is null or a.class_id = p_class or b.class_id = p_class)
      and (p_day is null or a.day = p_day)
      and not ea.skip and not eb.skip
      and ea.start_time < eb.end_time and eb.start_time < ea.end_time
  ) then
    raise exception 'teacher_clash: teacher already has a class at that time' using errcode = 'P0001';
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- Slot guard: same rules as before, judged by real (effective) times. All schedule writes of a campus serialise on one lock.
-- ---------------------------------------------------------------------
create or replace function public.enforce_timetable_slot()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_subject public.class_subjects%rowtype;
  v_period public.timetable_periods%rowtype;
  v_eff record;
begin
  select * into v_subject from public.class_subjects where id = new.class_subject_id;
  if not found or v_subject.class_id <> new.class_id then
    raise exception 'class_mismatch: subject does not belong to this class' using errcode = 'P0001';
  end if;

  select * into v_period from public.timetable_periods where id = new.period_id;
  if not found or v_period.campus_id <> new.campus_id or v_period.session_id <> new.session_id then
    raise exception 'class_mismatch: period belongs to another campus or session' using errcode = 'P0001';
  end if;
  if v_period.is_break then
    raise exception 'break_period: cannot place a class in a break period' using errcode = 'P0001';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('timetable:' || new.campus_id::text, 0));

  select * into v_eff from public.sg_effective_time(new.period_id, new.class_id, new.day);
  if v_eff.skip then
    raise exception 'period_off: this class has no lesson in that period on this day' using errcode = 'P0001';
  end if;

  if v_subject.teacher_id is not null and exists (
    select 1
    from public.timetable_slots ts
    join public.class_subjects cs on cs.id = ts.class_subject_id
    cross join lateral public.sg_effective_time(ts.period_id, ts.class_id, ts.day) e
    where ts.campus_id = new.campus_id
      and ts.session_id = new.session_id
      and ts.day = new.day
      and cs.teacher_id = v_subject.teacher_id
      and ts.id is distinct from new.id
      and not e.skip
      and e.start_time < v_eff.end_time and v_eff.start_time < e.end_time
  ) then
    raise exception 'teacher_clash: teacher already has a class at that time' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

create or replace function public.enforce_class_subject_teacher()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.teacher_id is not null and new.teacher_id is distinct from old.teacher_id then
    perform pg_advisory_xact_lock(hashtextextended('timetable:' || new.campus_id::text, 0));
    if exists (
      select 1
      from public.timetable_slots mine
      cross join lateral public.sg_effective_time(mine.period_id, mine.class_id, mine.day) em
      join public.timetable_slots other
        on other.campus_id = mine.campus_id and other.session_id = mine.session_id and other.day = mine.day and other.id <> mine.id
      join public.class_subjects cs on cs.id = other.class_subject_id and cs.teacher_id = new.teacher_id
      cross join lateral public.sg_effective_time(other.period_id, other.class_id, other.day) eo
      where mine.class_subject_id = new.id
        and not em.skip and not eo.skip
        and em.start_time < eo.end_time and eo.start_time < em.end_time
    ) then
      raise exception 'teacher_clash: teacher already has a class at one of this subject''s times' using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- Override guard: after any write, the affected class/day must still be a valid schedule.
-- ---------------------------------------------------------------------
create or replace function public.enforce_period_times()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
begin
  if tg_op = 'DELETE' then r := old; else r := new; end if;
  perform pg_advisory_xact_lock(hashtextextended('timetable:' || r.campus_id::text, 0));
  if tg_op <> 'DELETE' and not exists (
    select 1 from public.timetable_periods p where p.id = new.period_id and p.campus_id = new.campus_id and p.session_id = new.session_id
  ) then
    raise exception 'class_mismatch: period belongs to another campus or session' using errcode = 'P0001';
  end if;
  perform public.sg_assert_schedule_ok(r.campus_id, r.session_id, r.class_id, r.day);
  return null;
end;
$$;

drop trigger if exists trg_period_times_guard on public.timetable_period_times;
create constraint trigger trg_period_times_guard
  after insert or update or delete on public.timetable_period_times
  deferrable initially immediate
  for each row execute function public.enforce_period_times();

-- Editing the campus default times must keep every class valid too.
create or replace function public.enforce_period_default_times()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.start_time is distinct from old.start_time or new.end_time is distinct from old.end_time then
    perform pg_advisory_xact_lock(hashtextextended('timetable:' || new.campus_id::text, 0));
    perform public.sg_assert_schedule_ok(new.campus_id, new.session_id, null, null);
  end if;
  return null;
end;
$$;
drop trigger if exists trg_period_default_times_guard on public.timetable_periods;
create trigger trg_period_default_times_guard
  after update on public.timetable_periods
  for each row execute function public.enforce_period_default_times();

-- ---------------------------------------------------------------------
-- RLS (same shape as timetable_periods)
-- ---------------------------------------------------------------------
alter table public.timetable_period_times enable row level security;
drop policy if exists "timetable_period_times_select" on public.timetable_period_times;
create policy "timetable_period_times_select" on public.timetable_period_times
  for select using (
    (public.sg_can_access_campus(school_id, campus_id) and public.sg_role() in ('group', 'admin', 'teacher'))
    or (public.sg_role() = 'parent' and public.sg_parent_in_campus(campus_id) and (class_id is null or public.sg_parent_in_class(class_id)))
  );
drop policy if exists "timetable_period_times_write" on public.timetable_period_times;
create policy "timetable_period_times_write" on public.timetable_period_times
  for all using (
    public.sg_can_access_campus(school_id, campus_id) and public.sg_role() = 'admin'
    and public.sg_is_school_writable(school_id)
  ) with check (
    public.sg_can_access_campus(school_id, campus_id) and public.sg_role() = 'admin'
    and public.sg_is_school_writable(school_id)
  );

-- ---------------------------------------------------------------------
-- Atomic save of one scope (class + weekday) of overrides, optionally copied to other classes.
-- p_rows = [{"period_id": uuid, "start": "HH:MM", "end": "HH:MM", "skip": bool}, ...]; periods not listed fall back to the default.
-- Runs as the caller (RLS applies); the overlap/clash check runs once at the end of the transaction.
-- ---------------------------------------------------------------------
create or replace function public.sg_save_period_times(p_class uuid, p_day integer, p_rows jsonb, p_copy_classes uuid[] default '{}')
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_campus uuid; v_session uuid; v_school uuid;
  v_targets uuid[];
  v_target uuid;
  v_has_target boolean;
begin
  if jsonb_typeof(p_rows) <> 'array' then raise exception 'p_rows must be an array' using errcode = '22023'; end if;
  select campus_id, session_id, school_id into v_campus, v_session, v_school
  from public.timetable_periods
  where id = (select (r->>'period_id')::uuid from jsonb_array_elements(p_rows) r limit 1);
  if v_campus is null then
    -- nothing to write: only clear the scope. Find the campus from the class or the caller's profile.
    select campus_id, school_id into v_campus, v_school from public.profiles where id = auth.uid();
    select id into v_session from public.academic_sessions where school_id = v_school order by start_date desc limit 1;
  end if;
  if v_campus is null then raise exception 'Campus scope missing' using errcode = '42501'; end if;

  set constraints trg_period_times_guard deferred;
  perform pg_advisory_xact_lock(hashtextextended('timetable:' || v_campus::text, 0));

  v_targets := case when p_class is null then array[null::uuid] else array[p_class] || coalesce(p_copy_classes, '{}') end;
  foreach v_target in array v_targets loop
    delete from public.timetable_period_times
    where campus_id = v_campus and session_id = v_session
      and class_id is not distinct from v_target and day is not distinct from p_day::smallint;
    insert into public.timetable_period_times (school_id, campus_id, session_id, period_id, class_id, day, start_time, end_time, skip)
    select v_school, v_campus, v_session, (r->>'period_id')::uuid, v_target, p_day::smallint,
           coalesce((r->>'start')::time, '00:00'), coalesce((r->>'end')::time, '00:01'), coalesce((r->>'skip')::boolean, false)
    from jsonb_array_elements(p_rows) r;
  end loop;
end;
$$;
revoke all on function public.sg_save_period_times(uuid, integer, jsonb, uuid[]) from public, anon;
grant execute on function public.sg_save_period_times(uuid, integer, jsonb, uuid[]) to authenticated, service_role;
