import { currentSessionId } from "@/lib/supabase/currentSession";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { apiError, apiOk, fetchAllRows, requireApiAuth } from "@/lib/supabase/apiGuard";
import { passPct } from "@/lib/config/passMark";
import { getAppToday } from "@/lib/config/demoDate";
import { UUID_RE } from "@/lib/supabase/schoolExtras";

/** Read-only records behind the Executive campus sub-pages: students, today's diary, online classes, tests, meetings. */
export async function GET(request: Request) {
  const guard = await requireApiAuth({ allowedRoles: ["group"], allowMockRead: true });
  if (!guard.ok) return guard.response;
  if (guard.mode === "mock") return apiOk({ mode: "mock", students: [], diary: [], online: [], tests: [], ptms: [], exams: [], examStudents: {}, testRows: [], classSubjects: {} });

  const schoolId = guard.profile.school_id;
  if (!schoolId) return apiError("No school scope assigned.", 400);
  const campusId = new URL(request.url).searchParams.get("campusId") ?? "";
  if (!UUID_RE.test(campusId)) return apiError("campusId is not valid.", 400);

  const db = guard.supabase;
  const { data: campus } = await db.from("campuses").select("id").eq("id", campusId).eq("school_id", schoolId).maybeSingle();
  if (!campus) return apiError("Campus not found for your school.", 404);

  const sessionId = (await currentSessionId(db, schoolId)) ?? "00000000-0000-0000-0000-000000000000";

  const [students, diary, online, tests, meetings, marks, classes, testMarks, subjectRows] = await Promise.all([
    fetchAllRows((from, to) =>
      db.from("students")
        .select("id, admission_no, full_name, class_name, guardian_name, roll_no")
        .eq("school_id", schoolId).eq("campus_id", campusId).eq("is_active", true)
        .order("class_name").order("roll_no").order("id").range(from, to)
    ),
    db.from("diary_entries")
      .select("id, class_name, subject, title, created_at, posted_by")
      .eq("school_id", schoolId).eq("campus_id", campusId).eq("session_id", sessionId).eq("entry_date", getAppToday())
      .order("created_at", { ascending: false }).limit(200),
    db.from("online_classes")
      .select("id, class_name, subject, class_date, class_time, platform, attendees_count, status")
      .eq("school_id", schoolId).eq("campus_id", campusId).eq("session_id", sessionId)
      .order("class_date", { ascending: false }).limit(50),
    db.from("tests")
      .select("id, class_name, subject, title, test_type, test_date, avg_score, pass_pct, total_marks, status")
      .eq("school_id", schoolId).eq("campus_id", campusId).eq("session_id", sessionId)
      .order("test_date", { ascending: false }).limit(200),
    // Meetings are stored per campus in platform_settings (service role); the campus was checked above.
    guard.profile.offModules.includes("ptm")
      ? Promise.resolve({ data: null, error: null })
      : createSupabaseAdminClient().from("platform_settings").select("value").eq("key", `ptms:${schoolId}:${campusId}`).maybeSingle(),
    fetchAllRows((from, to) =>
      db.from("exam_marks").select("student_id, term, subject, obtained_marks, total_marks")
        .eq("school_id", schoolId).eq("campus_id", campusId).eq("session_id", sessionId).order("id").range(from, to)
    ),
    // Includes students who have left, so their marks still count under their class.
    fetchAllRows((from, to) =>
      db.from("students").select("id, class_name, full_name, roll_no, is_active").eq("school_id", schoolId).eq("campus_id", campusId).order("id").range(from, to)
    ),
    fetchAllRows((from, to) =>
      db.from("test_marks").select("student_id, obtained, tests!inner(class_name, subject, test_type, total_marks, session_id)")
        .eq("school_id", schoolId).eq("campus_id", campusId).eq("tests.session_id", sessionId).order("test_id").order("student_id").range(from, to)
    ),
    fetchAllRows((from, to) =>
      db.from("class_subjects").select("subject, classes_sections!inner(grade, section)")
        .eq("school_id", schoolId).eq("campus_id", campusId).eq("session_id", sessionId).order("id").range(from, to)
    ),
  ]);
  const err = students.error || diary.error || online.error || tests.error || meetings.error || marks.error || classes.error || testMarks.error || subjectRows.error;
  if (err) return apiError("Could not load campus records.", 500);

  const posters = [...new Set((diary.data ?? []).map((d) => d.posted_by).filter((x): x is string => !!x))];
  const names = new Map<string, string>();
  if (posters.length) {
    const { data } = await db.from("profiles").select("id, full_name").eq("school_id", schoolId).in("id", posters);
    for (const p of data ?? []) names.set(p.id, p.full_name);
  }

  // One row per mark, so the page can total them by class, subject or student.
  const who = new Map((classes.data ?? []).map((s) => [s.id as string, s]));
  const exams = (marks.data ?? [])
    .filter((m) => Number(m.total_marks) > 0)
    .map((m) => {
      const pct = (Number(m.obtained_marks) / Number(m.total_marks)) * 100;
      return { sid: m.student_id as string, cls: (who.get(m.student_id as string)?.class_name as string) ?? "—", term: m.term as string, subject: m.subject as string, entries: 1, sum: pct, passed: pct >= passPct() ? 1 : 0 };
    });
  const examStudents = Object.fromEntries((classes.data ?? []).map((s) => [s.id as string, { name: s.full_name as string, roll: s.roll_no as number | null, cls: s.class_name as string, active: s.is_active as boolean }]));
  // Same shape as the exam rows, with the test type in place of the term.
  const testRows = (testMarks.data ?? []).map((m) => {
    const t = m.tests as unknown as { class_name: string; subject: string; test_type: string | null; total_marks: number };
    const pct = (Number(m.obtained) / Number(t.total_marks || 100)) * 100;
    return { sid: m.student_id as string, cls: t.class_name, term: t.test_type || "Test", subject: t.subject, entries: 1, sum: pct, passed: pct >= passPct() ? 1 : 0 };
  });

  const classSubjects: Record<string, string[]> = {};
  for (const r of subjectRows.data ?? []) {
    const c = r.classes_sections as unknown as { grade: string; section: string };
    (classSubjects[`${c.grade}-${c.section}`] ??= []).push(r.subject as string);
  }

  return apiOk({
    mode: "supabase",
    classSubjects,
    exams,
    examStudents,
    testRows,
    students: students.data ?? [],
    diary: (diary.data ?? []).map(({ posted_by, ...d }) => ({ ...d, teacher: (posted_by && names.get(posted_by)) || "" })),
    online: online.data ?? [],
    tests: tests.data ?? [],
    // Without the invited students' ids: the School Owner list does not show them.
    ptms: (Array.isArray(meetings.data?.value) ? (meetings.data.value as Array<Record<string, unknown>>) : []).map((p) => ({
      id: p.id, date: p.date, start: p.start, cls: p.cls, teacher: p.teacher, mode: p.mode, agenda: p.agenda, status: p.status, link: p.link,
    })),
  });
}
