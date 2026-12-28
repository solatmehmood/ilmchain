"use client";

/** A week of lessons as one grid (time by day) with a colour legend. Shared by Teacher and Parent Timetable. */

import React from "react";
import { weekDates } from "@/components/schedule/WeekBoard";

export interface WeekLesson {
  day: number;
  time: { start: string; end: string };
  title: string;
  sub?: string;
  /** Lessons with the same key share a colour; empty means a break (no colour, not in the legend). */
  colorKey: string;
}

export function LessonWeek({ lessons, today, days, keyLabel = (k) => k, label }: { lessons: WeekLesson[]; today: string; days?: number[]; keyLabel?: (key: string) => string; label: string }) {
  // Classes keep their own timings, so the rows are the distinct times that actually have something.
  const at = (m: WeekLesson) => `${m.time.start} – ${m.time.end}`;
  const times = [...new Set(lessons.map(at))].sort();
  const week = weekDates(today).filter((d) => !days || days.includes(d.n));
  const keys = [...new Set(lessons.map((m) => m.colorKey).filter(Boolean))].sort();
  return (
    <>
      <div className="t-legend">
        {keys.map((k, i) => (
          <span key={k} className={`t-k${i % 6}`}>
            {keyLabel(k)}
          </span>
        ))}
      </div>
      <div className="table-wrap">
        <table className="table t-week" aria-label={label}>
          <thead>
            <tr>
              <th>Time</th>
              {week.map((d) => (
                <th key={d.n} className={d.iso === today ? "now" : undefined}>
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
                  const m = lessons.find((x) => x.day === d.n && at(x) === time);
                  return (
                    <td key={d.n} className={d.iso === today ? "now" : undefined}>
                      {!m ? null : m.colorKey ? (
                        <div className={`t-lesson t-k${keys.indexOf(m.colorKey) % 6}`}>
                          <b>{m.title}</b>
                          <span>{m.sub}</span>
                        </div>
                      ) : (
                        <span className="sm muted">{m.title}</span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
