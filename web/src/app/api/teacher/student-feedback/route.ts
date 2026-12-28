import { apiError, apiOk, asTrimmedString, isUuid, parseJsonBody, requireApiAuth, type VerifiedApiProfile } from "@/lib/supabase/apiGuard";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { runningSession } from "@/lib/supabase/teacherScope";
import { studentFeedback } from "@/lib/supabase/studentFeedback";
import { SF_AREAS, SF_MAX, SF_TYPES } from "@/lib/config/studentFeedback";

/** The students a teacher may write about: active ones in the classes they teach (class teacher or subject teacher). */
async function myStudents(profile: VerifiedApiProfile, sessionId: string) {
  const db = createSupabaseAdminClient();
  const [own, taught] = await Promise.all([
    db.from("classes_sections").select("id").eq("campus_id", profile.campus_id!).eq("session_id", sessionId).eq("teacher_id", profile.id),
    db.from("class_subjects").select("class_id").eq("campus_id", profile.campus_id!).eq("session_id", sessionId).eq("teacher_id", profile.id),
  ]);
  const ids = [...new Set([...(own.data ?? []).map((c) => c.id as string), ...(taught.data ?? []).map((c) => c.class_id as string)])];
  if (!ids.length) return [];
  const { data: classes } = await db.from("classes_sections").select("grade, section").in("id", ids);
  const { data } = await db
    .from("students")
    .select("id, full_name, class_name")
    .eq("school_id", profile.school_id!)
    .eq("campus_id", profile.campus_id!)
    .eq("session_id", sessionId)
    .eq("is_active", true)
    .in("class_name", (classes ?? []).map((c) => `${c.grade}-${c.section}`))
    .order("class_name")
    .order("full_name");
  return (data ?? []).map((s) => ({ id: s.id as string, name: s.full_name as string, className: s.class_name as string }));
}

async function scope() {
  const guard = await requireApiAuth({ allowedRoles: ["teacher"] });
  if (!guard.ok) return { response: guard.response };
  const { school_id: schoolId, campus_id: campusId } = guard.profile;
  if (!schoolId || !campusId) return { response: apiError("Student feedback needs a school account.", 400) };
  const { data: school } = await createSupabaseAdminClient().from("schools").select("features").eq("id", schoolId).maybeSingle();
  if ((school?.features as Record<string, unknown> | null)?.complaints === false) return { response: apiError("Feedback is switched off for your school.", 403) };
  const session = await runningSession(guard.supabase, schoolId);
  if (!session) return { response: apiError("No running session.", 400) };
  return { profile: guard.profile, schoolId, campusId, sessionId: session.id };
}

export async function GET() {
  const s = await scope();
  if ("response" in s) return s.response;
  const [students, notes] = await Promise.all([myStudents(s.profile, s.sessionId), studentFeedback(s.schoolId, { teacherId: s.profile.id }, s.sessionId)]);
  return apiOk({ students, notes });
}

export async function POST(request: Request) {
  const s = await scope();
  if ("response" in s) return s.response;
  const body = await parseJsonBody<Record<string, unknown>>(request);
  if (!body) return apiError("Invalid JSON body.", 400);
  const studentId = asTrimmedString(body.studentId), type = asTrimmedString(body.type), area = asTrimmedString(body.area), note = asTrimmedString(body.note);
  if (!isUuid(studentId)) return apiError("Choose a student.", 400);
  if (!(SF_TYPES as readonly string[]).includes(type) || !(SF_AREAS as readonly string[]).includes(area)) return apiError("Choose a type and what it is about.", 400);
  if (!note || note.length > SF_MAX) return apiError(`Write the details (up to ${SF_MAX} characters).`, 400);
  const student = (await myStudents(s.profile, s.sessionId)).find((x) => x.id === studentId);
  if (!student) return apiError("You can only write about students you teach.", 403);
  const { error } = await createSupabaseAdminClient().from("student_feedback").insert({
    school_id: s.schoolId, campus_id: s.campusId, session_id: s.sessionId, student_id: studentId, class_name: student.className,
    teacher_id: s.profile.id, teacher_name: s.profile.full_name, type, area, note,
  });
  if (error) return apiError("Could not save. Try again.", 500);
  return apiOk({ saved: true });
}
