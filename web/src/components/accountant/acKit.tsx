"use client";

/**
 * Accountant building blocks — design head() for role accountant, the list derivations shared by
 * pages + exports (chList / collList / defaulterGroups / acFeed / acClassRows), EXPORTS for the
 * injectExport() "Export" button, and the sg*CSV helpers. Re-uses the School Admin kit
 * (AdStat with the runtime STAT_META, StatClick, CardHead, dlCSV, money).
 */

import React from "react";
import { AdHead, dlCSV, money } from "@/components/admin/adKit";
import { addDays, daysBetween, fdate, monthLabel } from "@/lib/design/charts";
import { designToast } from "@/lib/design/toasts";
import { downloadCSV } from "@/lib/utils/format";
import { cBal, cTotal, feeSt, issuedOf, isOverdue, owedNow, pad2, type AcLogItem, type AcUiState, type AcView, dueOn } from "@/components/accountant/acUi";
import type { FeeChallan, Student } from "@/lib/types/domain";

export { AdStat, StatClick, CardHead, AdExportBtn, Person, Segx, fshort, WEEKDAY, greet, kTick, pf, amp, money, DateWrap } from "@/components/admin/adKit";

/** head(t, sub, actions) for role accountant: "{school} / {campus} / Accountant". */
export function AcHead({ v, title, sub, actions, extra }: { v: AcView; title: React.ReactNode; sub?: React.ReactNode; actions?: React.ReactNode; extra?: React.ReactNode }) {
  return <AdHead school={v.school} campus={v.campusName} role="Accountant" title={title} sub={sub} actions={actions} extra={extra} />;
}

/* ---------- list derivations (design chList / collList / defaulterGroups) ---------- */
export function chList(v: AcView, ui: AcUiState, ignoreStatus = false) {
  const q = ui.chQ.trim().toLowerCase();
  return v.challans
    .filter((c) => {
      const s = v.stu(c.student_id);
      if (!s) return false;
      if (ui.chMonth !== "all" && c.month !== ui.chMonth) return false;
      if (ui.chCls !== "all" && s.className !== ui.chCls) return false;
      if (!ignoreStatus && ui.chStatus !== "all" && feeSt(c) !== ui.chStatus) return false;
      return !q || `${c.id} ${s.name} ${s.id} ${s.className} ${s.guardianName}`.toLowerCase().includes(q);
    })
    .sort((a, b) => b.month.localeCompare(a.month) || v.sortStudents(v.stu(a.student_id), v.stu(b.student_id)));
}

export function collList(v: AcView, ui: AcUiState) {
  const q = ui.collQ.trim().toLowerCase();
  return v.payments
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id))
    .filter((p) => {
      const s = v.stu(p.student_id), c = v.challan(p.challan_id);
      return (
        (ui.collM === "all" || p.date.startsWith(ui.collM)) &&
        (ui.collMeth === "all" || p.method === ui.collMeth) &&
        (ui.collCls === "all" || s?.className === ui.collCls) &&
        (!q || `${p.id} ${p.challan_id} ${s?.name ?? ""} ${c?.month ?? ""}`.toLowerCase().includes(q))
      );
    });
}

export interface DefGroup {
  s: Student;
  list: FeeChallan[];
  bal: number;
  oldest: FeeChallan;
  days: number;
}
export function defaulterGroups(v: AcView, ui: AcUiState): DefGroup[] {
  const map: Record<string, { s: Student; list: FeeChallan[]; bal: number }> = {};
  v.challans
    .filter((c) => cBal(c) > 0 && (ui.defMode === "all" || isOverdue(c)))
    .forEach((c) => {
      const s = v.stu(c.student_id);
      if (!s || (ui.defCls !== "all" && s.className !== ui.defCls)) return;
      (map[s.id] ||= { s, list: [], bal: 0 }).list.push(c);
      map[s.id]!.bal += owedNow(c, v.policy.lateFine, v.today);
    });
  return Object.values(map)
    .map((g) => {
      g.list.sort((a, b) => dueOn(a).localeCompare(dueOn(b)));
      const oldest = g.list[0]!;
      return { ...g, oldest, days: Math.max(0, daysBetween(dueOn(oldest), v.today)) };
    })
    .sort((a, b) => b.days - a.days || b.bal - a.bal);
}

