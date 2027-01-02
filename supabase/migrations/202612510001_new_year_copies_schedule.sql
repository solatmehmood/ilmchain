-- Apply BEFORE or after the code.
-- Start New Year keeps each class's subjects, teachers and timetable. A teacher who has left is left blank.
create or replace function public.sg_copy_schedule(p_school uuid, p_old uuid, p_new uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  create temporary table sg_class_map on commit drop as
    select o.id as old_id, n.id as new_id
    from public.classes_sections o
    join public.classes_sections n on n.campus_id = o.campus_id and n.grade = o.grade and n.section = o.section and n.session_id = p_new
    where o.school_id = p_school and o.session_id = p_old;

  insert into public.class_subjects (school_id, campus_id, session_id, class_id, subject, teacher_id)
  select s.school_id, s.campus_id, p_new, m.new_id, s.subject, t.id
  from public.class_subjects s
  join sg_class_map m on m.old_id = s.class_id
  left join public.profiles t on t.id = s.teacher_id and t.is_active
  on conflict do nothing;

  insert into public.timetable_periods (school_id, campus_id, session_id, position, label, start_time, end_time, is_break)
  select school_id, campus_id, p_new, position, label, start_time, end_time, is_break
  from public.timetable_periods where school_id = p_school and session_id = p_old
  on conflict do nothing;

  insert into public.timetable_period_times (school_id, campus_id, session_id, period_id, class_id, day, start_time, end_time, skip)
  select t.school_id, t.campus_id, p_new, np.id, m.new_id, t.day, t.start_time, t.end_time, t.skip
  from public.timetable_period_times t
  join public.timetable_periods op on op.id = t.period_id
  join public.timetable_periods np on np.campus_id = op.campus_id and np.session_id = p_new and np.position = op.position
  left join sg_class_map m on m.old_id = t.class_id
  where t.school_id = p_school and t.session_id = p_old and (t.class_id is null or m.new_id is not null)
  on conflict do nothing;

  insert into public.timetable_slots (school_id, campus_id, session_id, class_id, day, period_id, class_subject_id)
  select sl.school_id, sl.campus_id, p_new, m.new_id, sl.day, np.id, ns.id
  from public.timetable_slots sl
  join sg_class_map m on m.old_id = sl.class_id
  join public.timetable_periods op on op.id = sl.period_id
  join public.timetable_periods np on np.campus_id = op.campus_id and np.session_id = p_new and np.position = op.position
  join public.class_subjects os on os.id = sl.class_subject_id
  join public.class_subjects ns on ns.class_id = m.new_id and ns.subject = os.subject
  where sl.school_id = p_school and sl.session_id = p_old
  on conflict do nothing;

  drop table sg_class_map;
end $$;

revoke all on function public.sg_copy_schedule(uuid, uuid, uuid) from public, anon, authenticated;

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

  perform public.sg_copy_schedule(v_school, old_ses.id, new_ses);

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

notify pgrst, 'reload schema';
