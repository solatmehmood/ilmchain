-- A parent's proof of payment waits here for the accountant. It never changes a balance. Apply BEFORE the code.
create table if not exists public.fee_payment_proofs (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  campus_id uuid not null references public.campuses(id) on delete cascade,
  challan_id uuid not null references public.fee_challans(id) on delete cascade,
  parent_id uuid not null,
  path text not null,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'rejected')),
  reason text,
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create unique index if not exists uq_fee_payment_proofs_pending on public.fee_payment_proofs (challan_id) where status = 'pending';
create index if not exists idx_fee_payment_proofs_campus on public.fee_payment_proofs (campus_id, status);
-- Service role only: the API checks whose child and whose campus it is.
alter table public.fee_payment_proofs enable row level security;
revoke all on public.fee_payment_proofs from anon, authenticated;

notify pgrst, 'reload schema';
