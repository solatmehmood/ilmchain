"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { designToast } from "@/lib/design/toasts";
import { getAppToday } from "@/lib/config/demoDate";
import type { ClassSubject, SyllabusTopic, TimetablePeriod, TimetableSlot, TopicProgress } from "@/lib/types/domain";
import type { ScheduleClass, ScheduleTeacher } from "@/lib/supabase/scheduleServer";
import { SLOT_ERROR_TEXT, TIMES_ERROR_TEXT, completionPct, effectiveTime, findSlotError, findTimesError, rollup, type PeriodTime } from "@/lib/services/schedule";
import * as api from "@/lib/services/scheduleApi";
import { SEED_CLASSES, SEED_CLASS_SUBJECTS, SEED_PERIODS, SEED_PERIOD_TIMES, SEED_PROGRESS, SEED_SLOTS, SEED_TEACHERS, SEED_TOPICS } from "@/lib/services/scheduleSeed";

/** One store for class subjects, timetable and syllabus, mounted by the admin, teacher, parent and executive layouts.
 *  Mock mode keeps state in localStorage; Supabase mode reads /api/schedule (row-level security scopes it per role). */

const KEY = "ilmchain_schedule_v2";
export const DAYS = [
  { n: 1, short: "Mon", long: "Monday" }, { n: 2, short: "Tue", long: "Tuesday" }, { n: 3, short: "Wed", long: "Wednesday" },
  { n: 4, short: "Thu", long: "Thursday" }, { n: 5, short: "Fri", long: "Friday" }, { n: 6, short: "Sat", long: "Saturday" },
];

interface Data {
  classes: ScheduleClass[];
  teachers: ScheduleTeacher[];
  classSubjects: ClassSubject[];
  periods: TimetablePeriod[];
  periodTimes: PeriodTime[];
  slots: TimetableSlot[];
  topics: SyllabusTopic[];
  progress: TopicProgress[];
}
const EMPTY: Data = { classes: [], teachers: [], classSubjects: [], periods: [], periodTimes: [], slots: [], topics: [], progress: [] };
const SEED: Data = { classes: SEED_CLASSES, teachers: SEED_TEACHERS, classSubjects: SEED_CLASS_SUBJECTS, periods: SEED_PERIODS, periodTimes: SEED_PERIOD_TIMES, slots: SEED_SLOTS, topics: SEED_TOPICS, progress: SEED_PROGRESS };

type Result = { ok: boolean; error?: string };

export interface ScheduleContextValue extends Data {
  loaded: boolean;
  reload: () => Promise<void>;
  className: (classId: string) => string;
  subjectsOfClass: (classId: string) => ClassSubject[];
  teacherName: (teacherId: string | null) => string;
  saveClassSubject: (input: { classId: string; subject: string; teacherId: string | null }) => Promise<Result>;
  removeClassSubject: (id: string) => Promise<Result>;
  savePeriod: (p: { id?: string; position: number; label: string; start: string; end: string; isBreak: boolean }) => Promise<Result>;
  removePeriod: (id: string) => Promise<Result>;
  /** Times of one period for one class on one weekday (class/day overrides applied). */
  timeOf: (period: TimetablePeriod, classId: string, day: number) => { start: string; end: string; skip: boolean; source: string };
  /** Replaces the timing overrides of one scope (class + weekday; null = every class / every day), optionally copying them to other classes. */
  savePeriodTimes: (input: { classId: string | null; day: number | null; rows: { periodId: string; start: string; end: string; skip: boolean }[]; copyToClassIds?: string[] }) => Promise<Result>;
  /** Places (or replaces) a class's subject in a cell. Returns an error message, or null when saved. */
  placeSlot: (s: { classId: string; day: number; periodId: string; classSubjectId: string }) => Promise<string | null>;
  removeSlot: (classId: string, day: number, periodId: string) => Promise<Result>;
  saveTopic: (t: { id?: string; classSubjectId?: string; term: string; unit: string; title: string; position: number }) => Promise<Result>;
  removeTopic: (id: string) => Promise<Result>;
  markTopic: (topicId: string, coveredOn?: string, note?: string) => Promise<Result>;
  unmarkTopic: (topicId: string) => Promise<Result>;
  /** Covered ÷ total topics of one class subject (optionally one term); null when it has no topics. */
  subjectCompletion: (classSubjectId: string, term?: string) => number | null;
  classCompletion: (classId: string, term?: string) => number | null;
  campusCompletion: (term?: string) => number | null;
}

