-- Subscription plans were removed (202612280001_flat_pricing); nothing reads this table, so signed-in users need not.
drop policy if exists plan_configs_read_all on public.plan_configs;