/* ---------- activity feed (design acFeed) ---------- */
export interface FeedItem {
  date: string;
  time?: string;
  k: string;
  ic: string;
  tone: string;
  t: string;
  d: string;
  by?: string;
  receipt?: string;
  fresh?: boolean;
}
export function acFeed(v: AcView, log: AcLogItem[]): FeedItem[] {
  const F: FeedItem[] = [];
  v.payments.forEach((p) => {
    const c = v.challan(p.challan_id), s = v.stu(p.student_id);
    if (!c || !s) return;
    F.push({ date: p.date, k: "pay", ic: "wallet", tone: "t-green", t: `${money(p.amount)} received for ${s.name}`, d: `${p.id} · ${p.method} · ${monthLabel(c.month)} voucher${cBal(c) ? ` · ${money(cBal(c))} still due` : " · settled"}`, by: v.person, receipt: p.id });
  });
  const B: Record<string, FeeChallan[]> = {};
  v.challans.forEach((c) => (B[`${issuedOf(c)}|${c.month}`] ||= []).push(c));
  Object.entries(B).forEach(([k, a]) => {
    const [date, m] = k.split("|");
    const cl = [...new Set(a.map((c) => v.stu(c.student_id)?.className).filter(Boolean))];
    F.push({ date: date!, k: "challan", ic: "file", tone: "t-blue", t: `${a.length} voucher${a.length > 1 ? "s" : ""} generated for ${monthLabel(m!)}`, d: `${cl.join(", ")} · ${money(a.reduce((x, c) => x + cTotal(c), 0))} billed`, by: v.person });
  });
  v.challans
    .filter((c) => c.fine > 0)
    .forEach((c) => {
      const s = v.stu(c.student_id);
      if (s) F.push({ date: addDays(c.dueDate, 1), k: "fine", ic: "alert", tone: "t-amber", t: `Late fine ${money(c.fine)} added for ${s.name}`, d: `${c.id} · ${monthLabel(c.month)} voucher passed its due date`, by: "System" });
    });
  log.forEach((x) => F.push({ date: x.date, time: x.time, k: x.kind, ic: x.kind === "remind" ? "send" : x.kind === "setup" ? "sliders" : "file", tone: x.kind === "remind" ? "t-amber" : x.kind === "setup" ? "t-navy" : "t-blue", t: x.t, d: x.d, by: x.by, fresh: true }));
  return F.sort((a, b) => b.date.localeCompare(a.date) || (b.fresh ? 1 : 0) - (a.fresh ? 1 : 0) || (b.time || "").localeCompare(a.time || ""));
}

/** Design acClassRows(classes, month): per-student rows + class summary block. */
/** `only`: student ids left by the screen filters; the class summary is then left out, as it covers everyone. */
export function acClassRows(v: AcView, classes: string[], month: string, only?: Set<string>) {
  const rows: Array<Array<string | number>> = [["Class", "Roll", "Admission no.", "Student", "Guardian", "Phone", "Discount", "Voucher", "Due date", "Amount", "Paid", "Balance", "Status"]];
  const sum: number[][] = [];
  classes.forEach((cl) => {
    const f = v.clsFee(cl, month);
    f.kids.forEach((s, i) => {
      const c = f.ch[i];
      if (only && !only.has(s.id)) return;
      rows.push([cl, pad2(s.roll), s.id, s.name, s.guardianName, s.guardianPhone, s.discount, c?.id || "Not generated", c ? dueOn(c) : "", c ? cTotal(c) : "", c?.paid ?? "", c ? cBal(c) : "", feeSt(c)]);
    });
    sum.push([f.kids.length, f.issued, f.billed, f.got, f.bal, Math.round(f.rate * 10) / 10, f.overdue]);
  });
  if (only) return rows;
  rows.push([], [`Summary · ${monthLabel(month)}`], ["Class", "Students", "Vouchers issued", "Billed", "Collected", "Still due", "Collected %", "Overdue"]);
  sum.forEach((r, i) => rows.push([classes[i]!, ...r]));
  if (classes.length > 1) {
    const t = (k: number) => sum.reduce((a, r) => a + r[k]!, 0);
    rows.push(["All classes", t(0), t(1), t(2), t(3), t(4), t(2) ? Math.round((t(3) / t(2)) * 1000) / 10 : 0, t(6)]);
  }
  return rows;
}

