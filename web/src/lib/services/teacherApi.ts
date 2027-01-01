import { apiFetch } from "@/lib/services/apiFetch";
import { sessionEnded } from "@/lib/services/sessionEnded";
import { appDate } from "@/lib/config/demoDate";
import type { Student } from "@/lib/types/domain";
import { getAppToday } from "@/lib/config/demoDate";
import { mapStudentRows } from "./adminApi";
import type { AttendanceStatus, DiaryEntry, TeacherFeedbackItem, TeacherOnlineClass, TeacherTest } from "./teacherStore";

/** Thin client for /api/teacher/* (+ students, feedback). Used by teacherStore only when the Supabase backend flag is on. */

type Row = Record<string, unknown>;
const num = (v: unknown) => Number(v ?? 0);
const str = (v: unknown) => (v == null ? "" : String(v));

async function call(method: string, url: string, body?: unknown): Promise<Row> {
  const res = await apiFetch(url, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: "same-origin",
  });
  if (res.status === 401) return sessionEnded();
  const json = (await res.json().catch(() => null)) as (Row & { error?: string }) | null;
  if (!res.ok || !json || json.ok !== true) throw new Error(json?.error ?? `Request failed (${res.status}).`);
  return json;
}
const rows = (v: unknown) => (v ?? []) as Row[];

/** Exam sheet key `${term}|${className}|${subject}` -> student (admission no) -> written (/70) and practical (/30). */
export type MarkSheets = Record<string, Record<string, { w: number; p: number }>>;

export interface TeacherSnapshot {
  students: Student[];
  /** admission no -> student row uuid (attendance / marks writes need it). */
  dbIds: Record<string, string>;
  attendance: Record<string, AttendanceStatus>;
  /** ISO date -> admission no -> status (all fetched dates). */
  attendanceByDate: Record<string, Record<string, AttendanceStatus>>;
  diary: DiaryEntry[];
  onlineClasses: TeacherOnlineClass[];
  tests: TeacherTest[];
  /** Classes whose `classes_sections.teacher_id` is this teacher ("Class Nine-A"). */
  classTeacherOf: string[];
  markSheets: MarkSheets;
  examMarks: Record<string, number>;
  feedback: TeacherFeedbackItem[];
}

