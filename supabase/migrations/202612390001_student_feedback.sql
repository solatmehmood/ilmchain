-- A teacher's note to one child's parents (owner, 2026-12-28). Idempotent.
-- No client policies: every read and write goes through the API, which checks who may see which child.

create table if not exists public.student_feedback (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  campus_id uuid not null references public.campuses (id) on delete cascade,
  session_id uuid not null references public.academic_sessions (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  class_name text not null,
  teacher_id uuid references public.profiles (id) on delete set null,
  teacher_name text not null,
  type text not null check (type in ('Needs Improvement', 'Appreciation')),
  area text not null check (area in ('Studies', 'Homework', 'Behaviour', 'Attendance', 'Other')),
  note text not null check (length(btrim(note)) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index if not exists student_feedback_student_idx on public.student_feedback (student_id, created_at desc);
create index if not exists student_feedback_teacher_idx on public.student_feedback (teacher_id, created_at desc);

alter table public.student_feedback enable row level security;
revoke all on public.student_feedback from anon, authenticated;
grant all on public.student_feedback to service_role;
notify pgrst, 'reload schema';
