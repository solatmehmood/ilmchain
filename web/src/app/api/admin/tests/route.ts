import { currentSessionId } from "@/lib/supabase/currentSession";
import { movedSlotError, takenSlotError } from "@/lib/supabase/testSlot";
import { UUID_RE } from "@/lib/supabase/schoolExtras";
import { schoolModuleOn } from "@/lib/supabase/schoolFeatures";
import {
  apiError,
  apiOk,
  asTrimmedString,
  isValidIsoDate,
  parseJsonBody,
  requireApiAuth,
} from "@/lib/supabase/apiGuard";

/** School Admin test schedule. type / start time / duration / topics need migration 202612170001. */

const OFF = "Tests And Exams is turned off for this school.";
const COLS = "id, school_id, campus_id, class_name, subject, title, test_date, total_marks, avg_score, pass_pct, status, test_type, start_time, duration_min, topics";

/** Optional schedule details, validated. Returns a column patch or an error message. */
function detailPatch(body: Record<string, unknown> | null): Record<string, unknown> | string {
  const out: Record<string, unknown> = {};
  if (body?.test_type !== undefined) {
    const v = asTrimmedString(body.test_type);
    if (!v || v.length > 40) return "test_type must be 1 to 40 characters.";
    out.test_type = v;
  }
  if (body?.start_time !== undefined) {
    const v = asTrimmedString(body.start_time);
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) return "start_time must be HH:MM.";
    out.start_time = v;
  }
  if (body?.duration_min !== undefined) {
    const n = Number(body.duration_min);
    if (!Number.isInteger(n) || n < 1 || n > 600) return "duration_min must be a whole number of minutes between 1 and 600.";
    out.duration_min = n;
  }
  if (body?.topics !== undefined) out.topics = asTrimmedString(body.topics).slice(0, 2000) || null;
  return out;
}

export async function GET(request: Request) {
  const guard = await requireApiAuth({ allowedRoles: ["admin", "group"], allowMockRead: true });
  if (!guard.ok) return guard.response;

  if (guard.mode === "mock") return apiOk({ mode: "mock", tests: [] });

  const schoolId = guard.profile.school_id;
  if (!schoolId) return apiError("No school scope assigned.", 400);

  const url = new URL(request.url);
  const campusFilter = url.searchParams.get("campusId");

  let query = guard.supabase
    .from("tests")
    .select(COLS)
    .eq("school_id", schoolId)
    .order("test_date", { ascending: true });

  if (guard.profile.role === "group") {
    if (campusFilter) query = query.eq("campus_id", campusFilter);
  } else {
    if (!guard.profile.campus_id) return apiError("Campus scope missing.", 403);
    query = query.eq("campus_id", guard.profile.campus_id);
  }
  const sessionId = await currentSessionId(guard.supabase, schoolId);
  if (sessionId) query = query.eq("session_id", sessionId);

  const { data, error } = await query;
  if (error) return apiError(error.message, 500);
  return apiOk({ mode: "supabase", tests: data ?? [] });
}

interface CreateTestPayload {
  class_name?: unknown;
  subject?: unknown;
  title?: unknown;
  test_date?: unknown;
  total_marks?: unknown;
}

export async function POST(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["admin"],
    allowMockRead: false,
    requireWritable: true,
  });
  if (!guard.ok) return guard.response;

  const schoolId = guard.profile.school_id;
  const campusId = guard.profile.campus_id;
  if (!schoolId || !campusId) return apiError("Campus scope missing.", 403);

  if (!(await schoolModuleOn(guard.supabase, schoolId, "testsched"))) return apiError(OFF, 403);

  const body = await parseJsonBody<CreateTestPayload>(request);
  if (!body) return apiError("Invalid JSON payload.", 400);
  const details = detailPatch(body as Record<string, unknown>);
  if (typeof details === "string") return apiError(details, 400);

  const className = asTrimmedString(body.class_name);
  const subject = asTrimmedString(body.subject);
  const title = asTrimmedString(body.title);
  const date = asTrimmedString(body.test_date);
  const marks = Number(body.total_marks);

  if (!className || !subject || !title) return apiError("class_name, subject and title are required.", 400);
  if (!isValidIsoDate(date)) return apiError("test_date must be YYYY-MM-DD.", 400);
  if (!Number.isInteger(marks) || marks < 1 || marks > 200) {
    return apiError("total_marks must be an integer between 1 and 200.", 400);
  }

  const { data: session } = await guard.supabase
    .from("academic_sessions")
    .select("id")
    .eq("school_id", schoolId)
    .order("is_default", { ascending: false })
    .order("start_date", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!session?.id) return apiError("No academic session is configured for this school.", 400);

  const slot = details as { start_time?: string; duration_min?: number };
  const taken = await takenSlotError(guard.supabase, { schoolId, campusId, className: className.slice(0, 40), date: date, time: slot.start_time, dur: slot.duration_min });
  if (taken) return apiError(taken, 409);

  const { data, error } = await guard.supabase
    .from("tests")
    .insert({
      school_id: schoolId,
      campus_id: campusId,
      session_id: session.id,
      class_name: className.slice(0, 40),
      subject: subject.slice(0, 40),
      title: title.slice(0, 120),
      test_date: date,
      total_marks: marks,
      status: "Scheduled",
      ...details,
    })
    .select(COLS)
    .single();

  if (error) return apiError(error.message, 500);
  return apiOk({ test: data }, 201);
}

