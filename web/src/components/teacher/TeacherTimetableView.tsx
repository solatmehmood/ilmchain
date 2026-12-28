"use client";

/** Teacher · Timetable — my week as one grid (time by day), across all my classes. */

import React from "react";
import { TcHead } from "@/components/teacher/tcKit";
import { useTcView } from "@/components/teacher/tcUi";
import { useAuth } from "@/components/auth/AuthProvider";
import { useSchedule } from "@/lib/services/scheduleStore";
import { weekDates } from "@/components/schedule/WeekBoard";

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
  // Classes keep their own timings, so the rows are the distinct times this teacher actually teaches.
  const at = (m: (typeof mine)[number]) => `${m.t.start} – ${m.t.end}`;
  const times = [...new Set(mine.filter((m) => !m.t.skip).map(at))].sort();
  const week = weekDates(v.today);
  // One colour per class; with a single class, one per subject.
  const many = new Set(mine.map((m) => m.classId)).size > 1;
  const keys = [...new Set(mine.map((m) => (many ? m.classId : m.subject)))].sort();

  return (
    <>
      <TcHead v={v} title="Timetable" sub="Your lessons for this week." />
      <div className="card">
        {times.length ? (
          <>
          <div className="t-legend">
            {keys.map((k, i) => (
              <span key={k} className={`t-k${i % 6}`}>{many ? S.className(k) : k}</span>
            ))}
          </div>
          <div className="table-wrap">
            <table className="table t-week" aria-label="My weekly timetable">
              <thead>
                <tr>
                  <th>Time</th>
                  {week.map((d) => (
                    <th key={d.n} className={d.iso === v.today ? "now" : undefined}>
                      {d.long}
                      <span>{d.label}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {times.map((time) => (
                  <tr key={time}>
                    <td className="nw num">
                      <b>{time.split(" – ")[0]}</b>
                      <span className="t-end">{time.split(" – ")[1]}</span>
                    </td>
                    {week.map((d) => {
                      const m = mine.find((x) => x.day === d.n && !x.t.skip && at(x) === time);
                      return (
                        <td key={d.n} className={d.iso === v.today ? "now" : undefined}>
                          {m ? (
                            <div className={`t-lesson t-k${keys.indexOf(many ? m.classId : m.subject) % 6}`}>
                              <b>{m.subject}</b>
                              <span>{S.className(m.classId)}</span>
                            </div>
                          ) : null}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        ) : (
          <div className="muted" style={{ padding: 28, textAlign: "center" }}>No lessons are assigned to you yet.</div>
        )}
      </div>
    </>
  );
}
