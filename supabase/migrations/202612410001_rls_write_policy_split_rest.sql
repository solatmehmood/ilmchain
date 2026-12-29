-- Same split as 202612400001 for the other tables whose FOR ALL write policy ran sg_is_school_writable on every read.
-- Each of these tables has a SELECT policy covering the same roles and scope. Apply after all earlier migrations.
do $$ declare p record; begin
  for p in select * from pg_policies where schemaname = 'public' and cmd = 'ALL'
    and tablename in ('academic_sessions', 'campus_salary_rules', 'campuses', 'class_subjects', 'classes_sections', 'diary_entries', 'discount_rules', 'fee_structures', 'monthly_activities', 'notices', 'online_classes', 'payroll_slips', 'staff_attendance', 'staff_salaries', 'students', 'syllabus_topics', 'test_marks', 'tests', 'timetable_period_times', 'timetable_periods', 'timetable_slots', 'topic_progress') loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
    execute format('create policy %I on public.%I for insert with check (%s)', p.policyname || '_ins', p.tablename, coalesce(p.with_check, p.qual));
    execute format('create policy %I on public.%I for update using (%s) with check (%s)', p.policyname || '_upd', p.tablename, p.qual, coalesce(p.with_check, p.qual));
    execute format('create policy %I on public.%I for delete using (%s)', p.policyname || '_del', p.tablename, p.qual);
  end loop;
end $$;
