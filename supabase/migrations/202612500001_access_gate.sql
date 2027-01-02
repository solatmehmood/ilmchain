-- A signed-out session, an ended support session or a role the school turned off gets nothing from the database,
-- also when the token is used directly, outside the app. Safe to apply before or after the code.
create or replace function public.sg_access_ok()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is null or (
    public.sg_session_alive()
    and not exists (
      select 1 from public.profiles p join public.schools s on s.id = p.school_id
      where p.id = auth.uid() and (s.enabled_roles ->> p.role::text) = 'false'
    )
  )
$$;

-- Runs before every REST and RPC request. Own profile and school stay readable, so the app can say why it refused.
create or replace function public.sg_check_request()
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if current_setting('request.method', true) in ('GET', 'HEAD')
     and current_setting('request.path', true) in ('/profiles', '/schools') then
    return;
  end if;
  if current_setting('request.path', true) = '/rpc/sg_session_alive' then
    return;
  end if;
  if not public.sg_access_ok() then
    raise sqlstate 'PT401' using message = 'Your session has ended or this role is turned off.';
  end if;
end
$$;

-- sg_access_ok runs as the caller inside the check, so signed-out visitors need it too (it returns true for them).
revoke all on function public.sg_access_ok() from public;
grant execute on function public.sg_access_ok() to anon, authenticated, service_role;
grant execute on function public.sg_check_request() to anon, authenticated, service_role;

drop policy if exists profiles_access_gate on public.profiles;
create policy profiles_access_gate on public.profiles as restrictive for select to authenticated
  using ((select public.sg_access_ok()) or id = (select auth.uid()));

drop policy if exists schools_access_gate on public.schools;
create policy schools_access_gate on public.schools as restrictive for select to authenticated
  using ((select public.sg_access_ok()) or id = (select public.sg_school_id()));

-- Own profile and school pass the request check, and other tables can be read through them, so every table is gated too.
-- A new table needs the same policy.
do $$
declare t record;
begin
  for t in select tablename from pg_tables where schemaname = 'public' and tablename not in ('profiles', 'schools') loop
    execute format('drop policy if exists %I on public.%I', t.tablename || '_access_gate', t.tablename);
    execute format('create policy %I on public.%I as restrictive for select to authenticated using ((select public.sg_access_ok()))', t.tablename || '_access_gate', t.tablename);
  end loop;
end
$$;

-- Storage has its own server, so the request check above does not cover it.
drop policy if exists objects_access_gate on storage.objects;
create policy objects_access_gate on storage.objects as restrictive for all to authenticated
  using ((select public.sg_access_ok()))
  with check ((select public.sg_access_ok()));

alter role authenticator set pgrst.db_pre_request = 'public.sg_check_request';
notify pgrst, 'reload config';
notify pgrst, 'reload schema';
