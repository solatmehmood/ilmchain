"use client";

/**
 * Teacher building blocks — design head() for role teacher, stat() with the runtime teacher STAT_META,
 * DT / ocBadge / platIc / kindCls, the EXPORTS for injectExport() (att / marks / diary / mycf / ptm /
 * online / tests) and the sg*CSV helpers. Re-uses the School Admin + Accountant kits.
 */

import React from "react";
import { Icon } from "@/components/design/Icon";
import { Stat } from "@/components/design/kit";
import { AdHead, dlCSV } from "@/components/admin/adKit";
import { amp, fshort, pf } from "@/components/executive/gpKit";
import { fdate, monthLabel } from "@/lib/design/charts";
import { designToast } from "@/lib/design/toasts";
import { downloadCSV } from "@/lib/utils/format";
import { t12 } from "@/components/admin/adDerive";
import { SUBJECTS, att2label, gradeFor, pad, type MarkCell, type TcPtm, type TcUiState, type TcView } from "@/components/teacher/tcUi";

export { Person, GpBadge as TcBadge, Segx, tblEmpty, fshort, WEEKDAY, greet, pf, amp } from "@/components/executive/gpKit";
export { StatClick, AdExportBtn as TcExportBtn } from "@/components/admin/adKit";
export { DT, PlatIc, OcBadge } from "@/components/admin/OnlineClassesView";
export { t12, toMin, DEMO_NOW } from "@/components/admin/adDerive";

/** Runtime STAT_META entries used on teacher pages (teacher-locked.html after every Object.assign). */
const TC_STAT: Record<string, [string, string]> = {
  Present: ["check", "green"], Absent: ["alert", "red"], "Late & Leave": ["clock", "amber"], "Marking Status": ["clip", "navy"], "Total Posts": ["book", "navy"],
  Homework: ["clip", "amber"], "Class Diary": ["file", "blue"], Notices: ["bell", "green"], Submitted: ["send", "blue"], Open: ["alert", "red"], Resolved: ["tick", "green"],
  "Upcoming Meetings": ["calendar", "blue"], Completed: ["tick", "green"], "Total Meetings": ["users", "navy"], "Classes Today": ["video", "red"], "Join Rate": ["check", "green"],
  "Upcoming Classes": ["calendar", "blue"], "Upcoming Tests": ["clip", "amber"], "Tests Completed": ["check", "green"], "Average Test Score": ["award", "blue"],
  "Today’s Attendance": ["check", "green"], "My Classes": ["grid", "navy"], "Parent Meetings": ["calendar", "blue"],
};
/** stat(label, value, sub) — label titleFix ("&" → "And"). */
export function TcStat({ label, value, sub, noCount }: { label: string; value: React.ReactNode; sub?: React.ReactNode; noCount?: boolean }) {
  const [ic, tone] = TC_STAT[label] ?? ["info", "blue"];
  return <Stat label={amp(label)} value={value} sub={sub} icon={ic} tone={tone} noCount={noCount} />;
}

/** head(t, sub, actions) for role teacher: "{school} / {campus} / Teacher". */
export function TcHead({ v, title, sub, actions, extra }: { v: TcView; title: React.ReactNode; sub?: React.ReactNode; actions?: React.ReactNode; extra?: React.ReactNode }) {
  return <AdHead school={v.school} campus={v.campusName} role="Teacher" title={title} sub={sub} actions={actions} extra={extra} />;
}

/** Page-action button with a leading icon (design `<button class="btn btn-sm">${icon(ic,14)}label</button>`). */
export function IcBtn({ ic, size = 14, cls = "btn btn-sm", onClick, children, title }: { ic: string; size?: number; cls?: string; onClick?: () => void; children: React.ReactNode; title?: string }) {
  return (
    <button type="button" className={cls} onClick={onClick} title={title}>
      <Icon name={ic} size={size} />
      {children}
    </button>
  );
}

export const kindCls = (k: string) => (/exam/i.test(k) ? "k-exam" : k === "Quiz" ? "k-quiz" : k === "Practical" ? "k-prac" : "k-unit");
/** Design rowCalc(m). */
export function rowCalc(m?: MarkCell) {
  if (!m || m.w == null || m.p == null || m.w === "" || m.p === "") return null;
  const t = +m.w + +m.p;
  return { t, g: gradeFor(t) };
}
export const validW = (v: unknown) => v === "" || v == null || (Number.isFinite(+(v as number)) && +(v as number) >= 0 && +(v as number) <= 70);
export const validP = (v: unknown) => v === "" || v == null || (Number.isFinite(+(v as number)) && +(v as number) >= 0 && +(v as number) <= 30);

