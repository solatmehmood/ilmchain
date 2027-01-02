import { apiError, apiOk, fetchAllRows, isUuid, parseJsonBody, requireApiAuth, type VerifiedApiProfile } from "@/lib/supabase/apiGuard";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { teacherClassError } from "@/lib/supabase/teacherScope";
import { getAppToday } from "@/lib/config/demoDate";
import { passPct } from "@/lib/config/passMark";

/** Marks of each student for one test. The test's average, pass rate and status follow from them. */

interface TestRow { id: string; school_id: string; campus_id: string; session_id: string; class_name: string; subject: string; title: string; test_date: string; total_marks: number; created_by: string | null }

async function loadTest(profile: VerifiedApiProfile, testId: string): Promise<TestRow | null> {
  // Service role, then scoped by hand: school always, campus for everyone except the School Owner.
  let q = createSupabaseAdminClient().from("tests").select("id, school_id, campus_id, session_id, class_name, subject, title, test_date, total_marks, created_by").eq("id", testId).eq("school_id", profile.school_id!);
  if (profile.role !== "group") q = q.eq("campus_id", profile.campus_id!);
  const { data } = await q.maybeSingle();
  return (data as TestRow | null) ?? null;
}

/** The class list with each student's mark. Teachers have no direct read on students, so this uses the service role. */
async function roster(t: TestRow) {
  const admin = createSupabaseAdminClient();
  const [students, marks] = await Promise.all([
    fetchAllRows((from, to) => admin.from("students").select("id, roll_no, full_name, is_active").eq("school_id", t.school_id).eq("campus_id", t.campus_id).eq("class_name", t.class_name).order("roll_no").order("id").range(from, to)),
    fetchAllRows((from, to) => admin.from("test_marks").select("student_id, obtained").eq("test_id", t.id).order("student_id").range(from, to)),
  ]);
  if (students.error || marks.error) return null;
  const got = new Map((marks.data ?? []).map((m) => [m.student_id as string, Number(m.obtained)]));
  return (students.data ?? [])
    .filter((s) => s.is_active || got.has(s.id as string))
    .map((s) => ({ id: s.id as string, roll: s.roll_no as number | null, name: s.full_name as string, obtained: got.get(s.id as string) ?? null }));
}

export async function GET(request: Request) {
  const guard = await requireApiAuth({ allowedRoles: ["teacher", "admin", "group"], allowMockRead: false });
  if (!guard.ok) return guard.response;
  if (guard.profile?.offModules.includes("testsched")) return apiOk({ totalMarks: 0, students: [] });
  const testId = new URL(request.url).searchParams.get("testId");
  if (!isUuid(testId)) return apiError("testId must be a valid id.", 400);
  const t = await loadTest(guard.profile, testId!);
  if (!t) return apiError("Test not found.", 404);
  if (guard.profile.role === "teacher" && t.created_by !== guard.profile.id && (await teacherClassError(guard.supabase, guard.profile, t.session_id, t.class_name))) return apiError("Test not found.", 404);
  const students = await roster(t);
  if (!students) return apiError("Could not load the marks.", 500);
  return apiOk({ totalMarks: t.total_marks, passMark: passPct(), students });
}

export async function PUT(request: Request) {
  const guard = await requireApiAuth({ allowedRoles: ["teacher"], allowMockRead: false, requireWritable: true, feature: "testsched" });
  if (!guard.ok) return guard.response;

  const body = await parseJsonBody<{ testId?: string; marks?: Array<{ studentId?: unknown; obtained?: unknown }> }>(request);
  if (!body || !isUuid(body.testId) || !Array.isArray(body.marks) || body.marks.length > 500) return apiError("testId and a marks list are required.", 400);
  const t = await loadTest(guard.profile, body.testId!);
  if (!t || t.created_by !== guard.profile.id) return apiError("You can only enter marks for tests you scheduled.", 403);
  if (t.test_date > getAppToday()) return apiError("Marks can be entered from the day of the test.", 400);

  const list = await roster(t);
  if (!list) return apiError("Could not load the class.", 500);
  const inClass = new Set(list.map((s) => s.id));
  const save: Array<Record<string, unknown>> = [];
  const clear: string[] = [];
  for (const m of body.marks) {
    const sid = String(m.studentId ?? "");
    if (!inClass.has(sid)) return apiError("One or more students are not in this class.", 400);
    if (m.obtained === null) clear.push(sid);
    else if (typeof m.obtained === "number" && Number.isFinite(m.obtained) && m.obtained >= 0 && m.obtained <= t.total_marks) {
      save.push({ test_id: t.id, student_id: sid, school_id: t.school_id, campus_id: t.campus_id, obtained: m.obtained, updated_at: new Date().toISOString() });
    } else return apiError(`Marks must be between 0 and ${t.total_marks}.`, 400);
  }

  const db = guard.supabase;
  if (save.length) {
    const { error } = await db.from("test_marks").upsert(save, { onConflict: "test_id,student_id" });
    if (error) return apiError("Could not save the marks.", 500);
  }
  if (clear.length) {
    const { error } = await db.from("test_marks").delete().eq("test_id", t.id).in("student_id", clear);
    if (error) return apiError("Could not save the marks.", 500);
  }
  const { data: all, error: readErr } = await db.from("test_marks").select("obtained").eq("test_id", t.id).limit(1000);
  if (readErr) return apiError("Marks saved, but the average could not be updated.", 500);
  const n = all?.length ?? 0;
  const avg = n ? Math.round((all!.reduce((a, r) => a + Number(r.obtained), 0) / n) * 100) / 100 : null;
  const pass = n ? Math.round((all!.filter((r) => (Number(r.obtained) / t.total_marks) * 100 >= passPct()).length / n) * 100) : null;
  const { error } = await db.from("tests").update({ avg_score: avg, pass_pct: pass, status: n ? "Completed" : "Scheduled" }).eq("id", t.id);
  if (error) return apiError("Marks saved, but the average could not be updated.", 500);
  return apiOk({ saved: n });
}
