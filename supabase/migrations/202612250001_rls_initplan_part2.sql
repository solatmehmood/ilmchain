-- Row-level security speed-up, part 2 (market-launch QA 2026-12-18).
-- Same rules as before. Per-user helpers (sg_role, sg_school_id, sg_campus_id, sg_is_superadmin, auth.uid) are wrapped in scalar sub-selects so they run once per statement, and sg_can_access_campus() is written out inline.
-- Cause: a head count of 5,280 attendance rows took 8 s and timed out for the School Owner; exam-marks read for School Admin hit 'statement timeout'.
-- No access change. Idempotent.

alter policy "sessions_select_scoped" on public.academic_sessions
  using (((SELECT sg_is_superadmin()) OR (school_id = (SELECT sg_school_id()))));

alter policy "sessions_write_scoped" on public.academic_sessions
  using (((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND ((SELECT sg_role()) = ANY (ARRAY['group'::user_role, 'admin'::user_role])) AND sg_is_school_writable(school_id))))
  with check (((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND ((SELECT sg_role()) = ANY (ARRAY['group'::user_role, 'admin'::user_role])) AND sg_is_school_writable(school_id))));

alter policy "assets_delete_scoped" on public.assets
  using ((((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (campus_id = (SELECT sg_campus_id()))))) AND ((SELECT sg_role()) = 'admin'::user_role) AND sg_is_school_writable(school_id)));

alter policy "assets_insert_scoped" on public.assets
  with check ((((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (campus_id = (SELECT sg_campus_id()))))) AND ((SELECT sg_role()) = 'admin'::user_role) AND sg_is_school_writable(school_id)));

alter policy "assets_select_scoped" on public.assets
  using ((((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (campus_id = (SELECT sg_campus_id()))))) AND ((SELECT sg_role()) = ANY (ARRAY['group'::user_role, 'admin'::user_role]))));

alter policy "assets_update_scoped" on public.assets
  using ((((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (campus_id = (SELECT sg_campus_id()))))) AND ((SELECT sg_role()) = 'admin'::user_role) AND sg_is_school_writable(school_id)))
  with check ((((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (campus_id = (SELECT sg_campus_id()))))) AND ((SELECT sg_role()) = 'admin'::user_role) AND sg_is_school_writable(school_id)));

alter policy "attendance_select_scoped" on public.attendance
  using (((((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (campus_id = (SELECT sg_campus_id()))))) AND ((SELECT sg_role()) = ANY (ARRAY['group'::user_role, 'admin'::user_role, 'teacher'::user_role]))) OR (((SELECT sg_role()) = 'parent'::user_role) AND sg_parent_owns_student(student_id))));

alter policy "attendance_write_admin" on public.attendance
  using ((((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (campus_id = (SELECT sg_campus_id()))))) AND (( SELECT sg_role() AS sg_role) = 'admin'::user_role) AND sg_is_school_writable(school_id)))
  with check ((((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (campus_id = (SELECT sg_campus_id()))))) AND (( SELECT sg_role() AS sg_role) = 'admin'::user_role) AND sg_is_school_writable(school_id)));

alter policy "attendance_write_class_teacher" on public.attendance
  using ((((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (campus_id = (SELECT sg_campus_id()))))) AND (( SELECT sg_role() AS sg_role) = 'teacher'::user_role) AND sg_is_school_writable(school_id) AND sg_is_class_teacher_of(student_id)))
  with check ((((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (campus_id = (SELECT sg_campus_id()))))) AND (( SELECT sg_role() AS sg_role) = 'teacher'::user_role) AND sg_is_school_writable(school_id) AND sg_is_class_teacher_of(student_id)));

alter policy "campuses_select_scoped" on public.campuses
  using ((( SELECT sg_is_superadmin() AS sg_is_superadmin) OR ((school_id = ( SELECT sg_school_id() AS sg_school_id)) AND ((( SELECT sg_role() AS sg_role) = 'group'::user_role) OR (id = ( SELECT sg_campus_id() AS sg_campus_id))))));

alter policy "campuses_write_admin" on public.campuses
  using ((( SELECT sg_is_superadmin() AS sg_is_superadmin) OR ((school_id = ( SELECT sg_school_id() AS sg_school_id)) AND (( SELECT sg_role() AS sg_role) = 'group'::user_role) AND sg_is_school_writable(school_id))))
  with check ((( SELECT sg_is_superadmin() AS sg_is_superadmin) OR ((school_id = ( SELECT sg_school_id() AS sg_school_id)) AND (( SELECT sg_role() AS sg_role) = 'group'::user_role) AND sg_is_school_writable(school_id))));

