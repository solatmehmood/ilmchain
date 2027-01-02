import { apiError, apiOk, asTrimmedString, isUuid, parseJsonBody, requireApiAuth } from "@/lib/supabase/apiGuard";
import { currentSessionId } from "@/lib/supabase/currentSession";
import { scheduleDbError } from "@/lib/supabase/scheduleServer";

/** Assign a subject (and its teacher) to a class section. POST upserts on (class, subject); DELETE is blocked while slots/topics use it. */
export async function POST(request: Request) {
  const guard = await requireApiAuth({ allowedRoles: ["admin"], requireWritable: true, feature: "timetable" });
  if (!guard.ok) return guard.response;
  const { school_id: schoolId, campus_id: campusId } = guard.profile;
  if (!schoolId || !campusId) return apiError("Campus scope missing.", 403);

  const body = await parseJsonBody<{ classId?: string; subject?: string; teacherId?: string | null }>(request);
  if (!body) return apiError("Invalid JSON payload.", 400);
  const subject = asTrimmedString(body.subject);
  if (!isUuid(body.classId) || !subject) return apiError("classId and subject are required.", 400);
  if (subject.length > 60) return apiError("Subject name is too long.", 400);
  if (body.teacherId != null && !isUuid(body.teacherId)) return apiError("Invalid teacher.", 400);

  const sessionId = await currentSessionId(guard.supabase, schoolId);
  if (!sessionId) return apiError("No active academic session.", 409);
  const { data: cls } = await guard.supabase.from("classes_sections").select("id").eq("id", body.classId).eq("campus_id", campusId).eq("session_id", sessionId).maybeSingle();
  if (!cls) return apiError("Class not found on your campus.", 404);
  if (body.teacherId) {
    const { data: t } = await guard.supabase.from("profiles").select("id").eq("id", body.teacherId).eq("school_id", schoolId).eq("role", "teacher").maybeSingle();
    if (!t) return apiError("Teacher not found on your campus.", 404);
  }

  const { data, error } = await guard.supabase
    .from("class_subjects")
    .upsert({ school_id: schoolId, campus_id: campusId, session_id: sessionId, class_id: body.classId, subject, teacher_id: body.teacherId ?? null }, { onConflict: "class_id,subject" })
    .select("id")
    .single();
  if (error) return scheduleDbError(error.message);
  return apiOk({ id: data.id });
}

export async function DELETE(request: Request) {
  const guard = await requireApiAuth({ allowedRoles: ["admin"], requireWritable: true, feature: "timetable" });
  if (!guard.ok) return guard.response;
  const id = new URL(request.url).searchParams.get("id");
  if (!isUuid(id)) return apiError("id is required.", 400);
  const [slots, topics] = await Promise.all([
    guard.supabase.from("timetable_slots").select("id", { count: "exact", head: true }).eq("class_subject_id", id as string),
    guard.supabase.from("syllabus_topics").select("id", { count: "exact", head: true }).eq("class_subject_id", id as string),
  ]);
  if ((slots.count ?? 0) > 0 || (topics.count ?? 0) > 0) return apiError("This subject still has timetable slots or syllabus topics. Remove those first.", 409);
  const { error, count } = await guard.supabase.from("class_subjects").delete({ count: "exact" }).eq("id", id as string);
  if (error) return scheduleDbError(error.message);
  if (!count) return apiError("Not found.", 404);
  return apiOk({});
}
