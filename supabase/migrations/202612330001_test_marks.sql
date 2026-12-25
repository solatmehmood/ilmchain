-- Student-wise test marks (owner, 2026-12-25). The test's average and pass rate are worked out from these. Idempotent.

create table if not exists public.test_marks (
  test_id uuid not null references public.tests (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  school_id uuid not null references public.schools (id) on delete cascade,
  campus_id uuid not null references public.campuses (id) on delete cascade,
  obtained numeric not null check (obtained >= 0),
  updated_at timestamptz not null default now(),
  primary key (test_id, student_id)
);
create index if not exists test_marks_student_idx on public.test_marks (student_id);

alter table public.test_marks enable row level security;
revoke all on public.test_marks from anon;
grant select, insert, update, delete on public.test_marks to authenticated;
grant all on public.test_marks to service_role;

drop policy if exists "test_marks_read_staff" on public.test_marks;
create policy "test_marks_read_staff" on public.test_marks
  for select
  using (public.sg_can_access_campus(school_id, campus_id) and (select public.sg_role()) in ('group', 'admin', 'teacher'));

-- Only the teacher who scheduled the test writes its marks.
drop policy if exists "test_marks_write_own_test" on public.test_marks;
create policy "test_marks_write_own_test" on public.test_marks
  for all
  using (public.sg_can_access_campus(school_id, campus_id) and (select public.sg_role()) = 'teacher' and public.sg_is_school_writable(school_id)
         and exists (select 1 from public.tests t where t.id = test_id and t.campus_id = test_marks.campus_id and t.created_by = (select auth.uid())))
  with check (public.sg_can_access_campus(school_id, campus_id) and (select public.sg_role()) = 'teacher' and public.sg_is_school_writable(school_id)
         and exists (select 1 from public.tests t where t.id = test_id and t.campus_id = test_marks.campus_id and t.created_by = (select auth.uid())));
