import { lateFineDue } from "@/lib/services/lateFine";
import { apiError, apiOk, fetchAllRows, requireApiAuth } from "@/lib/supabase/apiGuard";
import { nextDueDate } from "@/lib/services/installments";
import { MOCK_SCHOOLS, MOCK_STUDENTS } from "@/lib/services/mockData";
import { getAppToday } from "@/lib/config/demoDate";
import { currentSessionId } from "@/lib/supabase/currentSession";

export async function GET() {
  const guard = await requireApiAuth({
    allowedRoles: ["group"],
    allowMockRead: true,
  });
  if (!guard.ok) return guard.response;

  if (guard.mode === "mock") {
    const school = MOCK_SCHOOLS[0];
    return apiOk({
      mode: "mock",
      school: {
        id: school.id,
        name: school.name,
        slug: school.slug,
        plan: school.plan,
        status: school.status,
      },
      summary: {
        totalCampuses: school.campuses.length,
        totalStudents: MOCK_STUDENTS.length,
        totalStaff: 24,
        openIssues: 2,
      },
      campuses: school.campuses,
    });
  }

  const schoolId = guard.profile.school_id;
  if (!schoolId) {
    return apiError("No school scope assigned to this account.", 400);
  }

  const [schoolRes, campusesRes, studentsRes, staffRes, issuesRes, challansRes] =
    await Promise.all([
      guard.supabase
        .from("schools")
        .select("id, name, slug, plan, status, student_limit, assistant_name")
        .eq("id", schoolId)
        .single(),
      guard.supabase
        .from("campuses")
        .select("id, slug, name, city, head_name")
        .eq("school_id", schoolId)
        .order("created_at", { ascending: true }),
      fetchAllRows((from, to) =>
        guard.supabase.from("students").select("id, campus_id").eq("school_id", schoolId).eq("is_active", true).order("id").range(from, to)
      ),
      fetchAllRows((from, to) =>
        guard.supabase.from("profiles").select("id, campus_id, role").eq("school_id", schoolId).eq("is_active", true).in("role", ["group", "admin", "accountant", "teacher"]).order("id").range(from, to)
      ),
      fetchAllRows((from, to) =>
        guard.supabase.from("issues").select("id, status, campus_id").eq("school_id", schoolId).order("id").range(from, to)
      ),
      fetchAllRows((from, to) =>
        guard.supabase.from("fee_challans").select("campus_id, tuition_pkr, activity_pkr, computer_pkr, extra_charges, discount_amount_pkr, fine_pkr, paid_pkr, status").eq("school_id", schoolId).order("id").range(from, to)
      ),
    ]);

  const subError =
    schoolRes.error ||
    campusesRes.error ||
    studentsRes.error ||
    staffRes.error ||
    issuesRes.error ||
    challansRes.error;
  if (subError) return apiError(subError.message, 500);

  const students = studentsRes.data ?? [];
  const staff = staffRes.data ?? [];
  const issues = issuesRes.data ?? [];
  const challans = challansRes.data ?? [];

  const totalCollectedPKR = challans.reduce((sum, c) => sum + Number(c.paid_pkr ?? 0), 0);
  const totalBilledPKR = challans.reduce(
    (sum, c) =>
      sum +
      Math.max(
        0,
        Number(c.tuition_pkr ?? 0) +
          Number(c.activity_pkr ?? 0) +
          Number(c.computer_pkr ?? 0) +
          Number(c.fine_pkr ?? 0) +
          ((c.extra_charges ?? []) as Array<{ amount?: number }>).reduce((a, e) => a + Number(e.amount ?? 0), 0) -
          Number(c.discount_amount_pkr ?? 0)
      ),
    0
  );

  // Per-campus figures for the Executive pages. Attendance is grouped in the database: rows outgrow the 1000-row page quickly.
  const today = getAppToday();
  const db = guard.supabase;
  const count = async (table: string, campusId: string) => {
    let q = db.from(table).select("id", { count: "exact", head: true }).eq("school_id", schoolId).eq("campus_id", campusId);
    const res = await q;
    // A failed count must never become a real 0 (it showed 0% attendance and 248% on the Owner overview): fail the request instead.
    if (res.error || res.count === null) throw new Error(res.error?.message || "count unavailable");
    return res.count;
  };
  /** Today's marks of current students only, as the Attendance page counts them: not of someone who left today. */
  const countToday = async (campusId: string, status?: string[]) => {
    let q = db.from("attendance").select("id, students!inner(is_active)", { count: "exact", head: true }).eq("school_id", schoolId).eq("campus_id", campusId)
      .eq("att_date", today).eq("students.is_active", true);
    if (status) q = q.in("status", status);
    if (sessionId) q = q.or(`session_id.eq.${sessionId},session_id.is.null`);
    const res = await q;
    if (res.error || res.count === null) throw new Error(res.error?.message || "count unavailable");
    return res.count;
  };
  const sessionId = await currentSessionId(db, schoolId);
  const ATTENDED = ["Present", "Late"];
  const shift = (iso: string, days: number) => {
    const d = new Date(`${iso}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
  };
  const monday = shift(today, -((new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7));
  const weekStarts = Array.from({ length: 6 }, (_, i) => shift(monday, -7 * (5 - i)));
  // A full year, so the month pickers reach the whole session; the charts show the last six.
  const months = Array.from({ length: 12 }, (_, i) => 11 - i).map((back) => {
    const d = new Date(`${today.slice(0, 7)}-01T00:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() - back);
    return d.toISOString().slice(0, 7);
  });
  const { data: history, error: histErr } = await fetchAllRows((from, to) =>
    db
      .from("fee_challans")
      .select("campus_id, billing_month, tuition_pkr, activity_pkr, computer_pkr, extra_charges, discount_amount_pkr, fine_pkr, paid_pkr")
      .eq("school_id", schoolId)
      .in("billing_month", months)
      .order("id")
      .range(from, to)
  );
  if (histErr) return apiError(histErr.message, 500);
  const { data: money, error: moneyErr } = await fetchAllRows((from, to) =>
    db
      .from("fee_challans")
      .select("campus_id, student_id, billing_month, due_date, installments, tuition_pkr, activity_pkr, computer_pkr, extra_charges, discount_amount_pkr, fine_pkr, paid_pkr")
      .eq("school_id", schoolId)
      .or(`billing_month.eq.${today.slice(0, 7)},due_date.lt.${today}`)
      .order("id")
      .range(from, to)
  );
  if (moneyErr) return apiError(moneyErr.message, 500);
  const { data: rules, error: rulesErr } = await guard.supabase.from("discount_rules").select("campus_id, late_fine_pkr").eq("school_id", schoolId);
  if (rulesErr) return apiError(rulesErr.message, 500);
  type MoneyRow = Omit<NonNullable<typeof money>[number], "due_date" | "billing_month" | "installments" | "student_id">;
  const due = (c: MoneyRow) =>
    Math.max(
      0,
      Number(c.tuition_pkr ?? 0) + Number(c.activity_pkr ?? 0) + Number(c.computer_pkr ?? 0) + Number(c.fine_pkr ?? 0) +
        ((c.extra_charges ?? []) as Array<{ amount?: number }>).reduce((a, e) => a + Number(e.amount ?? 0), 0) -
        Number(c.discount_amount_pkr ?? 0)
    );

  // Current session's marks per campus and week, one read for every campus.
  const { data: attWeeks, error: attErr } = await fetchAllRows<{ campus_id: string; week: string; marked: number; present: number }>((from, to) =>
    db.rpc("sg_campus_attendance_weeks", { p_school: schoolId, p_session: sessionId }).order("campus_id").order("week").range(from, to)
  );
  if (attErr) return apiError(`Campus figures could not be loaded: ${attErr.message}. Please retry.`, 503);

  let campusStats: Awaited<ReturnType<typeof buildCampusStats>>;
  try {
    campusStats = await buildCampusStats();
  } catch (e) {
    return apiError(`Campus figures could not be loaded: ${(e as Error).message}. Please retry.`, 503);
  }
  async function buildCampusStats() {
    return Promise.all(
    (campusesRes.data ?? []).map(async (campus) => {
      const rows = (money ?? []).filter((c) => c.campus_id === campus.id);
      const month = rows.filter((c) => c.billing_month === today.slice(0, 7));
      const lateFine = Number((rules ?? []).find((r) => r.campus_id === campus.id)?.late_fine_pkr ?? 0);
      const voucher = (c: (typeof rows)[number]) => ({ total: due(c), paid: Number(c.paid_pkr ?? 0), fine: Number(c.fine_pkr ?? 0), dueDate: c.due_date, installments: c.installments as { dueDate: string }[] | null });
      const late = rows.filter((c) => due(c) > Number(c.paid_pkr ?? 0) && nextDueDate(voucher(c), due(c)) < today);
      const att = attWeeks.filter((w) => w.campus_id === campus.id);
      const marked = att.reduce((a, w) => a + Number(w.marked), 0);
      const attended = att.reduce((a, w) => a + Number(w.present), 0);
      const weeks = weekStarts.map((w) => {
        const row = att.find((x) => x.week === w);
        const m = Number(row?.marked ?? 0);
        const p = Number(row?.present ?? 0);
        return { w, marked: m, present: p, pct: m ? Math.round((p / m) * 1000) / 10 : null };
      });
      const [classesCount, onlineClasses, tests, markedToday, presentToday] = await Promise.all([
        count("classes_sections", campus.id),
        count("online_classes", campus.id),
        count("tests", campus.id),
        countToday(campus.id),
        countToday(campus.id, ATTENDED),
      ]);
      return {
        campus_id: campus.id,
        campusName: campus.name,
        headName: campus.head_name ?? "",
        studentsCount: students.filter((s) => s.campus_id === campus.id).length,
        billedPKR: month.reduce((a, c) => a + due(c), 0),
        collectedPKR: month.reduce((a, c) => a + Number(c.paid_pkr ?? 0), 0),
        overduePKR: late.reduce((a, c) => a + due(c) - Number(c.paid_pkr ?? 0) + lateFineDue(voucher(c), lateFine, today), 0),
        overdueStudents: new Set(late.map((c) => c.student_id)).size,
        attendancePct: marked ? Math.round((attended / marked) * 1000) / 10 : 0,
        classesCount,
        onlineClassesCount: onlineClasses,
        testsCompleted: tests,
        attendanceMarked: marked,
        todayMarked: markedToday,
        todayPresent: presentToday,
        weeks: weeks.filter((w) => w.pct !== null),
        months: months.map((m) => {
          const h = (history ?? []).filter((c) => c.campus_id === campus.id && c.billing_month === m);
          return { m, billed: h.reduce((a, c) => a + due(c), 0), collected: h.reduce((a, c) => a + Number(c.paid_pkr ?? 0), 0) };
        }),
      };
    })
  );
  }

  return apiOk({
    campusStats,
    mode: "supabase",
    school: schoolRes.data,
    summary: {
      totalCampuses: (campusesRes.data ?? []).length,
      totalStudents: students.length,
      totalStaff: staff.length,
      openIssues: issues.filter((i) => i.status !== "Resolved").length,
      totalCollectedPKR,
      totalPendingPKR: Math.max(0, totalBilledPKR - totalCollectedPKR),
    },
    campuses: (campusesRes.data ?? []).map((campus) => ({
      ...campus,
      studentCount: students.filter((s) => s.campus_id === campus.id).length,
      staffCount: staff.filter((st) => st.campus_id === campus.id).length,
    })),
  });
}
