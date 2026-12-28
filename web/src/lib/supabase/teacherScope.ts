/** Server-side checks for teacher-owned writes. RLS (migration 202612200001) enforces the same rules; these give clear errors. */
import type { VerifiedApiProfile } from "@/lib/supabase/apiGuard";
import type { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getAppToday } from "@/lib/config/demoDate";

type Db = Awaited<ReturnType<typeof createSupabaseServerClient>>;

export interface RunningSession {
  id: string;
  start_date: string | null;
}

export async function runningSession(db: Db, schoolId: string): Promise<RunningSession | null> {
  const { data } = await db.from("academic_sessions").select("id, start_date").eq("school_id", schoolId).eq("is_default", true).limit(1).maybeSingle();
  return (data as RunningSession | null) ?? null;
}

/**
 * Attendance and exam marks: every student must be active in the caller's campus, and a teacher must be
 * the class teacher of each one's class. Returns an error message, or null when the write may go ahead.
 */
export async function studentWriteError(db: Db, profile: VerifiedApiProfile, sessionId: string, studentIds: string[], what: string): Promise<string | null> {
  // Service role: teachers have no direct read on students (migration 202612210002). Scoped by school and campus below.
  const { data: students, error } = await createSupabaseAdminClient()
    .from("students")
    .select("id, class_name")
    .eq("school_id", profile.school_id!)
    .eq("campus_id", profile.campus_id!)
    .eq("is_active", true)
    .in("id", studentIds);
  if (error) return "Could not check the students.";
  if ((students ?? []).length !== studentIds.length) return "One or more students are not active students of your campus.";
  if (profile.role !== "teacher") return null;
  const { data: classes, error: clsErr } = await db
    .from("classes_sections")
    .select("grade, section")
    .eq("campus_id", profile.campus_id!)
    .eq("session_id", sessionId)
    .eq("teacher_id", profile.id);
  if (clsErr) return "Could not check your classes.";
  const mine = new Set((classes ?? []).map((c) => `${c.grade}-${c.section}`));
  return (students ?? []).every((s) => mine.has(String(s.class_name))) ? null : `Only the class teacher can ${what} for this class.`;
}

/** Class ids a teacher is class teacher of in the running session (empty for none). Reads of attendance and marks are limited to these. */
export async function teacherClassIds(db: Db, profile: VerifiedApiProfile, sessionId: string | null): Promise<string[]> {
  let q = db.from("classes_sections").select("id").eq("campus_id", profile.campus_id!).eq("teacher_id", profile.id);
  if (sessionId) q = q.eq("session_id", sessionId);
  const { data } = await q;
  return (data ?? []).map((c) => c.id as string);
}

/** True when `className` is a class of this campus in the running session. */
export async function classExists(db: Db, campusId: string, sessionId: string, className: string): Promise<boolean> {
  const { data } = await db.from("classes_sections").select("grade, section").eq("campus_id", campusId).eq("session_id", sessionId);
  return (data ?? []).some((c) => `${c.grade}-${c.section}` === className);
}

/** A teacher may post diary entries, tests and online classes only for the classes they teach as class teacher. Null = allowed. */
export async function teacherClassError(db: Db, profile: VerifiedApiProfile, sessionId: string, className: string): Promise<string | null> {
  if (profile.role !== "teacher") return null;
  const { data, error } = await db
    .from("classes_sections")
    .select("grade, section")
    .eq("campus_id", profile.campus_id!)
    .eq("session_id", sessionId)
    .eq("teacher_id", profile.id);
  if (error) return "Could not check your classes.";
  return (data ?? []).some((c) => `${c.grade}-${c.section}` === className) ? null : "You can only post for your own class.";
}

const DEFAULT_SUBJECTS = ["English", "Mathematics", "Science", "Urdu", "Social Studies", "Computer Science"];

export async function subjectExists(profile: VerifiedApiProfile, subject: string): Promise<boolean> {
  const { data } = await createSupabaseAdminClient().from("platform_settings").select("value").eq("key", `subjects:${profile.school_id}:${profile.campus_id}`).maybeSingle();
  const stored = Array.isArray(data?.value) ? data.value.map((x) => String(x).trim()).filter(Boolean) : [];
  return (stored.length ? stored : DEFAULT_SUBJECTS).includes(subject);
}

/** Oldest date a register can be written for: the session start, or 31 days back when the session starts later. */
export function earliestRegisterDate(session: RunningSession): string {
  const d = new Date(`${getAppToday()}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 31);
  const back = d.toISOString().slice(0, 10);
  return session.start_date && session.start_date < back ? session.start_date : back;
}

/** The only student columns a teacher may receive. */
export const TEACHER_STUDENT_COLUMNS =
  "id, admission_no, school_id, campus_id, session_id, class_id, class_name, roll_no, full_name, photo_url, guardian_name, guardian_phone, family_id, admitted_on, is_active, created_at, gender, guardian_relation, status, left_on";

/** Names ("Class Five-A") of the classes a teacher is class teacher of in the running session. */
export async function teacherClassNames(db: Db, profile: VerifiedApiProfile, sessionId: string | null): Promise<string[]> {
  let q = db.from("classes_sections").select("grade, section").eq("campus_id", profile.campus_id!).eq("teacher_id", profile.id);
  if (sessionId) q = q.eq("session_id", sessionId);
  const { data } = await q;
  return (data ?? []).map((c) => `${c.grade}-${c.section}`);
}
