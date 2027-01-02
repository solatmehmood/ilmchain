-- Local only, rolled back: copy one school's schedule into a new session and compare the counts.
begin;
create temp table pick as select s.school_id, s.session_id as old_id from public.timetable_slots s join public.academic_sessions a on a.id = s.session_id and a.is_default group by 1, 2 order by count(*) desc limit 1;
create temp table nw as with x as (insert into public.academic_sessions (school_id, name, term, start_date, end_date, is_default) select school_id, 'QA-COPY', 'Term 1', '2030-04-01', '2031-03-31', false from pick returning id) select id from x;
insert into public.classes_sections (school_id, campus_id, session_id, grade, section, room, capacity, teacher_id) select c.school_id, c.campus_id, (select id from nw), grade, section, room, capacity, teacher_id from public.classes_sections c join pick p on c.school_id = p.school_id and c.session_id = p.old_id;
insert into public.timetable_period_times (school_id, campus_id, session_id, period_id, class_id, day, start_time, end_time, skip) select sl.school_id, sl.campus_id, sl.session_id, sl.period_id, sl.class_id, sl.day, tp.start_time, tp.end_time, false from public.timetable_slots sl join public.timetable_periods tp on tp.id = sl.period_id join pick p on p.old_id = sl.session_id limit 3 on conflict do nothing;
select public.sg_copy_schedule(school_id, old_id, (select id from nw)) from pick;
select t, count(*) filter (where session_id = (select old_id from pick)) old_rows, count(*) filter (where session_id = (select id from nw)) new_rows from (
  select 'subjects' t, session_id from public.class_subjects union all select 'periods', session_id from public.timetable_periods
  union all select 'period_times', session_id from public.timetable_period_times union all select 'slots', session_id from public.timetable_slots) z group by t order by t;
rollback;