alter policy "class_subjects_select" on public.class_subjects
  using (((((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (campus_id = (SELECT sg_campus_id()))))) AND ((SELECT sg_role()) = ANY (ARRAY['group'::user_role, 'admin'::user_role, 'teacher'::user_role]))) OR (((SELECT sg_role()) = 'parent'::user_role) AND sg_parent_in_class(class_id))));

alter policy "class_subjects_write" on public.class_subjects
  using ((((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (campus_id = (SELECT sg_campus_id()))))) AND ((SELECT sg_role()) = 'admin'::user_role) AND sg_is_school_writable(school_id)))
  with check ((((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (campus_id = (SELECT sg_campus_id()))))) AND ((SELECT sg_role()) = 'admin'::user_role) AND sg_is_school_writable(school_id)));

alter policy "classes_select_scoped" on public.classes_sections
  using (((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (campus_id = (SELECT sg_campus_id()))))));

alter policy "classes_write_admin" on public.classes_sections
  using ((((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (campus_id = (SELECT sg_campus_id()))))) AND ((SELECT sg_role()) = ANY (ARRAY['group'::user_role, 'admin'::user_role])) AND sg_is_school_writable(school_id)))
  with check ((((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (campus_id = (SELECT sg_campus_id()))))) AND ((SELECT sg_role()) = ANY (ARRAY['group'::user_role, 'admin'::user_role])) AND sg_is_school_writable(school_id)));

alter policy "diary_select_scoped" on public.diary_entries
  using (((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (campus_id = (SELECT sg_campus_id()))))));

alter policy "diary_write_admin" on public.diary_entries
  using ((((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (campus_id = (SELECT sg_campus_id()))))) AND (( SELECT sg_role() AS sg_role) = 'admin'::user_role) AND sg_is_school_writable(school_id)))
  with check ((((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (campus_id = (SELECT sg_campus_id()))))) AND (( SELECT sg_role() AS sg_role) = 'admin'::user_role) AND sg_is_school_writable(school_id)));

alter policy "diary_write_own" on public.diary_entries
  using ((((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (campus_id = (SELECT sg_campus_id()))))) AND (( SELECT sg_role() AS sg_role) = 'teacher'::user_role) AND sg_is_school_writable(school_id) AND (posted_by = ( SELECT auth.uid() AS uid))))
  with check ((((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (campus_id = (SELECT sg_campus_id()))))) AND (( SELECT sg_role() AS sg_role) = 'teacher'::user_role) AND sg_is_school_writable(school_id) AND (posted_by = ( SELECT auth.uid() AS uid))));

alter policy "discount_rules_select_scoped" on public.discount_rules
  using (((( SELECT sg_is_superadmin() AS sg_is_superadmin) OR ((school_id = ( SELECT sg_school_id() AS sg_school_id)) AND ((( SELECT sg_role() AS sg_role) = 'group'::user_role) OR (campus_id = ( SELECT sg_campus_id() AS sg_campus_id))))) AND (( SELECT sg_role() AS sg_role) = ANY (ARRAY['group'::user_role, 'admin'::user_role, 'accountant'::user_role]))));

alter policy "discount_rules_write_scoped" on public.discount_rules
  using (((( SELECT sg_is_superadmin() AS sg_is_superadmin) OR ((school_id = ( SELECT sg_school_id() AS sg_school_id)) AND ((( SELECT sg_role() AS sg_role) = 'group'::user_role) OR (campus_id = ( SELECT sg_campus_id() AS sg_campus_id))))) AND (( SELECT sg_role() AS sg_role) = ANY (ARRAY['group'::user_role, 'admin'::user_role])) AND sg_is_school_writable(school_id)))
  with check (((( SELECT sg_is_superadmin() AS sg_is_superadmin) OR ((school_id = ( SELECT sg_school_id() AS sg_school_id)) AND ((( SELECT sg_role() AS sg_role) = 'group'::user_role) OR (campus_id = ( SELECT sg_campus_id() AS sg_campus_id))))) AND (( SELECT sg_role() AS sg_role) = ANY (ARRAY['group'::user_role, 'admin'::user_role])) AND sg_is_school_writable(school_id)));

alter policy "exam_marks_select_scoped" on public.exam_marks
  using (((((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (campus_id = (SELECT sg_campus_id()))))) AND ((SELECT sg_role()) = ANY (ARRAY['group'::user_role, 'admin'::user_role, 'teacher'::user_role]))) OR (((SELECT sg_role()) = 'parent'::user_role) AND sg_parent_owns_student(student_id))));

