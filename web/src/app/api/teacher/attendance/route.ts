import { currentSessionId } from "@/lib/supabase/currentSession";
import {
  apiError,
  apiOk,
  isValidIsoDate,
  parseJsonBody,
  requireApiAuth,
} from "@/lib/supabase/apiGuard";

const ALLOWED_ATT_STATUSES = new Set(["Present", "Absent", "Late"]);

export async function GET(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["teacher", "admin", "group"],
    allowMockRead: true,
  });
  if (!guard.ok) return guard.response;

  const url = new URL(request.url);
  const attDate = url.searchParams.get("date");
  const month = url.searchParams.get("month");
  const studentId = url.searchParams.get("studentId");
  const campusFilter = url.searchParams.get("campusId");

  if (guard.mode === "mock") {
    let rows = [
      {
        id: "att-1",
        student_id: "stu-1",
        att_date: "2026-12-08",
        status: "Present",
        note: null,
      },
      {
        id: "att-2",
        student_id: "stu-2",
        att_date: "2026-12-08",
        status: "Absent",
        note: "Family travel",
      },
    ];
    if (attDate) rows = rows.filter((r) => r.att_date === attDate);
    if (studentId) rows = rows.filter((r) => r.student_id === studentId);
    return apiOk({ mode: "mock", attendance: rows });
  }

  const schoolId = guard.profile.school_id;
  if (!schoolId) return apiError("No school scope assigned.", 400);

  let query = guard.supabase
    .from("attendance")
    .select("*, students(id, admission_no, full_name, class_name)")
    .eq("school_id", schoolId)
    .order("att_date", { ascending: false });

  if (guard.profile.role === "group") {
    if (campusFilter) query = query.eq("campus_id", campusFilter);
  } else {
    if (!guard.profile.campus_id) return apiError("Campus scope missing.", 403);
    query = query.eq("campus_id", guard.profile.campus_id);
  }

  if (month) {
    if (!/^\d{4}-\d{2}$/.test(month)) return apiError("month must be YYYY-MM.", 400);
    const [y, m] = month.split("-").map(Number) as [number, number];
    if (m < 1 || m > 12) return apiError("month must be YYYY-MM with month 01-12.", 400);
    const lastDay = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
    query = query.gte("att_date", `${month}-01`).lte("att_date", lastDay);
  } else if (attDate) {
    if (!isValidIsoDate(attDate)) return apiError("date must be YYYY-MM-DD.", 400);
    query = query.eq("att_date", attDate);
  }
  if (studentId) query = query.eq("student_id", studentId);

  const sessionId = await currentSessionId(guard.supabase, schoolId);
  if (sessionId) query = query.eq("session_id", sessionId);

  const { data, error } = await query.limit(month ? 5000 : 500);
  if (error) return apiError(error.message, 500);
  return apiOk({ mode: "supabase", attendance: data ?? [] });
}

interface AttendanceEntryInput {
  student_id?: string;
  status?: string;
  note?: string | null;
}

interface MarkAttendancePayload {
  att_date?: string;
  entries?: AttendanceEntryInput[];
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

  const body = await parseJsonBody<MarkAttendancePayload>(request);
  if (!body) return apiError("Invalid JSON payload.", 400);

  const attDate = body.att_date?.trim() ?? "";
  if (!isValidIsoDate(attDate)) {
    return apiError("att_date must be YYYY-MM-DD.", 400);
  }
  if (!Array.isArray(body.entries) || body.entries.length === 0) {
    return apiError("entries must be a non-empty array.", 400);
  }
  if (body.entries.length > 200) {
    return apiError("Maximum 200 attendance entries per request.", 400);
  }

  for (const entry of body.entries) {
    if (!entry?.student_id?.trim()) {
      return apiError("Each attendance entry requires student_id.", 400);
    }
    if (!entry.status || !ALLOWED_ATT_STATUSES.has(entry.status)) {
      return apiError(
        "Each attendance entry status must be Present, Late, or Absent.",
        400
      );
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

  // Verify every student_id belongs to caller's school & campus
  const requestedIds = Array.from(new Set(body.entries.map((e) => e.student_id!.trim())));
  const { data: validStudents, error: stuErr } = await guard.supabase
    .from("students")
    .select("id, full_name, guardian_phone")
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
  const deduped = new Map<string, AttendanceEntryInput>();
  for (const e of body.entries) {
    deduped.set(e.student_id!.trim(), e);
  }

  const rows = Array.from(deduped.entries()).map(([sid, e]) => ({
    school_id: schoolId,
    campus_id: campusId,
    session_id: session.id,
    student_id: sid,
    att_date: attDate,
    status: e.status!,
    note: e.note?.trim().slice(0, 240) || null,
    marked_by: guard.profile.id,
  }));

  const { data: saved, error: upErr } = await guard.supabase
    .from("attendance")
    .upsert(rows, { onConflict: "student_id,att_date" })
    .select();

  if (upErr) return apiError(upErr.message, 500);

  const absentStudentIds = new Set(
    rows.filter((r) => r.status === "Absent").map((r) => r.student_id)
  );
  const absentAlerts = (validStudents ?? []).filter((s) =>
    absentStudentIds.has(s.id)
  );

  return apiOk(
    {
      savedCount: (saved ?? []).length,
      attendance: saved ?? [],
      absentCount: absentAlerts.length,
    },
    201
  );
}
