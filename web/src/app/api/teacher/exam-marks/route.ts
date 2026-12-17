import { currentSessionId } from "@/lib/supabase/currentSession";
import {
  apiError,
  apiOk,
  parseJsonBody,
  requireApiAuth,
} from "@/lib/supabase/apiGuard";

function computeGrade(obtained: number, total: number): string {
  const pct = total > 0 ? (obtained / total) * 100 : 0;
  if (pct >= 90) return "A+";
  if (pct >= 80) return "A";
  if (pct >= 70) return "B";
  if (pct >= 60) return "C";
  if (pct >= 50) return "D";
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

  let query = guard.supabase
    .from("exam_marks")
    .select("*, students(id, admission_no, full_name, class_name)")
    .eq("school_id", schoolId)
    .order("updated_at", { ascending: false });

  if (guard.profile.role === "group") {
    if (campusFilter) query = query.eq("campus_id", campusFilter);
  } else {
    if (!guard.profile.campus_id) return apiError("Campus scope missing.", 403);
    query = query.eq("campus_id", guard.profile.campus_id);
  }

  if (term) query = query.eq("term", term);
  if (subject) query = query.eq("subject", subject);
  if (studentId) query = query.eq("student_id", studentId);

  const sessionId = await currentSessionId(guard.supabase, schoolId);
  if (sessionId) query = query.eq("session_id", sessionId);

  const { data, error } = await query.limit(5000);
  if (error) return apiError(error.message, 500);
  return apiOk({ mode: "supabase", marks: data ?? [] });
}

interface MarkEntryInput {
  student_id?: string;
  obtained_marks?: number;
  total_marks?: number;
  remark?: string | null;
}

interface SaveMarksPayload {
  term?: string;
  subject?: string;
  entries?: MarkEntryInput[];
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

  const body = await parseJsonBody<SaveMarksPayload>(request);
  if (!body) return apiError("Invalid JSON payload.", 400);

  const term = body.term?.trim() || "Term 2";
  const subject = body.subject?.trim() ?? "";

  if (!subject) return apiError("subject is required.", 400);
  if (!Array.isArray(body.entries) || body.entries.length === 0) {
    return apiError("entries must be a non-empty array.", 400);
  }
  if (body.entries.length > 200) {
    return apiError("Maximum 200 mark entries per request.", 400);
  }

  for (const entry of body.entries) {
    if (!entry?.student_id?.trim()) {
      return apiError("Each entry requires student_id.", 400);
    }
    const total = Number(entry.total_marks ?? 100);
    const obtained = Number(entry.obtained_marks);
    if (!Number.isFinite(total) || total <= 0 || total > 1000) {
      return apiError("total_marks must be between 1 and 1000.", 400);
    }
    if (!Number.isFinite(obtained) || obtained < 0 || obtained > total) {
      return apiError("obtained_marks must be between 0 and total_marks.", 400);
    }
  }

  const { data: session, error: sessErr } = await guard.supabase
    .from("academic_sessions")
    .select("id")
    .eq("school_id", schoolId)
    .eq("is_default", true)
    .limit(1)
    .single();

  if (sessErr || !session) return apiError("Active academic session not found.", 400);

  // Verify every student belongs to caller's school & campus
  const requestedIds = Array.from(new Set(body.entries.map((e) => e.student_id!.trim())));
  const { data: validStudents, error: stuErr } = await guard.supabase
    .from("students")
    .select("id")
    .eq("school_id", schoolId)
    .eq("campus_id", campusId)
    .in("id", requestedIds);

  if (stuErr) return apiError(stuErr.message, 500);
  if ((validStudents ?? []).length !== requestedIds.length) {
    return apiError(
      "One or more student_id values do not belong to your campus.",
      403
    );
  }

  // Deduplicate by student_id (last entry wins) to avoid Postgres ON CONFLICT duplicate-row 500s
  const deduped = new Map<string, MarkEntryInput>();
  for (const e of body.entries) {
    deduped.set(e.student_id!.trim(), e);
  }

  const nowIso = new Date().toISOString();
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
      remark: e.remark?.trim().slice(0, 240) || null,
      updated_at: nowIso,
    };
  });

  const { data: saved, error: upErr } = await guard.supabase
    .from("exam_marks")
    .upsert(rows, { onConflict: "student_id,session_id,term,subject" })
    .select();

  if (upErr) return apiError(upErr.message, 500);
  return apiOk({ savedCount: (saved ?? []).length, marks: saved ?? [] }, 201);
}
