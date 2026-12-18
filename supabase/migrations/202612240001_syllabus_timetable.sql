-- Syllabus + timetable: class subjects, periods, weekly slots, syllabus topics, topic progress.
-- Additive only. Apply before the app code that reads these tables.
-- Child rows cascade (deleting a class, campus or school must not be blocked); the API refuses to delete a subject or period that is still
-- in use (409) so a cascade never happens by accident from the UI.

-- ---------------------------------------------------------------------
-- 1. TABLES
-- ---------------------------------------------------------------------
create table if not exists public.class_subjects (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  campus_id uuid not null references public.campuses(id) on delete cascade,
  session_id uuid not null references public.academic_sessions(id) on delete cascade,
  class_id uuid not null references public.classes_sections(id) on delete cascade,
  subject text not null check (length(btrim(subject)) > 0),
  teacher_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (class_id, subject)
);
create index if not exists idx_class_subjects_teacher on public.class_subjects (teacher_id);
create index if not exists idx_class_subjects_campus on public.class_subjects (campus_id, session_id);

create table if not exists public.timetable_periods (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  campus_id uuid not null references public.campuses(id) on delete cascade,
  session_id uuid not null references public.academic_sessions(id) on delete cascade,
  position integer not null check (position > 0),
  label text not null default '',
  start_time time not null,
  end_time time not null,
  is_break boolean not null default false,
  created_at timestamptz not null default now(),
  check (end_time > start_time),
  unique (campus_id, session_id, position)
);