alter policy "exam_marks_write_admin" on public.exam_marks
  using ((((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (campus_id = (SELECT sg_campus_id()))))) AND (( SELECT sg_role() AS sg_role) = 'admin'::user_role) AND sg_is_school_writable(school_id)))
  with check ((((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (campus_id = (SELECT sg_campus_id()))))) AND (( SELECT sg_role() AS sg_role) = 'admin'::user_role) AND sg_is_school_writable(school_id)));

alter policy "exam_marks_write_class_teacher" on public.exam_marks
  using ((((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (campus_id = (SELECT sg_campus_id()))))) AND (( SELECT sg_role() AS sg_role) = 'teacher'::user_role) AND sg_is_school_writable(school_id) AND sg_is_class_teacher_of(student_id)))
  with check ((((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (campus_id = (SELECT sg_campus_id()))))) AND (( SELECT sg_role() AS sg_role) = 'teacher'::user_role) AND sg_is_school_writable(school_id) AND sg_is_class_teacher_of(student_id)));

alter policy "expenses_delete_scoped" on public.expenses
  using ((((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (campus_id = (SELECT sg_campus_id()))))) AND ((SELECT sg_role()) = ANY (ARRAY['admin'::user_role, 'accountant'::user_role])) AND sg_is_school_writable(school_id)));

alter policy "expenses_insert_scoped" on public.expenses
  with check ((((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (campus_id = (SELECT sg_campus_id()))))) AND ((SELECT sg_role()) = ANY (ARRAY['admin'::user_role, 'accountant'::user_role])) AND sg_is_school_writable(school_id)));

alter policy "expenses_select_scoped" on public.expenses
  using ((((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (campus_id = (SELECT sg_campus_id()))))) AND ((SELECT sg_role()) = ANY (ARRAY['group'::user_role, 'admin'::user_role, 'accountant'::user_role]))));

alter policy "expenses_update_scoped" on public.expenses
  using ((((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (campus_id = (SELECT sg_campus_id()))))) AND ((SELECT sg_role()) = ANY (ARRAY['admin'::user_role, 'accountant'::user_role])) AND sg_is_school_writable(school_id)))
  with check ((((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (campus_id = (SELECT sg_campus_id()))))) AND ((SELECT sg_role()) = ANY (ARRAY['admin'::user_role, 'accountant'::user_role])) AND sg_is_school_writable(school_id)));

alter policy "challans_select_scoped" on public.fee_challans
  using ((((( SELECT sg_is_superadmin() AS sg_is_superadmin) OR ((school_id = ( SELECT sg_school_id() AS sg_school_id)) AND ((( SELECT sg_role() AS sg_role) = 'group'::user_role) OR (campus_id = ( SELECT sg_campus_id() AS sg_campus_id))))) AND (( SELECT sg_role() AS sg_role) = ANY (ARRAY['group'::user_role, 'admin'::user_role, 'accountant'::user_role]))) OR ((( SELECT sg_role() AS sg_role) = 'parent'::user_role) AND sg_parent_owns_student(student_id))));

alter policy "challans_write_scoped" on public.fee_challans
  using (((( SELECT sg_is_superadmin() AS sg_is_superadmin) OR ((school_id = ( SELECT sg_school_id() AS sg_school_id)) AND ((( SELECT sg_role() AS sg_role) = 'group'::user_role) OR (campus_id = ( SELECT sg_campus_id() AS sg_campus_id))))) AND (( SELECT sg_role() AS sg_role) = ANY (ARRAY['admin'::user_role, 'accountant'::user_role])) AND sg_is_school_writable(school_id)))
  with check (((( SELECT sg_is_superadmin() AS sg_is_superadmin) OR ((school_id = ( SELECT sg_school_id() AS sg_school_id)) AND ((( SELECT sg_role() AS sg_role) = 'group'::user_role) OR (campus_id = ( SELECT sg_campus_id() AS sg_campus_id))))) AND (( SELECT sg_role() AS sg_role) = ANY (ARRAY['admin'::user_role, 'accountant'::user_role])) AND sg_is_school_writable(school_id)));

alter policy "payments_select_scoped" on public.fee_payments
  using ((((( SELECT sg_is_superadmin() AS sg_is_superadmin) OR ((school_id = ( SELECT sg_school_id() AS sg_school_id)) AND ((( SELECT sg_role() AS sg_role) = 'group'::user_role) OR (campus_id = ( SELECT sg_campus_id() AS sg_campus_id))))) AND (( SELECT sg_role() AS sg_role) = ANY (ARRAY['group'::user_role, 'admin'::user_role, 'accountant'::user_role]))) OR ((( SELECT sg_role() AS sg_role) = 'parent'::user_role) AND sg_parent_owns_student(student_id))));

