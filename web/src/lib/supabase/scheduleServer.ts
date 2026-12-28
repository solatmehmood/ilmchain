import type { SupabaseClient } from "@supabase/supabase-js";
import type { ClassSubject, SyllabusTopic, TimetablePeriod, TimetableSlot, TopicProgress } from "@/lib/types/domain";
import { apiError, fetchAllRows } from "@/lib/supabase/apiGuard";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { currentSessionId } from "@/lib/supabase/currentSession";
import type { VerifiedApiProfile } from "@/lib/supabase/apiGuard";
import { SLOT_ERROR_TEXT, TIMES_ERROR_TEXT, type PeriodTime, type SlotError, type TimesError } from "@/lib/services/schedule";

export interface ScheduleClass { id: string; label: string; campusId: string }
export interface ScheduleTeacher { id: string; name: string }
export interface ScheduleSnapshot {
  classes: ScheduleClass[];
  teachers: ScheduleTeacher[];
  classSubjects: ClassSubject[];
  periods: TimetablePeriod[];
  periodTimes: PeriodTime[];
  slots: TimetableSlot[];
  topics: SyllabusTopic[];
  progress: TopicProgress[];
}

type Row = Record<string, unknown>;
const hhmm = (t: unknown) => String(t ?? "").slice(0, 5);

/** Maps a Postgres error from the slot/teacher guard triggers to a 409 with a readable message. */
export function scheduleDbError(message: string) {
  const code = message.split(":")[0];
  if (code in SLOT_ERROR_TEXT) return apiError(SLOT_ERROR_TEXT[code as SlotError], 409);
  if (code in TIMES_ERROR_TEXT) return apiError(TIMES_ERROR_TEXT[code as TimesError], 409);
  if (/foreign key|violates foreign key/i.test(message)) return apiError("This item is still in use (timetable slots or syllabus topics reference it). Remove those first.", 409);
  if (/duplicate key|unique/i.test(message)) return apiError("That entry already exists.", 409);
  return apiError(message, 500);
}