/** Design ptmFiltered(). */
export function ptmFiltered(v: TcView, ui: TcUiState): TcPtm[] {
  const q = ui.ptmQ.trim().toLowerCase();
  return v.ptmScope
    .filter(
      (p) =>
        (ui.ptmSt === "all" || p.status === ui.ptmSt) &&
        (ui.ptmCls === "all" || p.cls === ui.ptmCls) &&
        (!q || `${p.id} ${p.cls} ${p.teacher} ${p.agenda} ${ptmKids(v, p).map((k) => k.name).join(" ")}`.toLowerCase().includes(q))
    )
    .sort((a, b) =>
      (a.status === "Upcoming") !== (b.status === "Upcoming")
        ? a.status === "Upcoming"
          ? -1
          : 1
        : a.status === "Upcoming"
          ? (a.date + a.start).localeCompare(b.date + b.start)
          : (b.date + b.start).localeCompare(a.date + a.start)
    );
}
export const ptmKids = (v: TcView, p: TcPtm) => p.sids.map(v.stu).filter(Boolean) as TcView["students"];

/** Design diaryVisible() (teacher branch). */
export function diaryVisible(v: TcView, ui: TcUiState) {
  const q = (ui.dQ || "").trim().toLowerCase();
  return v.diary
    .filter((e) => (ui.diaryType === "All" || e.type === ui.diaryType) && (e.cls === "All" || v.myClasses.includes(e.cls)) && (ui.diaryCls === "all" || e.cls === ui.diaryCls || e.cls === "All"))
    .filter((e) => (!ui.dDate || e.date === ui.dDate) && (ui.dSub === "all" || e.subject === ui.dSub) && (!q || `${e.title} ${e.body} ${e.subject} ${e.by}`.toLowerCase().includes(q)))
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id, undefined, { numeric: true }));
}