const Ctx = createContext<ScheduleContextValue | null>(null);
const uid = (p: string) => `${p}-${Math.random().toString(36).slice(2, 9)}`;

export function ScheduleProvider({ children }: { children: React.ReactNode }) {
  const backend = isSupabaseConfigured();
  const { session } = useAuth();
  const ready = !!session && !session.mustChangePassword;
  const [data, setData] = useState<Data>(backend ? EMPTY : SEED);
  const [loaded, setLoaded] = useState(!backend);
  const dataRef = useRef(data);
  dataRef.current = data;

  const reload = useCallback(async () => {
    if (!backend) return;
    try {
      const snap = await api.apiFetchSchedule();
      setData({ classes: snap.classes, teachers: snap.teachers, classSubjects: snap.classSubjects, periods: snap.periods, periodTimes: snap.periodTimes ?? [], slots: snap.slots, topics: snap.topics, progress: snap.progress });
      setLoaded(true);
    } catch (err) {
      designToast(err instanceof Error ? err.message : "Could not load the timetable and syllabus.", "error");
    }
  }, [backend]);

  useEffect(() => {
    if (backend) { if (ready) void reload(); return; }
    try {
      const raw = window.localStorage.getItem(KEY);
      if (raw) { const p = JSON.parse(raw) as Data; if (p && Array.isArray(p.slots) && Array.isArray(p.topics)) setData({ ...SEED, ...p, classes: SEED.classes, teachers: SEED.teachers }); }
    } catch { /* ignore storage errors */ }
  }, [backend, ready, reload]);

  /** Mock mode: apply and persist. Supabase mode: run the request, then reload the truth. */
  const commit = useCallback(async (apply: (d: Data) => Data, remote: () => Promise<unknown>): Promise<Result> => {
    if (backend) {
      try { await remote(); void reload(); return { ok: true }; }
      catch (err) { return { ok: false, error: err instanceof TypeError ? "Could not reach the server. Check your connection and try again." : err instanceof Error ? err.message : "Could not save." }; }
    }
    const next = apply(dataRef.current);
    dataRef.current = next;
    setData(next);
    try { window.localStorage.setItem(KEY, JSON.stringify({ classSubjects: next.classSubjects, periods: next.periods, periodTimes: next.periodTimes, slots: next.slots, topics: next.topics, progress: next.progress })); } catch { /* ignore quota errors */ }
    return { ok: true };
  }, [backend, reload]);

  const className = useCallback((id: string) => data.classes.find((c) => c.id === id)?.label ?? "Class", [data.classes]);
  const teacherName = useCallback((id: string | null) => (id ? data.teachers.find((t) => t.id === id)?.name ?? "Teacher" : "Unassigned"), [data.teachers]);
  const subjectsOfClass = useCallback((classId: string) => data.classSubjects.filter((s) => s.classId === classId), [data.classSubjects]);

  const saveClassSubject: ScheduleContextValue["saveClassSubject"] = useCallback((input) => {
    const subject = input.subject.trim();
    if (!subject) return Promise.resolve({ ok: false, error: "Enter a subject name." });
    const cur = dataRef.current;
    const existing = cur.classSubjects.find((s) => s.classId === input.classId && s.subject.toLowerCase() === subject.toLowerCase());
    if (existing && input.teacherId && input.teacherId !== existing.teacherId) {
      // Reassigning a teacher must not put them in two classes at the same time (judged by real, class-wise times).
      const refs = cur.classSubjects.map((x) => ({ id: x.id, classId: x.classId, subject: x.subject, teacherId: x.id === existing.id ? input.teacherId : x.teacherId }));
      const clash = findTimesError(cur.periods, cur.periodTimes, cur.classes.map((c) => c.id), cur.slots, refs) === "teacher_clash";
      if (clash) return Promise.resolve({ ok: false, error: SLOT_ERROR_TEXT.teacher_clash });
    }
    return commit((d) => {
      const prev = d.classSubjects.find((s) => s.classId === input.classId && s.subject.toLowerCase() === subject.toLowerCase());
      const teacherNameVal = d.teachers.find((t) => t.id === input.teacherId)?.name;
      if (prev) {
        return { ...d, classSubjects: d.classSubjects.map((s) => (s.id === prev.id ? { ...s, teacherId: input.teacherId, teacherName: teacherNameVal } : s)) };
      }
      return { ...d, classSubjects: [...d.classSubjects, { id: uid("cs"), classId: input.classId, subject, teacherId: input.teacherId, teacherName: teacherNameVal }] };
    }, () => api.apiSaveClassSubject({ classId: input.classId, subject, teacherId: input.teacherId }));
  }, [commit]);

  const removeClassSubject: ScheduleContextValue["removeClassSubject"] = useCallback(async (id) => {
    const d = dataRef.current;
    if (!backend && (d.slots.some((s) => s.classSubjectId === id) || d.topics.some((t) => t.classSubjectId === id))) {
      return { ok: false, error: "This subject still has timetable slots or syllabus topics. Remove those first." };
    }
    return commit((x) => ({ ...x, classSubjects: x.classSubjects.filter((s) => s.id !== id) }), () => api.apiDeleteClassSubject(id));
  }, [backend, commit]);

  const savePeriod: ScheduleContextValue["savePeriod"] = useCallback(async (p) => {
    if (!(p.end > p.start)) return { ok: false, error: "End time must be after start time." };
    if (!backend && dataRef.current.periods.some((x) => x.position === p.position && x.id !== p.id)) return { ok: false, error: "Another period already uses that position." };
    if (!backend && p.id) {
      const cur = dataRef.current;
      const periods = cur.periods.map((x) => (x.id === p.id ? { ...x, start: p.start, end: p.end, isBreak: p.isBreak } : x));
      const refs = cur.classSubjects.map((x) => ({ id: x.id, classId: x.classId, subject: x.subject, teacherId: x.teacherId }));
      const bad = findTimesError(periods, cur.periodTimes, cur.classes.map((c) => c.id), cur.slots, refs);
      if (bad) return { ok: false, error: TIMES_ERROR_TEXT[bad] };
    }
    return commit((d) => {
      const row: TimetablePeriod = { id: p.id ?? uid("per"), position: p.position, label: p.label, start: p.start, end: p.end, isBreak: p.isBreak };
      const periods = p.id ? d.periods.map((x) => (x.id === p.id ? row : x)) : [...d.periods, row];
      return { ...d, periods: periods.sort((a, b) => a.position - b.position) };
    }, () => api.apiSavePeriod(p));
  }, [backend, commit]);

  const removePeriod: ScheduleContextValue["removePeriod"] = useCallback(async (id) => {
    if (!backend && dataRef.current.slots.some((s) => s.periodId === id)) return { ok: false, error: "This period still has classes in it. Clear them first." };
    return commit((d) => ({ ...d, periods: d.periods.filter((x) => x.id !== id), periodTimes: d.periodTimes.filter((t) => t.periodId !== id) }), () => api.apiDeletePeriod(id));
  }, [backend, commit]);

  const placeSlot: ScheduleContextValue["placeSlot"] = useCallback(async (s) => {
    const d = dataRef.current;
    const refs = d.classSubjects.map((x) => ({ id: x.id, classId: x.classId, subject: x.subject, teacherId: x.teacherId }));
    // The cell being replaced is not a conflict with itself.
    const others = d.slots.filter((x) => !(x.classId === s.classId && x.day === s.day && x.periodId === s.periodId));
    const err = findSlotError(others, s, refs, d.periods, d.periodTimes);
    if (err) return SLOT_ERROR_TEXT[err];
    const res = await commit(
      (x) => ({ ...x, slots: [...x.slots.filter((o) => !(o.classId === s.classId && o.day === s.day && o.periodId === s.periodId)), { id: uid("slot"), ...s }] }),
      () => api.apiSaveSlot(s)
    );
    return res.ok ? null : res.error ?? "Could not save.";
  }, [commit]);

  const removeSlot: ScheduleContextValue["removeSlot"] = useCallback(async (classId, day, periodId) => {
    const slot = dataRef.current.slots.find((s) => s.classId === classId && s.day === day && s.periodId === periodId);
    if (!slot) return { ok: true };
    return commit((d) => ({ ...d, slots: d.slots.filter((s) => s.id !== slot.id) }), () => api.apiDeleteSlot(slot.id));
  }, [commit]);

  const timeOf: ScheduleContextValue["timeOf"] = useCallback((period, classId, day) => effectiveTime(period, data.periodTimes, classId, day), [data.periodTimes]);

  const savePeriodTimes: ScheduleContextValue["savePeriodTimes"] = useCallback(async (input) => {
    const d = dataRef.current;
    const copy = input.classId === null ? [] : [...new Set(input.copyToClassIds ?? [])].filter((c) => c !== input.classId);
    const targets: (string | null)[] = input.classId === null ? [null] : [input.classId, ...copy];
    for (const r of input.rows) if (!r.skip && !(r.end > r.start)) return { ok: false, error: "End time must be after start time." };
    const kept = d.periodTimes.filter((t) => !(targets.includes(t.classId) && t.day === input.day));
    const added: PeriodTime[] = targets.flatMap((classId) => input.rows.map((r) => ({ id: uid("pt"), periodId: r.periodId, classId, day: input.day, start: r.start, end: r.end, skip: r.skip })));
    const proposed = [...kept, ...added];
    const refs = d.classSubjects.map((x) => ({ id: x.id, classId: x.classId, subject: x.subject, teacherId: x.teacherId }));
    const bad = findTimesError(d.periods, proposed, d.classes.map((c) => c.id), d.slots, refs);
    if (bad) return { ok: false, error: TIMES_ERROR_TEXT[bad] };
    return commit((x) => ({ ...x, periodTimes: proposed }), () => api.apiSavePeriodTimes({ classId: input.classId, day: input.day, rows: input.rows, copyToClassIds: copy }));
  }, [commit]);

  const saveTopic: ScheduleContextValue["saveTopic"] = useCallback(async (t) => {
    if (!t.title.trim()) return { ok: false, error: "Enter a topic title." };
    return commit((d) => {
      if (t.id) return { ...d, topics: d.topics.map((x) => (x.id === t.id ? { ...x, term: t.term, unit: t.unit, title: t.title.trim(), position: t.position } : x)) };
      if (!t.classSubjectId) return d;
      return { ...d, topics: [...d.topics, { id: uid("top"), classSubjectId: t.classSubjectId, term: t.term, unit: t.unit, title: t.title.trim(), position: t.position }] };
    }, () => api.apiSaveTopic({ ...t, title: t.title.trim() }));
  }, [commit]);

  const removeTopic: ScheduleContextValue["removeTopic"] = useCallback((id) =>
    commit((d) => ({ ...d, topics: d.topics.filter((t) => t.id !== id), progress: d.progress.filter((p) => p.topicId !== id) }), () => api.apiDeleteTopic(id)), [commit]);

  const markTopic: ScheduleContextValue["markTopic"] = useCallback((topicId, coveredOn, note) => {
    const on = coveredOn ?? getAppToday();
    return commit(
      (d) => ({ ...d, progress: [...d.progress.filter((p) => p.topicId !== topicId), { topicId, coveredOn: on, coveredBy: session?.user.id ?? null, note }] }),
      () => api.apiMarkTopic({ topicId, coveredOn: on, note })
    );
  }, [commit, session?.user.id]);

  const unmarkTopic: ScheduleContextValue["unmarkTopic"] = useCallback((topicId) =>
    commit((d) => ({ ...d, progress: d.progress.filter((p) => p.topicId !== topicId) }), () => api.apiUnmarkTopic(topicId)), [commit]);

  const subjectCompletion = useCallback((csId: string, term?: string) => {
    const topics = data.topics.filter((t) => t.classSubjectId === csId && (!term || t.term === term));
    const done = new Set(data.progress.map((p) => p.topicId));
    return completionPct(topics.length, topics.filter((t) => done.has(t.id)).length);
  }, [data.topics, data.progress]);
  const classCompletion = useCallback((classId: string, term?: string) =>
    rollup(data.classSubjects.filter((s) => s.classId === classId).map((s) => subjectCompletion(s.id, term))), [data.classSubjects, subjectCompletion]);
  const campusCompletion = useCallback((term?: string) =>
    rollup(data.classes.map((c) => classCompletion(c.id, term))), [data.classes, classCompletion]);

  const value = useMemo<ScheduleContextValue>(() => ({
    ...data, loaded, reload, className, teacherName, subjectsOfClass, saveClassSubject, removeClassSubject, savePeriod, removePeriod, timeOf, savePeriodTimes, placeSlot, removeSlot,
    saveTopic, removeTopic, markTopic, unmarkTopic, subjectCompletion, classCompletion, campusCompletion,
  }), [data, loaded, reload, className, teacherName, subjectsOfClass, saveClassSubject, removeClassSubject, savePeriod, removePeriod, timeOf, savePeriodTimes, placeSlot, removeSlot, saveTopic, removeTopic, markTopic, unmarkTopic, subjectCompletion, classCompletion, campusCompletion]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSchedule(): ScheduleContextValue {
  const v = useContext(Ctx);
  if (!v) throw new Error("useSchedule must be used inside <ScheduleProvider>.");
  return v;
}
