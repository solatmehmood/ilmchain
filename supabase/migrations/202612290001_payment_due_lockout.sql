-- One payment rule: unpaid for 5 full days after the due date means no access. No grace settings, no read-only mode.
-- "Locked" now means only the Super Admin's own lock. Trials use their end date as the due date.
update public.schools set status = 'Active' where status = 'Grace';
update public.schools set lockout_mode = 'force_signout' where lockout_mode is distinct from 'force_signout';
alter table public.schools alter column lockout_mode set default 'force_signout';

create or replace function public.sg_is_school_writable(target_school_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.schools s
    where s.id = target_school_id
      and s.deleted_at is null
      and s.status <> 'Locked'
      and coalesce(
            (now() at time zone 'Asia/Karachi')::date
              <= (case when s.status = 'Trial' then coalesce(s.trial_ends_at, s.next_invoice_date) else s.next_invoice_date end) + 5,
            true)
  );
$$;
