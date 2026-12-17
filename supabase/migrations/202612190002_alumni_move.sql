-- Move students to Alumni as soon as the School Admin chooses Pass Out / Left School, and move them back.
-- Additive and idempotent. Needs 202612190001.

create or replace function public.sg_alumni_move(p_students uuid[], p_action text)
returns integer language plpgsql security definer set search_path = public as $$
declare
  v_school uuid := public.sg_school_id();
  v_campus uuid := public.sg_campus_id();
  ses uuid;
  n integer;
begin
  if coalesce(public.sg_role()::text, '') <> 'admin' or v_school is null or v_campus is null then
    raise exception 'Only the School Admin can move students to Alumni.' using errcode = '42501';
  end if;
  if not public.sg_is_school_writable(v_school) then
    raise exception 'School account is in Read-Only Lockout. Writes are disabled.' using errcode = '42501';
  end if;
  if p_action is null or p_action not in ('pass_out', 'left') then
    raise exception 'Choose Pass Out or Left School.' using errcode = '22023';
  end if;
  if coalesce(cardinality(p_students), 0) = 0 then
    raise exception 'Choose at least one student.' using errcode = '22023';
  end if;
  perform 1 from public.schools where id = v_school for update;
  select id into ses from public.academic_sessions where school_id = v_school and is_default;
  if ses is null then
    raise exception 'No current academic session is configured for this school.' using errcode = '22023';
  end if;
  if exists (select 1 from public.promotion_batches where campus_id = v_campus and session_id = ses and status = 'approved') then
    raise exception 'The promotion is confirmed. Click Edit Plan first.' using errcode = '22023';
  end if;
  if (select count(*) from public.students where id = any(p_students) and school_id = v_school and campus_id = v_campus and is_active)
     <> (select count(distinct x) from unnest(p_students) x) then
    raise exception 'A selected student is not an active student of your campus. Refresh and try again.' using errcode = 'P0002';
  end if;

  insert into public.student_enrollments (student_id, session_id, school_id, campus_id, class_name, outcome)
  select id, ses, school_id, campus_id, class_name, p_action from public.students where id = any(p_students)
  on conflict (student_id, session_id) do update set outcome = excluded.outcome, class_name = excluded.class_name;

  delete from public.promotion_items i using public.promotion_batches b
   where b.id = i.batch_id and b.campus_id = v_campus and b.session_id = ses and i.student_id = any(p_students);

  update public.students
     set is_active = false, session_id = ses,
         status = case p_action when 'pass_out' then 'passed_out' else 'left' end,
         left_on = (now() at time zone 'Asia/Karachi')::date
   where id = any(p_students);
  get diagnostics n = row_count;
  return n;
end;
$$;

create or replace function public.sg_alumni_restore(p_student uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_school uuid := public.sg_school_id();
  st public.students%rowtype;
  ses uuid;
begin
  if coalesce(public.sg_role()::text, '') <> 'admin' or v_school is null then
    raise exception 'Only the School Admin can move students back.' using errcode = '42501';
  end if;
  if not public.sg_is_school_writable(v_school) then
    raise exception 'School account is in Read-Only Lockout. Writes are disabled.' using errcode = '42501';
  end if;
  perform 1 from public.schools where id = v_school for update;
  select * into st from public.students
   where id = p_student and school_id = v_school and campus_id = public.sg_campus_id() and status in ('passed_out', 'left');
  if not found then
    raise exception 'This student is not in your campus Alumni.' using errcode = 'P0002';
  end if;
  select id into ses from public.academic_sessions where school_id = v_school and is_default;
  if st.session_id is distinct from ses then
    raise exception 'This student left in an earlier session and cannot be moved back.' using errcode = '22023';
  end if;

  update public.students set is_active = true, status = 'active', left_on = null where id = st.id;
  delete from public.student_enrollments where student_id = st.id and session_id = ses;
  -- The student has no decision in the plan any more, so a confirmed plan is no longer complete.
  update public.promotion_batches
     set status = 'draft', approved_by = null, approved_at = null, submitted_at = null
   where campus_id = st.campus_id and session_id = ses and status = 'approved';
end;
$$;

revoke all on function public.sg_alumni_move(uuid[], text) from public, anon;
revoke all on function public.sg_alumni_restore(uuid) from public, anon;
grant execute on function public.sg_alumni_move(uuid[], text) to authenticated;
grant execute on function public.sg_alumni_restore(uuid) to authenticated;
