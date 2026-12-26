-- Who wrote an issue reply, and when. Older replies have no author and show as "School reply".
alter table public.issues
  add column if not exists responded_by_name text,
  add column if not exists responded_by_role text,
  add column if not exists responded_at timestamptz;
notify pgrst, 'reload schema';