alter policy "fee_structures_select_scoped" on public.fee_structures
  using (((( SELECT sg_is_superadmin() AS sg_is_superadmin) OR ((school_id = ( SELECT sg_school_id() AS sg_school_id)) AND ((( SELECT sg_role() AS sg_role) = 'group'::user_role) OR (campus_id = ( SELECT sg_campus_id() AS sg_campus_id))))) AND (( SELECT sg_role() AS sg_role) = ANY (ARRAY['group'::user_role, 'admin'::user_role, 'accountant'::user_role]))));

alter policy "fee_structures_write_scoped" on public.fee_structures
  using (((( SELECT sg_is_superadmin() AS sg_is_superadmin) OR ((school_id = ( SELECT sg_school_id() AS sg_school_id)) AND ((( SELECT sg_role() AS sg_role) = 'group'::user_role) OR (campus_id = ( SELECT sg_campus_id() AS sg_campus_id))))) AND (( SELECT sg_role() AS sg_role) = ANY (ARRAY['group'::user_role, 'admin'::user_role, 'accountant'::user_role])) AND sg_is_school_writable(school_id)))
  with check (((( SELECT sg_is_superadmin() AS sg_is_superadmin) OR ((school_id = ( SELECT sg_school_id() AS sg_school_id)) AND ((( SELECT sg_role() AS sg_role) = 'group'::user_role) OR (campus_id = ( SELECT sg_campus_id() AS sg_campus_id))))) AND (( SELECT sg_role() AS sg_role) = ANY (ARRAY['group'::user_role, 'admin'::user_role, 'accountant'::user_role])) AND sg_is_school_writable(school_id)));

alter policy "issues_insert_scoped" on public.issues
  with check ((((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (campus_id = (SELECT sg_campus_id()))))) AND (reporter_id = (SELECT auth.uid())) AND sg_is_school_writable(school_id)));

alter policy "issues_select_scoped" on public.issues
  using (((((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (campus_id = (SELECT sg_campus_id()))))) AND ((SELECT sg_role()) = ANY (ARRAY['group'::user_role, 'admin'::user_role]))) OR (reporter_id = (SELECT auth.uid()))));

alter policy "issues_update_admin" on public.issues
  using ((((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (campus_id = (SELECT sg_campus_id()))))) AND ((SELECT sg_role()) = ANY (ARRAY['group'::user_role, 'admin'::user_role])) AND sg_is_school_writable(school_id)));

alter policy "monthly_activities_select_scoped" on public.monthly_activities
  using (((( SELECT sg_is_superadmin() AS sg_is_superadmin) OR ((school_id = ( SELECT sg_school_id() AS sg_school_id)) AND ((( SELECT sg_role() AS sg_role) = 'group'::user_role) OR (campus_id = ( SELECT sg_campus_id() AS sg_campus_id))))) AND (( SELECT sg_role() AS sg_role) = ANY (ARRAY['group'::user_role, 'admin'::user_role, 'accountant'::user_role]))));

alter policy "monthly_activities_write_scoped" on public.monthly_activities
  using (((( SELECT sg_is_superadmin() AS sg_is_superadmin) OR ((school_id = ( SELECT sg_school_id() AS sg_school_id)) AND ((( SELECT sg_role() AS sg_role) = 'group'::user_role) OR (campus_id = ( SELECT sg_campus_id() AS sg_campus_id))))) AND (( SELECT sg_role() AS sg_role) = ANY (ARRAY['admin'::user_role, 'accountant'::user_role])) AND sg_is_school_writable(school_id)))
  with check (((( SELECT sg_is_superadmin() AS sg_is_superadmin) OR ((school_id = ( SELECT sg_school_id() AS sg_school_id)) AND ((( SELECT sg_role() AS sg_role) = 'group'::user_role) OR (campus_id = ( SELECT sg_campus_id() AS sg_campus_id))))) AND (( SELECT sg_role() AS sg_role) = ANY (ARRAY['admin'::user_role, 'accountant'::user_role])) AND sg_is_school_writable(school_id)));

alter policy "notices_select_scoped" on public.notices
  using (((school_id = (SELECT sg_school_id())) AND ((campus_id IS NULL) OR (campus_id = (SELECT sg_campus_id())) OR ((SELECT sg_role()) = 'group'::user_role)) AND (((SELECT sg_role()) <> 'parent'::user_role) OR (audience = ANY (ARRAY['Parents & Staff'::text, 'Parents Only'::text, 'All'::text, 'Parents'::text])))));

