"use client";

/**
 * Parent building blocks — design head() for role parent, stat() with the runtime parent STAT_META,
 * the child-bar post-processor (injectChildBar, CHILD_PAGES), seg()/sel(), injectExport() EXPORTS
 * (childatt / pfees / diary / mycf) and the sg*CSV helpers. Re-uses the School Admin kit.
 */

import { dueOn } from "@/components/accountant/acUi";
import React from "react";
import { Icon } from "@/components/design/Icon";
import { SearchSelect } from "@/components/design/SearchSelect";
import { Stat } from "@/components/design/kit";
import { AdHead, AdExportBtn, dlCSV, money } from "@/components/admin/adKit";
import { amp, fshort, pf, WEEKDAY } from "@/components/executive/gpKit";
import { fdate } from "@/lib/design/charts";
import { designToast } from "@/lib/design/toasts";
import { downloadCSV } from "@/lib/utils/format";
import { avatarTone, initials } from "@/lib/design/markup";
import { att2label, dow, usePcUi, type PcUiState, type PcView } from "@/components/parent/pcUi";

export { Person, GpBadge as PcBadge, Segx, tblEmpty, fshort, WEEKDAY, greet, pf, amp } from "@/components/executive/gpKit";
export { StatClick, AdExportBtn as PcExportBtn, money, dlCSV } from "@/components/admin/adKit";
export { DT, PlatIc, OcBadge } from "@/components/admin/OnlineClassesView";
export { t12, toMin } from "@/components/admin/adDerive";

/** Runtime STAT_META entries used on parent pages (parent-locked.html after every Object.assign); unknown labels fall back to info/blue. */
const PC_STAT: Record<string, [string, string]> = {
  "Attendance Rate": ["check", "green"], Present: ["check", "green"], Absent: ["alert", "red"], "Late & Leave": ["clock", "amber"],
  "Monthly Fee": ["card", "navy"], "Fees Due": ["card", "navy"], "Homework Due": ["clip", "amber"], "Class Diary": ["file", "blue"], Notices: ["bell", "green"],
  "Total Marks": ["award", "navy"], Percentage: ["trend", "blue"], "Class Position": ["users", "amber"],
  Open: ["flag", "amber"], "In Review": ["clock", "blue"], Resolved: ["check", "green"], "Past Meetings": ["clock", "navy"],
  Missed: ["x", "red"], "Upcoming Tests": ["clip", "amber"], Completed: ["tick", "green"], "Average Score": ["award", "blue"],
};
export function PcStat({ label, value, sub, noCount }: { label: string; value: React.ReactNode; sub?: React.ReactNode; noCount?: boolean }) {
  const [ic, tone] = PC_STAT[label] ?? ["info", "blue"];
  return <Stat label={amp(label)} value={value} sub={sub} icon={ic} tone={tone} noCount={noCount} />;
}

/** head(t, sub, actions) for role parent: "{school} / {campus} / Parent / Student". */
export function PcHead({ v, title, sub, actions, extra, role = "Parent / Student" }: { v: PcView; title: React.ReactNode; sub?: React.ReactNode; actions?: React.ReactNode; extra?: React.ReactNode; role?: string }) {
  return <AdHead school={v.school} campus={v.campusName} role={role} title={title} sub={sub} actions={actions} extra={extra} />;
}

export function IcBtn({ ic, size = 14, cls = "btn btn-sm", onClick, children, title }: { ic: string; size?: number; cls?: string; onClick?: () => void; children: React.ReactNode; title?: string }) {
  return (
    <button type="button" className={cls} onClick={onClick} title={title}>
      <Icon name={ic} size={size} />
      {children}
    </button>
  );
}

/** Design seg(action, opts, cur): `.seg` tab strip. */
export function Seg({ opts, cur, onPick }: { opts: Array<[string, string]>; cur: string; onPick: (v: string) => void }) {
  return (
    <div className="seg" role="tablist">
      {opts.map(([val, l]) => (
        <button key={val} type="button" role="tab" aria-selected={val === cur} className={val === cur ? "on" : ""} onClick={() => onPick(val)}>
          {l}
        </button>
      ))}
    </div>
  );
}

