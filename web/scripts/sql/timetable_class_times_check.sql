-- Checks for 202612240004_timetable_class_times.sql. LOCAL db only; everything rolls back.
--   docker exec -i supabase_db_ilmchain psql -U postgres -v ON_ERROR_STOP=1 < web/scripts/sql/timetable_class_times_check.sql
begin;
do $$
declare
  sch uuid := gen_random_uuid(); cam uuid := gen_random_uuid(); ses uuid := gen_random_uuid();
  adm uuid := gen_random_uuid(); t1 uuid := gen_random_uuid(); par uuid := gen_random_uuid();
  c1 uuid := gen_random_uuid(); c2 uuid := gen_random_uuid(); st1 uuid := gen_random_uuid();
  cs1 uuid := gen_random_uuid(); cs2 uuid := gen_random_uuid();
  p1 uuid := gen_random_uuid(); p2 uuid := gen_random_uuid(); p3 uuid := gen_random_uuid();
  n int; msg text; e record;
begin
  insert into public.schools(id, slug, name, principal_email, monthly_fee_pkr, status) values (sch, 'tt-'||sch, 'TT School', 'p@tt.test', 1, 'Active');
  insert into public.campuses(id, school_id, slug, name) values (cam, sch, 'c', 'Campus');
  insert into public.academic_sessions(id, school_id, name, start_date, end_date) values (ses, sch, '2026-27', '2026-08-01', '2027-06-30');
  insert into public.profiles(id, school_id, campus_id, role, full_name, email) values
    (adm, sch, cam, 'admin', 'Adm', 'adm@tt.test'), (t1, sch, cam, 'teacher', 'T One', 't1@tt.test'), (par, sch, null, 'parent', 'Par', 'par@tt.test');
  insert into public.classes_sections(id, school_id, campus_id, session_id, grade, section) values (c1, sch, cam, ses, 'Prep', 'A'), (c2, sch, cam, ses, 'Class 5', 'A');
  insert into public.students(id, admission_no, school_id, campus_id, session_id, class_id, class_name, full_name, guardian_name) values (st1, 'A1', sch, cam, ses, c1, 'Prep-A', 'S1', 'G');
  insert into public.parent_students(parent_id, student_id, school_id) values (par, st1, sch);
  insert into public.class_subjects(id, school_id, campus_id, session_id, class_id, subject, teacher_id) values (cs1, sch, cam, ses, c1, 'English', t1), (cs2, sch, cam, ses, c2, 'English', t1);
  insert into public.timetable_periods(id, school_id, campus_id, session_id, position, label, start_time, end_time) values
    (p1, sch, cam, ses, 1, 'P1', '08:00', '08:40'), (p2, sch, cam, ses, 2, 'P2', '08:40', '09:20'), (p3, sch, cam, ses, 3, 'P3', '09:20', '10:00');

  -- (a) same default times: the same teacher in two classes clashes
  insert into public.timetable_slots(school_id, campus_id, session_id, class_id, day, period_id, class_subject_id) values (sch, cam, ses, c1, 1, p1, cs1);
  begin
    insert into public.timetable_slots(school_id, campus_id, session_id, class_id, day, period_id, class_subject_id) values (sch, cam, ses, c2, 1, p1, cs2);
    raise exception 'FAIL a: clash not blocked';
  exception when others then
    get stacked diagnostics msg = message_text;
    if msg not like 'teacher_clash%' then raise exception 'FAIL a: got %', msg; end if;
  end;

  -- (b) a single override that makes two periods of one class overlap is rejected
  begin
    insert into public.timetable_period_times(school_id, campus_id, session_id, period_id, class_id, start_time, end_time) values (sch, cam, ses, p1, c2, '08:40', '09:20');
    raise exception 'FAIL b: overlap not blocked';
  exception when others then
    get stacked diagnostics msg = message_text;
    if msg not like 'period_overlap%' then raise exception 'FAIL b: got %', msg; end if;
  end;

  -- (c) shifting a whole class day in ONE statement is fine, and then the teacher no longer clashes
  insert into public.timetable_period_times(school_id, campus_id, session_id, period_id, class_id, start_time, end_time) values
    (sch, cam, ses, p1, c2, '08:40', '09:20'), (sch, cam, ses, p2, c2, '09:20', '10:00'), (sch, cam, ses, p3, c2, '10:00', '10:40');
  insert into public.timetable_slots(school_id, campus_id, session_id, class_id, day, period_id, class_subject_id) values (sch, cam, ses, c2, 1, p1, cs2);

  -- (d) removing one override would put the teacher in two classes at once: rejected
  begin
    delete from public.timetable_period_times where period_id = p1 and class_id = c2;
    raise exception 'FAIL d: clash on delete not blocked';
  exception when others then
    get stacked diagnostics msg = message_text;
    if msg not like 'teacher_clash%' then raise exception 'FAIL d: got %', msg; end if;
  end;

  -- (e) "no period": blocked while a lesson is there; allowed on a free day, and then the slot guard refuses a lesson there
  begin
    insert into public.timetable_period_times(school_id, campus_id, session_id, period_id, class_id, day, start_time, end_time, skip) values (sch, cam, ses, p1, c1, 1, '08:00', '08:40', true);
    raise exception 'FAIL e1: period_off with a lesson not blocked';
  exception when others then
    get stacked diagnostics msg = message_text;
    if msg not like 'period_off%' then raise exception 'FAIL e1: got %', msg; end if;
  end;
  insert into public.timetable_period_times(school_id, campus_id, session_id, period_id, class_id, day, start_time, end_time, skip) values (sch, cam, ses, p1, c1, 2, '08:00', '08:40', true);
  begin
    insert into public.timetable_slots(school_id, campus_id, session_id, class_id, day, period_id, class_subject_id) values (sch, cam, ses, c1, 2, p1, cs1);
    raise exception 'FAIL e2: lesson in a switched-off period accepted';
  exception when others then
    get stacked diagnostics msg = message_text;
    if msg not like 'period_off%' then raise exception 'FAIL e2: got %', msg; end if;
  end;

  -- (f) Friday for every class, then a class+day override beats it
  insert into public.timetable_period_times(school_id, campus_id, session_id, period_id, day, start_time, end_time) values (sch, cam, ses, p1, 5, '08:00', '08:30');
  select * into e from public.sg_effective_time(p1, c1, 5);
  if e.end_time <> '08:30' then raise exception 'FAIL f1: Friday default override not applied (%)', e.end_time; end if;
  insert into public.timetable_period_times(school_id, campus_id, session_id, period_id, class_id, day, start_time, end_time) values (sch, cam, ses, p1, c1, 5, '08:00', '08:20');
  select * into e from public.sg_effective_time(p1, c1, 5);
  if e.end_time <> '08:20' then raise exception 'FAIL f2: class+day override must win (%)', e.end_time; end if;
  select * into e from public.sg_effective_time(p1, c2, 5);
  if e.end_time <> '09:20' then raise exception 'FAIL f3: class override (c2) must beat the day override (%)', e.end_time; end if;

  -- (g) editing the campus default so periods overlap is rejected
  begin
    update public.timetable_periods set end_time = '09:00' where id = p1;
    raise exception 'FAIL g: default overlap not blocked';
  exception when others then
    get stacked diagnostics msg = message_text;
    if msg not like 'period_overlap%' then raise exception 'FAIL g: got %', msg; end if;
  end;

  -- (h) override for a period of another campus is refused
  begin
    insert into public.timetable_period_times(school_id, campus_id, session_id, period_id, start_time, end_time) values (sch, gen_random_uuid(), ses, p1, '08:00', '08:30');
    raise exception 'FAIL h: foreign campus accepted';
  exception when foreign_key_violation then null;
           when others then
    get stacked diagnostics msg = message_text;
    if msg not like 'class_mismatch%' and msg not like 'The period does not belong%' then raise exception 'FAIL h: got %', msg; end if;
  end;

  -- (i) RLS: teacher cannot write, admin can, parent can read
  perform set_config('request.jwt.claims', json_build_object('sub', t1, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin
    insert into public.timetable_period_times(school_id, campus_id, session_id, period_id, start_time, end_time) values (sch, cam, ses, p3, '09:20', '10:00');
    reset role; raise exception 'FAIL i1: teacher could write';
  exception when insufficient_privilege then reset role; end;
  perform set_config('request.jwt.claims', json_build_object('sub', par, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.timetable_period_times;
  reset role;
  if n = 0 then raise exception 'FAIL i2: parent cannot read the overrides of their campus'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  set local role authenticated;
  insert into public.timetable_period_times(school_id, campus_id, session_id, period_id, day, start_time, end_time) values (sch, cam, ses, p3, 3, '09:20', '09:50');
  reset role;

  -- (k) atomic save RPC: replaces one scope, checks at the end, rolls back as a whole on a bad set
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.sg_save_period_times(c1, 4, json_build_array(
    json_build_object('period_id', p1, 'start', '08:00', 'end', '08:30', 'skip', false),
    json_build_object('period_id', p2, 'start', '08:30', 'end', '09:00', 'skip', false))::jsonb, '{}');
  set constraints trg_period_times_guard immediate;
  set constraints trg_period_times_guard deferred;
  select count(*) into n from public.timetable_period_times where class_id = c1 and day = 4;
  if n <> 2 then raise exception 'FAIL k1: expected 2 rows, got %', n; end if;
  perform public.sg_save_period_times(c1, 4, json_build_array(json_build_object('period_id', p1, 'start', '08:00', 'end', '08:20', 'skip', false))::jsonb, '{}');
  select count(*) into n from public.timetable_period_times where class_id = c1 and day = 4;
  if n <> 1 then raise exception 'FAIL k2: replace must drop periods not listed, got % rows', n; end if;
  set constraints trg_period_times_guard immediate;
  set constraints trg_period_times_guard deferred;
  begin
    perform public.sg_save_period_times(c1, 4, json_build_array(
      json_build_object('period_id', p1, 'start', '08:00', 'end', '08:50', 'skip', false),
      json_build_object('period_id', p2, 'start', '08:30', 'end', '09:00', 'skip', false))::jsonb, '{}');
    set constraints trg_period_times_guard immediate;
    reset role; raise exception 'FAIL k3: overlapping set accepted';
  exception when others then
    reset role;
    get stacked diagnostics msg = message_text;
    if msg not like 'period_overlap%' then raise exception 'FAIL k3: got %', msg; end if;
  end;
  -- copy to another class
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.sg_save_period_times(c1, 3, json_build_array(json_build_object('period_id', p1, 'start', '08:00', 'end', '08:30', 'skip', false))::jsonb, array[c2]);
  set constraints trg_period_times_guard immediate;
  reset role;
  select count(*) into n from public.timetable_period_times where class_id in (c1, c2) and day = 3 and period_id = p1;
  if n <> 2 then raise exception 'FAIL k4: copy to second class missing (% rows)', n; end if;

  -- (j) deleting a class removes its overrides
  perform set_config('request.jwt.claims', '', true);
  delete from public.classes_sections where id = c2;
  select count(*) into n from public.timetable_period_times where class_id = c2;
  if n <> 0 then raise exception 'FAIL j: overrides left after class delete'; end if;

  raise notice 'timetable_class_times_check OK';
end $$;
rollback;