alter policy "notices_write_scoped" on public.notices
  using (((school_id = (SELECT sg_school_id())) AND sg_is_school_writable(school_id) AND (((SELECT sg_role()) = 'group'::user_role) OR (((SELECT sg_role()) = 'admin'::user_role) AND (campus_id = (SELECT sg_campus_id()))))))
  with check (((school_id = (SELECT sg_school_id())) AND sg_is_school_writable(school_id) AND (((SELECT sg_role()) = 'group'::user_role) OR (((SELECT sg_role()) = 'admin'::user_role) AND (campus_id = (SELECT sg_campus_id()))))));

alter policy "notif_logs_select_scoped" on public.notification_logs
  using (((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (((SELECT sg_role()) = ANY (ARRAY['admin'::user_role, 'accountant'::user_role])) AND (campus_id = (SELECT sg_campus_id())))))));

alter policy "online_select_scoped" on public.online_classes
  using (((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (campus_id = (SELECT sg_campus_id()))))));

alter policy "online_write_admin" on public.online_classes
  using ((((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (campus_id = (SELECT sg_campus_id()))))) AND (( SELECT sg_role() AS sg_role) = 'admin'::user_role) AND sg_is_school_writable(school_id)))
  with check ((((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (campus_id = (SELECT sg_campus_id()))))) AND (( SELECT sg_role() AS sg_role) = 'admin'::user_role) AND sg_is_school_writable(school_id)));

alter policy "online_write_own" on public.online_classes
  using ((((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (campus_id = (SELECT sg_campus_id()))))) AND (( SELECT sg_role() AS sg_role) = 'teacher'::user_role) AND sg_is_school_writable(school_id) AND (teacher_id = ( SELECT auth.uid() AS uid))))
  with check ((((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (campus_id = (SELECT sg_campus_id()))))) AND (( SELECT sg_role() AS sg_role) = 'teacher'::user_role) AND sg_is_school_writable(school_id) AND (teacher_id = ( SELECT auth.uid() AS uid))));

alter policy "parent_students_select_scoped" on public.parent_students
  using (((parent_id = (SELECT auth.uid())) OR ((school_id = (SELECT sg_school_id())) AND ((SELECT sg_role()) = ANY (ARRAY['group'::user_role, 'admin'::user_role, 'accountant'::user_role])))));

alter policy "payroll_slips_select" on public.payroll_slips
  using ((((( SELECT sg_is_superadmin() AS sg_is_superadmin) OR ((school_id = ( SELECT sg_school_id() AS sg_school_id)) AND ((( SELECT sg_role() AS sg_role) = 'group'::user_role) OR (campus_id = ( SELECT sg_campus_id() AS sg_campus_id))))) AND (( SELECT sg_role() AS sg_role) = ANY (ARRAY['superadmin'::user_role, 'group'::user_role, 'admin'::user_role, 'accountant'::user_role]))) OR (staff_id = ( SELECT auth.uid() AS uid))));

alter policy "payroll_slips_write" on public.payroll_slips
  using ((sg_is_school_writable(school_id) AND (( SELECT sg_school_id() AS sg_school_id) = school_id) AND (( SELECT sg_campus_id() AS sg_campus_id) = campus_id) AND (( SELECT sg_role() AS sg_role) = ANY (ARRAY['accountant'::user_role, 'admin'::user_role]))))
  with check ((sg_is_school_writable(school_id) AND (( SELECT sg_school_id() AS sg_school_id) = school_id) AND (( SELECT sg_campus_id() AS sg_campus_id) = campus_id) AND (( SELECT sg_role() AS sg_role) = ANY (ARRAY['accountant'::user_role, 'admin'::user_role]))));

alter policy "plan_configs_sa_write" on public.plan_configs
  using ((SELECT sg_is_superadmin()))
  with check ((SELECT sg_is_superadmin()));

alter policy "platform_settings_superadmin" on public.platform_settings
  using ((SELECT sg_is_superadmin()))
  with check ((SELECT sg_is_superadmin()));

alter policy "profiles_select_scoped" on public.profiles
  using (((id = ( SELECT auth.uid() AS uid)) OR ( SELECT sg_is_superadmin() AS sg_is_superadmin) OR ((school_id = ( SELECT sg_school_id() AS sg_school_id)) AND (( SELECT sg_role() AS sg_role) = 'group'::user_role)) OR ((school_id = ( SELECT sg_school_id() AS sg_school_id)) AND (campus_id = ( SELECT sg_campus_id() AS sg_campus_id)) AND (( SELECT sg_role() AS sg_role) = ANY (ARRAY['admin'::user_role, 'accountant'::user_role])))));

