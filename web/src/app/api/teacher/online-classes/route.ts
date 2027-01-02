import { currentSessionId } from "@/lib/supabase/currentSession";
import {
  apiError,
  apiOk,
  isValidIsoDate,
  parseJsonBody,
  requireApiAuth,
} from "@/lib/supabase/apiGuard";
import { getAppToday, appTime } from "@/lib/config/demoDate";
import { ocState } from "@/lib/utils/onlineClassState";
import { isUuid } from "@/lib/supabase/apiGuard";
import { classExists, teacherClassError } from "@/lib/supabase/teacherScope";

const ALLOWED_PLATFORMS = new Set(["Zoom", "Google Meet"]);
const ALLOWED_STATUSES = new Set(["Scheduled", "Completed", "Cancelled"]);
const CLASS_TIME = /^(0?[1-9]|1[0-2]):[0-5]\d ?(AM|PM)$/i;

function isSafeHttpsUrl(raw: string): boolean {
  if (raw.length > 500) return false;
  try {
    const u = new URL(raw);
    return u.protocol === "https:";
  } catch {
    return false;
  }
}

export async function GET(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["teacher", "admin", "group"],
    allowMockRead: true,
  });
  if (!guard.ok) return guard.response;
  if (guard.profile?.offModules.includes("online")) return apiOk({ mode: "supabase", onlineClasses: [] });

  const url = new URL(request.url);
  const className = url.searchParams.get("className");
  const statusFilter = url.searchParams.get("status");
  const campusFilter = url.searchParams.get("campusId");

  if (guard.mode === "mock") {
    let rows = [
      {
        id: "oc-1",
        class_name: "Class One-A",
        subject: "Science",
        class_date: "2026-12-09",
        class_time: "10:00 AM",
        platform: "Zoom",
        meeting_url: "https://zoom.us/j/9988776655",
        attendees_count: 28,
        status: "Scheduled",
      },
    ];
    if (className && className !== "All") rows = rows.filter((r) => r.class_name === className);
    if (statusFilter && ALLOWED_STATUSES.has(statusFilter)) {
      rows = rows.filter((r) => r.status === statusFilter);
    }
    return apiOk({ mode: "mock", onlineClasses: rows });
  }

  const schoolId = guard.profile.school_id;
  if (!schoolId) return apiError("No school scope assigned.", 400);

  let query = guard.supabase
    .from("online_classes")
    .select("*")
    .eq("school_id", schoolId)
    .order("class_date", { ascending: false });

  if (guard.profile.role === "group") {
    if (campusFilter) query = query.eq("campus_id", campusFilter);
  } else {
    if (!guard.profile.campus_id) return apiError("Campus scope missing.", 403);
    query = query.eq("campus_id", guard.profile.campus_id);
  }

  if (guard.profile.role === "teacher") query = query.eq("teacher_id", guard.profile.id);
  if (className && className !== "All") query = query.eq("class_name", className);
  if (statusFilter && ALLOWED_STATUSES.has(statusFilter)) {
    query = query.eq("status", statusFilter);
  }

  const sessionId = await currentSessionId(guard.supabase, schoolId);
  if (sessionId) query = query.eq("session_id", sessionId);

  const { data, error } = await query.limit(1000);
  if (error) return apiError(error.message, 500);
  return apiOk({ mode: "supabase", onlineClasses: data ?? [] });
}

interface CreateOnlineClassPayload {
  class_name?: string;
  subject?: string;
  class_date?: string;
  class_time?: string;
  platform?: "Zoom" | "Google Meet";
  meeting_url?: string;
  duration_min?: number;
}

export async function POST(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["teacher", "admin"],
    allowMockRead: false,
    requireWritable: true,
    feature: "online",
  });
  if (!guard.ok) return guard.response;

  const schoolId = guard.profile.school_id;
  const campusId = guard.profile.campus_id;
  if (!schoolId || !campusId) return apiError("Campus scope missing.", 403);

  const body = await parseJsonBody<CreateOnlineClassPayload>(request);
  if (!body) return apiError("Invalid JSON payload.", 400);

  const className = body.class_name?.trim() ?? "";
  const subject = body.subject?.trim() ?? "";
  const classDate = body.class_date?.trim() ?? "";
  const classTime = body.class_time?.trim() ?? "";
  const platform = body.platform ?? "Zoom";
  const meetingUrl = body.meeting_url?.trim() ?? "";

  if (!className || !subject || !classTime) {
    return apiError("class_name, subject, and class_time are required.", 400);
  }
  if (!isValidIsoDate(classDate)) return apiError("class_date must be YYYY-MM-DD.", 400);
  if (classDate < getAppToday()) return apiError("Online classes can only be scheduled from today onwards.", 400);
  if (!CLASS_TIME.test(classTime)) return apiError("class_time must look like 10:30 AM.", 400);
  const duration = body.duration_min ?? null;
  if (duration !== null && (!Number.isInteger(duration) || duration < 5 || duration > 600)) return apiError("Duration must be a whole number of minutes between 5 and 600.", 400);
  if (!ALLOWED_PLATFORMS.has(platform)) {
    return apiError("platform must be 'Zoom' or 'Google Meet'.", 400);
  }
  if (!isSafeHttpsUrl(meetingUrl)) {
    return apiError("meeting_url must be a valid https:// URL.", 400);
  }

  const { data: session, error: sessErr } = await guard.supabase
    .from("academic_sessions")
    .select("id")
    .eq("school_id", schoolId)
    .eq("is_default", true)
    .limit(1)
    .single();

  if (sessErr || !session) return apiError("Active academic session not found.", 400);
  if (!(await classExists(guard.supabase, campusId, session.id, className))) return apiError("class_name is not a class of your campus.", 400);
  const notMine = await teacherClassError(guard.supabase, guard.profile, session.id, className);
  if (notMine) return apiError(notMine, 403);

  const { data, error } = await guard.supabase
    .from("online_classes")
    .insert({
      school_id: schoolId,
      campus_id: campusId,
      session_id: session.id,
      class_name: className.slice(0, 60),
      subject: subject.slice(0, 80),
      teacher_id: guard.profile.id,
      class_date: classDate,
      class_time: classTime.slice(0, 30),
      platform,
      meeting_url: meetingUrl,
      duration_min: duration,
      status: "Scheduled",
    })
    .select()
    .single();

  if (error) return apiError(error.message, 500);
  return apiOk({ onlineClass: data }, 201);
}

