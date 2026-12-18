// Pure timetable + syllabus logic shared by mock stores, API routes and views. No React/Supabase imports.

export type Slot = { classId: string; day: number; periodId: string; classSubjectId: string };
export type ClassSubjectRef = { id: string; classId: string; subject: string; teacherId: string | null };
export type Period = { id: string; position: number; start: string; end: string; isBreak: boolean };
export type SlotError = "teacher_clash" | "break_period" | "class_mismatch" | "duplicate";

export const SLOT_ERROR_TEXT: Record<SlotError, string> = {
  teacher_clash: "That teacher already has a class in this period.",
  break_period: "Classes cannot be placed in a break period.",
  class_mismatch: "That subject does not belong to this class.",
  duplicate: "This class already has a subject in this period.",
};

export function findSlotError(
  slots: Slot[],
  candidate: Slot,
  subjects: ClassSubjectRef[],
  periods: Period[]
): SlotError | null {
  const subject = subjects.find((s) => s.id === candidate.classSubjectId);
  if (!subject || subject.classId !== candidate.classId) return "class_mismatch";
  const period = periods.find((p) => p.id === candidate.periodId);
  if (!period) return "class_mismatch";
  if (period.isBreak) return "break_period";
  const sameCell = (s: Slot) => s.day === candidate.day && s.periodId === candidate.periodId;
  if (slots.some((s) => sameCell(s) && s.classId === candidate.classId && s.classSubjectId !== candidate.classSubjectId)) {
    return "duplicate";
  }
  if (subject.teacherId) {
    const clash = slots.some((s) => {
      if (!sameCell(s) || s.classId === candidate.classId) return false;
      return subjects.find((x) => x.id === s.classSubjectId)?.teacherId === subject.teacherId;
    });
    if (clash) return "teacher_clash";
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