alter policy "profiles_update_self_or_admin" on public.profiles
  using (((SELECT sg_is_superadmin()) OR ((id = (SELECT auth.uid())) AND ((school_id IS NULL) OR sg_is_school_writable(school_id))) OR ((school_id = (SELECT sg_school_id())) AND ((SELECT sg_role()) = 'group'::user_role) AND sg_is_school_writable(school_id)) OR ((school_id = (SELECT sg_school_id())) AND (campus_id = (SELECT sg_campus_id())) AND ((SELECT sg_role()) = 'admin'::user_role) AND sg_is_school_writable(school_id))))
  with check (((SELECT sg_is_superadmin()) OR ((id = (SELECT auth.uid())) AND ((school_id IS NULL) OR sg_is_school_writable(school_id))) OR ((school_id = (SELECT sg_school_id())) AND ((SELECT sg_role()) = 'group'::user_role) AND sg_is_school_writable(school_id)) OR ((school_id = (SELECT sg_school_id())) AND (campus_id = (SELECT sg_campus_id())) AND ((SELECT sg_role()) = 'admin'::user_role) AND sg_is_school_writable(school_id))));

alter policy "promotion_batches_select" on public.promotion_batches
  using ((((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (campus_id = (SELECT sg_campus_id()))))) AND ((SELECT sg_role()) = 'admin'::user_role)));

alter policy "promotion_items_select" on public.promotion_items
  using ((EXISTS ( SELECT 1    FROM promotion_batches b   WHERE ((b.id = promotion_items.batch_id) AND ((SELECT sg_is_superadmin()) OR ((b.school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (b.campus_id = (SELECT sg_campus_id()))))) AND ((SELECT sg_role()) = 'admin'::user_role)))));

alter policy "promotion_recommendations_select" on public.promotion_recommendations
  using ((((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (campus_id = (SELECT sg_campus_id()))))) AND ((SELECT sg_role()) = ANY (ARRAY['admin'::user_role, 'teacher'::user_role]))));

alter policy "schools_sa_all" on public.schools
  using ((SELECT sg_is_superadmin()))
  with check ((SELECT sg_is_superadmin()));

alter policy "schools_select_scoped" on public.schools
  using (((SELECT sg_is_superadmin()) OR (id = (SELECT sg_school_id()))));

alter policy "staff_attendance_select_scoped" on public.staff_attendance
  using (((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (((SELECT sg_role()) = ANY (ARRAY['admin'::user_role, 'accountant'::user_role])) AND (campus_id = (SELECT sg_campus_id()))))));

alter policy "staff_attendance_write_scoped" on public.staff_attendance
  using (((school_id = (SELECT sg_school_id())) AND sg_is_school_writable(school_id) AND (((SELECT sg_role()) = 'group'::user_role) OR (((SELECT sg_role()) = 'admin'::user_role) AND (campus_id = (SELECT sg_campus_id()))))))
  with check (((school_id = (SELECT sg_school_id())) AND sg_is_school_writable(school_id) AND (((SELECT sg_role()) = 'group'::user_role) OR (((SELECT sg_role()) = 'admin'::user_role) AND (campus_id = (SELECT sg_campus_id())))) AND (EXISTS ( SELECT 1    FROM profiles p   WHERE ((p.id = staff_attendance.staff_id) AND (p.school_id = staff_attendance.school_id) AND (NOT (p.campus_id IS DISTINCT FROM staff_attendance.campus_id)))))));

alter policy "staff_salaries_select" on public.staff_salaries
  using (((( SELECT sg_is_superadmin() AS sg_is_superadmin) OR ((school_id = ( SELECT sg_school_id() AS sg_school_id)) AND ((( SELECT sg_role() AS sg_role) = 'group'::user_role) OR (campus_id = ( SELECT sg_campus_id() AS sg_campus_id))))) AND (( SELECT sg_role() AS sg_role) = ANY (ARRAY['superadmin'::user_role, 'group'::user_role, 'admin'::user_role, 'accountant'::user_role]))));

alter policy "staff_salaries_write" on public.staff_salaries
  using ((sg_is_school_writable(school_id) AND (( SELECT sg_school_id() AS sg_school_id) = school_id) AND (( SELECT sg_campus_id() AS sg_campus_id) = campus_id) AND (( SELECT sg_role() AS sg_role) = ANY (ARRAY['accountant'::user_role, 'admin'::user_role]))))
  with check ((sg_is_school_writable(school_id) AND (( SELECT sg_school_id() AS sg_school_id) = school_id) AND (( SELECT sg_campus_id() AS sg_campus_id) = campus_id) AND (( SELECT sg_role() AS sg_role) = ANY (ARRAY['accountant'::user_role, 'admin'::user_role]))));

