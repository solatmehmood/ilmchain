-- Accountant pre-production QA run 1 (2026-12-17): B1, B7, M8, M16. Idempotent.
-- Must be applied before deploying the matching app code (the payments API calls sg_record_fee_payment).

-- B1: the bank account printed on fee vouchers belongs to the campus and is entered by the Principal.
alter table public.campuses
  add column if not exists bank_name text not null default '',
  add column if not exists bank_account_title text not null default '',
  add column if not exists bank_account_no text not null default '';

-- M16: the cashier's bank / transaction reference.
alter table public.fee_payments add column if not exists reference text;

-- B7: paid_pkr only moves together with a fee_payments row, through this function.
create or replace function public.sg_record_fee_payment(
  p_challan uuid,
  p_amount integer,
  p_method text,
  p_date date,
  p_receipt text,
  p_reference text default null,
  p_apply_late_fine boolean default true
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  c public.fee_challans%rowtype;
  p public.fee_payments%rowtype;
  fine integer;
  net bigint;
  next_paid bigint;
begin
  select * into c from public.fee_challans where id = p_challan for update;
  if not found
     or c.school_id is distinct from public.sg_school_id()
     or c.campus_id is distinct from public.sg_campus_id()
     or coalesce(public.sg_role()::text, '') not in ('admin', 'accountant') then
    raise exception 'Fee challan not found in your campus.' using errcode = 'P0002';
  end if;
  if not public.sg_is_school_writable(c.school_id) then
    raise exception 'School account is in Read-Only Lockout. Writes are disabled.' using errcode = '42501';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'amount_pkr must be a positive number.' using errcode = '22023';
  end if;

  fine := c.fine_pkr;
  net := greatest(0, c.tuition_pkr::bigint + c.activity_pkr + c.computer_pkr
    + coalesce((select sum((e->>'amount')::numeric) from jsonb_array_elements(c.extra_charges) e), 0)::bigint
    + fine - c.discount_amount_pkr);
  if net - c.paid_pkr <= 0 then
    raise exception 'This fee challan is already fully paid.' using errcode = '22023';
  end if;

  if p_apply_late_fine and fine = 0 and p_date > c.due_date then
    select coalesce(max(late_fine_pkr), 0) into fine
      from public.discount_rules where school_id = c.school_id and campus_id = c.campus_id;
    net := net + fine;
  end if;

  if p_amount > net - c.paid_pkr then
    raise exception 'Payment amount (PKR %) exceeds remaining balance (PKR %).', p_amount, net - c.paid_pkr
      using errcode = '22023';
  end if;

  insert into public.fee_payments
    (receipt_no, school_id, campus_id, session_id, challan_id, student_id, paid_date, amount_pkr, method, recorded_by, reference)
  values
    (p_receipt, c.school_id, c.campus_id, c.session_id, c.id, c.student_id, p_date, p_amount, p_method, auth.uid(),
     nullif(btrim(coalesce(p_reference, '')), ''))
  returning * into p;

  next_paid := c.paid_pkr + p_amount;
  update public.fee_challans
     set paid_pkr = next_paid,
         fine_pkr = fine,
         status = (case when next_paid >= net then 'Paid' else 'Partial' end)::public.challan_status
   where id = c.id
  returning * into c;

  return jsonb_build_object('payment', to_jsonb(p), 'challan', to_jsonb(c), 'remaining', net - next_paid);
end;
$$;

revoke all on function public.sg_record_fee_payment(uuid, integer, text, date, text, text, boolean) from public, anon;
grant execute on function public.sg_record_fee_payment(uuid, integer, text, date, text, text, boolean) to authenticated, service_role;

-- Receipts are created only by the function above.
drop policy if exists "payments_write_scoped" on public.fee_payments;

create or replace function public.sg_guard_fee_challan_money()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  net bigint;
begin
  -- Only direct API callers are restricted; definer functions, cascades and the service role are not.
  if current_user not in ('authenticated', 'anon') then
    return coalesce(new, old);
  end if;
  if tg_op = 'DELETE' then
    if old.paid_pkr > 0 then
      raise exception 'A voucher with recorded payments cannot be deleted.' using errcode = '42501';
    end if;
    return old;
  end if;
  if (tg_op = 'INSERT' and new.paid_pkr <> 0)
     or (tg_op = 'UPDATE' and new.paid_pkr is distinct from old.paid_pkr) then
    raise exception 'paid_pkr can only change by recording a payment.' using errcode = '42501';
  end if;
  net := greatest(0, new.tuition_pkr::bigint + new.activity_pkr + new.computer_pkr
    + coalesce((select sum((e->>'amount')::numeric) from jsonb_array_elements(new.extra_charges) e), 0)::bigint
    + new.fine_pkr - new.discount_amount_pkr);
  if tg_op = 'UPDATE' and new.paid_pkr > net then
    raise exception 'The voucher total cannot go below the amount already paid.' using errcode = '22023';
  end if;
  new.status := (case
    when new.paid_pkr >= net then 'Paid'
    when new.paid_pkr > 0 then 'Partial'
    when new.status::text = 'Overdue' then 'Overdue'
    else 'Unpaid' end)::public.challan_status;
  return new;
end;
$$;

drop trigger if exists sg_guard_fee_challan_money on public.fee_challans;
create trigger sg_guard_fee_challan_money
  before insert or update or delete on public.fee_challans
  for each row execute function public.sg_guard_fee_challan_money();

-- M8: an accountant cannot set or pay their own salary; only an Approved payslip becomes Paid.
create or replace function public.sg_guard_staff_salary_self()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user in ('authenticated', 'anon') and public.sg_role()::text = 'accountant' then
    if (tg_op <> 'INSERT' and old.staff_id = auth.uid()) or (tg_op <> 'DELETE' and new.staff_id = auth.uid()) then
      raise exception 'You cannot change your own salary.' using errcode = '42501';
    end if;
  end if;
  return coalesce(new, old);
end;
$$;

drop trigger if exists sg_guard_staff_salary_self on public.staff_salaries;
create trigger sg_guard_staff_salary_self
  before insert or update or delete on public.staff_salaries
  for each row execute function public.sg_guard_staff_salary_self();

create or replace function public.sg_guard_payroll_slip()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user not in ('authenticated', 'anon') then
    return coalesce(new, old);
  end if;
  if tg_op = 'INSERT' then
    if new.status <> 'Draft' then
      raise exception 'A new payslip starts as a Draft.' using errcode = '42501';
    end if;
    return new;
  end if;
  if old.status = 'Paid' then
    raise exception 'A Paid payslip cannot be changed or deleted.' using errcode = '42501';
  end if;
  if public.sg_role()::text = 'accountant' and (old.staff_id = auth.uid() or (tg_op = 'UPDATE' and new.staff_id = auth.uid())) then
    raise exception 'You cannot edit, approve or pay your own payslip.' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and new.status = 'Paid' and old.status <> 'Approved' then
    raise exception 'Only an Approved payslip can be paid.' using errcode = '22023';
  end if;
  return coalesce(new, old);
end;
$$;

drop trigger if exists sg_guard_payroll_slip on public.payroll_slips;
create trigger sg_guard_payroll_slip
  before insert or update or delete on public.payroll_slips
  for each row execute function public.sg_guard_payroll_slip();
