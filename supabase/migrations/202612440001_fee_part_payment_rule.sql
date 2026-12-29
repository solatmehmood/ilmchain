-- Owner rule: a fee voucher is paid in full or one installment at a time. The payments API let any smaller amount through.
-- Apply after 202612180001. Safe before or after the app code (the app only sends full or installment amounts).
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
  parts integer;
  part bigint;
  paid_left bigint;
  amt bigint;
  next_part bigint;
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

  -- A part payment is only the next installment (paid money settles the earliest parts first).
  if p_amount < net - c.paid_pkr then
    parts := case when jsonb_typeof(c.installments) = 'array' then jsonb_array_length(c.installments) else 0 end;
    if parts > 1 then
      part := net / parts;
      paid_left := c.paid_pkr;
      for i in 1..parts loop
        amt := case when i = parts then net - part * (parts - 1) else part end;
        if paid_left < amt then
          next_part := amt - paid_left;
          exit;
        end if;
        paid_left := paid_left - amt;
      end loop;
    end if;
    if p_amount is distinct from next_part then
      raise exception 'Pay the full balance (PKR %) or the next installment.', net - c.paid_pkr
        using errcode = '22023';
    end if;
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
