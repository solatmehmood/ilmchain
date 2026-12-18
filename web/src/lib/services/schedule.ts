// Pure timetable + syllabus logic shared by mock stores, API routes and views. No React/Supabase imports.

export type Slot = { classId: string; day: number; periodId: string; classSubjectId: string };
export type ClassSubjectRef = { id: string; classId: string; subject: string; teacherId: string | null };
export type Period = { id: string; position: number; start: string; end: string; isBreak: boolean };
export type SlotError = "teacher_clash" | "break_period" | "class_mismatch" | "duplicate" | "period_off";

export const SLOT_ERROR_TEXT: Record<SlotError, string> = {
  teacher_clash: "That teacher already has a class at that time.",
  break_period: "Classes cannot be placed in a break period.",
  class_mismatch: "That subject does not belong to this class.",
  duplicate: "This class already has a subject in this period.",
  period_off: "This class has no lesson in that period on this day.",
};

/** A per-class and/or per-weekday override of a period's times. classId null = every class, day null = every weekday. */
export type PeriodTime = { id?: string; periodId: string; classId: string | null; day: number | null; start: string; end: string; skip: boolean };
export type TimeSource = "class-day" | "class" | "day" | "default";
export type EffectiveTime = { start: string; end: string; skip: boolean; source: TimeSource };

/** Times of a period for one class on one weekday. Most specific override wins: class+day, class, day, then the campus default. */
export function effectiveTime(period: Period, times: PeriodTime[], classId: string, day: number): EffectiveTime {
  let best: { rank: number; t: PeriodTime } | null = null;
  for (const t of times) {
    if (t.periodId !== period.id) continue;
    if (t.classId !== null && t.classId !== classId) continue;
    if (t.day !== null && t.day !== day) continue;
    const rank = (t.classId !== null ? 2 : 0) + (t.day !== null ? 1 : 0);
    if (!best || rank > best.rank) best = { rank, t };
  }
  if (!best) return { start: period.start, end: period.end, skip: false, source: "default" };
  const source: TimeSource = best.t.classId !== null ? (best.t.day !== null ? "class-day" : "class") : best.t.day !== null ? "day" : "default";
  return { start: best.t.start, end: best.t.end, skip: best.t.skip, source };
}

/** HH:MM strings are zero padded, so they compare as text. Touching ranges do not overlap. */
export function timesOverlap(a: { start: string; end: string }, b: { start: string; end: string }): boolean {
  return a.start < b.end && b.start < a.end;
}

/** One class's day: every period in order with that class's own times (skipped periods are kept and flagged). */
export function classDay(periods: Period[], times: PeriodTime[], classId: string, day: number) {
  return [...periods]
    .sort((a, b) => a.position - b.position)
    .map((period) => ({ period, ...effectiveTime(period, times, classId, day) }));
}

export function findSlotError(
  slots: Slot[],
  candidate: Slot,
  subjects: ClassSubjectRef[],
  periods: Period[],
  times: PeriodTime[] = []
): SlotError | null {
  const subject = subjects.find((s) => s.id === candidate.classSubjectId);
  if (!subject || subject.classId !== candidate.classId) return "class_mismatch";
  const period = periods.find((p) => p.id === candidate.periodId);
  if (!period) return "class_mismatch";
  if (period.isBreak) return "break_period";
  const mine = effectiveTime(period, times, candidate.classId, candidate.day);
  if (mine.skip) return "period_off";
  if (slots.some((s) => s.classId === candidate.classId && s.day === candidate.day && s.periodId === candidate.periodId && s.classSubjectId !== candidate.classSubjectId)) {
    return "duplicate";
  }
  if (subject.teacherId) {
    const clash = slots.some((s) => {
      if (s.day !== candidate.day || s.classId === candidate.classId) return false;
      if (subjects.find((x) => x.id === s.classSubjectId)?.teacherId !== subject.teacherId) return false;
      const other = periods.find((p) => p.id === s.periodId);
      if (!other) return false;
      const theirs = effectiveTime(other, times, s.classId, s.day);
      return !theirs.skip && timesOverlap(mine, theirs);
    });
    if (clash) return "teacher_clash";
  }
  return null;
}

export type TimesError = "period_overlap" | "teacher_clash" | "period_off";
export const TIMES_ERROR_TEXT: Record<TimesError, string> = {
  period_overlap: "Two periods of a class would overlap. Check the start and end times.",
  teacher_clash: "These times put a teacher in two classes at once.",
  period_off: "A lesson is still placed in a period you switched off. Clear that lesson first.",
};

/** Checks a proposed full set of overrides against every class, weekday and placed lesson. Returns the first problem, or null. */
export function findTimesError(
  periods: Period[],
  times: PeriodTime[],
  classIds: string[],
  slots: Slot[],
  subjects: ClassSubjectRef[]
): TimesError | null {
  for (const classId of classIds) {
    for (let day = 1; day <= 6; day++) {
      const live = classDay(periods, times, classId, day).filter((r) => !r.skip);
      for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) if (timesOverlap(live[i], live[j])) return "period_overlap";
    }
  }
  const periodOf = (id: string) => periods.find((p) => p.id === id);
  const eff = slots.map((s) => {
    const p = periodOf(s.periodId);
    return p ? effectiveTime(p, times, s.classId, s.day) : null;
  });
  if (eff.some((e) => e?.skip)) return "period_off";
  for (let i = 0; i < slots.length; i++) {
    const ti = subjects.find((x) => x.id === slots[i].classSubjectId)?.teacherId;
    if (!ti) continue;
    for (let j = i + 1; j < slots.length; j++) {
      if (slots[j].day !== slots[i].day) continue;
      if (subjects.find((x) => x.id === slots[j].classSubjectId)?.teacherId !== ti) continue;
      if (eff[i] && eff[j] && timesOverlap(eff[i]!, eff[j]!)) return "teacher_clash";
    }
  }
  return null;
}

export function completionPct(totalTopics: number, coveredTopics: number): number | null {
  if (totalTopics <= 0) return null;
  return Math.round((coveredTopics / totalTopics) * 100);
}

export function rollup(pcts: (number | null)[]): number | null {
  const vals = pcts.filter((p): p is number => p !== null);
  if (!vals.length) return null;
  return Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
}

export function teacherDay(
  slots: Slot[],
  subjects: ClassSubjectRef[],
  periods: Period[],
  teacherId: string,
  day: number
): Slot[] {
  const pos = (id: string) => periods.find((p) => p.id === id)?.position ?? 0;
  return slots
    .filter((s) => s.day === day && subjects.find((x) => x.id === s.classSubjectId)?.teacherId === teacherId)
    .sort((a, b) => pos(a.periodId) - pos(b.periodId));
}
