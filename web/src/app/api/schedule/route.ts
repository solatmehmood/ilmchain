import { apiError, apiOk, requireApiAuth } from "@/lib/supabase/apiGuard";
import { loadScheduleSnapshot } from "@/lib/supabase/scheduleServer";

/** Read-only snapshot of class subjects, timetable and syllabus. Row-level security scopes it per role
 *  (admin/teacher: own campus, group: all campuses, parent: classes of their children). */
export async function GET(request: Request) {
  const guard = await requireApiAuth({ allowedRoles: ["admin", "teacher", "parent", "group"], allowMockRead: true });
  if (!guard.ok) return guard.response;
  if (guard.mode === "mock") return apiOk({ mode: "mock" });

  const campusId = new URL(request.url).searchParams.get("campusId");
  const snap = await loadScheduleSnapshot(guard.supabase, guard.profile, campusId);
  if ("error" in snap) return apiError(snap.error, 500);
  return apiOk({ mode: "supabase", ...snap });
}
