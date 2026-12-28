import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { appDate } from "@/lib/config/demoDate";
import type { StudentFeedback } from "@/lib/config/studentFeedback";

/** Server only. The caller must already be allowed to see these rows; this only shapes them. */
export async function studentFeedback(schoolId: string, by: { studentId: string } | { teacherId: string }, sessionId: string): Promise<StudentFeedback[]> {
  const q = createSupabaseAdminClient()
    .from("student_feedback")
    .select("id, student_id, class_name, type, area, note, teacher_name, created_at, students(full_name)")
    .eq("school_id", schoolId)
    .eq("session_id", sessionId)
    .order("created_at", { ascending: false })
    .limit(200);
  const { data, error } = await ("studentId" in by ? q.eq("student_id", by.studentId) : q.eq("teacher_id", by.teacherId));
  if (error) return [];
  return (data ?? []).map((r) => ({
    id: r.id as string,
    studentId: r.student_id as string,
    student: (r.students as unknown as { full_name?: string } | null)?.full_name ?? "Student",
    className: r.class_name as string,
    type: r.type as string,
    area: r.area as string,
    note: r.note as string,
    teacher: r.teacher_name as string,
    date: appDate(new Date(r.created_at as string)),
  }));
}
