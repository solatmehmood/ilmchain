-- Row-level security speed-up for the fee and payroll screens (Accountant QA run 1, 2026-12-17).
-- The policies called SECURITY DEFINER helpers once per row, each a lookup in profiles: about 1 ms a row,
-- 10-20 s for a school with 1,100 students. Same rules, with the per-user helpers wrapped in scalar
-- sub-selects (evaluated once per statement) and sg_can_access_campus() written out inline.
-- No access change. Idempotent.

alter policy campuses_select_scoped on public.campuses
  using (((select public.sg_is_superadmin()) or (school_id = (select public.sg_school_id()) and ((select public.sg_role()) = 'group'::public.user_role or id = (select public.sg_campus_id())))));

alter policy campuses_write_admin on public.campuses
  using (((select public.sg_is_superadmin()) OR ((school_id = (select public.sg_school_id())) AND ((select public.sg_role()) = 'group'::public.user_role) AND public.sg_is_school_writable(school_id))))
  with check (((select public.sg_is_superadmin()) OR ((school_id = (select public.sg_school_id())) AND ((select public.sg_role()) = 'group'::public.user_role) AND public.sg_is_school_writable(school_id))));

alter policy discount_rules_select_scoped on public.discount_rules
  using ((((select public.sg_is_superadmin()) or (school_id = (select public.sg_school_id()) and ((select public.sg_role()) = 'group'::public.user_role or campus_id = (select public.sg_campus_id())))) AND ((select public.sg_role()) = ANY (ARRAY['group'::public.user_role, 'admin'::public.user_role, 'accountant'::public.user_role]))));

alter policy discount_rules_write_scoped on public.discount_rules
  using ((((select public.sg_is_superadmin()) or (school_id = (select public.sg_school_id()) and ((select public.sg_role()) = 'group'::public.user_role or campus_id = (select public.sg_campus_id())))) AND ((select public.sg_role()) = ANY (ARRAY['group'::public.user_role, 'admin'::public.user_role])) AND public.sg_is_school_writable(school_id)))
  with check ((((select public.sg_is_superadmin()) or (school_id = (select public.sg_school_id()) and ((select public.sg_role()) = 'group'::public.user_role or campus_id = (select public.sg_campus_id())))) AND ((select public.sg_role()) = ANY (ARRAY['group'::public.user_role, 'admin'::public.user_role])) AND public.sg_is_school_writable(school_id)));

alter policy challans_select_scoped on public.fee_challans
  using (((((select public.sg_is_superadmin()) or (school_id = (select public.sg_school_id()) and ((select public.sg_role()) = 'group'::public.user_role or campus_id = (select public.sg_campus_id())))) AND ((select public.sg_role()) = ANY (ARRAY['group'::public.user_role, 'admin'::public.user_role, 'accountant'::public.user_role]))) OR (((select public.sg_role()) = 'parent'::public.user_role) AND public.sg_parent_owns_student(student_id))));

alter policy challans_write_scoped on public.fee_challans
  using ((((select public.sg_is_superadmin()) or (school_id = (select public.sg_school_id()) and ((select public.sg_role()) = 'group'::public.user_role or campus_id = (select public.sg_campus_id())))) AND ((select public.sg_role()) = ANY (ARRAY['admin'::public.user_role, 'accountant'::public.user_role])) AND public.sg_is_school_writable(school_id)))
  with check ((((select public.sg_is_superadmin()) or (school_id = (select public.sg_school_id()) and ((select public.sg_role()) = 'group'::public.user_role or campus_id = (select public.sg_campus_id())))) AND ((select public.sg_role()) = ANY (ARRAY['admin'::public.user_role, 'accountant'::public.user_role])) AND public.sg_is_school_writable(school_id)));

alter policy payments_select_scoped on public.fee_payments
  using (((((select public.sg_is_superadmin()) or (school_id = (select public.sg_school_id()) and ((select public.sg_role()) = 'group'::public.user_role or campus_id = (select public.sg_campus_id())))) AND ((select public.sg_role()) = ANY (ARRAY['group'::public.user_role, 'admin'::public.user_role, 'accountant'::public.user_role]))) OR (((select public.sg_role()) = 'parent'::public.user_role) AND public.sg_parent_owns_student(student_id))));

alter policy fee_structures_select_scoped on public.fee_structures
  using ((((select public.sg_is_superadmin()) or (school_id = (select public.sg_school_id()) and ((select public.sg_role()) = 'group'::public.user_role or campus_id = (select public.sg_campus_id())))) AND ((select public.sg_role()) = ANY (ARRAY['group'::public.user_role, 'admin'::public.user_role, 'accountant'::public.user_role]))));

alter policy fee_structures_write_scoped on public.fee_structures
  using ((((select public.sg_is_superadmin()) or (school_id = (select public.sg_school_id()) and ((select public.sg_role()) = 'group'::public.user_role or campus_id = (select public.sg_campus_id())))) AND ((select public.sg_role()) = ANY (ARRAY['group'::public.user_role, 'admin'::public.user_role, 'accountant'::public.user_role])) AND public.sg_is_school_writable(school_id)))
  with check ((((select public.sg_is_superadmin()) or (school_id = (select public.sg_school_id()) and ((select public.sg_role()) = 'group'::public.user_role or campus_id = (select public.sg_campus_id())))) AND ((select public.sg_role()) = ANY (ARRAY['group'::public.user_role, 'admin'::public.user_role, 'accountant'::public.user_role])) AND public.sg_is_school_writable(school_id)));

