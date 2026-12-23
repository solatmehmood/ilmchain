-- A signed-out or password-changed session must stop working at once, not when its access token expires.
-- Returns false once the session row behind the caller's token has been removed.
create or replace function public.sg_session_alive()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when auth.jwt() ->> 'session_id' is null then true
    else exists (select 1 from auth.sessions s where s.id = (auth.jwt() ->> 'session_id')::uuid)
  end
$$;
revoke all on function public.sg_session_alive() from public, anon;
grant execute on function public.sg_session_alive() to authenticated;
