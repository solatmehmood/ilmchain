-- campus_salary_rules policies: wrap the per-user helpers in (select ...) so they run once per statement, not once per row.
-- No access change. Apply after all earlier migrations. Idempotent.
alter policy campus_salary_rules_select on public.campus_salary_rules
  using (public.sg_can_access_campus(school_id, campus_id)
    and (select public.sg_role()) = any (array['superadmin', 'group', 'admin', 'accountant']::public.user_role[]));

do $$
declare w constant text := 'public.sg_is_school_writable(school_id) and (select public.sg_school_id()) = school_id and (select public.sg_campus_id()) = campus_id and (select public.sg_role()) = any (array[''accountant'', ''admin'']::public.user_role[])';
begin
  execute format('alter policy campus_salary_rules_write_ins on public.campus_salary_rules with check (%s)', w);
  execute format('alter policy campus_salary_rules_write_upd on public.campus_salary_rules using (%s) with check (%s)', w, w);
  execute format('alter policy campus_salary_rules_write_del on public.campus_salary_rules using (%s)', w);
end $$;
