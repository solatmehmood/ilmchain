-- Teacher QA run 1 (docs/progress/qa-teacher-run1.md): B1, B2, B3, M2, M3, M4, M9, m2, m9.
-- A teacher may write only: diary entries they posted, online classes they host, tests they created, and
-- attendance / exam marks of students in a class they are class teacher of (running session).
-- School Admin keeps campus-wide write access. Reads are unchanged except profiles (m9).
-- Idempotent. Apply after 202612190002 and before deploying the matching app code.

alter table public.diary_entries
  add column if not exists entry_type text not null default 'Homework',
  add column if not exists due_date date;
do $$ begin
  alter table public.diary_entries add constraint diary_entries_entry_type_check check (entry_type in ('Homework', 'Diary', 'Notice'));
exception when duplicate_object then null; end $$;

alter table public.online_classes add column if not exists duration_min integer;
alter table public.online_classes drop constraint if exists online_classes_status_check;
alter table public.online_classes add constraint online_classes_status_check check (status in ('Scheduled', 'Completed', 'Cancelled'));

alter table public.exam_marks
  add column if not exists written_marks numeric(6,2),
  add column if not exists practical_marks numeric(6,2);

-- Who created the test. Existing rows go to the class teacher of the test's class; rows with no class teacher stay admin-only.
alter table public.tests add column if not exists created_by uuid references public.profiles(id) on delete set null;
update public.tests t
   set created_by = c.teacher_id
  from public.classes_sections c
 where t.created_by is null and c.teacher_id is not null
   and c.campus_id = t.campus_id and c.session_id = t.session_id and c.grade || '-' || c.section = t.class_name;
alter table public.tests alter column created_by set default auth.uid();

create or replace function public.sg_is_class_teacher_of(p_student uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.students s
    join public.academic_sessions a on a.school_id = s.school_id and a.is_default
    join public.classes_sections c
      on c.campus_id = s.campus_id and c.session_id = a.id and c.grade || '-' || c.section = s.class_name
    where s.id = p_student and s.is_active and c.teacher_id = auth.uid()
  );
$$;
revoke all on function public.sg_is_class_teacher_of(uuid) from public, anon;
grant execute on function public.sg_is_class_teacher_of(uuid) to authenticated, service_role;

-- Policies are permissive (OR-ed): the old campus-wide ones must go, not just gain a sibling.
drop policy if exists "attendance_write_scoped" on public.attendance;
drop policy if exists "attendance_write_admin" on public.attendance;
drop policy if exists "attendance_write_class_teacher" on public.attendance;
create policy "attendance_write_admin" on public.attendance
  for all
  using (public.sg_can_access_campus(school_id, campus_id) and (select public.sg_role()) = 'admin' and public.sg_is_school_writable(school_id))
  with check (public.sg_can_access_campus(school_id, campus_id) and (select public.sg_role()) = 'admin' and public.sg_is_school_writable(school_id));
create policy "attendance_write_class_teacher" on public.attendance
  for all
  using (public.sg_can_access_campus(school_id, campus_id) and (select public.sg_role()) = 'teacher' and public.sg_is_school_writable(school_id) and public.sg_is_class_teacher_of(student_id))
  with check (public.sg_can_access_campus(school_id, campus_id) and (select public.sg_role()) = 'teacher' and public.sg_is_school_writable(school_id) and public.sg_is_class_teacher_of(student_id));

drop policy if exists "exam_marks_write_scoped" on public.exam_marks;
drop policy if exists "exam_marks_write_admin" on public.exam_marks;
drop policy if exists "exam_marks_write_class_teacher" on public.exam_marks;
create policy "exam_marks_write_admin" on public.exam_marks
  for all
  using (public.sg_can_access_campus(school_id, campus_id) and (select public.sg_role()) = 'admin' and public.sg_is_school_writable(school_id))
  with check (public.sg_can_access_campus(school_id, campus_id) and (select public.sg_role()) = 'admin' and public.sg_is_school_writable(school_id));
