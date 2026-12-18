begin;
insert into public.timetable_slots(school_id,campus_id,session_id,class_id,day,period_id,class_subject_id) values ('aaaaaaaa-0000-0000-0000-000000000001','aaaaaaaa-0000-0000-0000-000000000002','aaaaaaaa-0000-0000-0000-000000000003','aaaaaaaa-0000-0000-0000-0000000000c1',1,'aaaaaaaa-0000-0000-0000-0000000000e1','aaaaaaaa-0000-0000-0000-0000000000d1');
select pg_sleep(3);
commit;