create table if not exists public.timetable_slots (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  campus_id uuid not null references public.campuses(id) on delete cascade,
  session_id uuid not null references public.academic_sessions(id) on delete cascade,
  class_id uuid not null references public.classes_sections(id) on delete cascade,
  day smallint not null check (day between 1 and 6),
  period_id uuid not null references public.timetable_periods(id) on delete cascade,
  class_subject_id uuid not null references public.class_subjects(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (class_id, day, period_id)
);
create index if not exists idx_timetable_slots_subject on public.timetable_slots (class_subject_id);
create index if not exists idx_timetable_slots_period on public.timetable_slots (period_id);

create table if not exists public.syllabus_topics (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  campus_id uuid not null references public.campuses(id) on delete cascade,
  session_id uuid not null references public.academic_sessions(id) on delete cascade,
  class_subject_id uuid not null references public.class_subjects(id) on delete cascade,
  term text not null default 'Term 1',
  unit text not null default '',
  title text not null check (length(btrim(title)) > 0),
  position integer not null default 1,
  created_at timestamptz not null default now()
);
create index if not exists idx_syllabus_topics_subject on public.syllabus_topics (class_subject_id, term, position);

create table if not exists public.topic_progress (
  topic_id uuid primary key references public.syllabus_topics(id) on delete cascade,
  covered_on date not null default current_date,
  covered_by uuid references public.profiles(id) on delete set null,
  note text,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 2. HELPERS (security definer, same pattern as sg_* helpers)
-- ---------------------------------------------------------------------
create or replace function public.sg_teacher_owns_class_subject(target_class_subject_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.class_subjects cs
    where cs.id = target_class_subject_id
      and cs.teacher_id = (select auth.uid())
  );
$$;

create or replace function public.sg_parent_in_class(target_class_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.parent_students ps
    join public.students s on s.id = ps.student_id
    where ps.parent_id = (select auth.uid())
      and s.class_id = target_class_id
  );
$$;

create or replace function public.sg_parent_in_campus(target_campus_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.parent_students ps
    join public.students s on s.id = ps.student_id
    where ps.parent_id = (select auth.uid())
      and s.campus_id = target_campus_id
  );
$$;

-- ---------------------------------------------------------------------
-- 3. SLOT GUARD (clash, break, class mismatch)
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

  -- Serialise scheduling writes per teacher: without the lock two concurrent transactions each pass the clash check and both commit.
  if v_subject.teacher_id is not null then
    perform pg_advisory_xact_lock(hashtextextended('timetable:' || v_subject.teacher_id::text, 0));
  end if;

  if v_subject.teacher_id is not null and exists (
    select 1
    from public.timetable_slots ts
    join public.class_subjects cs on cs.id = ts.class_subject_id
    where ts.campus_id = new.campus_id
      and ts.session_id = new.session_id
      and ts.day = new.day
      and ts.period_id = new.period_id
      and cs.teacher_id = v_subject.teacher_id
      and ts.id is distinct from new.id
  ) then
    raise exception 'teacher_clash: teacher already has a class in this period' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_timetable_slot_guard on public.timetable_slots;
create trigger trg_timetable_slot_guard
  before insert or update on public.timetable_slots
  for each row execute function public.enforce_timetable_slot();

-- A teacher reassigned on class_subjects must not create a clash with existing slots.
create or replace function public.enforce_class_subject_teacher()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.teacher_id is not null and new.teacher_id is distinct from old.teacher_id then
    perform pg_advisory_xact_lock(hashtextextended('timetable:' || new.teacher_id::text, 0));
  end if;
  if new.teacher_id is not null and new.teacher_id is distinct from old.teacher_id and exists (
    select 1
    from public.timetable_slots mine
    join public.timetable_slots other
      on other.campus_id = mine.campus_id
     and other.session_id = mine.session_id
     and other.day = mine.day
     and other.period_id = mine.period_id
     and other.id <> mine.id
    join public.class_subjects cs on cs.id = other.class_subject_id
    where mine.class_subject_id = new.id
      and cs.teacher_id = new.teacher_id
  ) then
    raise exception 'teacher_clash: teacher already has a class in one of this subject''s periods' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_class_subject_teacher_guard on public.class_subjects;
create trigger trg_class_subject_teacher_guard
  before update on public.class_subjects
  for each row execute function public.enforce_class_subject_teacher();

-- ---------------------------------------------------------------------
-- 4. RLS
-- ---------------------------------------------------------------------
alter table public.class_subjects enable row level security;
alter table public.timetable_periods enable row level security;
alter table public.timetable_slots enable row level security;
alter table public.syllabus_topics enable row level security;
alter table public.topic_progress enable row level security;

-- class_subjects
drop policy if exists "class_subjects_select" on public.class_subjects;
create policy "class_subjects_select" on public.class_subjects
  for select using (
    (public.sg_can_access_campus(school_id, campus_id) and public.sg_role() in ('group', 'admin', 'teacher'))
    or (public.sg_role() = 'parent' and public.sg_parent_in_class(class_id))
  );
drop policy if exists "class_subjects_write" on public.class_subjects;
create policy "class_subjects_write" on public.class_subjects
  for all using (
    public.sg_can_access_campus(school_id, campus_id) and public.sg_role() = 'admin'
    and public.sg_is_school_writable(school_id)
  ) with check (
    public.sg_can_access_campus(school_id, campus_id) and public.sg_role() = 'admin'
    and public.sg_is_school_writable(school_id)
  );

-- timetable_periods
drop policy if exists "timetable_periods_select" on public.timetable_periods;
create policy "timetable_periods_select" on public.timetable_periods
  for select using (
    (public.sg_can_access_campus(school_id, campus_id) and public.sg_role() in ('group', 'admin', 'teacher'))
    or (public.sg_role() = 'parent' and public.sg_parent_in_campus(campus_id))
  );
drop policy if exists "timetable_periods_write" on public.timetable_periods;
create policy "timetable_periods_write" on public.timetable_periods
  for all using (
    public.sg_can_access_campus(school_id, campus_id) and public.sg_role() = 'admin'
    and public.sg_is_school_writable(school_id)
  ) with check (
    public.sg_can_access_campus(school_id, campus_id) and public.sg_role() = 'admin'
    and public.sg_is_school_writable(school_id)
  );

-- timetable_slots
drop policy if exists "timetable_slots_select" on public.timetable_slots;
create policy "timetable_slots_select" on public.timetable_slots
  for select using (
    (public.sg_can_access_campus(school_id, campus_id) and public.sg_role() in ('group', 'admin', 'teacher'))
    or (public.sg_role() = 'parent' and public.sg_parent_in_class(class_id))
  );
drop policy if exists "timetable_slots_write" on public.timetable_slots;
create policy "timetable_slots_write" on public.timetable_slots
  for all using (
    public.sg_can_access_campus(school_id, campus_id) and public.sg_role() = 'admin'
    and public.sg_is_school_writable(school_id)
  ) with check (
    public.sg_can_access_campus(school_id, campus_id) and public.sg_role() = 'admin'
    and public.sg_is_school_writable(school_id)
  );

-- syllabus_topics
drop policy if exists "syllabus_topics_select" on public.syllabus_topics;
create policy "syllabus_topics_select" on public.syllabus_topics
  for select using (
    (public.sg_can_access_campus(school_id, campus_id) and public.sg_role() in ('group', 'admin', 'teacher'))
    or (public.sg_role() = 'parent' and exists (
      select 1 from public.class_subjects cs
      where cs.id = syllabus_topics.class_subject_id and public.sg_parent_in_class(cs.class_id)
    ))
  );
drop policy if exists "syllabus_topics_write" on public.syllabus_topics;
create policy "syllabus_topics_write" on public.syllabus_topics
  for all using (
    public.sg_can_access_campus(school_id, campus_id)
    and public.sg_is_school_writable(school_id)
    and (
      public.sg_role() = 'admin'
      or (public.sg_role() = 'teacher' and public.sg_teacher_owns_class_subject(class_subject_id))
    )
  ) with check (
    public.sg_can_access_campus(school_id, campus_id)
    and public.sg_is_school_writable(school_id)
    and (
      public.sg_role() = 'admin'
      or (public.sg_role() = 'teacher' and public.sg_teacher_owns_class_subject(class_subject_id))
    )
  );

-- topic_progress (scoped through its topic)
drop policy if exists "topic_progress_select" on public.topic_progress;
create policy "topic_progress_select" on public.topic_progress
  for select using (
    exists (
      select 1 from public.syllabus_topics t
      where t.id = topic_progress.topic_id
        and (
          (public.sg_can_access_campus(t.school_id, t.campus_id) and public.sg_role() in ('group', 'admin', 'teacher'))
          or (public.sg_role() = 'parent' and exists (
            select 1 from public.class_subjects cs
            where cs.id = t.class_subject_id and public.sg_parent_in_class(cs.class_id)
          ))
        )
    )
  );
drop policy if exists "topic_progress_write" on public.topic_progress;
create policy "topic_progress_write" on public.topic_progress
  for all using (
    exists (
      select 1 from public.syllabus_topics t
      where t.id = topic_progress.topic_id
        and public.sg_can_access_campus(t.school_id, t.campus_id)
        and public.sg_is_school_writable(t.school_id)
        and (
          public.sg_role() = 'admin'
          or (public.sg_role() = 'teacher' and public.sg_teacher_owns_class_subject(t.class_subject_id))
        )
    )
  ) with check (
    exists (
      select 1 from public.syllabus_topics t
      where t.id = topic_progress.topic_id
        and public.sg_can_access_campus(t.school_id, t.campus_id)
        and public.sg_is_school_writable(t.school_id)
        and (
          public.sg_role() = 'admin'
          or (public.sg_role() = 'teacher' and public.sg_teacher_owns_class_subject(t.class_subject_id))
        )
    )
  );

-- API grants (new tables created after the default-privilege migration still inherit, restated for safety)
grant select, insert, update, delete on public.class_subjects, public.timetable_periods,
  public.timetable_slots, public.syllabus_topics, public.topic_progress to authenticated;
grant all on public.class_subjects, public.timetable_periods,
  public.timetable_slots, public.syllabus_topics, public.topic_progress to service_role;

-- ---------------------------------------------------------------------
-- 5. FEATURE FLAGS: existing schools get the two new modules switched on
-- (keys already present keep their value; new schools get them via the column default)
-- ---------------------------------------------------------------------
update public.schools
  set features = jsonb_build_object('syllabus', true, 'timetable', true) || features
  where not (features ? 'syllabus' and features ? 'timetable');

alter table public.schools alter column features set default
  '{"campuses":false,"students":true,"siblings":true,"attendance":true,"online":true,"diary":true,"testsched":true,"testreports":true,"exams":true,"fees":true,"expenses":true,"ptm":true,"complaints":true,"guides":true,"syllabus":true,"timetable":true}'::jsonb;
