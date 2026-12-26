"use client";

/** Teacher · Timetable — "my day" list with shortcuts to Attendance and Diary, plus my week across all my classes. */

import React, { useState } from "react";
import Link from "next/link";
import { Icon } from "@/components/design/Icon";
import { Sel } from "@/components/admin/AdminOverlays";
import { TcHead } from "@/components/teacher/tcKit";
import { useTcView } from "@/components/teacher/tcUi";
import { useAuth } from "@/components/auth/AuthProvider";
import { DAYS, useSchedule } from "@/lib/services/scheduleStore";
import { teacherDay } from "@/lib/services/schedule";

/** 1 = Monday … 6 = Saturday; Sunday falls back to Monday. */
export const schoolDayOf = (iso: string) => { const d = new Date(`${iso}T00:00:00`).getDay(); return d === 0 ? 1 : d; };

export function TeacherTimetableView() {
  const v = useTcView();
  const S = useSchedule();
  const { session } = useAuth();
  const me = session?.user.id ?? "";
  const [day, setDay] = useState(schoolDayOf(v.today));
  const refs = S.classSubjects.map((s) => ({ id: s.id, classId: s.classId, subject: s.subject, teacherId: s.teacherId }));
  const periodOf = (id: string) => S.periods.find((p) => p.id === id);
  const mineToday = teacherDay(S.slots, refs, S.periods, me, day).sort((a, b) => {
    const ta = S.timeOf(periodOf(a.periodId)!, a.classId, day).start, tb = S.timeOf(periodOf(b.periodId)!, b.classId, day).start;
    return ta.localeCompare(tb);
  });
  const mineAll = S.slots.filter((s) => refs.find((r) => r.id === s.classSubjectId)?.teacherId === me);
  // Classes keep their own timings, so the week's rows are the distinct times this teacher actually teaches.
  const at = (s: (typeof mineAll)[number]) => { const t = S.timeOf(periodOf(s.periodId)!, s.classId, s.day); return `${t.start}–${t.end}`; };
  const times = [...new Set(mineAll.filter((s) => periodOf(s.periodId)).map(at))].sort();

  return (
    <>
      <TcHead v={v} title="Timetable" sub="Your periods for the day and the week. Open attendance or the diary straight from a period." />
      <div className="card mb">
        <div className="card-head">
          <div>
            <h3><span className="h-ic t-blue"><Icon name="clock" size={15} /></span>My day</h3>
            <p>{mineToday.length} period{mineToday.length === 1 ? "" : "s"} on {DAYS.find((d) => d.n === day)?.long}</p>
          </div>
          <div style={{ minWidth: 180 }}><Sel aria-label="Day" opts={DAYS.map((d) => [String(d.n), d.long] as [string, string])} value={String(day)} onChange={(x) => setDay(Number(x))} /></div>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Time</th><th>Class</th><th>Subject</th><th /></tr></thead>
            <tbody>
              {mineToday.length ? mineToday.map((s) => {
                const p = periodOf(s.periodId);
                const t = p ? S.timeOf(p, s.classId, s.day) : undefined;
                const cs = S.classSubjects.find((x) => x.id === s.classSubjectId);
                return (
                  <tr key={s.classId + s.periodId}>
                    <td><div className="cell-title num">{t?.start}–{t?.end}</div></td>
                    <td>{S.className(s.classId)}</td>
                    <td>{cs?.subject}</td>
                    <td style={{ textAlign: "right" }}>
                      <Link className="btn btn-sm" href="/teacher/attendance"><Icon name="check" size={13} />Attendance</Link>{" "}
                      <Link className="btn btn-sm" href="/teacher/diary"><Icon name="book" size={13} />Diary</Link>
                    </td>
                  </tr>
                );
              }) : <tr><td colSpan={4} className="muted" style={{ textAlign: "center", padding: 18 }}>No periods assigned to you on this day.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
      <div className="card mb">
        <div className="card-head"><div><h3><span className="h-ic t-navy"><Icon name="calendar" size={15} /></span>My week</h3><p>Every class you teach, by time.</p></div></div>
        <div className="table-wrap">
          <table className="table tt-grid" aria-label="My weekly timetable">
            <thead><tr><th style={{ width: 120 }}>Time</th>{DAYS.map((d) => <th key={d.n}>{d.long}</th>)}</tr></thead>
            <tbody>
              {times.map((time) => (
                <tr key={time}>
                  <td><div className="cell-title num">{time}</div></td>
                  {DAYS.map((d) => {
                    const x = mineAll.find((o) => o.day === d.n && periodOf(o.periodId) && at(o) === time);
                    const cs = x ? S.classSubjects.find((c) => c.id === x.classSubjectId) : undefined;
                    return <td key={d.n} style={d.n === schoolDayOf(v.today) ? { background: "var(--fill)" } : undefined}>{x && cs ? <><div className="cell-title">{S.className(x.classId)}</div><div className="cell-sub">{cs.subject}</div></> : <span className="muted sm">—</span>}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          {!times.length ? <div className="muted" style={{ padding: 18, textAlign: "center" }}>No lessons are assigned to you yet.</div> : null}
        </div>
      </div>
    </>
  );
}
