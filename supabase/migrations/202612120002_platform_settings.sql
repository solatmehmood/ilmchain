-- Platform-wide key/value settings owned by the Super Admin.
-- Used by:
--   key = 'billing_rules'  -> Billing And Lockout Rules (grace window, lockout mode, reminder templates)
--   key = 'video_guides'   -> How To Use video guides (all roles)
-- Apply in the Supabase SQL editor after 202612120001_api_grants.sql (no data changes).

create table if not exists public.platform_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.platform_settings enable row level security;

drop policy if exists platform_settings_superadmin on public.platform_settings;
create policy platform_settings_superadmin on public.platform_settings
  for all
  to authenticated
  using (public.sg_is_superadmin())
  with check (public.sg_is_superadmin());
