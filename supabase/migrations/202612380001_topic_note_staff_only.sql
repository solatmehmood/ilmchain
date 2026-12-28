-- The note a teacher writes when marking a topic covered is for staff. Row policies cannot hide one
-- column, so signed-in users lose the right to read it; the API reads it with the service role for staff.
revoke select on public.topic_progress from anon, authenticated;
grant select (topic_id, covered_on, covered_by, created_at) on public.topic_progress to authenticated;
