import { apiError, apiOk, isUuid, parseBoundedInt, parseJsonBody, requireApiAuth } from "@/lib/supabase/apiGuard";
import { currentSessionId } from "@/lib/supabase/currentSession";
import { scheduleDbError } from "@/lib/supabase/scheduleServer";

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

interface PeriodBody { kind: "period"; id?: string; position?: number; label?: string; start?: string; end?: string; isBreak?: boolean }
interface TimesBody { kind: "times"; classId?: string | null; day?: number | null; rows?: { periodId?: string; start?: string; end?: string; skip?: boolean }[]; copyToClassIds?: string[] }
interface Row { periodId?: string; start?: string; end?: string; skip?: boolean }
interface ClassBody {
  kind: "class"; classId?: string;
  newPeriods?: { id?: string; position?: number; label?: string; start?: string; end?: string; isBreak?: boolean }[];
  times?: { day?: number | null; rows?: Row[] }[] | null;
  deleteSlots?: string[];
  slots?: { day?: number; periodId?: string; classSubjectId?: string }[];
}
const validRow = (r: Row) => isUuid(r.periodId) && (!!r.skip || (TIME_RE.test(r.start ?? "") && TIME_RE.test(r.end ?? "") && (r.end as string) > (r.start as string)));
interface SlotBody { kind: "slot"; classId?: string; day?: number; periodId?: string; classSubjectId?: string }

/** Periods (bell schedule) and weekly slots. Slot clashes are rejected by a database trigger and returned as 409. */
export async function POST(request: Request) {
  const guard = await requireApiAuth({ allowedRoles: ["admin"], requireWritable: true, feature: "timetable" });
  if (!guard.ok) return guard.response;
  const { school_id: schoolId, campus_id: campusId } = guard.profile;
  if (!schoolId || !campusId) return apiError("Campus scope missing.", 403);
  const body = await parseJsonBody<PeriodBody | SlotBody | TimesBody | ClassBody>(request);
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
  if (body.kind === "times") {
    // Replaces the overrides of one scope (class + weekday; null = every class / every day), optionally copying them to other classes.
    const classId = body.classId ?? null;
    const day = body.day == null ? null : parseBoundedInt(body.day, 1, 6);
    if ((classId !== null && !isUuid(classId)) || (body.day != null && day === null)) return apiError("classId must be a class id or null, day 1-6 or null.", 400);
    const rows = Array.isArray(body.rows) ? body.rows : null;
    if (!rows || rows.length > 30) return apiError("rows must be a list of at most 30 period times.", 400);
    const copy = Array.isArray(body.copyToClassIds) ? [...new Set(body.copyToClassIds)] : [];
    if (copy.length > 80 || copy.some((c) => !isUuid(c)) || (classId === null && copy.length)) return apiError("copyToClassIds must be class ids (only with a class).", 400);
    const seen = new Set<string>();
    for (const r of rows) {
      if (!isUuid(r.periodId) || seen.has(r.periodId as string)) return apiError("Each row needs its own valid periodId.", 400);
      seen.add(r.periodId as string);
      if (!r.skip && (!TIME_RE.test(r.start ?? "") || !TIME_RE.test(r.end ?? "") || (r.end as string) <= (r.start as string))) return apiError("Start and end time (HH:MM, end after start) are required for every period that is kept.", 400);
    }
    const payload = rows.map((r) => ({ period_id: r.periodId, start: r.skip ? null : r.start, end: r.skip ? null : r.end, skip: !!r.skip }));
    const { error } = await guard.supabase.rpc("sg_save_period_times", { p_class: classId, p_day: day, p_rows: payload, p_copy_classes: copy });
    if (error) return scheduleDbError(error.message);
    return apiOk({ saved: rows.length });
  }
  if (body.kind === "class") {
    // A whole class save (week or one day) in one database transaction: all of it is stored, or none of it.
    const { newPeriods = [], times = null, deleteSlots = [], slots = [] } = body;
    const lists = [newPeriods, deleteSlots, slots, times ?? []];
    if (!isUuid(body.classId) || !lists.every(Array.isArray) || newPeriods.length > 20 || deleteSlots.length > 200 || slots.length > 200 || (times ?? []).length > 3) return apiError("classId and valid lists are required.", 400);
    if (!newPeriods.every((p) => isUuid(p.id) && parseBoundedInt(p.position, 1, 20) && TIME_RE.test(p.start ?? "") && TIME_RE.test(p.end ?? "") && (p.end as string) > (p.start as string))) return apiError("Each new period needs an id, position (1-20), start and end time.", 400);
    if (!(times ?? []).every((t) => (t.day == null || parseBoundedInt(t.day, 1, 6)) && Array.isArray(t.rows) && t.rows.length <= 30 && t.rows.every(validRow))) return apiError("Start and end time (HH:MM, end after start) are required for every period that is kept.", 400);
    if (!deleteSlots.every((id) => isUuid(id)) || !slots.every((s) => parseBoundedInt(s.day, 1, 6) && isUuid(s.periodId) && isUuid(s.classSubjectId))) return apiError("Each lesson needs a day (1-6), periodId and classSubjectId.", 400);
    const { error } = await guard.supabase.rpc("sg_save_class_timetable", {
      p_class: body.classId,
      p_session: sessionId,
      p_new_periods: newPeriods.map((p) => ({ id: p.id, position: p.position, label: (p.label ?? "").trim().slice(0, 30), start: p.start, end: p.end, is_break: !!p.isBreak })),
      p_times: times && times.map((t) => ({ day: t.day ?? null, rows: (t.rows as Row[]).map((r) => ({ period_id: r.periodId, start: r.skip ? null : r.start, end: r.skip ? null : r.end, skip: !!r.skip })) })),
      p_delete_slots: deleteSlots,
      p_slots: slots.map((s) => ({ day: s.day, period_id: s.periodId, class_subject_id: s.classSubjectId })),
    });
    if (error) return scheduleDbError(error.message);
    return apiOk({});
  }
  return apiError("kind must be period, slot, times or class.", 400);
}

export async function DELETE(request: Request) {
  const guard = await requireApiAuth({ allowedRoles: ["admin"], requireWritable: true, feature: "timetable" });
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