alter policy "student_enrollments_select" on public.student_enrollments
  using (((((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (campus_id = (SELECT sg_campus_id()))))) AND ((SELECT sg_role()) = ANY (ARRAY['group'::user_role, 'admin'::user_role, 'accountant'::user_role, 'teacher'::user_role]))) OR (((SELECT sg_role()) = 'parent'::user_role) AND sg_parent_owns_student(student_id))));

alter policy "students_select_scoped" on public.students
  using ((((( SELECT sg_is_superadmin() AS sg_is_superadmin) OR ((school_id = ( SELECT sg_school_id() AS sg_school_id)) AND ((( SELECT sg_role() AS sg_role) = 'group'::user_role) OR (campus_id = ( SELECT sg_campus_id() AS sg_campus_id))))) AND (( SELECT sg_role() AS sg_role) = ANY (ARRAY['superadmin'::user_role, 'group'::user_role, 'admin'::user_role, 'accountant'::user_role]))) OR ((( SELECT sg_role() AS sg_role) = 'parent'::user_role) AND sg_parent_owns_student(id))));

alter policy "students_write_admin" on public.students
  using (((( SELECT sg_is_superadmin() AS sg_is_superadmin) OR ((school_id = ( SELECT sg_school_id() AS sg_school_id)) AND ((( SELECT sg_role() AS sg_role) = 'group'::user_role) OR (campus_id = ( SELECT sg_campus_id() AS sg_campus_id))))) AND (( SELECT sg_role() AS sg_role) = ANY (ARRAY['group'::user_role, 'admin'::user_role])) AND sg_is_school_writable(school_id)))
  with check (((( SELECT sg_is_superadmin() AS sg_is_superadmin) OR ((school_id = ( SELECT sg_school_id() AS sg_school_id)) AND ((( SELECT sg_role() AS sg_role) = 'group'::user_role) OR (campus_id = ( SELECT sg_campus_id() AS sg_campus_id))))) AND (( SELECT sg_role() AS sg_role) = ANY (ARRAY['group'::user_role, 'admin'::user_role])) AND sg_is_school_writable(school_id)));

alter policy "syllabus_topics_select" on public.syllabus_topics
  using (((((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (campus_id = (SELECT sg_campus_id()))))) AND ((SELECT sg_role()) = ANY (ARRAY['group'::user_role, 'admin'::user_role, 'teacher'::user_role]))) OR (((SELECT sg_role()) = 'parent'::user_role) AND (EXISTS ( SELECT 1    FROM class_subjects cs   WHERE ((cs.id = syllabus_topics.class_subject_id) AND sg_parent_in_class(cs.class_id)))))));

alter policy "syllabus_topics_write" on public.syllabus_topics
  using ((((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (campus_id = (SELECT sg_campus_id()))))) AND sg_is_school_writable(school_id) AND (((SELECT sg_role()) = 'admin'::user_role) OR (((SELECT sg_role()) = 'teacher'::user_role) AND sg_teacher_owns_class_subject(class_subject_id)))))
  with check ((((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (campus_id = (SELECT sg_campus_id()))))) AND sg_is_school_writable(school_id) AND (((SELECT sg_role()) = 'admin'::user_role) OR (((SELECT sg_role()) = 'teacher'::user_role) AND sg_teacher_owns_class_subject(class_subject_id)))));

alter policy "tests_select_scoped" on public.tests
  using (((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (campus_id = (SELECT sg_campus_id()))))));

alter policy "tests_write_admin" on public.tests
  using ((((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (campus_id = (SELECT sg_campus_id()))))) AND (( SELECT sg_role() AS sg_role) = 'admin'::user_role) AND sg_is_school_writable(school_id)))
  with check ((((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (campus_id = (SELECT sg_campus_id()))))) AND (( SELECT sg_role() AS sg_role) = 'admin'::user_role) AND sg_is_school_writable(school_id)));

alter policy "tests_write_own" on public.tests
  using ((((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (campus_id = (SELECT sg_campus_id()))))) AND (( SELECT sg_role() AS sg_role) = 'teacher'::user_role) AND sg_is_school_writable(school_id) AND (created_by = ( SELECT auth.uid() AS uid))))
  with check ((((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (campus_id = (SELECT sg_campus_id()))))) AND (( SELECT sg_role() AS sg_role) = 'teacher'::user_role) AND sg_is_school_writable(school_id) AND (created_by = ( SELECT auth.uid() AS uid))));

