-- Payment proof: optional screenshot/PDF the accountant attaches to a recorded fee payment.
-- Additive only (one nullable column); old app code keeps working. Files live in the private 'receipts' bucket
-- under <school_id>/<campus_id>/..., the same prefix its storage policies already enforce.
alter table public.fee_payments add column if not exists proof_path text;

alter table public.fee_payments drop constraint if exists fee_payments_proof_path_scope;
alter table public.fee_payments add constraint fee_payments_proof_path_scope
  check (proof_path is null or proof_path like school_id::text || '/' || campus_id::text || '/%');

-- One file belongs to at most one payment: attaching the same object twice would let removing one proof delete the other's file.
create unique index if not exists fee_payments_proof_path_uniq on public.fee_payments (proof_path) where proof_path is not null;
