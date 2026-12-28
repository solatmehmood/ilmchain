import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { currentSessionId } from "@/lib/supabase/currentSession";
import {
  apiError,
  apiOk,
  fetchAllRows,
  parseJsonBody,
  requireApiAuth,
  isUuid,
} from "@/lib/supabase/apiGuard";
import { teacherClassIds, runningSession, studentWriteError, subjectExists } from "@/lib/supabase/teacherScope";

const TERMS = new Set(["First Term", "Mid-Term", "Final Term"]);

function computeGrade(obtained: number, total: number): string {
  const pct = total > 0 ? (obtained / total) * 100 : 0;
  if (pct >= 90) return "A+";
  if (pct >= 80) return "A";
  if (pct >= 70) return "B";
  if (pct >= 60) return "C";
  if (pct >= 40) return "D";
  return "F";
}

export async function GET(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["teacher", "admin", "group"],
    allowMockRead: true,
  });
  if (!guard.ok) return guard.response;

  const url = new URL(request.url);
  const term = url.searchParams.get("term");
  const subject = url.searchParams.get("subject");
  const studentId = url.searchParams.get("studentId");
  const campusFilter = url.searchParams.get("campusId");
  if (guard.mode !== "mock" && [studentId, campusFilter].some((x) => x && !isUuid(x))) return apiError("Invalid id.", 400);

  if (guard.mode === "mock") {
    let rows = [
      {
        id: "mk-1",
        student_id: "stu-1",
        term: "Term 2",
        subject: "Mathematics",
        obtained_marks: 92,
        total_marks: 100,
        grade: "A+",
        remark: "Excellent analytical skills.",
      },
    ];
    if (term) rows = rows.filter((m) => m.term === term);
    if (subject) rows = rows.filter((m) => m.subject === subject);
    if (studentId) rows = rows.filter((m) => m.student_id === studentId);
    return apiOk({ mode: "mock", marks: rows });
  }

  const schoolId = guard.profile.school_id;
  if (!schoolId) return apiError("No school scope assigned.", 400);
  if (guard.profile.offModules.includes("exams")) return apiOk({ mode: "supabase", marks: [] });

  // A teacher has no direct read on students, which the embed needs; school and campus are filtered below.
  const readDb = guard.profile.role === "teacher" ? createSupabaseAdminClient() : guard.supabase;
  const isGroup = guard.profile.role === "group";
  if (!isGroup && !guard.profile.campus_id) return apiError("Campus scope missing.", 403);
  const sessionId = await currentSessionId(guard.supabase, schoolId);

  // The project caps one response at 1000 rows (max_rows): read the campus page by page with a unique order.
  // A class teacher reads only the registers and marks of their own classes (owner decision 2026-12-21).
  const teacherIds = guard.profile.role === "teacher" ? await teacherClassIds(guard.supabase, guard.profile, sessionId) : null;
  if (teacherIds && teacherIds.length === 0) return apiOk({ mode: "supabase", marks: [] });
  const build = () => {
    let q = readDb
      .from("exam_marks")
      .select(teacherIds ? "*, students!inner(id, admission_no, full_name, class_name, class_id)" : "*, students(id, admission_no, full_name, class_name)")
      .eq("school_id", schoolId);
    if (isGroup) {
      if (campusFilter) q = q.eq("campus_id", campusFilter);
    } else {
      q = q.eq("campus_id", guard.profile.campus_id as string);
    }
    if (term) q = q.eq("term", term);
    if (subject) q = q.eq("subject", subject);
    if (studentId) q = q.eq("student_id", studentId);
    if (sessionId) q = q.eq("session_id", sessionId);
    if (teacherIds) q = q.in("students.class_id", teacherIds);
    return q;
  };
  const { data, error } = await fetchAllRows((from, to) =>
    build().order("updated_at", { ascending: false }).order("id").range(from, to)
  );
  if (error) return apiError(error.message, 500);
  return apiOk({ mode: "supabase", marks: data ?? [] });
}

interface MarkEntryInput {
  student_id?: string;
  obtained_marks?: number;
  total_marks?: number;
  written_marks?: number;
  practical_marks?: number;
  remark?: string | null;
}

interface SaveMarksPayload {
  term?: string;
  subject?: string;
  entries?: MarkEntryInput[];
  /** Students whose saved mark was emptied on the sheet. */
  clear?: string[];
}

