-- Read-only. Run before deploying 202612290001: schools that would lose access at once.
select name, status,
       case when status = 'Trial' then coalesce(trial_ends_at, next_invoice_date) else next_invoice_date end as due
from public.schools
where deleted_at is null
  and (status = 'Locked'
       or (case when status = 'Trial' then coalesce(trial_ends_at, next_invoice_date) else next_invoice_date end) + 5
          < (now() at time zone 'Asia/Karachi')::date)
order by due;
