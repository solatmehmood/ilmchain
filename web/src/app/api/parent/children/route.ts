import { studentFeedback } from "@/lib/supabase/studentFeedback";
import { campusEvents } from "@/lib/supabase/calendarEvents";
import { apiError, apiOk, fetchAllRows, requireApiAuth } from "@/lib/supabase/apiGuard";
import { MOCK_CHALLANS, MOCK_STUDENTS } from "@/lib/services/mockData";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function GET(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["parent"],
    allowMockRead: true,
  });
  if (!guard.ok) return guard.response;

  const url = new URL(request.url);
  const requestedStudentId = url.searchParams.get("studentId");

  if (guard.mode === "mock") {
    const children = MOCK_STUDENTS.slice(0, 2);
    const activeChild = requestedStudentId
      ? children.find((c) => c.id === requestedStudentId) ?? null
      : children[0] ?? null;

    if (requestedStudentId && !activeChild) {
      return apiError("Forbidden: student is not linked to your parent account.", 403);
    }

    return apiOk({
      mode: "mock",
      children,
      activeChild,
      attendance: [
        { id: "att-1", att_date: "2026-12-08", status: "Present", note: null },
      ],
      diary: [
        {
          id: "dy-1",
          subject: "Mathematics",
          entry_date: "2026-12-08",
          title: "Addition Practice Sheet",
          instructions: "Complete page 42 exercises 1–10.",
        },
      ],
      onlineClasses: [],
      examMarks: [
        {
          id: "mk-1",
          term: "Term 2",
          subject: "Mathematics",
          obtained_marks: 92,
          total_marks: 100,
          grade: "A+",
        },
      ],
      challans: activeChild
        ? MOCK_CHALLANS.filter((c) => c.student_id === activeChild.id)
        : [],
    });
  }

  const schoolId = guard.profile.school_id;
  if (!schoolId) return apiError("No school scope assigned.", 400);

  // Parent Portal switched off by the Super Admin: no child data at all.
  const { data: portalRow } = await createSupabaseAdminClient().from("schools").select("features").eq("id", schoolId).maybeSingle();
  if ((portalRow?.features as Record<string, unknown> | null)?.portal === false) {
    return apiOk({ mode: "supabase", children: [], activeChild: null, attendance: [], diary: [], onlineClasses: [], examMarks: [], challans: [] });
  }

  // Strict parent_students isolation: ONLY linked children for auth.uid()
  const { data: links, error: linkErr } = await guard.supabase
    .from("parent_students")
    .select("student_id")
    .eq("parent_id", guard.profile.id)
    .eq("school_id", schoolId);

  if (linkErr) return apiError(linkErr.message, 500);

  const linkedIds = (links ?? []).map((l) => l.student_id);
  if (requestedStudentId && !linkedIds.includes(requestedStudentId)) {
    return apiError(
      "Forbidden: student is not linked to your parent account.",
      403
    );
  }

  if (linkedIds.length === 0) {
    return apiOk({
      mode: "supabase",
      children: [],
      activeChild: null,
      attendance: [],
      diary: [],
      onlineClasses: [],
      examMarks: [],
      challans: [],
    });
  }

  const { data: children, error: stuErr } = await guard.supabase
    .from("students")
    .select(
      "id, admission_no, school_id, campus_id, session_id, status, class_name, roll_no, full_name, photo_url, family_id, guardian_name, guardian_phone, concession_type, concession_value, concession_unit"
    )
    .eq("school_id", schoolId)
    .in("id", linkedIds)
    // Parents keep access after their child passes out.
    .or("is_active.eq.true,status.eq.passed_out");

  if (stuErr) return apiError(stuErr.message, 500);

  const activeChild = requestedStudentId
    ? (children ?? []).find((c) => c.id === requestedStudentId) ?? null
    : (children ?? [])[0] ?? null;

  if (!activeChild) {
    return apiOk({
      mode: "supabase",
      children: children ?? [],
      activeChild: null,
      attendance: [],
      diary: [],
      onlineClasses: [],
      examMarks: [],
      challans: [],
    });
  }

  const [attRes, diaryRes, onlineRes, marksRes, challansRes, testsRes, payRes] = await Promise.all([
    guard.supabase
      .from("attendance")
      .select("id, att_date, status, note")
      .eq("school_id", schoolId)
      .eq("student_id", activeChild.id)
      .eq("session_id", activeChild.session_id)
      .order("att_date", { ascending: false })
      .limit(90),
    guard.supabase
      .from("diary_entries")
      .select("id, class_name, subject, entry_date, title, instructions, entry_type, due_date")
      .eq("school_id", schoolId)
      .eq("campus_id", activeChild.campus_id)
      .eq("class_name", activeChild.class_name)
      .eq("session_id", activeChild.session_id)
      .order("entry_date", { ascending: false })
      .limit(30),
    guard.supabase
      .from("online_classes")
      .select("id, class_name, subject, teacher_id, class_date, class_time, platform, meeting_url, status, duration_min")
      .eq("school_id", schoolId)
      .eq("campus_id", activeChild.campus_id)
      .eq("class_name", activeChild.class_name)
      .eq("session_id", activeChild.session_id)
      .order("class_date", { ascending: false })
      .limit(20),
    guard.supabase
      .from("exam_marks")
      .select("id, term, subject, obtained_marks, total_marks, grade, remark")
      .eq("school_id", schoolId)
      .eq("student_id", activeChild.id)
      .eq("session_id", activeChild.session_id)
      .order("term", { ascending: true }),
    guard.supabase
      .from("fee_challans")
      .select(
        "id, challan_no, billing_month, due_date, tuition_pkr, activity_pkr, computer_pkr, extra_charges, discount_type, discount_reason, discount_amount_pkr, fine_pkr, installments, paid_pkr, status"
      )
      .eq("school_id", schoolId)
      .eq("student_id", activeChild.id)
      .order("billing_month", { ascending: false })
      .limit(24),
    guard.supabase
      .from("tests")
      .select("id, class_name, subject, test_date, title, total_marks, avg_score, pass_pct, status, test_type, start_time, duration_min, topics")
      .eq("school_id", schoolId)
      .eq("campus_id", activeChild.campus_id)
      .eq("class_name", activeChild.class_name)
      .eq("session_id", activeChild.session_id)
      .order("test_date", { ascending: false })
      .limit(30),
    guard.supabase
      .from("fee_payments")
      .select("id, receipt_no, paid_date, amount_pkr, method, reference, recorded_by, fee_challans(challan_no)")
      .eq("school_id", schoolId)
      .eq("student_id", activeChild.id)
      .order("paid_date", { ascending: false })
      .limit(48),
  ]);

  const subErr =
    attRes.error ||
    diaryRes.error ||
    onlineRes.error ||
    marksRes.error ||
    challansRes.error ||
    testsRes.error ||
    payRes.error;
  if (subErr) return apiError(subErr.message, 500);

  // Test marks are staff-only rows; a parent is sent their own child's score and nothing else.
  const testIds = (testsRes.data ?? []).map((t) => t.id as string);
  const { data: scores, error: scoreErr } = testIds.length
    ? await createSupabaseAdminClient().from("test_marks").select("test_id, obtained").eq("student_id", activeChild.id).in("test_id", testIds)
    : { data: [], error: null };
  if (scoreErr) return apiError(scoreErr.message, 500);
  const scoreOf = new Map((scores ?? []).map((m) => [m.test_id as string, Number(m.obtained)]));

  // Parents cannot read staff profiles (RLS): look up only the names of this class's online teachers.
  const teacherIds = [...new Set((onlineRes.data ?? []).map((o) => o.teacher_id).filter(Boolean))] as string[];
  const teacherNames = new Map<string, string>();
  if (teacherIds.length) {
    const { data: staff, error: staffErr } = await createSupabaseAdminClient()
      .from("profiles")
      .select("id, full_name")
      .eq("school_id", schoolId)
      .in("id", teacherIds);
    if (staffErr) return apiError(staffErr.message, 500);
    for (const t of staff ?? []) teacherNames.set(t.id, t.full_name);
  }

  // Voucher and receipt details the parent cannot read directly (RLS): scoped to this linked child's campus and receipts.
  const svc = createSupabaseAdminClient();
  const recorderIds = [...new Set((payRes.data ?? []).map((p) => p.recorded_by).filter(Boolean))] as string[];
  const [campusRes, rulesRes, recorderRes] = await Promise.all([
    svc.from("campuses").select("bank_name, bank_account_title, bank_account_no").eq("id", activeChild.campus_id).eq("school_id", schoolId).maybeSingle(),
    svc.from("discount_rules").select("late_fine_pkr").eq("campus_id", activeChild.campus_id).eq("school_id", schoolId).maybeSingle(),
    recorderIds.length ? svc.from("profiles").select("id, full_name").eq("school_id", schoolId).in("id", recorderIds) : Promise.resolve({ data: [] as { id: string; full_name: string }[] }),
  ]);
  const recorderNames = new Map((recorderRes.data ?? []).map((r) => [r.id, r.full_name]));

  // Modules the Super Admin switched off return no data (the pages are hidden, the API must not leak them either).
  const { data: schoolRow } = await svc.from("schools").select("features").eq("id", schoolId).maybeSingle();
  const flags = (schoolRow?.features ?? {}) as Record<string, unknown>;
  const on = (k: string) => flags[k] !== false;

  // Class teacher (the parent cannot read staff or class rows) and the child's rank among classmates per term.
  const [grade, ...rest] = String(activeChild.class_name).split("-");
  const section = rest.join("-");
  let classTeacher: string | null = null;
  let classSubjects: string[] = [];
  if (grade && section) {
    const { data: cls } = await svc.from("classes_sections").select("id, teacher_id").eq("school_id", schoolId).eq("campus_id", activeChild.campus_id).eq("session_id", activeChild.session_id).eq("grade", grade).eq("section", section).maybeSingle();
    if (cls?.id) {
      const { data: subs } = await svc.from("class_subjects").select("subject").eq("school_id", schoolId).eq("class_id", cls.id);
      classSubjects = (subs ?? []).map((r) => r.subject as string);
    }
    if (cls?.teacher_id) {
      const { data: t } = await svc.from("profiles").select("full_name").eq("id", cls.teacher_id).eq("school_id", schoolId).maybeSingle();
      classTeacher = t?.full_name ?? null;
    }
  }
  const classRanks: Record<string, { pos: number; of: number }> = {};
  if (on("exams")) {
    const { data: mates } = await svc.from("students").select("id").eq("school_id", schoolId).eq("campus_id", activeChild.campus_id).eq("session_id", activeChild.session_id).eq("class_name", activeChild.class_name).eq("is_active", true);
    const ids = (mates ?? []).map((m) => m.id);
    if (ids.length) {
      // One response is capped at 1000 rows and a class holds pupils x subjects x terms rows, so read page by page.
      const { data: allMarks } = await fetchAllRows((from, to) =>
        svc.from("exam_marks").select("student_id, term, subject, obtained_marks, total_marks").eq("school_id", schoolId).eq("session_id", activeChild.session_id).in("student_id", ids).order("id").range(from, to)
      );
      const byTerm = new Map<string, Map<string, { o: number; t: number; subs: Set<string> }>>();
      for (const m of allMarks ?? []) {
        const term = m.term || "First Term";
        const per = byTerm.get(term) ?? new Map<string, { o: number; t: number; subs: Set<string> }>();
        const cur = per.get(m.student_id) ?? { o: 0, t: 0, subs: new Set<string>() };
        cur.o += Number(m.obtained_marks); cur.t += Number(m.total_marks); cur.subs.add(m.subject);
        per.set(m.student_id, cur);
        byTerm.set(term, per);
      }
      for (const [term, per] of byTerm) {
        // Same rule as School Admin Results: a part-marked student has no position and is not ranked against.
        const expected = classSubjects.length ? classSubjects : [...new Set([...per.values()].flatMap((x) => [...x.subs]))];
        const complete = [...per.values()].filter((x) => expected.every((n) => x.subs.has(n)));
        const mine = per.get(activeChild.id);
        if (!mine || !mine.t || !complete.includes(mine)) continue;
        const pct = (x: { o: number; t: number }) => (x.t ? x.o / x.t : 0);
        const better = complete.filter((x) => pct(x) > pct(mine)).length;
        classRanks[term] = { pos: better + 1, of: complete.length };
      }
    }
  }

  return apiOk({
    mode: "supabase",
    classTeacher,
    classSubjects,
    classRanks,
    events: await campusEvents(schoolId, activeChild.campus_id),
    feedback: on("complaints") ? await studentFeedback(schoolId, { studentId: activeChild.id }, activeChild.session_id) : [],
    bank: campusRes.data ? { name: campusRes.data.bank_name, title: campusRes.data.bank_account_title, accountNo: campusRes.data.bank_account_no } : null,
    lateFinePKR: Number(rulesRes.data?.late_fine_pkr ?? 0),
    children: children ?? [],
    activeChild,
    attendance: attRes.data ?? [],
    diary: on("diary") ? diaryRes.data ?? [] : [],
    onlineClasses: !on("online") ? [] : (onlineRes.data ?? []).map((o) => ({ ...o, teacher_name: teacherNames.get(o.teacher_id ?? "") ?? null })),
    examMarks: on("exams") ? marksRes.data ?? [] : [],
    challans: on("fees") ? challansRes.data ?? [] : [],
    tests: on("testsched") ? (testsRes.data ?? []).map((t) => ({ ...t, my_score: scoreOf.get(t.id) ?? null })) : [],
    payments: !on("fees") ? [] : (payRes.data ?? []).map(({ recorded_by, ...p }) => ({ ...p, recorded_by_name: recorderNames.get(recorded_by ?? "") ?? null })),
  });
}
