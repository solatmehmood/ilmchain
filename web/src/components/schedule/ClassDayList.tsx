"use client";

/** One class's timetable as a day-by-day list: "08:00-08:40  English · Ms. Kiran Shahzad". Uses the class's own times (Friday, early dismissal, staggered breaks). */

import React from "react";
import type { ClassSubject, TimetablePeriod, TimetableSlot } from "@/lib/types/domain";
import { DAYS } from "@/lib/services/scheduleStore";

export function ClassDayList({
  classId,
  periods,
  slots,
  subjects,
  timeOf,
  teacherName,
  days = DAYS.map((d) => d.n),
  todayDay,
}: {
  classId: string;
  periods: TimetablePeriod[];
  slots: TimetableSlot[];
  subjects: ClassSubject[];
  timeOf: (period: TimetablePeriod, classId: string, day: number) => { start: string; end: string; skip: boolean };
  teacherName: (id: string | null) => string;
  days?: number[];
  todayDay?: number;
}) {
  const ordered = [...periods].sort((a, b) => a.position - b.position);
  return (
    <div className="day-list" aria-label="Timetable by day" style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", padding: 16 }}>
      {days.map((d) => {
        const rows = ordered
          .map((p) => ({ p, t: timeOf(p, classId, d) }))
          .filter((r) => !r.t.skip)
          .sort((a, b) => a.t.start.localeCompare(b.t.start));
        const lessons = rows.filter((r) => !r.p.isBreak && slots.some((s) => s.classId === classId && s.day === d && s.periodId === r.p.id)).length;
        const last = rows.at(-1)?.t.end;
        return (
          <section key={d} className="card" data-day={d} style={todayDay === d ? { background: "var(--fill)" } : undefined}>
            <div className="card-head">
              <div>
                <h3>{DAYS.find((x) => x.n === d)?.long}</h3>
                <p>{lessons ? `${lessons} lesson${lessons === 1 ? "" : "s"}${last ? ` · ends ${last}` : ""}` : "No lessons"}</p>
              </div>
            </div>
            <ul style={{ listStyle: "none", margin: 0, padding: "0 16px 12px", display: "grid", gap: 8 }}>
              {rows.map(({ p, t }) => {
                const slot = slots.find((s) => s.classId === classId && s.day === d && s.periodId === p.id);
                const cs = slot ? subjects.find((x) => x.id === slot.classSubjectId) : undefined;
                return (
                  <li key={p.id} data-period={p.id} style={{ display: "flex", gap: 12, alignItems: "baseline" }}>
                    <span className="num" style={{ minWidth: 98, fontVariantNumeric: "tabular-nums" }}>{t.start}–{t.end}</span>
                    {p.isBreak ? (
                      <span className="muted">{p.label || "Break"}</span>
                    ) : cs ? (
                      <span><strong>{cs.subject}</strong> <span className="muted sm">· {cs.teacherName ?? teacherName(cs.teacherId)}</span></span>
                    ) : (
                      <span className="muted sm">Free</span>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