export async function apiFetchTeacher(userId: string): Promise<TeacherSnapshot> {
  const [s, att, d, oc, t, m, fb, cl] = await Promise.all([
    call("GET", "/api/admin/students"),
    call("GET", "/api/teacher/attendance"),
    call("GET", "/api/teacher/diary"),
    call("GET", "/api/teacher/online-classes"),
    call("GET", "/api/teacher/tests"),
    call("GET", "/api/teacher/exam-marks"),
    call("GET", "/api/parent/feedback"),
    call("GET", "/api/admin/classes"),
  ]);

  const dbIds: Record<string, string> = {};
  const byUuid: Record<string, string> = {};
  const students: Student[] = mapStudentRows(rows(s.students)).map(({ dbId, ...x }) => {
    dbIds[x.id] = dbId as string;
    byUuid[dbId as string] = x.id;
    return x as Student;
  });

  // Today's register + all fetched dates + each student's attendance % over the returned records.
  const attendance: Record<string, AttendanceStatus> = {};
  const attendanceByDate: Record<string, Record<string, AttendanceStatus>> = {};
  const seen: Record<string, { in: number; all: number }> = {};
  rows(att.attendance).forEach((a) => {
    const id = byUuid[str(a.student_id)];
    if (!id) return;
    const rawStatus = str(a.status);
    const status: AttendanceStatus =
      rawStatus === "Absent" && str(a.note) === "Leave"
        ? "Leave"
        : (rawStatus as AttendanceStatus);
    const c = (seen[id] ||= { in: 0, all: 0 });
    c.all++;
    if (rawStatus !== "Absent") c.in++;
    const attDate = str(a.att_date);
    if (attDate) (attendanceByDate[attDate] ||= {})[id] = status;
    if (attDate === getAppToday()) attendance[id] = status;
  });
  students.forEach((x) => {
    const c = seen[x.id];
    if (c) x.attendancePct = Math.round((c.in / c.all) * 1000) / 10;
  });

  const scope = (x: Row) => ({
    id: str(x.id),
    school_id: str(x.school_id) || "sch-1",
    campus_id: str(x.campus_id) || "cmp-1",
    className: str(x.class_name),
    subject: str(x.subject),
  });
  const mine = (owner: unknown) => !owner || owner === userId;

  const diary: DiaryEntry[] = rows(d.diary)
    .filter((x) => mine(x.posted_by))
    .map((x) => ({ ...scope(x), date: str(x.entry_date), title: str(x.title), instructions: str(x.instructions), type: (str(x.entry_type) || "Homework") as DiaryEntry["type"], due: str(x.due_date) }));

  const onlineClasses: TeacherOnlineClass[] = rows(oc.onlineClasses)
    .filter((x) => x.teacher_id === userId)
    .map((x) => ({
      ...scope(x), date: str(x.class_date), time: str(x.class_time), platform: str(x.platform) as TeacherOnlineClass["platform"],
      meetingUrl: str(x.meeting_url), status: str(x.status) as TeacherOnlineClass["status"],
      durationMin: x.duration_min == null ? undefined : num(x.duration_min),
    }));

  const tests: TeacherTest[] = rows(t.tests).map((x) => ({
    ...scope(x), mine: x.created_by === userId, hasMarks: !!(x.test_marks as Array<{ count: number }> | undefined)?.[0]?.count, date: str(x.test_date), title: str(x.title), totalMarks: num(x.total_marks),
    avgScore: x.avg_score == null ? undefined : num(x.avg_score), status: str(x.status) as TeacherTest["status"],
    testType: x.test_type ? str(x.test_type) : undefined, startTime: x.start_time ? str(x.start_time) : undefined,
    durationMin: x.duration_min == null ? undefined : num(x.duration_min), topics: x.topics ? str(x.topics) : undefined,
  }));

  const markSheets: MarkSheets = {};
  const examMarks: Record<string, number> = {};
  rows(m.marks).forEach((x) => {
    const st = x.students as Row | null;
    const id = str(st?.admission_no);
    if (!id) return;
    const totalMarks = num(x.total_marks);
    const total = totalMarks > 0 ? Math.round((num(x.obtained_marks) / totalMarks) * 100) : 0;
    // Rows saved before the split was stored hold the total only: show those 70 : 30.
    const w = x.written_marks == null ? Math.min(70, Math.round(total * 0.7)) : num(x.written_marks);
    const p = x.practical_marks == null ? Math.min(30, total - w) : num(x.practical_marks);
    (markSheets[`${str(x.term)}|${str(st?.class_name)}|${str(x.subject)}`] ||= {})[id] = { w, p };
    examMarks[id] ??= total; // newest first
  });

  // Newest first from the API; display ids count up from the oldest.
  const issues = rows(fb.issues);
  const feedback: TeacherFeedbackItem[] = issues.map((x, i) => ({
    id: `CF-${1000 + issues.length - i}`,
    school_id: str(x.school_id) || "sch-1",
    campus_id: str(x.campus_id) || "cmp-1",
    date: str(x.created_at).slice(0, 10),
    type: str(x.type) as TeacherFeedbackItem["type"],
    subject: str(x.subject),
    detail: str(x.detail),
    category: x.category ? str(x.category) : undefined,
    status: str(x.status) as TeacherFeedbackItem["status"],
    response: x.official_response ? str(x.official_response) : undefined,
    replyBy: x.responded_by_name ? str(x.responded_by_name) : undefined,
    replyRole: x.responded_by_role ? str(x.responded_by_role) : undefined,
    replyAt: x.responded_at ? appDate(new Date(str(x.responded_at))) : undefined,
  }));

  const classTeacherOf = rows(cl.classes)
    .filter((x) => x.teacher_id === userId)
    .map((x) => `${str(x.grade)}-${str(x.section)}`);

  return { classTeacherOf, students, dbIds, attendance, attendanceByDate, diary, onlineClasses, tests, markSheets, examMarks, feedback };
}

