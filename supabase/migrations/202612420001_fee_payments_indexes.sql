create index if not exists idx_payments_student on public.fee_payments (student_id);
create index if not exists idx_payments_challan on public.fee_payments (challan_id);
