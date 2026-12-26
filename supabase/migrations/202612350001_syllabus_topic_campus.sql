-- A syllabus topic must sit on the same campus and school as its class subject (direct table writes included).
create or replace function public.sg_guard_syllabus_topic() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (
    select 1 from class_subjects cs
    where cs.id = new.class_subject_id and cs.school_id = new.school_id and cs.campus_id = new.campus_id
  ) then
    raise exception 'Subject not found on this campus.' using errcode = '42501';
  end if;
  return new;
end $$;

revoke execute on function public.sg_guard_syllabus_topic() from public, anon, authenticated;

drop trigger if exists trg_syllabus_topic_campus on public.syllabus_topics;
create trigger trg_syllabus_topic_campus before insert or update on public.syllabus_topics
  for each row execute function public.sg_guard_syllabus_topic();