create policy "exam_marks_write_class_teacher" on public.exam_marks
  for all
  using (public.sg_can_access_campus(school_id, campus_id) and (select public.sg_role()) = 'teacher' and public.sg_is_school_writable(school_id) and public.sg_is_class_teacher_of(student_id))
  with check (public.sg_can_access_campus(school_id, campus_id) and (select public.sg_role()) = 'teacher' and public.sg_is_school_writable(school_id) and public.sg_is_class_teacher_of(student_id));

drop policy if exists "diary_write_scoped" on public.diary_entries;
drop policy if exists "diary_write_admin" on public.diary_entries;
drop policy if exists "diary_write_own" on public.diary_entries;
create policy "diary_write_admin" on public.diary_entries
  for all
  using (public.sg_can_access_campus(school_id, campus_id) and (select public.sg_role()) = 'admin' and public.sg_is_school_writable(school_id))
  with check (public.sg_can_access_campus(school_id, campus_id) and (select public.sg_role()) = 'admin' and public.sg_is_school_writable(school_id));
create policy "diary_write_own" on public.diary_entries
  for all
  using (public.sg_can_access_campus(school_id, campus_id) and (select public.sg_role()) = 'teacher' and public.sg_is_school_writable(school_id) and posted_by = (select auth.uid()))
  with check (public.sg_can_access_campus(school_id, campus_id) and (select public.sg_role()) = 'teacher' and public.sg_is_school_writable(school_id) and posted_by = (select auth.uid()));

drop policy if exists "online_write_teacher" on public.online_classes;
drop policy if exists "online_write_admin" on public.online_classes;
drop policy if exists "online_write_own" on public.online_classes;
create policy "online_write_admin" on public.online_classes
  for all
  using (public.sg_can_access_campus(school_id, campus_id) and (select public.sg_role()) = 'admin' and public.sg_is_school_writable(school_id))
  with check (public.sg_can_access_campus(school_id, campus_id) and (select public.sg_role()) = 'admin' and public.sg_is_school_writable(school_id));
create policy "online_write_own" on public.online_classes
  for all
  using (public.sg_can_access_campus(school_id, campus_id) and (select public.sg_role()) = 'teacher' and public.sg_is_school_writable(school_id) and teacher_id = (select auth.uid()))
  with check (public.sg_can_access_campus(school_id, campus_id) and (select public.sg_role()) = 'teacher' and public.sg_is_school_writable(school_id) and teacher_id = (select auth.uid()));

drop policy if exists "tests_write_scoped" on public.tests;
drop policy if exists "tests_write_admin" on public.tests;
drop policy if exists "tests_write_own" on public.tests;
create policy "tests_write_admin" on public.tests
  for all
  using (public.sg_can_access_campus(school_id, campus_id) and (select public.sg_role()) = 'admin' and public.sg_is_school_writable(school_id))
  with check (public.sg_can_access_campus(school_id, campus_id) and (select public.sg_role()) = 'admin' and public.sg_is_school_writable(school_id));
create policy "tests_write_own" on public.tests
  for all
  using (public.sg_can_access_campus(school_id, campus_id) and (select public.sg_role()) = 'teacher' and public.sg_is_school_writable(school_id) and created_by = (select auth.uid()))
  with check (public.sg_can_access_campus(school_id, campus_id) and (select public.sg_role()) = 'teacher' and public.sg_is_school_writable(school_id) and created_by = (select auth.uid()));

-- m9: a teacher reads only their own profile row (no colleagues' emails or phones).
drop policy if exists "profiles_select_scoped" on public.profiles;
create policy "profiles_select_scoped" on public.profiles
  for select using (
    id = (select auth.uid())
    or (select public.sg_is_superadmin())
    or (school_id = (select public.sg_school_id()) and (select public.sg_role()) = 'group')
    or (school_id = (select public.sg_school_id()) and campus_id = (select public.sg_campus_id()) and (select public.sg_role()) in ('admin', 'accountant'))
  );

-- m2: no recommendation changes once the School Admin has confirmed the campus plan.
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
  if exists (select 1 from public.promotion_batches where campus_id = st.campus_id and session_id = ses and status = 'approved') then
    raise exception 'The School Admin has already confirmed the promotion plan. Ask them to reopen it to change a recommendation.' using errcode = '22023';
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

notify pgrst, 'reload schema';
