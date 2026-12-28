"use client";

/** Teacher · Timetable — my week as one grid (time by day), across all my classes. */

import React from "react";
import { TcHead } from "@/components/teacher/tcKit";
import { useTcView } from "@/components/teacher/tcUi";
import { useAuth } from "@/components/auth/AuthProvider";
import { useSchedule } from "@/lib/services/scheduleStore";
import { LessonWeek } from "@/components/schedule/LessonWeek";

/** 1 = Monday … 6 = Saturday; Sunday falls back to Monday. */
export const schoolDayOf = (iso: string) => { const d = new Date(`${iso}T00:00:00`).getDay(); return d === 0 ? 1 : d; };

export function TeacherTimetableView() {
  const v = useTcView();
  const S = useSchedule();
  const { session } = useAuth();
  const me = session?.user.id ?? "";
  const mine = S.slots.flatMap((s) => {
    const cs = S.classSubjects.find((x) => x.id === s.classSubjectId);
    const p = S.periods.find((x) => x.id === s.periodId);
    if (!p || cs?.teacherId !== me) return [];
    return [{ ...s, subject: cs.subject, t: S.timeOf(p, s.classId, s.day) }];
  });
  // One colour per class; with a single class, one per subject.
  const many = new Set(mine.map((m) => m.classId)).size > 1;
  const lessons = mine.filter((m) => !m.t.skip).map((m) => ({ day: m.day, time: m.t, title: m.subject, sub: S.className(m.classId), colorKey: many ? m.classId : m.subject }));

  return (
    <>
      <TcHead v={v} title="Timetable" sub="Your lessons for this week." />
      <div className="card">
        {lessons.length ? (
          <LessonWeek label="My weekly timetable" lessons={lessons} today={v.today} keyLabel={many ? S.className : undefined} />
        ) : (
          <div className="muted" style={{ padding: 28, textAlign: "center" }}>No lessons are assigned to you yet.</div>
        )}
      </div>
    </>
  );
}