/** Design EXPORTS[k] for the teacher pages (injectExport "Export" button). */
export interface ExportOpt { l: string; h: string; rows: () => Array<Array<string | number>>; file: string }
export function exportDef(k: string, v: TcView, ui: TcUiState): { title?: string; sub?: string; opts: ExportOpt[] } {
  // Export what the page shows: the same fallback the screens use when no class or subject was picked yet.
  const shown = (c: string) => (v.writeClasses.includes(c) ? c : v.ctClasses[0] || v.writeClasses[0] || "");
  if (k === "att") {
    const cls = shown(ui.att.cls), d = ui.att.date, m = d.slice(0, 7);
    const draft = ui.att.draft ?? (v.registers[`${cls}|${d}`] ? { ...v.registers[`${cls}|${d}`] } : {});
    const days = Object.keys(v.registers).filter((x) => x.startsWith(`${cls}|${m}`)).map((x) => x.split("|")[1]!).sort();
    const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const find = (ui.attQ || "").trim().toLowerCase();
    const kids = v.studentsIn(cls).filter((s) => (ui.attF === "all" || (draft[s.id] || "none") === ui.attF) && (!find || `${s.name} ${s.id} ${pad(s.roll)}`.toLowerCase().includes(find)));
    return {
      title: "Export attendance",
      sub: `${cls} · choose what to download`,
      opts: [
        { l: `This day · ${fdate(d)}`, h: "Roll, student and status for the selected date", file: `attendance-${cls}-${d}.csv`, rows: () => { const r = v.registers[`${cls}|${d}`] || draft; return [["Roll", "Admission no.", "Student", "Status", "Date"], ...kids.map((s) => [pad(s.roll), s.id, s.name, att2label[r[s.id] ?? ""] || "Unmarked", d])]; } },
        {
          l: `Monthly register · ${monthLabel(m)}`, h: "One column per school day (P / A / L / Lv) with totals", file: `attendance-register-${cls}-${m}.csv`,
          rows: () => [
            ["Roll", "Student", ...days.map((x) => `${x.slice(8)} ${MON[+x.slice(5, 7) - 1]}`), "Present", "Absent", "Late", "Leave", "Attendance %"],
            ...kids.map((s) => {
              const vals = days.map((x) => v.registers[`${cls}|${x}`]?.[s.id] || ""), c = (k2: string) => vals.filter((z) => z === k2).length, n = vals.filter(Boolean).length;
              return [pad(s.roll), s.name, ...vals, c("P"), c("A"), c("L"), c("Lv"), n ? Math.round(((c("P") + c("L")) / n) * 1000) / 10 : ""];
            }),
          ],
        },
        { l: "Term summary", h: "Totals and percentage for every student", file: `attendance-summary-${cls}.csv`, rows: () => [["Roll", "Admission no.", "Student", "School days", "Present", "Absent", "Late", "Leave", "Attendance %"], ...kids.map((s) => { const a = v.attSummary(s); return [pad(s.roll), s.id, s.name, a.total, a.P, a.A, a.L, a.Lv, a.pct ?? ""]; })] },
      ],
    };
  }
  if (k === "marks") {
    const { term } = ui.marks, cls = shown(ui.marks.cls), list = v.live ? v.subjects : v.mySubjects(cls);
    const subject = list.includes(ui.marks.subject) ? ui.marks.subject : list[0] ?? "", kids = v.studentsIn(cls);
    return {
      title: "Export marks",
      sub: `${cls} · ${term}`,
      opts: [
        { l: `${subject} · ${term}`, h: "Written, practical, total and grade per student", file: `marks-${cls}-${term}-${subject}.csv`, rows: () => { const rec = v.marks[`${term}|${cls}|${subject}`] || {}; return [["Roll", "Admission no.", "Student", "Written (/70)", "Practical (/30)", "Total (/100)", "Grade"], ...kids.map((s) => { const r = rowCalc(rec[s.id]); return [pad(s.roll), s.id, s.name, rec[s.id]?.w ?? "", rec[s.id]?.p ?? "", r ? r.t : "", r ? r.g : "Not entered"]; })]; } },
        {
          l: `All subjects · ${term}`, h: "Result sheet with every subject, total and percentage", file: `result-sheet-${cls}-${term}.csv`,
          rows: () => {
            const subs = (v.live ? v.subjects : SUBJECTS).filter((x) => v.marks[`${term}|${cls}|${x}`]);
            return [["Roll", "Student", ...subs, "Total", "Out of", "Percentage", "Grade"], ...kids.map((s) => { const vals = subs.map((x) => rowCalc(v.marks[`${term}|${cls}|${x}`]?.[s.id])?.t ?? ""), tot = vals.reduce((a: number, x) => a + (+x || 0), 0), pct = subs.length ? Math.round((tot / (subs.length * 100)) * 1000) / 10 : 0; return [pad(s.roll), s.name, ...vals, tot, subs.length * 100, pct, gradeFor(pct)]; })];
          },
        },
      ],
    };
  }
  if (k === "diary") return { opts: [{ l: "", h: "", file: "diary.csv", rows: () => [["ID", "Date", "Type", "Class", "Subject", "Title", "Details", "Due", "Posted by"], ...diaryVisible(v, ui).map((e) => [e.id, e.date, e.type, e.cls, e.subject, e.title, e.body, e.due, e.by])] }] };
  if (k === "mycf") return { opts: [{ l: "", h: "", file: "my-submissions.csv", rows: () => [["ID", "Date", "Type", "Category", "Subject", "Status", "Replies"], ...v.complaints.filter((c) => ui.myCf === "all" || c.status === ui.myCf).sort((a, b) => b.date.localeCompare(a.date)).map((c) => [c.id, c.date, c.type, c.category, c.subject, c.status, c.thread.length])] }] };
  if (k === "ptm") return { opts: [{ l: "", h: "", file: "parent-meetings.csv", rows: () => [["ID", "Date", "Start", "End", "Class", "Teacher", "Students", "Format", "Venue / link", "Agenda", "Status", "Outcome"], ...ptmFiltered(v, ui).map((p) => [p.id, p.date, p.start, p.end, p.cls, p.teacher, ptmKids(v, p).map((x) => x.name).join("; "), p.mode, p.mode === "Online" ? p.link : p.venue, p.agenda, p.status, p.notes])] }] };
  if (k === "online")
    return {
      opts: [{ l: "", h: "", file: "online-classes-today.csv", rows: () => [["ID", "Date", "Start", "Minutes", "Class", "Subject", "Host", "Platform", "Status", "Host status", "Joined / marked present", "Students"], ...v.online.filter((o) => o.date === v.today).map((o) => { const S = v.ocSum(o); return [o.id, o.date, o.start, o.dur, o.cls, o.subject, o.teacher, o.platform, S.st, S.st === "Scheduled" || S.st === "Cancelled" ? "Not started" : "On time", S.st === "Ended" ? S.marked : S.joined, S.total]; })] }],
    };
  // tests
  return {
    opts: [{ l: "", h: "", file: "test-schedule.csv", rows: () => [["ID", "Date", "Time", "Class", "Subject", "Type", "Title", "Topics", "Teacher", "Marks", "Status", "Class average %"], ...v.tests.slice().sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)).map((t) => [t.id, t.date, t.time, t.cls, t.subject, t.kind, t.title, t.topics, t.teacher, t.marks, t.done ? "Done" : v.tests.filter((x) => !x.done && x.cls === t.cls && x.date === t.date).length > 1 ? "Clash" : "Upcoming", t.done ? Math.round(t.avg * 10) / 10 : ""])] }],
  };
}

/** Design sg*CSV(): downloadCSV + custom toast. */
export function tcCSV(file: string, rows: Array<Array<string | number>>, msg: string) {
  downloadCSV(file, rows);
  designToast(pf(msg), "ok");
}export { dlCSV };
export const tFmt = { t12, fshort };
