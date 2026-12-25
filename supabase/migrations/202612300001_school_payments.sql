-- Payments Ilmchain received from schools, recorded by the Super Admin with Mark Paid.
-- The school name is copied so the record survives a school that is deleted forever.
create table if not exists public.school_payments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid references public.schools(id) on delete set null,
  school_name text not null,
  amount_pkr integer not null check (amount_pkr > 0),
  method text not null,
  reference text,
  paid_on date not null,
  period_due date not null,
  next_due date not null,
  proof text, -- screenshot of the payment, as an image data URL
  has_proof boolean generated always as (proof is not null) stored,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists idx_school_payments_paid on public.school_payments (paid_on desc, created_at desc);
alter table public.school_payments enable row level security;
revoke all on public.school_payments from anon, authenticated;
grant select, insert on public.school_payments to authenticated;
drop policy if exists school_payments_superadmin_select on public.school_payments;
create policy school_payments_superadmin_select on public.school_payments for select using ((select public.sg_is_superadmin()));
drop policy if exists school_payments_superadmin_insert on public.school_payments;
create policy school_payments_superadmin_insert on public.school_payments for insert with check ((select public.sg_is_superadmin()));