export async function POST(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["teacher", "admin"],
    allowMockRead: false,
    requireWritable: true,
    feature: "exams",
  });
  if (!guard.ok) return guard.response;

  const schoolId = guard.profile.school_id;
  const campusId = guard.profile.campus_id;
  if (!schoolId || !campusId) return apiError("Campus scope missing.", 403);

  const body = await parseJsonBody<SaveMarksPayload>(request);
  if (!body) return apiError("Invalid JSON payload.", 400);

  const term = body.term?.trim() ?? "";
  if (!TERMS.has(term)) return apiError("term must be First Term, Mid-Term or Final Term.", 400);
  const subject = body.subject?.trim() ?? "";

  if (!subject) return apiError("subject is required.", 400);
  const clear = Array.isArray(body.clear) ? Array.from(new Set(body.clear.filter((id) => isUuid(id)))) : [];
  if (!Array.isArray(body.entries) || (body.entries.length === 0 && !clear.length)) {
    return apiError("entries must be a non-empty array.", 400);
  }
  if (body.entries.length > 200 || clear.length > 200) {
    return apiError("Maximum 200 mark entries per request.", 400);
  }

  for (const entry of body.entries) {
    if (!entry?.student_id?.trim()) {
      return apiError("Each entry requires student_id.", 400);
    }
    const total = Number(entry.total_marks ?? 100);
    const obtained = typeof entry.obtained_marks === "number" ? entry.obtained_marks : NaN;
    for (const part of [entry.written_marks, entry.practical_marks]) {
      if (part !== undefined && (typeof part !== "number" || !Number.isFinite(part) || part < 0 || part > total)) {
        return apiError("written_marks and practical_marks must be numbers between 0 and total_marks.", 400);
      }
    }
    if ((entry.written_marks === undefined) !== (entry.practical_marks === undefined) || (entry.written_marks !== undefined && Math.abs(entry.written_marks + entry.practical_marks! - obtained) > 0.01)) {
      return apiError("written_marks and practical_marks must be sent together and add up to obtained_marks.", 400);
    }
    if (!Number.isFinite(total) || total <= 0 || total > 1000) {
      return apiError("total_marks must be between 1 and 1000.", 400);
    }
    if (!Number.isFinite(obtained) || obtained < 0 || obtained > total) {
      return apiError("obtained_marks must be between 0 and total_marks.", 400);
    }
  }

  if (!(await subjectExists(guard.profile, subject))) return apiError("subject is not one of your school's subjects.", 400);
  const session = await runningSession(guard.supabase, schoolId);
  if (!session) return apiError("Active academic session not found.", 400);

  const requestedIds = Array.from(new Set([...body.entries.map((e) => e.student_id!.trim()), ...clear]));
  const denied = await studentWriteError(guard.supabase, guard.profile, session.id, requestedIds, "enter marks");
  if (denied) return apiError(denied, 403);

  // Deduplicate by student_id (last entry wins) to avoid Postgres ON CONFLICT duplicate-row 500s
  const deduped = new Map<string, MarkEntryInput>();
  for (const e of body.entries) {
    deduped.set(e.student_id!.trim(), e);
  }

  const nowIso = new Date().toISOString();
  const anyRemark = body.entries.some((e) => e.remark !== undefined);
  const rows = Array.from(deduped.entries()).map(([sid, e]) => {
    const total = Number(e.total_marks ?? 100);
    const obtained = Number(e.obtained_marks);
    return {
      school_id: schoolId,
      campus_id: campusId,
      session_id: session.id,
      student_id: sid,
      term: term.slice(0, 40),
      subject: subject.slice(0, 80),
      obtained_marks: obtained,
      total_marks: total,
      grade: computeGrade(obtained, total),
      written_marks: e.written_marks ?? null,
      practical_marks: e.practical_marks ?? null,
      // Only touch the remark when the caller sent one: a marks save must not erase it.
      ...(anyRemark ? { remark: e.remark?.trim().slice(0, 240) || null } : {}),
      updated_at: nowIso,
    };
  });

  let saved: unknown[] = [];
  if (rows.length) {
    const up = await guard.supabase.from("exam_marks").upsert(rows, { onConflict: "student_id,session_id,term,subject" }).select();
    if (up.error) return apiError(up.error.message, 500);
    saved = up.data ?? [];
  }
  if (clear.length) {
    const { error } = await guard.supabase.from("exam_marks").delete().eq("session_id", session.id).eq("term", term).eq("subject", subject).in("student_id", clear);
    if (error) return apiError(error.message, 500);
  }

  return apiOk({ savedCount: saved.length, marks: saved }, 201);
}
