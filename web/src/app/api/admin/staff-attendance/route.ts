import {
  apiError,
  apiOk,
  isValidIsoDate,
  parseJsonBody,
  requireApiAuth,
} from "@/lib/supabase/apiGuard";

const ALLOWED_STATUSES = new Set(["P", "A", "L", "Lv"]);

export async function GET(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["admin", "group"],
    allowMockRead: true,
  });
  if (!guard.ok) return guard.response;

  const url = new URL(request.url);
  const month = url.searchParams.get("month");
  const date = url.searchParams.get("date") || new Date().toISOString().slice(0, 10);
  const campusId = url.searchParams.get("campusId");

  if (month) {
    if (!/^\d{4}-\d{2}$/.test(month)) {
      return apiError("month must be YYYY-MM.", 400);
    }
  } else if (!isValidIsoDate(date)) {
    return apiError("date must be YYYY-MM-DD.", 400);
  }
  if (guard.mode === "mock") {
    return apiOk({ mode: "mock", ...(month ? { month } : { date }), records: [] });
  }

  const schoolId = guard.profile.school_id;
  if (!schoolId) return apiError("No school scope assigned.", 400);

  let query = guard.supabase
    .from("staff_attendance")
    .select("id, staff_id, campus_id, attendance_date, status, note, updated_at")
    .eq("school_id", schoolId);

  if (month) {
    const [y, m] = month.split("-").map(Number) as [number, number];
    const lastDay = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
    query = query.gte("attendance_date", `${month}-01`).lte("attendance_date", lastDay);
  } else {
    query = query.eq("attendance_date", date);
  }

  if (guard.profile.role === "admin") {
    if (!guard.profile.campus_id) return apiError("Campus scope missing.", 403);
    query = query.eq("campus_id", guard.profile.campus_id);
  } else if (campusId) {
    query = query.eq("campus_id", campusId);
  }

  const { data, error } = await query;
  if (error) {
    // Gracefully return empty if the optional table has not been migrated yet
    if (error.code === "42P01" || /staff_attendance/i.test(error.message)) {
      return apiOk({ mode: "supabase", date, records: [], pendingMigration: true });
    }
    return apiError(error.message, 500);
  }

  return apiOk({ mode: "supabase", date, records: data ?? [] });
}

interface StaffAttEntryPayload {
  staff_id?: string;
  campus_id?: string;
  status?: string;
  note?: string;
}

interface SaveStaffAttPayload {
  date?: string;
  entries?: StaffAttEntryPayload[];
}

export async function POST(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["admin", "group"],
    allowMockRead: false,
    requireWritable: true,
  });
  if (!guard.ok) return guard.response;

  const schoolId = guard.profile.school_id;
  if (!schoolId) return apiError("No school scope assigned.", 400);

  const body = await parseJsonBody<SaveStaffAttPayload>(request);
  if (!body || !isValidIsoDate(body.date) || !Array.isArray(body.entries) || body.entries.length === 0) {
    return apiError("Valid date (YYYY-MM-DD) and non-empty entries array are required.", 400);
  }

  const date = body.date as string;
  const rows: Array<Record<string, unknown>> = [];

  for (const e of body.entries) {
    const staffId = e.staff_id?.trim();
    const status = e.status?.trim();
    if (!staffId || !status || !ALLOWED_STATUSES.has(status)) continue;
    const campusId =
      guard.profile.role === "admin"
        ? guard.profile.campus_id
        : e.campus_id?.trim() || null;
    if (guard.profile.role === "admin" && !campusId) {
      return apiError("Campus scope missing.", 403);
    }
    rows.push({
      school_id: schoolId,
      campus_id: campusId,
      staff_id: staffId,
      attendance_date: date,
      status,
      note: (e.note ?? "").trim().slice(0, 240) || null,
      marked_by: guard.profile.id,
      updated_at: new Date().toISOString(),
    });
  }

  if (rows.length === 0) {
    return apiError("No valid attendance entries provided.", 400);
  }

  const { data, error } = await guard.supabase
    .from("staff_attendance")
    .upsert(rows, { onConflict: "school_id,staff_id,attendance_date" })
    .select("id, staff_id, campus_id, attendance_date, status, note");

  if (error) {
    if (error.code === "42P01" || /staff_attendance/i.test(error.message)) {
      return apiOk({ saved: rows.length, pendingMigration: true });
    }
    return apiError(error.message, 500);
  }

  return apiOk({ saved: data?.length ?? rows.length, records: data ?? [] });
}
