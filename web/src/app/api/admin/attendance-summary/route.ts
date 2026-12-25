import { apiError, apiOk, requireApiAuth } from "@/lib/supabase/apiGuard";

/** Per-student attendance for the caller's campus, all marked days: `{ byStudent: { [studentId]: percent } }`. */

export async function GET() {
  const guard = await requireApiAuth({ allowedRoles: ["admin"] });
  if (!guard.ok) return guard.response;
  const schoolId = guard.profile.school_id;
  const campusId = guard.profile.campus_id;
  if (!schoolId || !campusId) return apiError("Campus scope missing.", 403);

  if (guard.profile.offModules.includes("attendance")) return apiOk({ byStudent: {} as Record<string, number> });

  const { data, error } = await guard.supabase.rpc("campus_attendance_summary", { p_school: schoolId, p_campus: campusId });
  if (error) return apiError("Could not load attendance.", 500);
  return apiOk({ byStudent: (data ?? {}) as Record<string, number> });
}
