-- FOR ALL write policies also ran on every SELECT, calling per-row functions (sg_is_school_writable, sg_is_class_teacher_of).
-- Split into INSERT / UPDATE / DELETE with the same expressions; the *_select_scoped policies already cover these roles' reads.
do $$ declare p record; begin
  for p in select * from pg_policies where schemaname = 'public' and cmd = 'ALL'
    and tablename in ('attendance', 'exam_marks', 'fee_challans') loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
    execute format('create policy %I on public.%I for insert with check (%s)', p.policyname || '_ins', p.tablename, coalesce(p.with_check, p.qual));
    execute format('create policy %I on public.%I for update using (%s) with check (%s)', p.policyname || '_upd', p.tablename, p.qual, coalesce(p.with_check, p.qual));
    execute format('create policy %I on public.%I for delete using (%s)', p.policyname || '_del', p.tablename, p.qual);
  end loop;
end $$;
