import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { apiError, apiOk, asTrimmedString, fetchAllRows, isUuid, isValidIsoDate, parseJsonBody, requireApiAuth } from "@/lib/supabase/apiGuard";

/**
 * Student promotion (app-only). School Admin confirms a plan per campus and starts the new year,
 * the class teacher recommends. Every write is a database function from
 * migration 202612190001, which enforces the role, school, campus and status rules.
 */

type Row = Record<string, unknown>;

export async function GET() {
  const guard = await requireApiAuth({ allowedRoles: ["admin", "teacher"] });
  if (!guard.ok) return guard.response;
  const db = guard.supabase;
  const { role, school_id: schoolId, campus_id: campusId, id: userId } = guard.profile;
  if (!schoolId || !campusId) return apiError("Campus scope missing.", 403);

  const { data: session } = await db
    .from("academic_sessions")
    .select("id, name, start_date, end_date")
    .eq("school_id", schoolId)
    .eq("is_default", true)
    .maybeSingle();
  if (!session) return apiError("No current academic session is configured for this school.", 400);

  const scope = { school_id: schoolId, campus_id: campusId };

  const [students, classes, recs, batches, pending] = await Promise.all([
    fetchAllRows((from, to) =>
      (role === "teacher" ? createSupabaseAdminClient() : db).from("students").select("id, admission_no, full_name, class_name, roll_no, campus_id").match(scope).eq("is_active", true).order("id").range(from, to)
    ),
    db.from("classes_sections").select("grade, section, campus_id, teacher_id").match(scope).eq("session_id", session.id),
    fetchAllRows((from, to) =>
      db.from("promotion_recommendations").select("student_id, action, note").match(scope).eq("session_id", session.id).order("student_id").range(from, to)
    ),
    role === "teacher"
      ? Promise.resolve({ data: [], error: null })
      : db.from("promotion_batches").select("id, campus_id, status, reject_reason").match(scope).eq("session_id", session.id),
    role === "teacher" ? Promise.resolve({ data: [], error: null }) : db.rpc("sg_promotion_pending"),
  ]);
  if (students.error || classes.error || recs.error || batches.error || pending.error) {
    return apiError("Could not load the promotion data.", 500);
  }

  const classRows = (classes.data ?? []) as Row[];
  const label = (c: Row) => `${c.grade}-${c.section}`;
  let studentRows = (students.data ?? []) as Row[];
  if (role === "teacher") {
    const mine = new Set(classRows.filter((c) => c.teacher_id === userId).map(label));
    studentRows = studentRows.filter((s) => mine.has(String(s.class_name)));
  }

  const batchRows = (batches.data ?? []) as Row[];
  let items: Row[] = [];
  if (batchRows.length) {
    const res = await fetchAllRows((from, to) =>
      db.from("promotion_items").select("batch_id, student_id, from_class, action, to_class").in("batch_id", batchRows.map((b) => b.id as string)).order("student_id").range(from, to)
    );
    if (res.error) return apiError("Could not load the promotion plan.", 500);
    items = (res.data ?? []) as Row[];
  }

  // Unpaid challans are shown as a warning next to the student; they never block a decision.
  const unpaid: Record<string, number> = {};
  if (role !== "teacher") {
    const res = await fetchAllRows((from, to) => db.from("fee_challans").select("student_id").match(scope).neq("status", "Paid").order("id").range(from, to));
    if (res.error) return apiError("Could not load unpaid fees.", 500);
    for (const c of (res.data ?? []) as Row[]) unpaid[String(c.student_id)] = (unpaid[String(c.student_id)] ?? 0) + 1;
  }

  // Final Term totals per student: the screen turns them into a percentage and a default decision.
  const results: Record<string, { obtained: number; total: number; subjects: number }> = {};
  if (role !== "teacher") {
    const res = await fetchAllRows((from, to) =>
      db.from("exam_marks").select("student_id, obtained_marks, total_marks").match(scope).eq("session_id", session.id).eq("term", "Final Term").order("id").range(from, to)
    );
    if (res.error) return apiError("Could not load the exam results.", 500);
    for (const m of (res.data ?? []) as Row[]) {
      const t = (results[String(m.student_id)] ??= { obtained: 0, total: 0, subjects: 0 });
      t.obtained += Number(m.obtained_marks);
      t.total += Number(m.total_marks);
      t.subjects += 1;
    }
  }

  return apiOk({
    results,
    role,
    session,
    pendingCampuses: (pending.data ?? []) as string[],
    classes: classRows.map((c) => ({ name: label(c), campus_id: c.campus_id })),
    students: studentRows,
    recommendations: role === "teacher" ? ((recs.data ?? []) as Row[]).filter((r) => studentRows.some((s) => s.id === r.student_id)) : recs.data ?? [],
    batches: batchRows,
    items,
    unpaid,
  });
}

