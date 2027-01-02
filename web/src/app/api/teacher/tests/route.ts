import { ocState } from "@/lib/utils/onlineClassState";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { currentSessionId } from "@/lib/supabase/currentSession";
import { movedSlotError, takenSlotError } from "@/lib/supabase/testSlot";
import {
  apiError,
  apiOk,
  isValidIsoDate,
  parseJsonBody,
  requireApiAuth,
} from "@/lib/supabase/apiGuard";
import { getAppToday, appTime } from "@/lib/config/demoDate";
import { isUuid } from "@/lib/supabase/apiGuard";
import { classExists, runningSession, teacherClassError, teacherClassNames } from "@/lib/supabase/teacherScope";

const ALLOWED_STATUSES = new Set(["Scheduled", "Completed"]);

/** Optional schedule details (columns from migration 202612170001). Returns a column patch or an error message. */
function detailPatch(body: object): Record<string, unknown> | string {
  const b = body as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  if (b.test_type !== undefined) {
    const v = typeof b.test_type === "string" ? b.test_type.trim() : "";
    if (!v || v.length > 40) return "test_type must be 1 to 40 characters.";
    out.test_type = v;
  }
  if (b.start_time !== undefined) {
    if (typeof b.start_time !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(b.start_time)) return "start_time must be HH:MM.";
    out.start_time = b.start_time;
  }
  if (b.duration_min !== undefined) {
    const n = b.duration_min;
    if (typeof n !== "number" || !Number.isInteger(n) || n < 1 || n > 600) return "Duration must be a whole number of minutes between 1 and 600.";
    out.duration_min = n;
  }
  if (b.topics !== undefined) {
    if (typeof b.topics !== "string") return "topics must be text.";
    if (b.topics.trim().length > 2000) return "Syllabus topics must be 2000 characters or fewer.";
    out.topics = b.topics.trim() || null;
  }
  return out;
}