export async function apiSaveAttendance(
  entries: Array<{ student_id: string; status: AttendanceStatus }>,
  attDate: string = getAppToday()
): Promise<void> {
  const payload = entries.map((e) =>
    e.status === "Leave"
      ? { student_id: e.student_id, status: "Absent", note: "Leave" }
      : { student_id: e.student_id, status: e.status, note: null }
  );
  await call("POST", "/api/teacher/attendance", { att_date: attDate, entries: payload });
}

export async function apiAddDiary(e: Omit<DiaryEntry, "id" | "school_id" | "campus_id">): Promise<void> {
  await call("POST", "/api/teacher/diary", { class_name: e.className, subject: e.subject, entry_date: e.date, title: e.title, instructions: e.instructions, entry_type: e.type, due_date: e.due || null });
}

export async function apiAddOnline(o: Omit<TeacherOnlineClass, "id" | "school_id" | "campus_id" | "status">): Promise<void> {
  await call("POST", "/api/teacher/online-classes", { class_name: o.className, subject: o.subject, class_date: o.date, class_time: o.time, platform: o.platform, meeting_url: o.meetingUrl, duration_min: o.durationMin });
}

export async function apiSetOnlineStatus(id: string, status: TeacherOnlineClass["status"]): Promise<void> {
  await call("PATCH", "/api/teacher/online-classes", { id, status });
}

export async function apiRemoveDiary(id: string): Promise<void> {
  await call("DELETE", `/api/teacher/diary?id=${encodeURIComponent(id)}`);
}

export async function apiRemoveOnline(id: string): Promise<void> {
  await call("DELETE", `/api/teacher/online-classes?id=${encodeURIComponent(id)}`);
}

export async function apiRemoveTest(id: string): Promise<void> {
  await call("DELETE", `/api/teacher/tests?id=${encodeURIComponent(id)}`);
}

function testDetails(t: Partial<Pick<TeacherTest, "testType" | "startTime" | "durationMin" | "topics">>) {
  return {
    ...(t.testType ? { test_type: t.testType } : {}),
    ...(t.startTime ? { start_time: t.startTime } : {}),
    ...(t.durationMin ? { duration_min: t.durationMin } : {}),
    ...(t.topics !== undefined ? { topics: t.topics } : {}),
  };
}

export async function apiAddTest(t: Omit<TeacherTest, "id" | "school_id" | "campus_id" | "status">): Promise<void> {
  await call("POST", "/api/teacher/tests", { class_name: t.className, subject: t.subject, test_date: t.date, title: t.title, total_marks: t.totalMarks, ...testDetails(t) });
}

export async function apiUpdateTest(
  id: string,
  patch: Partial<Pick<TeacherTest, "className" | "subject" | "date" | "title" | "totalMarks" | "status" | "testType" | "startTime" | "durationMin" | "topics">>
): Promise<void> {
  const body: Record<string, unknown> = { id, ...testDetails(patch) };
  if (patch.className !== undefined) body.class_name = patch.className;
  if (patch.subject !== undefined) body.subject = patch.subject;
  if (patch.date !== undefined) body.test_date = patch.date;
  if (patch.title !== undefined) body.title = patch.title;
  if (patch.totalMarks !== undefined) body.total_marks = patch.totalMarks;
  if (patch.status !== undefined) body.status = patch.status;
  await call("PATCH", "/api/teacher/tests", body);
}

export async function apiSaveMarks(term: string, subject: string, entries: Array<{ student_id: string; obtained_marks: number; written_marks: number; practical_marks: number }>, clear: string[] = []): Promise<void> {
  await call("POST", "/api/teacher/exam-marks", { term, subject, entries: entries.map((e) => ({ ...e, total_marks: 100 })), clear });
}

export async function apiAddFeedback(f: Pick<TeacherFeedbackItem, "type" | "subject" | "detail" | "category">): Promise<void> {
  await call("POST", "/api/parent/feedback", { type: f.type, subject: f.subject, detail: f.detail, category: f.category });
}
