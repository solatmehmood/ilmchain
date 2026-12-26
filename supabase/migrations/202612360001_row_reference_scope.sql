-- A row may only point at a record of its own school and campus. Row policies check the new row's
-- school_id/campus_id, not those of the student, class or test it refers to.
-- Arguments: column, referenced table, 'campus' (school and campus must match) or 'school'.
create or replace function public.sg_guard_ref_scope() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  n jsonb := to_jsonb(new);
  o jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) else null end;
  i int := 0;
  col text; val text; ref_school text; ref_campus text;
begin
  while i < tg_nargs loop
    col := tg_argv[i];
    val := n ->> col;
    if val is not null and (o is null or o ->> col is distinct from val
        or o ->> 'school_id' is distinct from n ->> 'school_id' or o ->> 'campus_id' is distinct from n ->> 'campus_id') then
      execute format('select school_id::text, campus_id::text from public.%I where id = $1::uuid', tg_argv[i + 1])
        into ref_school, ref_campus using val;
      if ref_school is distinct from n ->> 'school_id'
         or (tg_argv[i + 2] = 'campus' and ref_campus is not null and n ->> 'campus_id' is not null and ref_campus <> n ->> 'campus_id') then
        raise exception 'The % does not belong to this campus.', replace(col, '_id', '') using errcode = '42501';
      end if;
    end if;
    i := i + 3;
  end loop;
  return new;
end $$;

revoke execute on function public.sg_guard_ref_scope() from public, anon, authenticated;

do $$
declare r record;
begin
  for r in select * from (values
    ('attendance', $a$'student_id','students','campus'$a$),
    ('exam_marks', $a$'student_id','students','campus'$a$),
    ('test_marks', $a$'student_id','students','campus','test_id','tests','campus'$a$),
    ('fee_challans', $a$'student_id','students','campus'$a$),
    ('fee_payments', $a$'student_id','students','campus','challan_id','fee_challans','campus'$a$),
    ('promotion_recommendations', $a$'student_id','students','campus'$a$),
    ('parent_students', $a$'student_id','students','school'$a$),
    ('students', $a$'class_id','classes_sections','campus'$a$),
    ('class_subjects', $a$'class_id','classes_sections','campus'$a$),
    ('timetable_slots', $a$'class_id','classes_sections','campus','class_subject_id','class_subjects','campus','period_id','timetable_periods','campus'$a$),
    ('timetable_period_times', $a$'class_id','classes_sections','campus','period_id','timetable_periods','campus'$a$),
    ('staff_attendance', $a$'staff_id','profiles','campus'$a$),
    ('staff_salaries', $a$'staff_id','profiles','school'$a$),
    ('payroll_slips', $a$'staff_id','profiles','school'$a$)
  ) as t(tbl, args) loop
    execute format('drop trigger if exists trg_ref_scope on public.%I', r.tbl);
    execute format('create trigger trg_ref_scope before insert or update on public.%I for each row execute function public.sg_guard_ref_scope(%s)', r.tbl, r.args);
  end loop;
end $$;