/** Design sel(name, options, value, attrs) — inline type-and-search combobox. */
export function PSel({ name, opts, value, onChange, label, style }: { name: string; opts: Array<[string, string] | string>; value: string; onChange: (v: string) => void; label?: string; style?: React.CSSProperties }) {
  return (
    <SearchSelect
      name={name}
      compact
      opts={opts}
      value={value}
      style={style}
      aria-label={label}
      onChange={onChange}
      formatLabel={amp}
    />
  );
}

/** Design CHILD_PAGES post-processor: childBar(page) inserted after `.page-head` when the parent has 2+ children. */
export function ChildBar({ v, page }: { v: PcView; page: string }) {
  const { kids, child, store } = v;
  if (kids.length < 2) return null;
  const due = (s: (typeof kids)[number]) => v.challansOf(s).reduce((a, c) => a + v.cBal(c), 0);
  const hw = (s: (typeof kids)[number]) => v.diary.filter((e) => e.cls === s.className && e.type === "Homework" && e.due && e.due >= v.today).length;
  const tot = kids.reduce((a, s) => a + due(s), 0);
  const right =
    page === "p-fees" ? (
      <>
        Family balance <b>{money(tot)}</b>
      </>
    ) : page === "p-diary" ? (
      <>
        <b>{kids.reduce((a, s) => a + hw(s), 0)}</b> homework due across your children
      </>
    ) : page === "p-report" ? (
      "Report cards are per child"
    ) : (
      <>
        <b>{kids.length}</b> children linked to your account
      </>
    );
  return (
    <div className="child-bar">
      <div className="cb-head">
        <span className="cb-k">
          <Icon name="users" size={13} />
          Your children · showing <b>{child.name.split(" ")[0]}</b>
        </span>
        <span className="cb-r">{right}</span>
      </div>
      <div className="cb-kids" role="tablist" aria-label="Choose child">
        {kids.map((s) => {
          const a = v.attSummary(s), d = due(s), h = hw(s), ini = initials(s.name), on = s.id === child.id;
          return (
            <button
              key={s.id}
              className={`cb-kid ${on ? "on" : ""}`}
              role="tab"
              aria-selected={on}
              onClick={() => {
                if (on) return;
                store.setActiveChildId(s.id);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
            >
              <span className="avatar" data-tone={avatarTone(ini)}>
                {ini}
              </span>
              <span className="cb-t">
                <b>{s.name}</b>
                <small>
                  {s.className} · Roll {String(s.roll).padStart(2, "0")}
                </small>
              </span>
              <span className="cb-m">
                {v.feat("attendance") && a.pct != null ? <span className="cb-tag">{a.pct}% attendance</span> : null}
                {v.feat("fees") ? (
                  d ? (
                    <span className="cb-tag due">{money(d)} due</span>
                  ) : (
                    <span className="cb-tag ok">
                      <Icon name="check" size={11} />
                      Fees paid
                    </span>
                  )
                ) : null}
                {v.feat("diary") && h ? <span className="cb-tag">{h} homework</span> : null}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Design diaryVisible() (parent branch). */
export function diaryVisible(v: PcView, ui: PcUiState) {
  const q = (ui.dQ || "").trim().toLowerCase();
  return v.diary
    .filter((e) => (e.cls === v.child.className || e.cls === "All") && (ui.pDiaryType === "All" || e.type === ui.pDiaryType))
    .filter((e) => !ui.dMonth || e.date.startsWith(ui.dMonth))
    .filter((e) => (ui.dSub === "all" || e.subject === ui.dSub) && (!q || `${e.title} ${e.body} ${e.subject} ${e.by}`.toLowerCase().includes(q)))
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id, undefined, { numeric: true }));
}
export const myCfList = (v: PcView, ui: PcUiState) => v.complaints.slice().sort((a, b) => b.date.localeCompare(a.date)).filter((c) => (ui.myCf === "all" || c.status === ui.myCf) && (!ui.cfMonth || c.date.startsWith(ui.cfMonth)));

/** Design EXPORTS[k] for the parent pages (injectExport "Export" button). */
export interface ExportOpt { k?: string; l: string; h: string; rows: () => Array<Array<string | number>>; file: string }
export function exportDef(k: string, v: PcView, ui: PcUiState): { title?: string; sub?: string; opts: ExportOpt[] } {
  const s = v.child;
  if (k === "childatt")
    return {
      opts: [
        {
          l: "", h: "", file: `attendance-${s.name.replace(/\s+/g, "-")}.csv`,
          rows: () => [["Date", "Day", "Status"], ...v.attRecs(s).slice().reverse().map(([d, st]) => [d, WEEKDAY[dow(d)]!, att2label[st] || ""])],
        },
      ],
    };
  if (k === "pfees")
    return {
      title: "Download fee statement",
      sub: s.name,
      opts: [
        {
          k: "v", l: "Fees to pay", h: "Unpaid months with amount, paid and balance", file: `fee-statement-${s.id}.csv`,
          rows: () => [["Voucher", "Month", "Due", "Amount", "Paid", "Balance", "Status"], ...v.challansOf(s).filter((c) => v.cBal(c) > 0 && inPfMonth(ui, c.month)).reverse().map((c) => [c.id, c.month, dueOn(c), v.cTotal(c), c.paid, v.cBal(c), feeSt(v, c)])],
        },
        {
          k: "r", l: "Payment receipts", h: "Receipts issued by the accounts office", file: `receipts-${s.id}.csv`,
          rows: () => [["Receipt", "Date", "Voucher", "Method", "Amount"], ...v.paymentsOf(s).filter((p) => inPfMonth(ui, v.challan(p.challan_id)?.month ?? "")).map((p) => [p.id, p.date, p.challan_id, p.method, p.amount])],
        },
      ],
    };
  if (k === "diary") return { opts: [{ l: "", h: "", file: "diary.csv", rows: () => [["ID", "Date", "Type", "Class", "Subject", "Title", "Details", "Due", "Posted by"], ...diaryVisible(v, ui).map((e) => [e.id, e.date, e.type, e.cls, e.subject, e.title, e.body, e.due, e.by])] }] };
  // mycf
  return { opts: [{ l: "", h: "", file: "my-submissions.csv", rows: () => [["ID", "Date", "Type", "Category", "Subject", "Status", "Replies"], ...myCfList(v, ui).map((c) => [c.id, c.date, c.type, c.category, c.subject, c.status, c.thread.length])] }] };
}
/** Fees page month filter: the billing month, for fees and their receipts. */
export const inPfMonth = (ui: PcUiState, month: string) => !ui.pfMonth || month === ui.pfMonth;
/** Design feeSt(): Paid / Overdue / Partial / Due. */
export const feeSt = (v: PcView, c: Parameters<PcView["cBal"]>[0]) => (v.cBal(c) === 0 ? "Paid" : v.isOverdue(c) ? "Overdue" : c.paid > 0 ? "Partial" : "Due");

/** Design openExport(k): one option → direct dlCSV; several → the export drawer. */
export function usePcExport(v: PcView) {
  const { ui, open } = usePcUi();
  return (k: "childatt" | "pfees" | "diary" | "mycf") => {
    const def = exportDef(k, v, ui);
    if (def.opts.length === 1) {
      const o = def.opts[0]!;
      dlCSV(o.file, o.rows());
      return;
    }
    open({ kind: "export", k: "pfees" });
  };
}
/** injectExport(): `.btn` Export button, first in `.page-actions`. */
export function PcExport({ v, k }: { v: PcView; k: "childatt" | "pfees" | "diary" | "mycf" }) {
  const run = usePcExport(v);
  return <AdExportBtn onClick={() => run(k)} />;
}

/** Design sg*CSV(): downloadCSV + custom toast. */
export function pcCSV(file: string, rows: Array<Array<string | number>>, msg: string) {
  downloadCSV(file, rows);
  designToast(pf(msg), "ok");
}export const pFmt = { fshort, money };

/** Design printEl(): print only the given element (.print-target). */
export function printEl(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.add("print-target");
  const done = () => {
    el.classList.remove("print-target");
    window.removeEventListener("afterprint", done);
  };
  window.addEventListener("afterprint", done);
  window.print();
  setTimeout(done, 1000);
}

/** Day-and-month tile at the start of a row. */
export function DateTile({ date }: { date: string }) {
  const [day, month] = fshort(date).split(" ");
  return (
    <span className="pc-note-date">
      <b>{day}</b>
      <small>{month}</small>
    </span>
  );
}
