-- A class timetable save was many separate requests; an interrupted one left the class half saved.
-- This runs the whole save in one transaction. Additive: apply BEFORE the app code.
-- p_new_periods = [{"id","position","label","start","end","is_break"}]; p_times = [{"day": null|1-6, "rows": [...]}] or null (lessons only);
-- p_rows of a scope = [{"period_id","start","end","skip"}]; p_delete_slots = slot ids; p_slots = [{"day","period_id","class_subject_id"}].
-- Runs as the caller: RLS applies.
-- Same guard as 202612240004; the row check is skipped while the save below runs, which checks once itself.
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
  if current_setting('sg.times_batch', true) = 'on' then return null; end if;
  perform public.sg_assert_schedule_ok(r.campus_id, r.session_id, r.class_id, r.day);
  return null;
end;
$$;

create or replace function public.sg_save_class_timetable(
  p_class uuid,
  p_session uuid,
  p_new_periods jsonb default '[]',
  p_times jsonb default null,
  p_delete_slots uuid[] default '{}',
  p_slots jsonb default '[]'
) returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_school uuid; v_campus uuid; v_scope jsonb; v_day smallint;
begin
  select school_id, campus_id into v_school, v_campus
  from public.classes_sections where id = p_class and session_id = p_session;
  if v_campus is null then raise exception 'class_mismatch: class not found in this session' using errcode = 'P0001'; end if;

  perform pg_advisory_xact_lock(hashtextextended('timetable:' || v_campus::text, 0));
  -- One clash check at the end instead of one per row (a first save took 7 s of the 8 s statement limit).
  perform set_config('sg.times_batch', 'on', true);

  delete from public.timetable_slots s
  where s.class_id = p_class
    and (s.id = any(p_delete_slots)
      or exists (select 1 from jsonb_array_elements(p_slots) r
                 where (r->>'day')::int = s.day and (r->>'period_id')::uuid = s.period_id));

  insert into public.timetable_periods (id, school_id, campus_id, session_id, position, label, start_time, end_time, is_break)
  select (r->>'id')::uuid, v_school, v_campus, p_session, (r->>'position')::int, r->>'label',
         (r->>'start')::time, (r->>'end')::time, (r->>'is_break')::boolean
  from jsonb_array_elements(p_new_periods) r;

  -- A period made by this save is off for every other class until that class gets its own time.
  insert into public.timetable_period_times (school_id, campus_id, session_id, period_id, class_id, day, start_time, end_time, skip)
  select v_school, v_campus, p_session, (r->>'id')::uuid, null, null, (r->>'start')::time, (r->>'end')::time, true
  from jsonb_array_elements(p_new_periods) r;

  for v_scope in select * from jsonb_array_elements(coalesce(p_times, '[]')) loop
    v_day := (v_scope->>'day')::smallint;
    delete from public.timetable_period_times
    where campus_id = v_campus and session_id = p_session and class_id = p_class and day is not distinct from v_day;
    insert into public.timetable_period_times (school_id, campus_id, session_id, period_id, class_id, day, start_time, end_time, skip)
    select v_school, v_campus, p_session, (r->>'period_id')::uuid, p_class, v_day,
           coalesce((r->>'start')::time, '00:00'), coalesce((r->>'end')::time, '00:01'), coalesce((r->>'skip')::boolean, false)
    from jsonb_array_elements(v_scope->'rows') r;
  end loop;

  -- Lessons last: the slot guard reads the times written above.
  insert into public.timetable_slots (school_id, campus_id, session_id, class_id, day, period_id, class_subject_id)
  select v_school, v_campus, p_session, p_class, (r->>'day')::smallint, (r->>'period_id')::uuid, (r->>'class_subject_id')::uuid
  from jsonb_array_elements(p_slots) r;

  -- New periods are off for other classes, so only this class can have gained a clash.
  perform public.sg_assert_schedule_ok(v_campus, p_session, p_class, null);
  perform set_config('sg.times_batch', '', true);
end;
$$;
revoke all on function public.sg_save_class_timetable(uuid, uuid, jsonb, jsonb, uuid[], jsonb) from public, anon;
grant execute on function public.sg_save_class_timetable(uuid, uuid, jsonb, jsonb, uuid[], jsonb) to authenticated, service_role;
