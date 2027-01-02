import { apiError, apiOk, asTrimmedString, isUuid, parseBoundedInt, parseJsonBody, requireApiAuth } from "@/lib/supabase/apiGuard";
import { currentSessionId } from "@/lib/supabase/currentSession";
import { scheduleDbError } from "@/lib/supabase/scheduleServer";

interface TopicBody { id?: string; classSubjectId?: string; term?: string; unit?: string; title?: string; position?: number }

/** Topic authoring. Admin may edit any class subject on the campus; a teacher only the subjects assigned to them (row-level security enforces it). */
export async function POST(request: Request) {
  const guard = await requireApiAuth({ allowedRoles: ["admin", "teacher"], requireWritable: true, feature: "syllabus" });
  if (!guard.ok) return guard.response;
  const { school_id: schoolId, campus_id: campusId } = guard.profile;
  if (!schoolId || !campusId) return apiError("Campus scope missing.", 403);
  const body = await parseJsonBody<TopicBody>(request);
  if (!body) return apiError("Invalid JSON payload.", 400);
  const title = asTrimmedString(body.title);
  if (!title || title.length > 200) return apiError("A topic title (up to 200 characters) is required.", 400);
  const position = parseBoundedInt(body.position ?? 1, 1, 10000) ?? 1;
  const fields = { title, term: asTrimmedString(body.term).slice(0, 30) || "Term 1", unit: asTrimmedString(body.unit).slice(0, 100), position };

  if (body.id) {
    if (!isUuid(body.id)) return apiError("Invalid id.", 400);
    const { error, count } = await guard.supabase.from("syllabus_topics").update(fields, { count: "exact" }).eq("id", body.id);
    if (error) return scheduleDbError(error.message);
    if (!count) return apiError("Topic not found, or it is not yours to edit.", 403);
    return apiOk({ id: body.id });
  }
  if (!isUuid(body.classSubjectId)) return apiError("classSubjectId is required.", 400);
  const sessionId = await currentSessionId(guard.supabase, schoolId);
  if (!sessionId) return apiError("No active academic session.", 409);
  // The row policy only sees the new topic's campus, so the subject itself must be one the caller can read.
  const { data: subject } = await guard.supabase.from("class_subjects").select("id").eq("id", body.classSubjectId).eq("school_id", schoolId).eq("campus_id", campusId).maybeSingle();
  if (!subject) return apiError("Subject not found on your campus.", 404);
  const { data, error } = await guard.supabase
    .from("syllabus_topics")
    .insert({ school_id: schoolId, campus_id: campusId, session_id: sessionId, class_subject_id: body.classSubjectId, ...fields })
    .select("id")
    .single();
  if (error) return /row-level security/i.test(error.message) ? apiError("You can only edit the syllabus of subjects assigned to you.", 403) : scheduleDbError(error.message);
  return apiOk({ id: data.id });
}

export async function DELETE(request: Request) {
  const guard = await requireApiAuth({ allowedRoles: ["admin", "teacher"], requireWritable: true, feature: "syllabus" });
  if (!guard.ok) return guard.response;
  const id = new URL(request.url).searchParams.get("id");
  if (!isUuid(id)) return apiError("id is required.", 400);
  const { error, count } = await guard.supabase.from("syllabus_topics").delete({ count: "exact" }).eq("id", id as string);
  if (error) return scheduleDbError(error.message);
  if (!count) return apiError("Topic not found, or it is not yours to delete.", 403);
  return apiOk({});
}
