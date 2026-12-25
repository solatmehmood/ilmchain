-- The School Owner sets the salary of any staff member and approves / pays their payslips (owner, 2026-12-25). Idempotent.

create or replace function public.sg_principal_set_accountant_salary(
  p_staff uuid, p_base integer, p_allowances integer, p_deduction integer, p_days integer
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  staff public.profiles%rowtype;
  s public.staff_salaries%rowtype;
begin
  select * into staff from public.profiles where id = p_staff and role in ('accountant', 'teacher', 'admin');
  if not found or coalesce(public.sg_role()::text, '') <> 'group'
     or staff.school_id is distinct from public.sg_school_id() or staff.campus_id is null then
    raise exception 'Staff member not found in your school.' using errcode = 'P0002';
  end if;
  if not public.sg_is_school_writable(staff.school_id) then
    raise exception 'School account is in Read-Only Lockout. Writes are disabled.' using errcode = '42501';
  end if;
  if p_base is null or p_allowances is null or p_deduction is null or p_days is null
     or p_base not between 0 and 100000000 or p_allowances not between 0 and 100000000
     or p_deduction not between 0 and 100000000 or p_days not between 1 and 31 then
    raise exception 'Salary, allowances and deduction must be between 0 and 100,000,000, and working days between 1 and 31.' using errcode = '22023';
  end if;
  insert into public.staff_salaries (school_id, campus_id, staff_id, base_salary_pkr, allowances_pkr, default_deduction_pkr, working_days_per_month)
  values (staff.school_id, staff.campus_id, staff.id, p_base, p_allowances, p_deduction, p_days)
  on conflict (school_id, staff_id) do update
    set campus_id = excluded.campus_id, base_salary_pkr = excluded.base_salary_pkr, allowances_pkr = excluded.allowances_pkr,
        default_deduction_pkr = excluded.default_deduction_pkr, working_days_per_month = excluded.working_days_per_month, updated_at = now()
  returning * into s;
  return to_jsonb(s);
end;
$$;

create or replace function public.sg_principal_payslip_action(
  p_slip uuid, p_action text, p_method text default null, p_date date default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  slip public.payroll_slips%rowtype;
begin
  select * into slip from public.payroll_slips where id = p_slip for update;
  if not found or coalesce(public.sg_role()::text, '') <> 'group'
     or slip.school_id is distinct from public.sg_school_id()
     or not exists (select 1 from public.profiles where id = slip.staff_id and role in ('accountant', 'teacher', 'admin') and school_id = slip.school_id) then
    raise exception 'Payslip not found in your school.' using errcode = 'P0002';
  end if;
  if not public.sg_is_school_writable(slip.school_id) then
    raise exception 'School account is in Read-Only Lockout. Writes are disabled.' using errcode = '42501';
  end if;
  if p_action = 'approve' then
    if slip.status <> 'Draft' then
      raise exception 'Only a Draft payslip can be approved.' using errcode = '22023';
    end if;
    update public.payroll_slips set status = 'Approved', updated_at = now() where id = slip.id returning * into slip;
  elsif p_action = 'pay' then
    if slip.status <> 'Approved' then
      raise exception 'Only an Approved payslip can be paid.' using errcode = '22023';
    end if;
    if p_method is null or p_method not in ('Bank Transfer', 'Cash', 'Cheque') then
      raise exception 'Choose a payment method: Bank Transfer, Cash or Cheque.' using errcode = '22023';
    end if;
    if p_date is null or p_date > (now() at time zone 'Asia/Karachi')::date then
      raise exception 'Payment date cannot be in the future.' using errcode = '22023';
    end if;
    update public.payroll_slips set status = 'Paid', paid_date = p_date, payment_method = p_method, paid_by = auth.uid(), updated_at = now()
      where id = slip.id returning * into slip;
  else
    raise exception 'Unknown action.' using errcode = '22023';
  end if;
  return to_jsonb(slip);
end;
$$;