/** Everything the signed-in role may see. RLS does the real scoping; filters here only narrow and add the session. */
export async function loadScheduleSnapshot(supabase: SupabaseClient, profile: VerifiedApiProfile, campusFilter?: string | null): Promise<ScheduleSnapshot | { error: string }> {
  const schoolId = profile.school_id;
  if (!schoolId) return { error: "No school scope assigned." };
  const sessionId = await currentSessionId(supabase, schoolId);
  const campusId = profile.role === "group" ? campusFilter ?? null : profile.campus_id;

  // PostgREST builders are deeply generic; this helper only chains .eq() so the loose type is contained here.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const scope = (q: any) => {
    let r = q.eq("school_id", schoolId);
    if (sessionId) r = r.eq("session_id", sessionId);
    if (campusId) r = r.eq("campus_id", campusId);
    return r;
  };

  // Topics and slots can pass the 1000-row page on a large school: read every page, in a stable order.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const all = (build: () => any) => fetchAllRows<Row>((from, to) => scope(build()).order("id").range(from, to));
  const [cs, per, slt, top, pt] = await Promise.all([
    scope(supabase.from("class_subjects").select("id, class_id, subject, teacher_id, campus_id")),
    scope(supabase.from("timetable_periods").select("id, position, label, start_time, end_time, is_break, campus_id").order("position")),
    all(() => supabase.from("timetable_slots").select("id, class_id, day, period_id, class_subject_id")),
    all(() => supabase.from("syllabus_topics").select("id, class_subject_id, term, unit, title, position").order("position")),
    scope(supabase.from("timetable_period_times").select("id, period_id, class_id, day, start_time, end_time, skip")),
  ]);
  for (const r of [cs, per, slt, top, pt]) if (r.error) return { error: r.error.message };

  const topicIds = (top.data ?? []).map((t: Row) => t.id as string);
  // Ids go into the request address, so ask in small batches: a long list is refused as "URI too long".
  const batches = Array.from({ length: Math.ceil(topicIds.length / 150) }, (_, i) => topicIds.slice(i * 150, i * 150 + 150));
  const parts = await Promise.all(batches.map((ids) => supabase.from("topic_progress").select("topic_id, covered_on, covered_by").in("topic_id", ids)));
  const prog = { data: parts.flatMap((p) => (p.data ?? []) as Row[]), error: parts.find((p) => p.error)?.error ?? null };
  if (prog.error) return { error: prog.error.message };

  // Class labels: staff roles read classes_sections; a parent only needs the classes of their children.
  let classRows: Row[] = [];
  if (profile.role === "parent") {
    const { data } = await supabase.from("students").select("class_id, class_name, campus_id").not("class_id", "is", null);
    const seen = new Map<string, Row>();
    for (const s of data ?? []) seen.set(s.class_id as string, { id: s.class_id, label: s.class_name, campus_id: s.campus_id });
    classRows = [...seen.values()];
  } else {
    const q = supabase.from("classes_sections").select("id, grade, section, campus_id").eq("school_id", schoolId);
    const { data } = await (sessionId ? q.eq("session_id", sessionId) : q);
    classRows = (data ?? [])
      .filter((c: Row) => !campusId || c.campus_id === campusId)
      .map((c: Row) => ({ id: c.id, label: `${c.grade}-${c.section}`, campus_id: c.campus_id }));
  }

  // Teacher names come through the service client: only ids already referenced by visible rows (plus the campus teacher list for admins).
  const wanted = new Set<string>((cs.data ?? []).map((r: Row) => r.teacher_id as string | null).filter(Boolean) as string[]);
  const adminDb = createSupabaseAdminClient();
  // Staff only: notes of topics this user can already see.
  if (profile.role !== "parent") {
    const done = prog.data.map((r) => r.topic_id as string);
    for (let i = 0; i < done.length; i += 150) {
      const { data, error } = await adminDb.from("topic_progress").select("topic_id, note").in("topic_id", done.slice(i, i + 150));
      if (error) return { error: error.message };
      const notes = new Map((data ?? []).map((n) => [n.topic_id as string, n.note]));
      for (const r of prog.data) if (notes.has(r.topic_id as string)) r.note = notes.get(r.topic_id as string);
    }
  }
  let teachers: ScheduleTeacher[] = [];
  if (profile.role === "admin" || profile.role === "group") {
    let q = adminDb.from("profiles").select("id, full_name").eq("school_id", schoolId).eq("role", "teacher").eq("is_active", true);
    if (campusId) q = q.eq("campus_id", campusId);
    const { data } = await q;
    teachers = (data ?? []).map((p) => ({ id: p.id as string, name: p.full_name as string }));
    teachers.forEach((t) => wanted.delete(t.id));
  }
  if (wanted.size) {
    const { data } = await adminDb.from("profiles").select("id, full_name").in("id", [...wanted]);
    teachers.push(...(data ?? []).map((p) => ({ id: p.id as string, name: p.full_name as string })));
  }
  const nameOf = new Map(teachers.map((t) => [t.id, t.name]));

  return {
    classes: classRows.map((c) => ({ id: c.id as string, label: c.label as string, campusId: c.campus_id as string })),
    teachers,
    classSubjects: (cs.data ?? []).map((r: Row) => ({ id: r.id as string, classId: r.class_id as string, subject: r.subject as string, teacherId: (r.teacher_id as string) ?? null, teacherName: nameOf.get(r.teacher_id as string) })),
    periods: (per.data ?? []).map((r: Row) => ({ id: r.id as string, position: r.position as number, label: r.label as string, start: hhmm(r.start_time), end: hhmm(r.end_time), isBreak: !!r.is_break, campusId: r.campus_id as string })),
    periodTimes: (pt.data ?? []).map((r: Row) => ({ id: r.id as string, periodId: r.period_id as string, classId: (r.class_id as string) ?? null, day: (r.day as number) ?? null, start: hhmm(r.start_time), end: hhmm(r.end_time), skip: !!r.skip })),
    slots: (slt.data ?? []).map((r: Row) => ({ id: r.id as string, classId: r.class_id as string, day: r.day as number, periodId: r.period_id as string, classSubjectId: r.class_subject_id as string })),
    topics: (top.data ?? []).map((r: Row) => ({ id: r.id as string, classSubjectId: r.class_subject_id as string, term: r.term as string, unit: r.unit as string, title: r.title as string, position: r.position as number })),
    progress: (prog.data ?? []).map((r: Row) => ({ topicId: r.topic_id as string, coveredOn: r.covered_on as string, coveredBy: (r.covered_by as string) ?? null, note: profile.role === "parent" ? undefined : ((r.note as string) ?? undefined) })),
  };
}