export async function GET(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["teacher", "admin", "group"],
    allowMockRead: true,
  });
  if (!guard.ok) return guard.response;
  if (guard.profile?.offModules.includes("testsched")) return apiOk({ mode: "supabase", tests: [] });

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
    .select("*, test_marks(count)")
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

  const sessionId = await currentSessionId(guard.supabase, schoolId);
  if (sessionId) query = query.eq("session_id", sessionId);
  if (guard.profile.role === "teacher") {
    const mine = await teacherClassNames(guard.supabase, guard.profile, sessionId);
    query = query.or([`created_by.eq.${guard.profile.id}`, ...(mine.length ? [`class_name.in.(${mine.map((c) => `"${c.replace(/["\\]/g, "")}"`).join(",")})`] : [])].join(","));
  }

  const { data, error } = await query.limit(1000);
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
    feature: "testsched",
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
  if (title.length > 160) return apiError("Title must be 160 characters or fewer.", 400);
  if (!isValidIsoDate(testDate)) return apiError("test_date must be YYYY-MM-DD.", 400);
  const details = detailPatch(body);
  if (typeof details === "string") return apiError(details, 400);
  if (!Number.isInteger(totalMarks) || totalMarks <= 0 || totalMarks > 1000) {
    return apiError("total_marks must be an integer between 1 and 1000.", 400);
  }

  if (testDate < getAppToday()) return apiError("Tests can only be scheduled from today onwards.", 400);
  const session = await runningSession(guard.supabase, schoolId);
  if (!session) return apiError("Active academic session not found.", 400);
  if (!(await classExists(guard.supabase, campusId, session.id, className))) return apiError("class_name is not a class of your campus.", 400);
  const notMine = await teacherClassError(guard.supabase, guard.profile, session.id, className);
  if (notMine) return apiError(notMine, 403);

  const slot = details as { start_time?: string; duration_min?: number };
  const taken = await takenSlotError(guard.supabase, { schoolId, campusId, className: className.slice(0, 60), date: testDate, time: slot.start_time, dur: slot.duration_min });
  if (taken) return apiError(taken, 409);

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
      created_by: guard.profile.id,
      ...details,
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
    feature: "testsched",
  });
  if (!guard.ok) return guard.response;

  const schoolId = guard.profile.school_id;
  const campusId = guard.profile.campus_id;
  if (!schoolId || !campusId) return apiError("Campus scope missing.", 403);

  const body = await parseJsonBody<UpdateTestPayload>(request);
  if (!body?.id) return apiError("id is required.", 400);
  if (!isUuid(body.id)) return apiError("id must be a valid id.", 400);

  const details = detailPatch(body);
  if (typeof details === "string") return apiError(details, 400);
  const patch: Record<string, unknown> = { ...details };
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
    if (ttl.length > 160) return apiError("Title must be 160 characters or fewer.", 400);
    patch.title = ttl;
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

  // avg_score is stored as marks out of total_marks, so it can never exceed the (new or stored) total.
  if (typeof patch.avg_score === "number") {
    let total = typeof patch.total_marks === "number" ? patch.total_marks : null;
    if (total === null) {
      const { data: row } = await guard.supabase.from("tests").select("total_marks").eq("id", body.id).eq("school_id", schoolId).eq("campus_id", campusId).maybeSingle();
      total = typeof row?.total_marks === "number" ? row.total_marks : null;
    }
    if (total !== null && patch.avg_score > total) return apiError(`Average score cannot be more than the total marks (${total}).`, 400);
  }

  if (typeof patch.class_name === "string") {
    const session = await runningSession(guard.supabase, schoolId);
    if (!session || !(await classExists(guard.supabase, campusId, session.id, patch.class_name))) return apiError("class_name is not a class of your campus.", 400);
    const notMine = await teacherClassError(guard.supabase, guard.profile, session.id, patch.class_name);
    if (notMine) return apiError(notMine, 403);
  }

  if (patch.test_date !== undefined || patch.total_marks !== undefined || patch.class_name !== undefined) {
    const { data: old } = await guard.supabase.from("tests").select("test_date, class_name, test_marks(obtained)").eq("id", body.id).eq("school_id", schoolId).eq("campus_id", campusId).maybeSingle();
    if (old) {
      const got = ((old.test_marks ?? []) as Array<{ obtained: number }>).map((m) => Number(m.obtained));
      if (typeof patch.test_date === "string" && patch.test_date !== old.test_date && patch.test_date < getAppToday()) return apiError("A test cannot be moved to a past date.", 400);
      if (typeof patch.total_marks === "number" && got.some((n) => n > (patch.total_marks as number))) return apiError(`A student already has ${Math.max(...got)} marks, so the total cannot be lower.`, 409);
      if (typeof patch.class_name === "string" && patch.class_name !== old.class_name && got.length) return apiError("This test has marks, so its class cannot be changed.", 409);
    }
  }

  const moved = await movedSlotError(guard.supabase, { schoolId, campusId, id: body.id }, patch);
  if (moved) return apiError(moved, 409);

  let update = guard.supabase.from("tests").update(patch).eq("id", body.id).eq("school_id", schoolId).eq("campus_id", campusId);
  if (guard.profile.role === "teacher") update = update.eq("created_by", guard.profile.id);
  const { data, error } = await update.select().single();

  if (error) {
    if (error.code === "PGRST116") return apiError("Test not found.", 404);
    return apiError(error.message, 500);
  }
  return apiOk({ test: data });
}

export async function DELETE(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["teacher", "admin"],
    allowMockRead: false,
    requireWritable: true,
    feature: "testsched",
  });
  if (!guard.ok) return guard.response;

  const schoolId = guard.profile.school_id;
  const campusId = guard.profile.campus_id;
  if (!schoolId || !campusId) return apiError("Campus scope missing.", 403);

  const id = new URL(request.url).searchParams.get("id");
  if (!isUuid(id)) return apiError("id must be a valid id.", 400);

  // A teacher cannot delete a completed test or one that already has marks: results would be lost.
  if (guard.profile.role === "teacher") {
    const db = createSupabaseAdminClient();
    const { data: own } = await db.from("tests").select("status, test_date, start_time, test_marks(count)").eq("id", id!).eq("school_id", schoolId).eq("campus_id", campusId).eq("created_by", guard.profile.id).maybeSingle();
    if (!own) return apiError("Test not found or you do not have permission to remove it.", 404);
    if (own.status === "Completed" || ocState(String(own.test_date), String(own.start_time || "09:00"), 0, getAppToday(), appTime()) !== "Scheduled") return apiError("Only an upcoming test can be deleted.", 409);
    if ((own.test_marks as Array<{ count: number }>)?.[0]?.count) return apiError("This test has marks, so it cannot be deleted.", 409);
  }

  let query = guard.supabase.from("tests").delete().eq("id", id!).eq("school_id", schoolId).eq("campus_id", campusId);
  if (guard.profile.role === "teacher") query = query.eq("created_by", guard.profile.id);
  const { data, error } = await query.select("id");
  if (error) return apiError("Could not remove the test.", 500);
  if (!data?.length) return apiError("Test not found or you do not have permission to remove it.", 404);
  return apiOk({ deleted: true, id });
}
