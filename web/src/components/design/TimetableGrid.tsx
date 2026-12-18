"use client";

import React from "react";
import type { ClassSubject, TimetablePeriod, TimetableSlot } from "@/lib/types/domain";
import { DAYS } from "@/lib/services/scheduleStore";

/** Weekly timetable grid shared by Admin (editable), Teacher and Parent (read-only).
 *  Days are columns, periods are rows; break rows are shaded. Phones scroll sideways like every other table. */
export function TimetableGrid({
  periods,
  slots,
  subjects,
  classId,
  days = DAYS.slice(0, 6).map((d) => d.n),
  onCell,
  teacherName,
  highlightTeacherId,
  todayDay,
}: {
  periods: TimetablePeriod[];
  slots: TimetableSlot[];
  subjects: ClassSubject[];
  classId: string;
  days?: number[];
  /** Admin only: makes each teaching cell a button. */
  onCell?: (day: number, period: TimetablePeriod) => void;
  teacherName?: (id: string | null) => string;
  /** Teacher view: cells taught by this teacher are emphasised. */
  highlightTeacherId?: string;
  /** 1–6 when today is a school day, to mark that column. */
  todayDay?: number;
}) {
  const subjectOf = (id: string) => subjects.find((s) => s.id === id);
  const cell = (day: number, p: TimetablePeriod) => slots.find((s) => s.classId === classId && s.day === day && s.periodId === p.id);
  return (
    <div className="table-wrap">
      <table className="table tt-grid" aria-label="Weekly timetable">
        <thead>
          <tr>
            <th style={{ width: 120 }}>Period</th>
            {days.map((n) => (
              <th key={n} style={n === todayDay ? { color: "var(--emerald)" } : undefined}>
                {DAYS.find((d) => d.n === n)?.long}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {periods.map((p) => (
            <tr key={p.id} style={p.isBreak ? { background: "var(--fill)" } : undefined}>
              <td>
                <div className="cell-title">{p.label || `P${p.position}`}</div>
                <div className="cell-sub num">{p.start}–{p.end}</div>
              </td>
              {p.isBreak ? (
                <td colSpan={days.length} className="muted" style={{ textAlign: "center" }}>Break</td>
              ) : (
                days.map((d) => {
                  const slot = cell(d, p);
                  const cs = slot ? subjectOf(slot.classSubjectId) : undefined;
                  const mine = !!highlightTeacherId && cs?.teacherId === highlightTeacherId;
                  const inner = cs ? (
                    <>
                      <div className="cell-title" style={mine ? { color: "var(--emerald)" } : undefined}>{cs.subject}</div>
                      <div className="cell-sub">{cs.teacherName ?? teacherName?.(cs.teacherId) ?? ""}</div>
                    </>
                  ) : (
                    <span className="muted sm">{onCell ? "+ Add" : "—"}</span>
                  );
                  return (
                    <td key={d} style={n_isToday(d, todayDay) ? { background: "var(--fill)" } : undefined}>
                      {onCell ? (
                        <button type="button" className="tt-cell" onClick={() => onCell(d, p)} aria-label={`${DAYS.find((x) => x.n === d)?.long} ${p.label || `P${p.position}`}: ${cs ? cs.subject : "empty"}`} style={{ background: "none", border: 0, padding: 0, textAlign: "left", cursor: "pointer", display: "block", width: "100%", minHeight: 36, font: "inherit", color: "inherit" }}>
                          {inner}
                        </button>
                      ) : inner}
                    </td>
                  );
                })
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
const n_isToday = (d: number, today?: number) => today !== undefined && d === today;
