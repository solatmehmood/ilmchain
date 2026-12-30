"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { designToast } from "@/lib/design/toasts";
import { getAppToday } from "@/lib/config/demoDate";
import type { ClassSubject, SyllabusTopic, TimetablePeriod, TimetableSlot, TopicProgress } from "@/lib/types/domain";
import type { ScheduleClass, ScheduleTeacher } from "@/lib/supabase/scheduleServer";
import { SLOT_ERROR_TEXT, TIMES_ERROR_TEXT, completionPct, effectiveTime, findSlotError, findTimesError, type PeriodTime } from "@/lib/services/schedule";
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

export type ClassDayRow = { periodId?: string; label: string; isBreak: boolean; start: string; end: string; subjectId: string };

export interface ScheduleContextValue extends Data {
  /** Saves one class's own day: its lessons and breaks with their times, the subject of each lesson, the school week and an optional short Friday.
   *  Other classes are not touched. Returns an error message, or null when saved. */
  saveClassTimetable: (input: { classId: string; rows: ClassDayRow[]; saturday: boolean; fridayEnd: string; changed: boolean[] }) => Promise<string | null>;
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
  /** One weekday's changed lessons (period id to subject id, "" = no lesson), saved together or not at all. */
  saveClassDay: (classId: string, day: number, picks: Record<string, string>) => Promise<string | null>;
  saveTopic: (t: { id?: string; classSubjectId?: string; term: string; unit: string; title: string; position: number }) => Promise<Result>;
  removeTopic: (id: string) => Promise<Result>;
  markTopic: (topicId: string, coveredOn?: string, note?: string) => Promise<Result>;
  unmarkTopic: (topicId: string) => Promise<Result>;
  /** Covered ÷ total topics of one class subject (optionally one term); null when it has no topics. */
  subjectCompletion: (classSubjectId: string, term?: string) => number | null;
  classCompletion: (classId: string, term?: string) => number | null;
  campusCompletion: (term?: string) => number | null;
  coverage: (classIds: string[], term?: string) => number | null;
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

  /** A refused save stores nothing; a lost connection leaves the outcome unknown, so show what the server has. */
  const saveFailed = useCallback((error?: string) => {
    if (error?.startsWith("Could not reach the server")) { void reload(); return "Could not confirm the save. Check your connection, then check the timetable."; }
    return `${error ?? "Could not save."} Nothing was changed.`;
  }, [reload]);

  const saveClassTimetable: ScheduleContextValue["saveClassTimetable"] = useCallback(async ({ classId, rows, saturday, fridayEnd, changed }) => {
    const d = dataRef.current;
    // Each row sits in a stored period. Rows without one reuse a free period of the same kind, else a new one is made.
    const taken = new Set(rows.map((r) => r.periodId).filter(Boolean) as string[]);
    let position = d.periods.reduce((n, p) => Math.max(n, p.position), 0);
    const made: TimetablePeriod[] = [];
    const placed = rows.map((r) => {
      let id = r.periodId;
      if (!id) {
        const free = d.periods.find((p) => !taken.has(p.id) && p.isBreak === r.isBreak && (!r.isBreak || p.label === r.label));
        if (free) id = free.id;
        else {
          position += 1;
          // The shared default time is a late placeholder that never overlaps; each class sets its real time.
          const slot = `23:${String(position * 2).padStart(2, "0")}`;
          id = backend ? crypto.randomUUID() : uid("per");
          made.push({ id, position, label: r.isBreak ? r.label : `P${position}`, start: slot, end: `23:${String(position * 2 + 1).padStart(2, "0")}`, isBreak: r.isBreak });
        }
        taken.add(id);
      }
      return { ...r, periodId: id };
    });
    if (position > 20) return "A campus can hold 20 different periods and breaks. Reuse the same break names.";

    const week = saturday ? [1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5];
    const offFriday = (r: ClassDayRow) => !!fridayEnd && r.end > fridayEnd;
    const periods = [...d.periods, ...made];
    const classRows = periods.map((p) => {
      const r = placed.find((x) => x.periodId === p.id);
      return r ? { periodId: p.id, start: r.start, end: r.end, skip: false } : { periodId: p.id, start: p.start, end: p.end, skip: true };
    });
    const friday = fridayEnd ? classRows.map((c) => ({ ...c, skip: c.skip || c.end > fridayEnd })) : [];
    const saturdayOff = saturday ? [] : classRows.map((c) => ({ ...c, skip: true }));
    const shared = [
      ...d.periodTimes.filter((t) => t.classId === null && t.day === null).map((t) => ({ periodId: t.periodId, start: t.start, end: t.end, skip: t.skip })),
      ...made.map((p) => ({ periodId: p.id, start: p.start, end: p.end, skip: true })),
    ];

    // Slots to drop (period no longer used that day) and to write (new row or changed subject; single-day edits are kept).
    const mine = d.slots.filter((s) => s.classId === classId);
    const drop = mine.filter((s) => {
      const r = placed.find((x) => x.periodId === s.periodId);
      return !r || r.isBreak || !week.includes(s.day) || (s.day === 5 && offFriday(r)) || (changed[placed.indexOf(r)] && !r.subjectId);
    });
    const write = placed.flatMap((r, i) => {
      if (r.isBreak || !r.subjectId) return [];
      const fresh = !mine.some((s) => s.periodId === r.periodId);
      return week.filter((day) => !(day === 5 && offFriday(r)))
        .filter((day) => fresh || changed[i] || (day === 6 && !mine.some((s) => s.day === 6)))
        .map((day) => ({ classId, day, periodId: r.periodId, classSubjectId: r.subjectId }));
    });

    // Check the whole result before writing anything.
    const scoped = (c: string | null, day: number | null, list: typeof classRows): PeriodTime[] => list.map((x) => ({ ...x, id: uid("pt"), classId: c, day }));
    const times: PeriodTime[] = [
      ...d.periodTimes.filter((t) => !(t.classId === classId && (t.day === null || t.day >= 5)) && !(t.classId === null && t.day === null)),
      ...scoped(null, null, shared), ...scoped(classId, null, classRows), ...scoped(classId, 5, friday), ...scoped(classId, 6, saturdayOff),
    ];
    const kept = d.slots.filter((s) => !drop.includes(s) && !write.some((w) => w.classId === s.classId && w.day === s.day && w.periodId === s.periodId));
    const slots = [...kept, ...write.map((w) => ({ ...w, id: uid("slot") }))];
    const refs = d.classSubjects.map((x) => ({ id: x.id, classId: x.classId, subject: x.subject, teacherId: x.teacherId }));
    const bad = findTimesError(periods, times, d.classes.map((c) => c.id), slots, refs);
    if (bad) return TIMES_ERROR_TEXT[bad];

    const res = await commit(
      (x) => ({ ...x, periods, periodTimes: times, slots }),
      () => api.apiSaveClassTimetable({
        classId,
        newPeriods: made,
        times: [{ day: null, rows: classRows }, { day: 5, rows: friday }, { day: 6, rows: saturdayOff }],
        deleteSlots: drop.map((s) => s.id),
        slots: write.map(({ day, periodId, classSubjectId }) => ({ day, periodId, classSubjectId })),
      })
    );
    if (res.ok) return null;
    return saveFailed(res.error);
  }, [backend, commit, saveFailed]);