interface UpdateTestPayload {
  id?: unknown;
  class_name?: unknown;
  subject?: unknown;
  title?: unknown;
  test_date?: unknown;
  total_marks?: unknown;
}

export async function PATCH(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["admin"],
    allowMockRead: false,
    requireWritable: true,
  });
  if (!guard.ok) return guard.response;

  const schoolId = guard.profile.school_id;
  const campusId = guard.profile.campus_id;
  if (!schoolId || !campusId) return apiError("Campus scope missing.", 403);

  if (!(await schoolModuleOn(guard.supabase, schoolId, "testsched"))) return apiError(OFF, 403);

  const body = await parseJsonBody<UpdateTestPayload>(request);
  const id = asTrimmedString(body?.id);
  if (!id) return apiError("Test id is required.", 400);
  if (!UUID_RE.test(id)) return apiError("Test not found for your campus.", 404);

  const details = detailPatch(body as Record<string, unknown> | null);
  if (typeof details === "string") return apiError(details, 400);
  const patch: Record<string, unknown> = { ...details };
  const className = asTrimmedString(body?.class_name);
  const subject = asTrimmedString(body?.subject);
  const title = asTrimmedString(body?.title);
  const date = asTrimmedString(body?.test_date);
  if (className) patch.class_name = className.slice(0, 40);
  if (subject) patch.subject = subject.slice(0, 40);
  if (title) patch.title = title.slice(0, 120);
  if (date) {
    if (!isValidIsoDate(date)) return apiError("test_date must be YYYY-MM-DD.", 400);
    patch.test_date = date;
  }
  if (body?.total_marks !== undefined) {
    const marks = Number(body.total_marks);
    if (!Number.isInteger(marks) || marks < 1 || marks > 200) {
      return apiError("total_marks must be an integer between 1 and 200.", 400);
    }
    patch.total_marks = marks;
  }
  if (Object.keys(patch).length === 0) return apiError("Nothing to update.", 400);

  const moved = await movedSlotError(guard.supabase, { schoolId, campusId, id: id }, patch);
  if (moved) return apiError(moved, 409);

  const { data, error } = await guard.supabase
    .from("tests")
    .update(patch)
    .eq("id", id)
    .eq("school_id", schoolId)
    .eq("campus_id", campusId)
    .select(COLS)
    .maybeSingle();

  if (error) return apiError(error.message, 500);
  if (!data) return apiError("Test not found for your campus.", 404);
  return apiOk({ test: data });
}

export async function DELETE(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["admin"],
    allowMockRead: false,
    requireWritable: true,
  });
  if (!guard.ok) return guard.response;

  const schoolId = guard.profile.school_id;
  const campusId = guard.profile.campus_id;
  if (!schoolId || !campusId) return apiError("Campus scope missing.", 403);

  if (!(await schoolModuleOn(guard.supabase, schoolId, "testsched"))) return apiError(OFF, 403);

  const id = new URL(request.url).searchParams.get("id");
  if (!id) return apiError("Test id is required.", 400);
  if (!UUID_RE.test(id)) return apiError("Test not found for your campus.", 404);

  const { data, error } = await guard.supabase
    .from("tests")
    .delete()
    .eq("id", id)
    .eq("school_id", schoolId)
    .eq("campus_id", campusId)
    .select("id")
    .maybeSingle();

  if (error) return apiError(error.message, 500);
  if (!data) return apiError("Test not found for your campus.", 404);
  return apiOk({ deleted: id });
}