export function payrollList(v: AcView, ui: AcUiState, ignoreStatus = false) {
  const q = ui.prQ.trim().toLowerCase();
  return v.payrollSlips
    .filter((p) => {
      const s = v.getStaff(p.staff_id);
      if (!s) return false;
      if (ui.prMonth !== "all" && p.month !== ui.prMonth) return false;
      if (ui.prRole !== "all" && s.role !== ui.prRole) return false;
      if (!ignoreStatus && ui.prStatus !== "all" && p.status !== ui.prStatus) return false;
      return !q || `${p.id} ${s.name} ${s.role} ${s.assignment} ${s.email}`.toLowerCase().includes(q);
    })
    .sort((a, b) => b.month.localeCompare(a.month) || (v.getStaff(a.staff_id)?.name ?? "").localeCompare(v.getStaff(b.staff_id)?.name ?? ""));
}

/** Design EXPORTS (accountant keys): every one has a single option → direct dlCSV ("Report exported"). */
export function runExport(k: "acfeed" | "acclass" | "challans" | "payments" | "defaulters" | "payroll", v: AcView, ui: AcUiState, log: AcLogItem[]) {
  if (k === "payroll")
    return dlCSV(`payroll-${ui.prMonth || "all"}.csv`, [
      ["Payslip", "Month", "Staff", "Role", "Assignment", "Base Salary", "Allowances", "Bonus", "Working Days", "Absent Days", "Attendance Deduction", "Other Deduction", "Net Payable", "Status", "Paid Date", "Method", "Reference"],
      ...payrollList(v, ui).map((p) => {
        const s = v.getStaff(p.staff_id);
        return [p.id, p.month, s?.name ?? p.staff_id, s?.role ?? "", s?.assignment ?? "", p.baseSalary, p.allowances, p.bonus, p.workingDays, p.absentDays, p.attendanceDeduction, p.otherDeduction, p.netPayable, p.status, p.paidDate ?? "", p.paymentMethod ?? "", p.paymentRef ?? ""];
      }),
    ]);
  if (k === "payments")
    return dlCSV("collections.csv", [
      ["Receipt", "Date", "Student", "Class", "Voucher", "Month", "Method", "Amount", "Reference", "Received by"],
      ...collList(v, ui).map((p) => {
        const s = v.stu(p.student_id), c = v.challan(p.challan_id);
        return [p.id, p.date, s?.name ?? "", s?.className ?? "", p.challan_id, c?.month ?? "", p.method, p.amount, p.reference ?? "", p.by ?? v.person];
      }),
    ]);
  if (k === "defaulters")
    return dlCSV("defaulters.csv", [
      ["Student", "Admission no.", "Class", "Guardian", "Phone", "Vouchers due", "Amount due", "Days overdue", "Last reminder"],
      ...defaulterGroups(v, ui).map((g) => [g.s.name, g.s.id, g.s.className, g.s.guardianName, g.s.guardianPhone, g.list.length, g.bal, g.days, v.remindedIds[g.s.id] || ""]),
    ]);
  if (k === "challans")
    return dlCSV(`challans-${ui.chCls === "all" ? "all-classes" : ui.chCls}-${ui.chMonth}${ui.chStatus === "all" ? "" : "-" + ui.chStatus}.csv`, [
      ["Voucher", "Student", "Class", "Month", "Issued", "Due", "Tuition", "Activity", "Computer", "Discount", "Fine", "Total", "Paid", "Balance", "Status"],
      ...chList(v, ui).map((c) => {
        const s = v.stu(c.student_id);
        return [c.id, s?.name ?? "", s?.className ?? "", c.month, issuedOf(c), dueOn(c), c.tuition, c.activity, c.computer, c.discountAmount, c.fine, cTotal(c), c.paid, cBal(c), feeSt(c)];
      }),
    ]);
  if (k === "acclass") return dlCSV(`class-fees-all-classes-${ui.acMonth}.csv`, acClassRows(v, v.classLabels, ui.acMonth));
  return dlCSV("accounts-activity.csv", [["Date", "Type", "Activity", "Details", "By"], ...acFeed(v, log).map((x) => [x.date, x.k, x.t, x.d, x.by || ""])]);
}

/** Design sg*CSV(): plain CSV download + custom toast. */
export function sgCSV(file: string, rows: Array<Array<string | number>>, msg: string) {
  downloadCSV(file, rows);
  designToast(msg, "ok");
}
/** "Role · assignment" without repeating the role ("Teacher", "School Admin · Campus 1"). */
export const roleLine = (role: string, assignment: string) =>
  assignment.trim().toLowerCase().startsWith(role.toLowerCase()) ? assignment : `${role} · ${assignment}`;