const STATUS_FOR: Record<string, number> = { "42501": 403, P0002: 404, "22023": 400, "22P02": 400 };

export async function POST(request: Request) {
  const guard = await requireApiAuth({ allowedRoles: ["admin", "teacher"], requireWritable: true });
  if (!guard.ok) return guard.response;

  const body = await parseJsonBody<Row>(request);
  if (!body) return apiError("Invalid JSON payload.", 400);
  const action = asTrimmedString(body.action);

  // Class teacher recommends many students at once; the database function checks each one.
  if (action === "recommend" && Array.isArray(body.items)) {
    const items = body.items as Row[];
    if (!items.length || items.length > 500 || items.some((i) => !i || !isUuid(i.student_id))) return apiError("Choose between 1 and 500 students.", 400);
    for (let i = 0; i < items.length; i += 20) {
      const done = await Promise.all(items.slice(i, i + 20).map((x) => guard.supabase.rpc("sg_promotion_recommend", { p_student: x.student_id, p_action: asTrimmedString(body.recommendation), p_note: asTrimmedString(x.note) || null })));
      const failed = done.find((r) => r.error)?.error;
      if (failed) {
        const status = STATUS_FOR[failed.code ?? ""];
        return status ? apiError(failed.message, status) : apiError("Could not save all recommendations. Try again.", 500);
      }
    }
    return apiOk({ result: items.length });
  }

  let call: [string, Row];
  switch (action) {
    case "recommend": {
      if (!isUuid(body.student_id)) return apiError("student_id is required.", 400);
      call = ["sg_promotion_recommend", { p_student: body.student_id, p_action: asTrimmedString(body.recommendation), p_note: asTrimmedString(body.note) || null }];
      break;
    }
    case "save":
    case "submit": {
      if (!Array.isArray(body.items) || body.items.some((i) => !i || !isUuid((i as Row).student_id))) return apiError("items must be a list of student decisions.", 400);
      call = ["sg_promotion_save", { p_items: body.items, p_submit: action === "submit" }];
      break;
    }
    case "reopen":
      call = ["sg_promotion_reopen", {}];
      break;
    case "move_to_alumni": {
      const ids = body.student_ids;
      if (!Array.isArray(ids) || !ids.length || ids.some((id) => !isUuid(id))) return apiError("Choose at least one student.", 400);
      call = ["sg_alumni_move", { p_students: ids, p_action: asTrimmedString(body.outcome) }];
      break;
    }
    case "move_back": {
      if (!isUuid(body.student_id)) return apiError("student_id is required.", 400);
      call = ["sg_alumni_restore", { p_student: body.student_id }];
      break;
    }
    case "start_year": {
      const start = asTrimmedString(body.start_date);
      const end = asTrimmedString(body.end_date);
      if (!isValidIsoDate(start) || !isValidIsoDate(end)) return apiError("Enter the start and end date of the new session.", 400);
      call = ["sg_promotion_start_year", { p_name: asTrimmedString(body.name), p_start: start, p_end: end }];
      break;
    }
    default:
      return apiError("Unknown action.", 400);
  }

  const { data, error } = await guard.supabase.rpc(call[0], call[1]);
  if (error) {
    const status = STATUS_FOR[error.code ?? ""];
    return status ? apiError(error.message, status) : apiError("Could not save the promotion. Try again.", 500);
  }
  return apiOk({ result: data ?? null });
}