alter policy "timetable_period_times_select" on public.timetable_period_times
  using (((((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (campus_id = (SELECT sg_campus_id()))))) AND ((SELECT sg_role()) = ANY (ARRAY['group'::user_role, 'admin'::user_role, 'teacher'::user_role]))) OR (((SELECT sg_role()) = 'parent'::user_role) AND sg_parent_in_campus(campus_id) AND ((class_id IS NULL) OR sg_parent_in_class(class_id)))));

alter policy "timetable_period_times_write" on public.timetable_period_times
  using ((((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (campus_id = (SELECT sg_campus_id()))))) AND ((SELECT sg_role()) = 'admin'::user_role) AND sg_is_school_writable(school_id)))
  with check ((((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (campus_id = (SELECT sg_campus_id()))))) AND ((SELECT sg_role()) = 'admin'::user_role) AND sg_is_school_writable(school_id)));

alter policy "timetable_periods_select" on public.timetable_periods
  using (((((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (campus_id = (SELECT sg_campus_id()))))) AND ((SELECT sg_role()) = ANY (ARRAY['group'::user_role, 'admin'::user_role, 'teacher'::user_role]))) OR (((SELECT sg_role()) = 'parent'::user_role) AND sg_parent_in_campus(campus_id))));

alter policy "timetable_periods_write" on public.timetable_periods
  using ((((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (campus_id = (SELECT sg_campus_id()))))) AND ((SELECT sg_role()) = 'admin'::user_role) AND sg_is_school_writable(school_id)))
  with check ((((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (campus_id = (SELECT sg_campus_id()))))) AND ((SELECT sg_role()) = 'admin'::user_role) AND sg_is_school_writable(school_id)));

alter policy "timetable_slots_select" on public.timetable_slots
  using (((((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (campus_id = (SELECT sg_campus_id()))))) AND ((SELECT sg_role()) = ANY (ARRAY['group'::user_role, 'admin'::user_role, 'teacher'::user_role]))) OR (((SELECT sg_role()) = 'parent'::user_role) AND sg_parent_in_class(class_id))));

alter policy "timetable_slots_write" on public.timetable_slots
  using ((((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (campus_id = (SELECT sg_campus_id()))))) AND ((SELECT sg_role()) = 'admin'::user_role) AND sg_is_school_writable(school_id)))
  with check ((((SELECT sg_is_superadmin()) OR ((school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (campus_id = (SELECT sg_campus_id()))))) AND ((SELECT sg_role()) = 'admin'::user_role) AND sg_is_school_writable(school_id)));

alter policy "topic_progress_select" on public.topic_progress
  using ((EXISTS ( SELECT 1    FROM syllabus_topics t   WHERE ((t.id = topic_progress.topic_id) AND ((((SELECT sg_is_superadmin()) OR ((t.school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (t.campus_id = (SELECT sg_campus_id()))))) AND ((SELECT sg_role()) = ANY (ARRAY['group'::user_role, 'admin'::user_role, 'teacher'::user_role]))) OR (((SELECT sg_role()) = 'parent'::user_role) AND (EXISTS ( SELECT 1            FROM class_subjects cs           WHERE ((cs.id = t.class_subject_id) AND sg_parent_in_class(cs.class_id))))))))));

alter policy "topic_progress_write" on public.topic_progress
  using ((EXISTS ( SELECT 1    FROM syllabus_topics t   WHERE ((t.id = topic_progress.topic_id) AND ((SELECT sg_is_superadmin()) OR ((t.school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (t.campus_id = (SELECT sg_campus_id()))))) AND sg_is_school_writable(t.school_id) AND (((SELECT sg_role()) = 'admin'::user_role) OR (((SELECT sg_role()) = 'teacher'::user_role) AND sg_teacher_owns_class_subject(t.class_subject_id)))))))
  with check ((EXISTS ( SELECT 1    FROM syllabus_topics t   WHERE ((t.id = topic_progress.topic_id) AND ((SELECT sg_is_superadmin()) OR ((t.school_id = (SELECT sg_school_id())) AND (((SELECT sg_role()) = 'group'::user_role) OR (t.campus_id = (SELECT sg_campus_id()))))) AND sg_is_school_writable(t.school_id) AND (((SELECT sg_role()) = 'admin'::user_role) OR (((SELECT sg_role()) = 'teacher'::user_role) AND sg_teacher_owns_class_subject(t.class_subject_id)))))));

alter policy "guides_select_role" on public.video_guides
  using (((SELECT sg_is_superadmin()) OR (target_role = (SELECT sg_role()))));

alter policy "guides_write_sa_only" on public.video_guides
  using ((SELECT sg_is_superadmin()))
  with check ((SELECT sg_is_superadmin()));
