import { apiError, apiOk, isUuid, parseBoundedInt, parseJsonBody, requireApiAuth } from "@/lib/supabase/apiGuard";
import { currentSessionId } from "@/lib/supabase/currentSession";
import { scheduleDbError } from "@/lib/supabase/scheduleServer";

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

interface PeriodBody { kind: "period"; id?: string; position?: number; label?: string; start?: string; end?: string; isBreak?: boolean }
interface SlotBody { kind: "slot"; classId?: string; day?: number; periodId?: string; classSubjectId?: string }

/** Periods (bell schedule) and weekly slots. Slot clashes are rejected by a database trigger and returned as 409. */
export async function POST(request: Request) {
  const guard = await requireApiAuth({ allowedRoles: ["admin"], requireWritable: true, feature: "timetable" });
  if (!guard.ok) return guard.response;
  const { school_id: schoolId, campus_id: campusId } = guard.profile;
  if (!schoolId || !campusId) return apiError("Campus scope missing.", 403);
  const body = await parseJsonBody<PeriodBody | SlotBody>(request);
  if (!body) return apiError("Invalid JSON payload.", 400);
  const sessionId = await currentSessionId(guard.supabase, schoolId);
  if (!sessionId) return apiError("No active academic session.", 409);
  const base = { school_id: schoolId, campus_id: campusId, session_id: sessionId };

  if (body.kind === "period") {
    const position = parseBoundedInt(body.position, 1, 20);
    if (!position || !TIME_RE.test(body.start ?? "") || !TIME_RE.test(body.end ?? "") || (body.end as string) <= (body.start as string)) {
      return apiError("Position (1-20), start and end time (HH:MM, end after start) are required.", 400);
    }
    const row = { ...base, position, label: (body.label ?? "").trim().slice(0, 30), start_time: body.start, end_time: body.end, is_break: !!body.isBreak };
    const q = body.id && isUuid(body.id)
      ? guard.supabase.from("timetable_periods").update(row).eq("id", body.id).select("id").single()
      : guard.supabase.from("timetable_periods").insert(row).select("id").single();
    const { data, error } = await q;
    if (error) return scheduleDbError(error.message);
    return apiOk({ id: data.id });
  }

  if (body.kind === "slot") {
    const day = parseBoundedInt(body.day, 1, 6);
    if (!day || !isUuid(body.classId) || !isUuid(body.periodId) || !isUuid(body.classSubjectId)) return apiError("classId, day (1-6), periodId and classSubjectId are required.", 400);
    // Replacing a cell: clear the class's existing slot first so editing a cell is one action. A failed insert restores it.
    const { data: prev } = await guard.supabase.from("timetable_slots").select("id, class_subject_id").eq("class_id", body.classId).eq("day", day).eq("period_id", body.periodId).maybeSingle();
    if (prev) await guard.supabase.from("timetable_slots").delete().eq("id", prev.id);
    const { data, error } = await guard.supabase.from("timetable_slots").insert({ ...base, class_id: body.classId, day, period_id: body.periodId, class_subject_id: body.classSubjectId }).select("id").single();
    if (error) {
      if (prev) await guard.supabase.from("timetable_slots").insert({ ...base, class_id: body.classId, day, period_id: body.periodId, class_subject_id: prev.class_subject_id });
      return scheduleDbError(error.message);
    }
    return apiOk({ id: data.id });
  }
  return apiError("kind must be period or slot.", 400);
}

export async function DELETE(request: Request) {
  const guard = await requireApiAuth({ allowedRoles: ["admin"], requireWritable: true });
  if (!guard.ok) return guard.response;
  const url = new URL(request.url);
  const kind = url.searchParams.get("kind");
  const id = url.searchParams.get("id");
  if (!isUuid(id) || (kind !== "period" && kind !== "slot")) return apiError("kind and id are required.", 400);
  if (kind === "period") {
    const { count: used } = await guard.supabase.from("timetable_slots").select("id", { count: "exact", head: true }).eq("period_id", id as string);
    if ((used ?? 0) > 0) return apiError("This period still has classes in it. Clear them first.", 409);
  }
  const { error, count } = await guard.supabase.from(kind === "period" ? "timetable_periods" : "timetable_slots").delete({ count: "exact" }).eq("id", id as string);
  if (error) return scheduleDbError(error.message);
  if (!count) return apiError("Not found.", 404);
  return apiOk({});
}
