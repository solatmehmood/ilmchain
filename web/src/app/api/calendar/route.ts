import { apiError, apiOk, requireApiAuth } from "@/lib/supabase/apiGuard";
import { campusEvents } from "@/lib/supabase/calendarEvents";

/** The signed-in teacher's or admin's campus calendar (scope comes from the profile only). */
export async function GET() {
  const guard = await requireApiAuth({ allowedRoles: ["admin", "teacher"], allowMockRead: true });
  if (!guard.ok) return guard.response;
  if (guard.mode === "mock") return apiOk({ mode: "mock", events: [] });
  const { school_id: schoolId, campus_id: campusId } = guard.profile;
  if (!schoolId || !campusId) return apiError("Campus scope missing.", 403);
  return apiOk({ events: await campusEvents(schoolId, campusId) });
}
