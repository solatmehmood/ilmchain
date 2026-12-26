import type { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { fdate } from "@/lib/design/charts";
import { currentSessionId } from "@/lib/supabase/currentSession";
import { sameTime } from "@/lib/utils/paperSlot";

/**
 * Returns the refusal message when, at that time, the class already has a paper or its classroom is taken by another
 * class. A paper is sat in the class's own room (`classes_sections.room`); classes without a room are not compared.
 */
export async function takenSlotError(
  db: ReturnType<typeof createSupabaseAdminClient>,
  slot: { schoolId: string; campusId: string; className: string; date: string; time?: string | null; dur?: number | null; excludeId?: string }
): Promise<string | null> {
  let q = db
    .from("tests")
    .select("class_name, subject, test_type, start_time, duration_min")
    .eq("school_id", slot.schoolId)
    .eq("campus_id", slot.campusId)
    .eq("test_date", slot.date);
  if (slot.excludeId) q = q.neq("id", slot.excludeId);
  const { data, error } = await q;
  if (error) return "Could not check the schedule. Try again.";
  const at = (data ?? []).filter((x) => sameTime(slot, { time: x.start_time, dur: x.duration_min }));
  if (!at.length) return null;
  const paper = (x: (typeof at)[number]) => `${x.subject} ${(x.test_type ?? "test").toLowerCase()}`;
  const own = at.find((x) => x.class_name === slot.className);
  if (own) return `${slot.className} already has a paper at that time on ${fdate(slot.date)} (${paper(own)}). Choose another time.`;

  const sessionId = await currentSessionId(db, slot.schoolId);
  let c = db.from("classes_sections").select("grade, section, room").eq("school_id", slot.schoolId).eq("campus_id", slot.campusId);
  if (sessionId) c = c.eq("session_id", sessionId);
  const classes = await c;
  if (classes.error) return "Could not check the classrooms. Try again.";
  const rooms = new Map((classes.data ?? []).map((r) => [`${r.grade}-${r.section}`, String(r.room ?? "").trim().toLowerCase()]));
  const room = rooms.get(slot.className);
  const other = room ? at.find((x) => rooms.get(x.class_name) === room) : undefined;
  return other ? `Room ${room!.toUpperCase()} is taken at that time on ${fdate(slot.date)} by ${other.class_name} (${paper(other)}). Choose another time.` : null;
}

/** For edits: checks only when class, date, time or length changes, so older double bookings stay editable. */
export async function movedSlotError(
  db: ReturnType<typeof createSupabaseAdminClient>,
  ids: { schoolId: string; campusId: string; id: string },
  patch: Record<string, unknown>
): Promise<string | null> {
  if (!["class_name", "test_date", "start_time", "duration_min"].some((k) => patch[k] !== undefined)) return null;
  const { data: row } = await db.from("tests").select("class_name, test_date, start_time, duration_min").eq("id", ids.id).eq("school_id", ids.schoolId).eq("campus_id", ids.campusId).maybeSingle();
  if (!row) return null;
  const hm = (t: unknown) => (typeof t === "string" ? t.slice(0, 5) : null);
  const next = { ...row, ...patch } as typeof row;
  if (next.class_name === row.class_name && next.test_date === row.test_date && hm(next.start_time) === hm(row.start_time) && next.duration_min === row.duration_min) return null;
  return takenSlotError(db, { schoolId: ids.schoolId, campusId: ids.campusId, className: next.class_name, date: next.test_date, time: next.start_time, dur: next.duration_min, excludeId: ids.id });
}
