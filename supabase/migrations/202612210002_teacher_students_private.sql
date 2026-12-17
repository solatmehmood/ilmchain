-- Teachers no longer read public.students directly (it holds date of birth, address, guardian email, concessions;
-- RLS cannot hide columns). The API serves them a safe column list with the service role.
alter policy students_select_scoped on public.students using (
  (
    ((select sg_is_superadmin()) or (school_id = (select sg_school_id()) and ((select sg_role()) = 'group'::user_role or campus_id = (select sg_campus_id()))))
    and (select sg_role()) = any (array['superadmin'::user_role, 'group'::user_role, 'admin'::user_role, 'accountant'::user_role])
  )
  or ((select sg_role()) = 'parent'::user_role and sg_parent_owns_student(id))
);
