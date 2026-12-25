import { currentSessionId } from "@/lib/supabase/currentSession";
import { apiError, apiOk, fetchAllRows, requireApiAuth } from "@/lib/supabase/apiGuard";
import { getAppToday } from "@/lib/config/demoDate";
import { UUID_RE } from "@/lib/supabase/schoolExtras";

/** School Owner student attendance: per-campus counts for a day, or one campus's students with that day and the month so far. */
export async function GET(request: Request) {
  const guard = await requireApiAuth({ allowedRoles: ["group"], feature: "attendance" });
  if (!guard.ok) return guard.response;
  const schoolId = guard.profile.school_id;
  if (!schoolId) return apiError("No school scope assigned.", 400);
  const url = new URL(request.url);
  const campusId = url.searchParams.get("campusId");
  const today = getAppToday();
  const date = url.searchParams.get("date") || today;
  if (campusId && !UUID_RE.test(campusId)) return apiError("campusId is not valid.", 400);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date)) || date > today) return apiError("date is not valid.", 400);

  const db = guard.supabase;
  const sessionId = (await currentSessionId(db, schoolId)) ?? "00000000-0000-0000-0000-000000000000";
  type Student = { id: string; campus_id: string; admission_no: string; full_name: string; class_name: string; roll_no: number | null };
  type Mark = { student_id: string; campus_id: string; att_date: string; status: string };
  const [students, marks] = await Promise.all([
    fetchAllRows<Student>((from, to) => {
      let q = db.from("students").select("id, campus_id, admission_no, full_name, class_name, roll_no").eq("school_id", schoolId).eq("is_active", true);
      if (campusId) q = q.eq("campus_id", campusId);
      return q.order("class_name").order("roll_no").order("id").range(from, to);
    }),
    // One campus needs the month so far; the all-campus summary needs the day only.
    fetchAllRows<Mark>((from, to) => {
      let q = db.from("attendance").select("student_id, campus_id, att_date, status").eq("school_id", schoolId).eq("session_id", sessionId);
      q = campusId ? q.eq("campus_id", campusId).gte("att_date", `${date.slice(0, 7)}-01`).lte("att_date", date) : q.eq("att_date", date);
      return q.order("id").range(from, to);
    }),
  ]);
  if (students.error || marks.error) return apiError("Could not load attendance.", 500);

  const day = new Map<string, string>();
  const month = new Map<string, { present: number; marked: number }>();
  for (const m of marks.data) {
    if (m.att_date === date) day.set(m.student_id, m.status);
    const t = month.get(m.student_id) ?? { present: 0, marked: 0 };
    t.marked++;
    if (m.status !== "Absent") t.present++;
    month.set(m.student_id, t);
  }
  return apiOk({
    students: students.data.map((s) => ({ ...s, status: day.get(s.id) ?? null, ...(month.get(s.id) ?? { present: 0, marked: 0 }) })),
  });
}
