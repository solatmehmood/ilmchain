import {
  apiError,
  apiOk,
  asTrimmedString,
  isValidIsoDate,
  parseJsonBody,
  requireApiAuth,
} from "@/lib/supabase/apiGuard";

/** School Admin test schedule. Columns the schema has: class_name, subject, title, test_date, total_marks, status. */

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
    .select("id, school_id, campus_id, class_name, subject, title, test_date, total_marks, avg_score, pass_pct, status")
    .eq("school_id", schoolId)
    .order("test_date", { ascending: true });

  if (guard.profile.role === "group") {
    if (campusFilter) query = query.eq("campus_id", campusFilter);
  } else {
    if (!guard.profile.campus_id) return apiError("Campus scope missing.", 403);
    query = query.eq("campus_id", guard.profile.campus_id);
  }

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

  const body = await parseJsonBody<CreateTestPayload>(request);
  if (!body) return apiError("Invalid JSON payload.", 400);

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
    })
    .select("id, school_id, campus_id, class_name, subject, title, test_date, total_marks, status")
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

  const body = await parseJsonBody<UpdateTestPayload>(request);
  const id = asTrimmedString(body?.id);
  if (!id) return apiError("Test id is required.", 400);

  const patch: Record<string, unknown> = {};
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

  const { data, error } = await guard.supabase
    .from("tests")
    .update(patch)
    .eq("id", id)
    .eq("school_id", schoolId)
    .eq("campus_id", campusId)
    .select("id, school_id, campus_id, class_name, subject, title, test_date, total_marks, status")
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

  const id = new URL(request.url).searchParams.get("id");
  if (!id) return apiError("Test id is required.", 400);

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
