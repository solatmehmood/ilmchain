import { apiError, apiOk, fetchAllRows, requireApiAuth } from "@/lib/supabase/apiGuard";

/** Students who passed out or left, newest first. School Admin: own campus. Principal: whole school. */
export async function GET() {
  const guard = await requireApiAuth({ allowedRoles: ["admin", "group"] });
  if (!guard.ok) return guard.response;
  const db = guard.supabase;
  const { role, school_id: schoolId, campus_id: campusId } = guard.profile;
  if (!schoolId || (role !== "group" && !campusId)) return apiError("Campus scope missing.", 403);

  const [students, campuses, sessions] = await Promise.all([
    fetchAllRows((from, to) => {
      let q = db
        .from("students")
        .select("id, admission_no, roll_no, full_name, class_name, campus_id, session_id, status, left_on, guardian_name, guardian_phone")
        .eq("school_id", schoolId)
        .in("status", ["passed_out", "left"]);
      if (role !== "group") q = q.eq("campus_id", campusId!);
      return q.order("id").range(from, to);
    }),
    db.from("campuses").select("id, name").eq("school_id", schoolId),
    db.from("academic_sessions").select("id, name, is_default").eq("school_id", schoolId),
  ]);
  if (students.error || campuses.error || sessions.error) return apiError("Could not load alumni.", 500);

  const campusName = new Map((campuses.data ?? []).map((c) => [c.id, c.name]));
  const sessionName = new Map((sessions.data ?? []).map((s) => [s.id, s.name]));
  const currentId = (sessions.data ?? []).find((s) => s.is_default)?.id;
  const alumni = ((students.data ?? []) as Array<Record<string, string | null>>)
    .map((s): Record<string, string | boolean | null> => ({ ...s, can_move_back: role === "admin" && s.session_id === currentId, campus: campusName.get(s.campus_id!) ?? "", session: sessionName.get(s.session_id!) ?? "" }))
    .sort((a, b) => String(b.left_on ?? "").localeCompare(String(a.left_on ?? "")));
  return apiOk({ alumni });
}