  const saveClassDay: ScheduleContextValue["saveClassDay"] = useCallback(async (classId, day, picks) => {
    const d = dataRef.current;
    const at = (periodId: string) => d.slots.find((s) => s.classId === classId && s.day === day && s.periodId === periodId);
    const changes = Object.entries(picks).filter(([periodId, subjectId]) => subjectId !== (at(periodId)?.classSubjectId ?? ""));
    if (!changes.length) return null;
    const gone = changes.map(([periodId]) => at(periodId)).filter(Boolean) as TimetableSlot[];
    const write = changes.filter(([, subjectId]) => subjectId).map(([periodId, classSubjectId]) => ({ day, periodId, classSubjectId }));
    const refs = d.classSubjects.map((x) => ({ id: x.id, classId: x.classId, subject: x.subject, teacherId: x.teacherId }));
    const next = d.slots.filter((s) => !gone.includes(s));
    for (const w of write) {
      const slot = { classId, ...w };
      const bad = findSlotError(next, slot, refs, d.periods, d.periodTimes);
      if (bad) return SLOT_ERROR_TEXT[bad];
      next.push({ id: uid("slot"), ...slot });
    }
    const res = await commit((x) => ({ ...x, slots: next }), () => api.apiSaveClassTimetable({ classId, deleteSlots: gone.map((s) => s.id), slots: write }));
    return res.ok ? null : saveFailed(res.error);
  }, [commit, saveFailed]);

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
  /** Covered topics over all topics of these classes, so class and campus figures agree. */
  const coverage = useCallback((classIds: string[], term?: string) => {
    const subjectIds = new Set(data.classSubjects.filter((s) => classIds.includes(s.classId)).map((s) => s.id));
    const topics = data.topics.filter((t) => subjectIds.has(t.classSubjectId) && (!term || t.term === term));
    const done = new Set(data.progress.map((p) => p.topicId));
    return completionPct(topics.length, topics.filter((t) => done.has(t.id)).length);
  }, [data.classSubjects, data.topics, data.progress]);
  const classCompletion = useCallback((classId: string, term?: string) => coverage([classId], term), [coverage]);
  const campusCompletion = useCallback((term?: string) => coverage(data.classes.map((c) => c.id), term), [coverage, data.classes]);

  const value = useMemo<ScheduleContextValue>(() => ({
    ...data, loaded, reload, className, teacherName, subjectsOfClass, saveClassSubject, removeClassSubject, savePeriod, removePeriod, timeOf, savePeriodTimes, placeSlot, saveClassTimetable, saveClassDay, removeSlot,
    saveTopic, removeTopic, markTopic, unmarkTopic, subjectCompletion, classCompletion, campusCompletion, coverage,
  }), [data, loaded, reload, className, teacherName, subjectsOfClass, saveClassSubject, removeClassSubject, savePeriod, removePeriod, timeOf, savePeriodTimes, placeSlot, removeSlot, saveClassDay, saveTopic, removeTopic, markTopic, unmarkTopic, subjectCompletion, classCompletion, campusCompletion, coverage]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSchedule(): ScheduleContextValue {
  const v = useContext(Ctx);
  if (!v) throw new Error("useSchedule must be used inside <ScheduleProvider>.");
  return v;
}