alter policy monthly_activities_select_scoped on public.monthly_activities
  using ((((select public.sg_is_superadmin()) or (school_id = (select public.sg_school_id()) and ((select public.sg_role()) = 'group'::public.user_role or campus_id = (select public.sg_campus_id())))) AND ((select public.sg_role()) = ANY (ARRAY['group'::public.user_role, 'admin'::public.user_role, 'accountant'::public.user_role]))));

alter policy monthly_activities_write_scoped on public.monthly_activities
  using ((((select public.sg_is_superadmin()) or (school_id = (select public.sg_school_id()) and ((select public.sg_role()) = 'group'::public.user_role or campus_id = (select public.sg_campus_id())))) AND ((select public.sg_role()) = ANY (ARRAY['admin'::public.user_role, 'accountant'::public.user_role])) AND public.sg_is_school_writable(school_id)))
  with check ((((select public.sg_is_superadmin()) or (school_id = (select public.sg_school_id()) and ((select public.sg_role()) = 'group'::public.user_role or campus_id = (select public.sg_campus_id())))) AND ((select public.sg_role()) = ANY (ARRAY['admin'::public.user_role, 'accountant'::public.user_role])) AND public.sg_is_school_writable(school_id)));

alter policy payroll_slips_select on public.payroll_slips
  using (((((select public.sg_is_superadmin()) or (school_id = (select public.sg_school_id()) and ((select public.sg_role()) = 'group'::public.user_role or campus_id = (select public.sg_campus_id())))) AND ((select public.sg_role()) = ANY (ARRAY['superadmin'::public.user_role, 'group'::public.user_role, 'admin'::public.user_role, 'accountant'::public.user_role]))) OR (staff_id = (select auth.uid()))));

alter policy payroll_slips_write on public.payroll_slips
  using ((public.sg_is_school_writable(school_id) AND ((select public.sg_school_id()) = school_id) AND ((select public.sg_campus_id()) = campus_id) AND ((select public.sg_role()) = ANY (ARRAY['accountant'::public.user_role, 'admin'::public.user_role]))))
  with check ((public.sg_is_school_writable(school_id) AND ((select public.sg_school_id()) = school_id) AND ((select public.sg_campus_id()) = campus_id) AND ((select public.sg_role()) = ANY (ARRAY['accountant'::public.user_role, 'admin'::public.user_role]))));

alter policy profiles_select_scoped on public.profiles
  using (((id = (select auth.uid())) OR (select public.sg_is_superadmin()) OR ((school_id = (select public.sg_school_id())) AND ((select public.sg_role()) = 'group'::public.user_role)) OR ((school_id = (select public.sg_school_id())) AND (campus_id = (select public.sg_campus_id())) AND ((select public.sg_role()) = ANY (ARRAY['admin'::public.user_role, 'accountant'::public.user_role, 'teacher'::public.user_role])))));

alter policy staff_salaries_select on public.staff_salaries
  using ((((select public.sg_is_superadmin()) or (school_id = (select public.sg_school_id()) and ((select public.sg_role()) = 'group'::public.user_role or campus_id = (select public.sg_campus_id())))) AND ((select public.sg_role()) = ANY (ARRAY['superadmin'::public.user_role, 'group'::public.user_role, 'admin'::public.user_role, 'accountant'::public.user_role]))));

alter policy staff_salaries_write on public.staff_salaries
  using ((public.sg_is_school_writable(school_id) AND ((select public.sg_school_id()) = school_id) AND ((select public.sg_campus_id()) = campus_id) AND ((select public.sg_role()) = ANY (ARRAY['accountant'::public.user_role, 'admin'::public.user_role]))))
  with check ((public.sg_is_school_writable(school_id) AND ((select public.sg_school_id()) = school_id) AND ((select public.sg_campus_id()) = campus_id) AND ((select public.sg_role()) = ANY (ARRAY['accountant'::public.user_role, 'admin'::public.user_role]))));

alter policy students_select_scoped on public.students
  using (((((select public.sg_is_superadmin()) or (school_id = (select public.sg_school_id()) and ((select public.sg_role()) = 'group'::public.user_role or campus_id = (select public.sg_campus_id())))) AND ((select public.sg_role()) = ANY (ARRAY['superadmin'::public.user_role, 'group'::public.user_role, 'admin'::public.user_role, 'accountant'::public.user_role, 'teacher'::public.user_role]))) OR (((select public.sg_role()) = 'parent'::public.user_role) AND public.sg_parent_owns_student(id))));

alter policy students_write_admin on public.students
  using ((((select public.sg_is_superadmin()) or (school_id = (select public.sg_school_id()) and ((select public.sg_role()) = 'group'::public.user_role or campus_id = (select public.sg_campus_id())))) AND ((select public.sg_role()) = ANY (ARRAY['group'::public.user_role, 'admin'::public.user_role])) AND public.sg_is_school_writable(school_id)))
  with check ((((select public.sg_is_superadmin()) or (school_id = (select public.sg_school_id()) and ((select public.sg_role()) = 'group'::public.user_role or campus_id = (select public.sg_campus_id())))) AND ((select public.sg_role()) = ANY (ARRAY['group'::public.user_role, 'admin'::public.user_role])) AND public.sg_is_school_writable(school_id)));
