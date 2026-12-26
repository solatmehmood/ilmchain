"use client";

/** One class's current week as day columns: each day lists that class's own lessons and breaks in time order.
 *  Read-only; shared by School Admin and Parent, so both always match. */

import React from "react";
import type { ClassSubject, TimetablePeriod, TimetableSlot } from "@/lib/types/domain";
import { DAYS } from "@/lib/services/scheduleStore";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** The dates of the running school week; on Sunday, the week about to start. */
export function weekDates(today: string) {
  const d = new Date(`${today}T00:00:00`);
  d.setDate(d.getDate() + (d.getDay() === 0 ? 1 : 1 - d.getDay()));
  return DAYS.map((x, i) => {
    const at = new Date(d);
    at.setDate(d.getDate() + i);
    const iso = `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, "0")}-${String(at.getDate()).padStart(2, "0")}`;
    return { ...x, iso, label: `${at.getDate()} ${MONTHS[at.getMonth()]}` };
  });
}

export function WeekBoard({
  classId,
  periods,
  slots,
  subjects,
  timeOf,
  teacherName,
  days,
  today,
}: {
  classId: string;
  periods: TimetablePeriod[];
  slots: TimetableSlot[];
  subjects: ClassSubject[];
  timeOf: (period: TimetablePeriod, classId: string, day: number) => { start: string; end: string; skip: boolean };
  teacherName: (id: string | null) => string;
  days: number[];
  today: string;
}) {
  const own = subjects.filter((s) => s.classId === classId);
  return (
    <div className="wk" aria-label="Weekly timetable">
      {weekDates(today)
        .filter((d) => days.includes(d.n))
        .map((d) => {
          const rows = periods
            .map((p) => ({ p, t: timeOf(p, classId, d.n) }))
            .filter((r) => !r.t.skip)
            .sort((a, b) => a.t.start.localeCompare(b.t.start));
          const now = d.iso === today;
          return (
            <section key={d.n} className={now ? "wk-day now" : "wk-day"} data-day={d.n}>
              <header>
                <b>{d.long}</b>
                <span>{d.label}</span>
                <small className="num">{rows.length ? `${rows[0].t.start} – ${rows.at(-1)!.t.end}` : "Off"}</small>
              </header>
              {rows.map(({ p, t }) => {
                const slot = slots.find((s) => s.classId === classId && s.day === d.n && s.periodId === p.id);
                const i = slot ? own.findIndex((s) => s.id === slot.classSubjectId) : -1;
                const cs = i < 0 ? undefined : own[i];
                if (p.isBreak) {
                  return (
                    <div key={p.id} className="wk-break">
                      {p.label || "Break"} <span className="num">{t.start} – {t.end}</span>
                    </div>
                  );
                }
                const body = (
                  <>
                    <span className="wk-time num">{t.start} – {t.end}</span>
                    <b>{cs?.subject ?? "Free"}</b>
                    {cs ? <span>{cs.teacherName ?? teacherName(cs.teacherId)}</span> : null}
                  </>
                );
                const cls = cs ? `wk-lesson wk-c${i % 6}` : "wk-lesson empty";
                return <div key={p.id} className={cls}>{body}</div>;
              })}
            </section>
          );
        })}
    </div>
  );
}
