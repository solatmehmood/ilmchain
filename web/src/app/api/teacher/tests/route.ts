import {
  apiError,
  apiOk,
  isValidIsoDate,
  parseJsonBody,
  requireApiAuth,
} from "@/lib/supabase/apiGuard";

const ALLOWED_STATUSES = new Set(["Scheduled", "Completed"]);

export async function GET(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["teacher", "admin", "group"],
    allowMockRead: true,
  });
  if (!guard.ok) return guard.response;

  const url = new URL(request.url);
  const className = url.searchParams.get("className");
  const statusFilter = url.searchParams.get("status");
  const campusFilter = url.searchParams.get("campusId");

  if (guard.mode === "mock") {
    let rows = [
      {
        id: "tst-1",
        class_name: "Class One-A",
        subject: "Mathematics",
        test_date: "2026-12-12",
        title: "Chapter 5 Quiz",
        total_marks: 25,
        status: "Scheduled",
      },
    ];
    if (className && className !== "All") rows = rows.filter((t) => t.class_name === className);
    if (statusFilter && ALLOWED_STATUSES.has(statusFilter)) {
      rows = rows.filter((t) => t.status === statusFilter);
    }
    return apiOk({ mode: "mock", tests: rows });
  }

  const schoolId = guard.profile.school_id;
  if (!schoolId) return apiError("No school scope assigned.", 400);

  let query = guard.supabase
    .from("tests")
    .select("*")
    .eq("school_id", schoolId)
    .order("test_date", { ascending: false });

  if (guard.profile.role === "group") {
    if (campusFilter) query = query.eq("campus_id", campusFilter);
  } else {
    if (!guard.profile.campus_id) return apiError("Campus scope missing.", 403);
    query = query.eq("campus_id", guard.profile.campus_id);
  }

  if (className && className !== "All") query = query.eq("class_name", className);
  if (statusFilter && ALLOWED_STATUSES.has(statusFilter)) {
    query = query.eq("status", statusFilter);
  }

  const { data, error } = await query.limit(100);
  if (error) return apiError(error.message, 500);
  return apiOk({ mode: "supabase", tests: data ?? [] });
}

interface CreateTestPayload {
  class_name?: string;
  subject?: string;
  test_date?: string;
  title?: string;
  total_marks?: number;
}

export async function POST(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["teacher", "admin"],
    allowMockRead: false,
    requireWritable: true,
  });
  if (!guard.ok) return guard.response;

  const schoolId = guard.profile.school_id;
  const campusId = guard.profile.campus_id;
  if (!schoolId || !campusId) return apiError("Campus scope missing.", 403);

  const body = await parseJsonBody<CreateTestPayload>(request);
  if (!body) return apiError("Invalid JSON payload.", 400);

  const className = body.class_name?.trim() ?? "";
  const subject = body.subject?.trim() ?? "";
  const testDate = body.test_date?.trim() ?? "";
  const title = body.title?.trim() ?? "";
  const totalMarks = Number(body.total_marks ?? 0);

  if (!className || !subject || !title) {
    return apiError("class_name, subject, and title are required.", 400);
  }
  if (!isValidIsoDate(testDate)) return apiError("test_date must be YYYY-MM-DD.", 400);
  if (!Number.isInteger(totalMarks) || totalMarks <= 0 || totalMarks > 1000) {
    return apiError("total_marks must be an integer between 1 and 1000.", 400);
  }

  const { data: session, error: sessErr } = await guard.supabase
    .from("academic_sessions")
    .select("id")
    .eq("school_id", schoolId)
    .eq("is_default", true)
    .limit(1)
    .single();

  if (sessErr || !session) return apiError("Active academic session not found.", 400);

  const { data, error } = await guard.supabase
    .from("tests")
    .insert({
      school_id: schoolId,
      campus_id: campusId,
      session_id: session.id,
      class_name: className.slice(0, 60),
      subject: subject.slice(0, 80),
      test_date: testDate,
      title: title.slice(0, 160),
      total_marks: totalMarks,
      status: "Scheduled",
    })
    .select()
    .single();

  if (error) return apiError(error.message, 500);
  return apiOk({ test: data }, 201);
}

interface UpdateTestPayload {
  id?: string;
  class_name?: string;
  subject?: string;
  test_date?: string;
  title?: string;
  total_marks?: number;
  status?: "Scheduled" | "Completed";
  avg_score?: number | null;
  pass_pct?: number | null;
}

export async function PATCH(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["teacher", "admin"],
    allowMockRead: false,
    requireWritable: true,
  });
  if (!guard.ok) return guard.response;

  const schoolId = guard.profile.school_id;
  const campusId = guard.profile.campus_id;
  if (!schoolId || !campusId) return apiError("Campus scope missing.", 403);

  const body = await parseJsonBody<UpdateTestPayload>(request);
  if (!body?.id) return apiError("id is required.", 400);

  const patch: Record<string, unknown> = {};
  if (body.class_name !== undefined) {
    const cls = typeof body.class_name === "string" ? body.class_name.trim() : "";
    if (!cls) return apiError("class_name cannot be empty.", 400);
    patch.class_name = cls.slice(0, 60);
  }
  if (body.subject !== undefined) {
    const sub = typeof body.subject === "string" ? body.subject.trim() : "";
    if (!sub) return apiError("subject cannot be empty.", 400);
    patch.subject = sub.slice(0, 80);
  }
  if (body.test_date !== undefined) {
    const dt = typeof body.test_date === "string" ? body.test_date.trim() : "";
    if (!isValidIsoDate(dt)) return apiError("test_date must be YYYY-MM-DD.", 400);
    patch.test_date = dt;
  }
  if (body.title !== undefined) {
    const ttl = typeof body.title === "string" ? body.title.trim() : "";
    if (!ttl) return apiError("title cannot be empty.", 400);
    patch.title = ttl.slice(0, 160);
  }
  if (body.total_marks !== undefined) {
    if (typeof body.total_marks !== "number" || !Number.isInteger(body.total_marks) || body.total_marks <= 0 || body.total_marks > 1000) {
      return apiError("total_marks must be an integer between 1 and 1000.", 400);
    }
    patch.total_marks = body.total_marks;
  }
  if (body.status !== undefined) {
    if (!ALLOWED_STATUSES.has(body.status)) return apiError("Invalid status.", 400);
    patch.status = body.status;
  }
  if (body.avg_score !== undefined) {
    if (
      body.avg_score !== null &&
      (typeof body.avg_score !== "number" || !Number.isFinite(body.avg_score) || body.avg_score < 0 || body.avg_score > 1000)
    ) {
      return apiError("avg_score must be a number between 0 and 1000 or null.", 400);
    }
    patch.avg_score = body.avg_score;
  }
  if (body.pass_pct !== undefined) {
    if (
      body.pass_pct !== null &&
      (typeof body.pass_pct !== "number" || !Number.isFinite(body.pass_pct) || body.pass_pct < 0 || body.pass_pct > 100)
    ) {
      return apiError("pass_pct must be a number between 0 and 100 or null.", 400);
    }
    patch.pass_pct = body.pass_pct;
  }

  if (Object.keys(patch).length === 0) return apiError("No valid fields provided.", 400);

  const { data, error } = await guard.supabase
    .from("tests")
    .update(patch)
    .eq("id", body.id)
    .eq("school_id", schoolId)
    .eq("campus_id", campusId)
    .select()
    .single();

  if (error) {
    if (error.code === "PGRST116") return apiError("Test not found.", 404);
    return apiError(error.message, 500);
  }
  return apiOk({ test: data });
}
