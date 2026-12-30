import type { ScheduleSnapshot } from "@/lib/supabase/scheduleServer";

/** Thin client for /api/schedule (read) and the admin/teacher write routes. Used by scheduleStore only in Supabase mode. */
interface ApiOk { ok: true; [k: string]: unknown }
async function call(method: string, url: string, body?: unknown): Promise<ApiOk> {
  const res = await fetch(url, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: "same-origin",
  });
  const json = (await res.json().catch(() => null)) as (ApiOk & { error?: string }) | null;
  if (!res.ok || !json || json.ok !== true) throw new Error(json?.error ?? `Request failed (${res.status}).`);
  return json;
}

export async function apiFetchSchedule(campusId?: string): Promise<ScheduleSnapshot> {
  const j = await call("GET", `/api/schedule${campusId ? `?campusId=${encodeURIComponent(campusId)}` : ""}`);
  return j as unknown as ScheduleSnapshot;
}
export const apiSaveClassSubject = (b: { classId: string; subject: string; teacherId: string | null }) => call("POST", "/api/admin/class-subjects", b);
export const apiDeleteClassSubject = (id: string) => call("DELETE", `/api/admin/class-subjects?id=${id}`);
export const apiSavePeriod = (b: { id?: string; position: number; label: string; start: string; end: string; isBreak: boolean }) => call("POST", "/api/admin/timetable", { kind: "period", ...b });
export const apiDeletePeriod = (id: string) => call("DELETE", `/api/admin/timetable?kind=period&id=${id}`);
export const apiSaveSlot = (b: { classId: string; day: number; periodId: string; classSubjectId: string }) => call("POST", "/api/admin/timetable", { kind: "slot", ...b });
export const apiSaveClassTimetable = (b: {
  classId: string;
  newPeriods?: { id: string; position: number; label: string; start: string; end: string; isBreak: boolean }[];
  times?: { day: number | null; rows: { periodId: string; start: string; end: string; skip: boolean }[] }[] | null;
  deleteSlots: string[];
  slots: { day: number; periodId: string; classSubjectId: string }[];
}) => call("POST", "/api/admin/timetable", { kind: "class", ...b });
export const apiDeleteSlot = (id: string) => call("DELETE", `/api/admin/timetable?kind=slot&id=${id}`);
export const apiSaveTopic = (b: { id?: string; classSubjectId?: string; term: string; unit: string; title: string; position: number }) => call("POST", "/api/admin/syllabus", b);
export const apiDeleteTopic = (id: string) => call("DELETE", `/api/admin/syllabus?id=${id}`);
export const apiMarkTopic = (b: { topicId: string; coveredOn: string; note?: string }) => call("POST", "/api/teacher/syllabus-progress", b);
export const apiUnmarkTopic = (topicId: string) => call("DELETE", `/api/teacher/syllabus-progress?topicId=${topicId}`);
export const apiSavePeriodTimes = (b: { classId: string | null; day: number | null; rows: { periodId: string; start: string; end: string; skip: boolean }[]; copyToClassIds?: string[] }) => call("POST", "/api/admin/timetable", { kind: "times", ...b });
