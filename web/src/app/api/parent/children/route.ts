import { apiError, apiOk, requireApiAuth } from "@/lib/supabase/apiGuard";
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
      .select("id, class_name, subject, test_date, title, total_marks, status, test_type, start_time, duration_min, topics")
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

  return apiOk({
    mode: "supabase",
    bank: campusRes.data ? { name: campusRes.data.bank_name, title: campusRes.data.bank_account_title, accountNo: campusRes.data.bank_account_no } : null,
    lateFinePKR: Number(rulesRes.data?.late_fine_pkr ?? 0),
    children: children ?? [],
    activeChild,
    attendance: attRes.data ?? [],
    diary: diaryRes.data ?? [],
    onlineClasses: (onlineRes.data ?? []).map((o) => ({ ...o, teacher_name: teacherNames.get(o.teacher_id ?? "") ?? null })),
    examMarks: marksRes.data ?? [],
    challans: challansRes.data ?? [],
    tests: testsRes.data ?? [],
    payments: (payRes.data ?? []).map(({ recorded_by, ...p }) => ({ ...p, recorded_by_name: recorderNames.get(recorded_by ?? "") ?? null })),
  });
}
