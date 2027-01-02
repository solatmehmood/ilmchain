import { campusEvents } from "@/lib/supabase/calendarEvents";
import { isOffType, offDay } from "@/lib/calendar/offDays";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { currentSessionId } from "@/lib/supabase/currentSession";
import {
  apiError,
  apiOk,
  fetchAllRows,
  isValidIsoDate,
  parseJsonBody,
  requireApiAuth,
  isUuid,
  isValidMonth,
} from "@/lib/supabase/apiGuard";
import { getAppToday } from "@/lib/config/demoDate";
import { earliestRegisterDate, runningSession, studentWriteError, teacherClassIds } from "@/lib/supabase/teacherScope";

const ALLOWED_ATT_STATUSES = new Set(["Present", "Absent", "Late"]);

export async function GET(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["teacher", "admin", "group"],
    allowMockRead: true,
  });
  if (!guard.ok) return guard.response;
  if (guard.profile?.offModules.includes("attendance")) return apiOk({ mode: "supabase", attendance: [] });

  const url = new URL(request.url);
  const attDate = url.searchParams.get("date");
  const month = url.searchParams.get("month");
  const studentId = url.searchParams.get("studentId");
  const campusFilter = url.searchParams.get("campusId");
  if (guard.mode !== "mock") {
    if ([studentId, campusFilter].some((x) => x && !isUuid(x))) return apiError("Invalid id.", 400);
    if (attDate && !isValidIsoDate(attDate)) return apiError("date must be YYYY-MM-DD.", 400);
    if (month && !isValidMonth(month)) return apiError("month must be YYYY-MM.", 400);
  }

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

  // A teacher has no direct read on students, which the embed needs; school and campus are filtered below.
  const readDb = guard.profile.role === "teacher" ? createSupabaseAdminClient() : guard.supabase;
  const sessionId = await currentSessionId(guard.supabase, schoolId);
  const isGroup = guard.profile.role === "group";
  if (!isGroup && !guard.profile.campus_id) return apiError("Campus scope missing.", 403);

  let monthRange: [string, string] | null = null;
  if (month) {
    if (!/^\d{4}-\d{2}$/.test(month)) return apiError("month must be YYYY-MM.", 400);
    const [y, m] = month.split("-").map(Number) as [number, number];
    if (m < 1 || m > 12) return apiError("month must be YYYY-MM with month 01-12.", 400);
    monthRange = [`${month}-01`, new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10)];
  } else if (attDate && !isValidIsoDate(attDate)) {
    return apiError("date must be YYYY-MM-DD.", 400);
  }

  // One response is capped at the project's max_rows (1000), so a campus-wide month or day must be read page by page.
  // A class teacher reads only the registers and marks of their own classes (owner decision 2026-12-21).
  const teacherIds = guard.profile.role === "teacher" ? await teacherClassIds(guard.supabase, guard.profile, sessionId) : null;
  if (teacherIds && teacherIds.length === 0) return apiOk({ mode: "supabase", attendance: [] });
  const build = () => {
    let q = readDb
      .from("attendance")
      .select(teacherIds ? "*, students!inner(id, admission_no, full_name, class_name, class_id)" : "*, students(id, admission_no, full_name, class_name)")
      .eq("school_id", schoolId);
    if (isGroup) {
      if (campusFilter) q = q.eq("campus_id", campusFilter);
    } else {
      q = q.eq("campus_id", guard.profile.campus_id as string);
    }
    if (monthRange) q = q.gte("att_date", monthRange[0]).lte("att_date", monthRange[1]);
    else if (attDate) q = q.eq("att_date", attDate);
    if (studentId) q = q.eq("student_id", studentId);
    // A month the admin asks for may belong to an earlier session; the dates already bound it.
    if (sessionId && !(monthRange && guard.profile.role === "admin")) q = q.eq("session_id", sessionId);
    if (teacherIds) q = q.in("students.class_id", teacherIds);
    return q;
  };
  const { data, error } = await fetchAllRows((from, to) =>
    build().order("att_date", { ascending: false }).order("id").range(from, to)
  );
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
    feature: "attendance",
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

  const session = await runningSession(guard.supabase, schoolId);
  if (!session) return apiError("Active academic session not found.", 400);
  if (attDate > getAppToday()) return apiError("Attendance cannot be marked for a future date.", 400);
  if (attDate < earliestRegisterDate(session)) return apiError("That date is before the current academic session.", 400);

  const requestedIds = Array.from(new Set(body.entries.map((e) => e.student_id!.trim())));
  const denied = await studentWriteError(guard.supabase, guard.profile, session.id, requestedIds, "mark attendance");
  if (denied) return apiError(denied, 403);

  const closed = (await campusEvents(schoolId, campusId)).filter((e) => e.date === attDate && isOffType(e.type));
  if (closed.length) {
    const { data: kids, error: kidsErr } = await createSupabaseAdminClient().from("students").select("class_name").eq("school_id", schoolId).in("id", requestedIds);
    if (kidsErr) return apiError("Could not check the school calendar.", 500);
    const off = (kids ?? []).map((k) => offDay(closed, attDate, String(k.class_name))).find(Boolean);
    if (off) return apiError(`${off.title} (${off.type}): attendance is not marked on this day.`, 409);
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

  const absentCount = rows.filter((r) => r.status === "Absent").length;

  return apiOk(
    {
      savedCount: (saved ?? []).length,
      attendance: saved ?? [],
      absentCount,
    },
    201
  );
}
