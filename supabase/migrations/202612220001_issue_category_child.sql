-- Parent complaints keep the category and the child they are about (before this they were dropped after reload).
alter table public.issues add column if not exists category text;
alter table public.issues add column if not exists about_student_id uuid references public.students(id) on delete set null;
