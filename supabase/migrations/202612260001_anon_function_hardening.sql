-- sg_* helpers must not be callable without signing in (/rest/v1/rpc). Signed-in and service roles keep
-- exactly the access they had before.
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig, has_function_privilege('authenticated', p.oid, 'execute') as auth_ok
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname like 'sg\_%' and p.prokind = 'f'
  loop
    execute format('revoke execute on function %s from public, anon', f.sig);
    if f.auth_ok then execute format('grant execute on function %s to authenticated', f.sig); end if;
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;

-- Evaluate auth.uid() once per query, not once per row.
drop policy if exists "plan_configs_read_all" on public.plan_configs;
create policy "plan_configs_read_all" on public.plan_configs
  for select using ((select auth.uid()) is not null);
