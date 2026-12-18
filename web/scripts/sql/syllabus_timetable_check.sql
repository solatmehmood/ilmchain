-- Checks for 202612240001_syllabus_timetable.sql. Run on the LOCAL db only; everything rolls back.
--   docker exec -i supabase_db_ilmchain psql -U postgres -v ON_ERROR_STOP=1 < web/scripts/sql/syllabus_timetable_check.sql
begin;
do $$
declare
  sch uuid := gen_random_uuid(); cam uuid := gen_random_uuid(); ses uuid := gen_random_uuid();
  adm uuid := gen_random_uuid(); t1 uuid := gen_random_uuid(); t2 uuid := gen_random_uuid();
  par uuid := gen_random_uuid(); par2 uuid := gen_random_uuid();
  c1 uuid := gen_random_uuid(); c2 uuid := gen_random_uuid();
  st1 uuid := gen_random_uuid(); st2 uuid := gen_random_uuid();
  cs1 uuid := gen_random_uuid(); cs2 uuid := gen_random_uuid(); cs3 uuid := gen_random_uuid(); cs4 uuid := gen_random_uuid();
  p1 uuid := gen_random_uuid(); pbrk uuid := gen_random_uuid();
  tp1 uuid := gen_random_uuid(); n int; msg text;
begin
  insert into public.schools(id, slug, name, principal_email, monthly_fee_pkr, status)
    values (sch, 'chk-'||sch, 'Check School', 'p@chk.test', 1, 'Active');
  insert into public.campuses(id, school_id, slug, name) values (cam, sch, 'c', 'Campus');
  insert into public.academic_sessions(id, school_id, name, start_date, end_date) values (ses, sch, '2026-27', '2026-08-01', '2027-06-30');
  insert into public.profiles(id, school_id, campus_id, role, full_name, email) values
    (adm, sch, cam, 'admin', 'Adm', 'adm@chk.test'),
    (t1, sch, cam, 'teacher', 'T One', 't1@chk.test'),
    (t2, sch, cam, 'teacher', 'T Two', 't2@chk.test'),
    (par, sch, null, 'parent', 'Par', 'par@chk.test'),
    (par2, sch, null, 'parent', 'Par2', 'par2@chk.test');
  insert into public.classes_sections(id, school_id, campus_id, session_id, grade, section) values
    (c1, sch, cam, ses, 'Class 1', 'A'), (c2, sch, cam, ses, 'Class 2', 'A');
  insert into public.students(id, admission_no, school_id, campus_id, session_id, class_id, class_name, full_name, guardian_name) values
    (st1, 'A1', sch, cam, ses, c1, 'Class 1-A', 'S1', 'G'), (st2, 'A2', sch, cam, ses, c2, 'Class 2-A', 'S2', 'G');
  insert into public.parent_students(parent_id, student_id, school_id) values (par, st1, sch), (par2, st2, sch);
  insert into public.class_subjects(id, school_id, campus_id, session_id, class_id, subject, teacher_id) values
    (cs1, sch, cam, ses, c1, 'Maths', t1), (cs2, sch, cam, ses, c2, 'Maths', t1), (cs3, sch, cam, ses, c2, 'Urdu', t2), (cs4, sch, cam, ses, c1, 'Urdu', t2);
  insert into public.timetable_periods(id, school_id, campus_id, session_id, position, label, start_time, end_time, is_break) values
    (p1, sch, cam, ses, 1, 'P1', '08:00', '08:40', false), (pbrk, sch, cam, ses, 2, 'Break', '08:40', '09:00', true);

  -- (a) valid slot, then teacher clash in another class same period
  insert into public.timetable_slots(school_id, campus_id, session_id, class_id, day, period_id, class_subject_id) values (sch, cam, ses, c1, 1, p1, cs1);
  begin
    insert into public.timetable_slots(school_id, campus_id, session_id, class_id, day, period_id, class_subject_id) values (sch, cam, ses, c2, 1, p1, cs2);
    raise exception 'FAIL a: clash not blocked';
  exception when others then
    get stacked diagnostics msg = message_text;
    if msg not like 'teacher_clash%' then raise exception 'FAIL a: got %', msg; end if;
  end;
  -- (b) break period
  begin
    insert into public.timetable_slots(school_id, campus_id, session_id, class_id, day, period_id, class_subject_id) values (sch, cam, ses, c2, 2, pbrk, cs3);
    raise exception 'FAIL b: break not blocked';
  exception when others then
    get stacked diagnostics msg = message_text;
    if msg not like 'break_period%' then raise exception 'FAIL b: got %', msg; end if;
  end;
  -- (c) class mismatch
  begin
    insert into public.timetable_slots(school_id, campus_id, session_id, class_id, day, period_id, class_subject_id) values (sch, cam, ses, c1, 3, p1, cs3);
    raise exception 'FAIL c: mismatch not blocked';
  exception when others then
    get stacked diagnostics msg = message_text;
    if msg not like 'class_mismatch%' then raise exception 'FAIL c: got %', msg; end if;
  end;
  -- (d) duplicate class/day/period
  begin
    insert into public.timetable_slots(school_id, campus_id, session_id, class_id, day, period_id, class_subject_id) values (sch, cam, ses, c1, 1, p1, cs4);
    raise exception 'FAIL d: duplicate not blocked';
  exception when unique_violation then null; end;
  -- (g) reassigning teacher into a clash is blocked
  insert into public.timetable_slots(school_id, campus_id, session_id, class_id, day, period_id, class_subject_id) values (sch, cam, ses, c2, 1, p1, cs3);
  begin
    update public.class_subjects set teacher_id = t1 where id = cs3;
    raise exception 'FAIL g: reassign clash not blocked';
  exception when others then
    get stacked diagnostics msg = message_text;
    if msg not like 'teacher_clash%' then raise exception 'FAIL g: got %', msg; end if;
  end;
  insert into public.syllabus_topics(id, school_id, campus_id, session_id, class_subject_id, title) values (tp1, sch, cam, ses, cs3, 'Topic');

  -- (e) teacher t1 cannot tick t2's topic; t2 can
  perform set_config('request.jwt.claims', json_build_object('sub', t1, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin
    insert into public.topic_progress(topic_id, covered_by) values (tp1, t1);
    raise exception 'FAIL e: foreign teacher ticked topic';
  exception when insufficient_privilege then null; end;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', t2, 'role', 'authenticated')::text, true);
  set local role authenticated;
  insert into public.topic_progress(topic_id, covered_by) values (tp1, t2);
  reset role;

  -- (f) parent sees only own child's class slots
  perform set_config('request.jwt.claims', json_build_object('sub', par, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.timetable_slots;
  if n <> 1 then raise exception 'FAIL f: parent1 sees % slots, expected 1', n; end if;
  select count(*) into n from public.timetable_slots where class_id = c2;
  if n <> 0 then raise exception 'FAIL f: parent1 sees other class'; end if;
  select count(*) into n from public.syllabus_topics;
  if n <> 0 then raise exception 'FAIL f: parent1 sees other class topics'; end if;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', par2, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.topic_progress;
  if n <> 1 then raise exception 'FAIL f: parent2 should see 1 progress row, got %', n; end if;
  reset role;

  -- (i) deleting a class cascades subjects, slots, topics and progress (the existing Delete class feature must keep working)
  perform set_config('request.jwt.claims', '', true);
  delete from public.classes_sections where id = c2;
  select count(*) into n from public.class_subjects where class_id = c2;
  if n <> 0 then raise exception 'FAIL i: class_subjects left after class delete'; end if;
  select count(*) into n from public.syllabus_topics where id = tp1;
  if n <> 0 then raise exception 'FAIL i: topics left after class delete'; end if;
  select count(*) into n from public.topic_progress where topic_id = tp1;
  if n <> 0 then raise exception 'FAIL i: progress left after class delete'; end if;
  select count(*) into n from public.timetable_slots where class_id = c2;
  if n <> 0 then raise exception 'FAIL i: slots left after class delete'; end if;
  -- (j) deleting a period removes its slots
  delete from public.timetable_periods where id = p1;
  select count(*) into n from public.timetable_slots where period_id = p1;
  if n <> 0 then raise exception 'FAIL j: slots left after period delete'; end if;

  raise notice 'syllabus_timetable_check OK';
end $$;
rollback;
