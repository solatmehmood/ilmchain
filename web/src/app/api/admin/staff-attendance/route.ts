import { appDate } from "@/lib/config/demoDate";
import { UUID_RE } from "@/lib/supabase/schoolExtras";
import {
  apiError,
  asTrimmedString,
  apiOk,
  fetchAllRows,
  isValidIsoDate,
  parseJsonBody,
  requireApiAuth,
  isValidMonth,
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
  const date = url.searchParams.get("date") || appDate();
  const campusId = url.searchParams.get("campusId");

  if (month) {
    if (!isValidMonth(month)) {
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
  if (guard.profile.offModules.includes("attendance")) return apiOk({ mode: "supabase", ...(month ? { month } : { date }), records: [] });

  if (guard.profile.role === "admin" && !guard.profile.campus_id) return apiError("Campus scope missing.", 403);
  const build = () => {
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
      query = query.eq("campus_id", guard.profile.campus_id as string);
    } else if (campusId) {
      query = query.eq("campus_id", campusId);
    }
    return query;
  };
  // One response is capped at 1000 rows: a month of staff x days needs every page.
  const { data, error } = await fetchAllRows((from, to) => build().order("id").range(from, to));
  if (error) {
    // Gracefully return empty if the optional table has not been migrated yet
    if ((error as { code?: string }).code === "42P01" || /staff_attendance/i.test(error.message)) {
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
    allowedRoles: ["admin"],
    allowMockRead: false,
    requireWritable: true,
    feature: "attendance",
  });
  if (!guard.ok) return guard.response;

  const schoolId = guard.profile.school_id;
  if (!schoolId) return apiError("No school scope assigned.", 400);

  const body = await parseJsonBody<SaveStaffAttPayload>(request);
  if (!body || !isValidIsoDate(body.date) || !Array.isArray(body.entries) || body.entries.length === 0) {
    return apiError("Valid date (YYYY-MM-DD) and non-empty entries array are required.", 400);
  }

  const date = body.date as string;
  if (date > appDate()) return apiError("Attendance cannot be marked for a future date.", 400);
  const rows: Array<Record<string, unknown>> = [];

  for (const e of body.entries) {
    const staffId = asTrimmedString(e.staff_id);
    const status = asTrimmedString(e.status);
    if (!staffId || !status || !ALLOWED_STATUSES.has(status)) continue;
    const campusId =
      guard.profile.role === "admin"
        ? guard.profile.campus_id
        : asTrimmedString(e.campus_id) || null;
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

  // Every staff id must belong to the caller's school (and, for a School Admin, their campus).
  const ids = [...new Set(rows.map((r) => String(r.staff_id)))];
  if (!ids.every((id) => UUID_RE.test(id))) return apiError("staff_id is not valid.", 400);
  let scope = guard.supabase.from("profiles").select("id").eq("school_id", schoolId).in("id", ids);
  if (guard.profile.role === "admin") scope = scope.eq("campus_id", guard.profile.campus_id ?? "");
  const { data: known, error: scopeErr } = await scope;
  if (scopeErr) return apiError("Could not check the staff list.", 500);
  if ((known ?? []).length !== ids.length) return apiError("Staff member not found on your campus.", 404);

  const { data, error } = await guard.supabase
    .from("staff_attendance")
    .upsert(rows, { onConflict: "school_id,staff_id,attendance_date" })
    .select("id, staff_id, campus_id, attendance_date, status, note");

  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205") {
      return apiOk({ saved: rows.length, pendingMigration: true });
    }
    return apiError(error.message, 500);
  }

  return apiOk({ saved: data?.length ?? rows.length, records: data ?? [] });
}
