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
  const teaching = S.periods.filter((p) => !p.isBreak);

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
            <thead><tr><th>Period</th><th>Class</th><th>Subject</th><th /></tr></thead>
            <tbody>
              {mineToday.length ? mineToday.map((s) => {
                const p = periodOf(s.periodId);
                const t = p ? S.timeOf(p, s.classId, s.day) : undefined;
                const cs = S.classSubjects.find((x) => x.id === s.classSubjectId);
                return (
                  <tr key={s.classId + s.periodId}>
                    <td><div className="cell-title">{p?.label}</div><div className="cell-sub num">{t?.start}–{t?.end}</div></td>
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
        <div className="card-head"><div><h3><span className="h-ic t-navy"><Icon name="calendar" size={15} /></span>My week</h3><p>Every class you teach, by period.</p></div></div>
        <div className="table-wrap">
          <table className="table tt-grid" aria-label="My weekly timetable">
            <thead><tr><th style={{ width: 120 }}>Period</th>{DAYS.map((d) => <th key={d.n}>{d.long}</th>)}</tr></thead>
            <tbody>
              {S.periods.map((p) => (
                <tr key={p.id} style={p.isBreak ? { background: "var(--fill)" } : undefined}>
                  <td><div className="cell-title">{p.label}</div><div className="cell-sub num">{p.start}–{p.end}</div></td>
                  {p.isBreak ? <td colSpan={DAYS.length} className="muted" style={{ textAlign: "center" }}>Break</td> : DAYS.map((d) => {
                    const s = mineAll.find((x) => x.day === d.n && x.periodId === p.id);
                    const cs = s ? S.classSubjects.find((x) => x.id === s.classSubjectId) : undefined;
                    return <td key={d.n} style={d.n === schoolDayOf(v.today) ? { background: "var(--fill)" } : undefined}>{s && cs ? <><div className="cell-title">{S.className(s.classId)}</div>{(() => { const t = S.timeOf(p, s.classId, s.day); return t.start !== p.start || t.end !== p.end ? <div className="cell-sub num">{t.start}–{t.end}</div> : null; })()}<div className="cell-sub">{cs.subject}</div></> : <span className="muted sm">—</span>}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          {!teaching.length ? <div className="muted" style={{ padding: 18, textAlign: "center" }}>The school has not set up periods yet.</div> : null}
        </div>
      </div>
    </>
  );
}