interface UpdateOnlineClassPayload {
  id?: string;
  status?: "Scheduled" | "Completed" | "Cancelled";
  attendees_count?: number;
}

export async function PATCH(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["teacher", "admin"],
    allowMockRead: false,
    requireWritable: true,
    feature: "online",
  });
  if (!guard.ok) return guard.response;

  const schoolId = guard.profile.school_id;
  const campusId = guard.profile.campus_id;
  if (!schoolId || !campusId) return apiError("Campus scope missing.", 403);

  const body = await parseJsonBody<UpdateOnlineClassPayload>(request);
  if (!body?.id) return apiError("id is required.", 400);
  if (!isUuid(body.id)) return apiError("id must be a valid id.", 400);

  const patch: Record<string, unknown> = {};
  if (body.status !== undefined) {
    if (!ALLOWED_STATUSES.has(body.status)) return apiError("Invalid status.", 400);
    patch.status = body.status;
  }
  if (body.attendees_count !== undefined) {
    const cnt = Number(body.attendees_count);
    if (!Number.isInteger(cnt) || cnt < 0 || cnt > 500) {
      return apiError("attendees_count must be an integer between 0 and 500.", 400);
    }
    patch.attendees_count = cnt;
  }

  if (Object.keys(patch).length === 0) return apiError("No valid fields provided.", 400);

  let updateQuery = guard.supabase
    .from("online_classes")
    .update(patch)
    .eq("id", body.id)
    .eq("school_id", schoolId)
    .eq("campus_id", campusId);

  if (guard.profile.role === "teacher") {
    updateQuery = updateQuery.eq("teacher_id", guard.profile.id);
  }

  const { data, error } = await updateQuery.select().single();

  if (error) {
    if (error.code === "PGRST116") return apiError("Online class not found.", 404);
    return apiError(error.message, 500);
  }
  return apiOk({ onlineClass: data });
}

/** A class scheduled by mistake. Teachers delete their own, only before it starts. */
export async function DELETE(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["teacher", "admin"],
    allowMockRead: false,
    requireWritable: true,
    feature: "online",
  });
  if (!guard.ok) return guard.response;

  const schoolId = guard.profile.school_id;
  const campusId = guard.profile.campus_id;
  if (!schoolId || !campusId) return apiError("Campus scope missing.", 403);

  const id = new URL(request.url).searchParams.get("id");
  if (!isUuid(id)) return apiError("id must be a valid id.", 400);

  const { data: row } = await guard.supabase.from("online_classes").select("class_date, class_time").eq("id", id!).eq("school_id", schoolId).eq("campus_id", campusId).maybeSingle();
  if (!row) return apiError("Online class not found.", 404);
  // Stored as "10:30 AM".
  const m = /^(\d{1,2}):(\d{2}) ?(AM|PM)$/i.exec(String(row.class_time ?? "").trim());
  const start = m ? `${String((+m[1]! % 12) + (/pm/i.test(m[3]!) ? 12 : 0)).padStart(2, "0")}:${m[2]}` : "";
  if (ocState(String(row.class_date), start, 0, getAppToday(), appTime()) !== "Scheduled") return apiError("Only a class that has not started can be deleted.", 409);

  let query = guard.supabase.from("online_classes").delete().eq("id", id!).eq("school_id", schoolId).eq("campus_id", campusId).neq("status", "Completed");
  if (guard.profile.role === "teacher") query = query.eq("teacher_id", guard.profile.id);
  const { data, error } = await query.select("id");
  if (error) return apiError("Could not delete the class.", 500);
  if (!data?.length) return apiError("Online class not found or it cannot be deleted.", 404);
  return apiOk({ deleted: true, id });
}
