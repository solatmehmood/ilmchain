-- Super Admin support login: one row per entry. Apply BEFORE the code.
create table if not exists public.support_sessions (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid not null,
  -- No foreign keys: the record survives deletion of the person or the school.
  target_id uuid not null,
  school_id uuid not null,
  ticket_hash text not null unique,
  ticket_expires_at timestamptz not null,
  session_id uuid,
  started_at timestamptz,
  expires_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists support_sessions_session_idx on public.support_sessions (session_id);
-- Service role only.
alter table public.support_sessions enable row level security;
revoke all on public.support_sessions from anon, authenticated;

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
      and not exists (
        select 1 from public.support_sessions p
        where p.session_id = (auth.jwt() ->> 'session_id')::uuid
          and (p.ended_at is not null or p.expires_at <= now())
      )
  end
$$;

notify pgrst, 'reload schema';
