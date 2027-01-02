"use client";

/**
 * Accountant UI state (design global `ui` for role accountant) + derived view data (design helpers
 * cTotal / cBal / feeSt / isOverdue / clsFee / classLabels / studentsIn / paymentsFor …).
 * Holds ONLY presentation state; app data stays in lib/services/accountantStore.tsx
 * (never reseeded — user rule 2026-12-11).
 */

import { lateFineDue } from "@/lib/services/lateFine";
import { nextDueDate } from "@/lib/services/installments";
import { usePersistedState } from "@/lib/services/usePersistedState";
import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { useAccountant, challanBalance, challanTotal } from "@/lib/services/accountantStore";
import { DEFAULT_SESSION } from "@/lib/services/mockData";
import { getAppToday } from "@/lib/services/authService";
import { designToast } from "@/lib/design/toasts";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import type { FeeChallan, FeePayment, Student } from "@/lib/types/domain";

/** Overlays opened from anywhere (pages, toasts, quick search). */
export type AcOverlay =
  | { kind: "pay"; id?: string; all?: boolean }
  | { kind: "receipt"; id: string }
  | { kind: "voucher"; id: string }
  | { kind: "customize"; id: string }
  | { kind: "bulk" }
  | { kind: "edit-fee"; id: string }
  | { kind: "policy" }
  | { kind: "activity" }
  | { kind: "gen-class" }
  | { kind: "print-class" }
  | { kind: "payslip"; id: string }
  | { kind: "edit-payslip"; id: string }
  | { kind: "pay-slip"; ids: string[] }
  | { kind: "gen-payroll" }
  | { kind: "edit-salary"; staffId: string }
  | null;

/** Design ui defaults (initUI / addonUI) for the accountant pages. */
const UI0 = {
  acView: "directory",
  acCls: "",
  acMonth: getAppToday().slice(0, 7),
  acSt: "all",
  acQ: "",
  acClsQ: "",
  chTab: "classes",
  chMonth: getAppToday().slice(0, 7),
  chCls: "all",
  chStatus: "all",
  chQ: "",
  defMode: "overdue",
  defCls: "all",
  defAge: "all",
  collM: getAppToday().slice(0, 7),
  collMeth: "all",
  collCls: "all",
  collQ: "",
  prTab: "run",
  prMonth: getAppToday().slice(0, 7),
  prRole: "all",
  prStatus: "all",
  prQ: "",
};
export type AcUiState = typeof UI0;

/** Design state.acLog entry (session-only; never persisted). */
export interface AcLogItem {
  date: string;
  time: string;
  kind: "remind" | "setup" | "challan";
  t: string;
  d: string;
  by: string;
}

interface AcUiValue {
  overlay: AcOverlay;
  open: (o: Exclude<AcOverlay, null>) => void;
  close: () => void;
  ui: AcUiState;
  setUi: (patch: Partial<AcUiState>) => void;
  readNotifs: Record<string, boolean>;
  markNotifsRead: (ids: string[]) => void;
  tkPaused: boolean;
  setTkPaused: (v: boolean) => void;
  guard: () => boolean;
  locked: boolean;
  log: AcLogItem[];
  acLog: (kind: AcLogItem["kind"], t: string, d?: string) => void;
}

const Ctx = createContext<AcUiValue | null>(null);

/** Design nowTime(): "10:20 AM" style clock for reminders / log entries. */
export const nowTime = () => new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });

const NO_LOG: AcLogItem[] = [];
const NO_READS: Record<string, boolean> = {};

export function AccountantUiProvider({ children }: { children: React.ReactNode }) {
  const authSession = useAuth().session;
  const userId = authSession?.mustChangePassword ? undefined : authSession?.user.id;
  const [overlay, setOverlay] = useState<AcOverlay>(null);
  const [ui, setUiState] = useState<AcUiState>(UI0);
  const [readNotifs, setRead] = usePersistedState<Record<string, boolean>>("readNotifs", NO_READS, userId);
  const [tkPaused, setTkPaused] = useState(false);
  const [log, setLog] = usePersistedState<AcLogItem[]>("acLog", NO_LOG, userId);
  const { activeSchool, session } = useAuth();
  const locked = activeSchool?.status === "Locked";
  /** Design guard(): read-only lockout blocks every write. */
  const guard = useCallback(() => {
    if (locked) {
      designToast(
        "Action blocked — read-only lockout",
        "locked",
        `${activeSchool?.name} can view records but can’t create or edit anything until its subscription is paid.`
      );
      return false;
    }
    return true;
  }, [locked, activeSchool]);
  const open = useCallback(
    (o: Exclude<AcOverlay, null>) => {
      // Design data-write guard: read-only views (receipt, voucher, print, payslip) stay open while locked.
      const read = o.kind === "receipt" || o.kind === "voucher" || o.kind === "print-class" || o.kind === "payslip";
      if (!read && !guard()) return;
      setOverlay(o);
    },
    [guard]
  );
  const close = useCallback(() => setOverlay(null), []);
  const setUi = useCallback((patch: Partial<AcUiState>) => setUiState((u) => ({ ...u, ...patch })), []);
  const markNotifsRead = useCallback((ids: string[]) => setRead((r) => ({ ...r, ...Object.fromEntries(ids.map((i) => [i, true])) })), [setRead]);
  const person = session?.user.name ?? "";
  const acLog = useCallback(
    (kind: AcLogItem["kind"], t: string, d = "") => setLog((l) => [{ date: getAppToday(), time: nowTime(), kind, t, d, by: person }, ...l].slice(0, 200)),
    [person]
  );
  const value = useMemo(
    () => ({ overlay, open, close, ui, setUi, readNotifs, markNotifsRead, tkPaused, setTkPaused, guard, locked, log, acLog }),
    [overlay, open, close, ui, setUi, readNotifs, markNotifsRead, tkPaused, guard, locked, log, acLog]
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAcUi() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useAcUi must be used inside <AccountantUiProvider>");
  return c;
}

/**
 * One in-flight submit per form. Success messages belong inside `fn`, after its await;
 * a rejected write shows the server's message and nothing else.
 */
export function useSubmit(onError?: (msg: string) => void) {
  const running = useRef(false);
  const [busy, setBusy] = useState(false);
  const run = useCallback(
    async (fn: () => Promise<void>) => {
      if (running.current) return;
      running.current = true;
      setBusy(true);
      onError?.("");
      try {
        await fn();
      } catch (e) {
        const msg = e instanceof Error ? e.message : "Could not save. Please try again.";
        onError?.(msg);
        designToast(msg, "error");
      } finally {
        running.current = false;
        setBusy(false);
      }
    },
    [onError]
  );
  return [busy, run] as const;
}

/* ---------- design challan maths (applied to app challans) ---------- */
const EARLY: Record<string, number> = { Nursery: -1, Prep: 0, "Class One": 1, "Class Two": 2, "Class Three": 3 };
export const CLASS_CODE: Record<string, string> = { Nursery: "N", Prep: "P", "Class One": "1", "Class Two": "2", "Class Three": "3", "Class Four": "4", "Class Five": "5" };
export const gradeOf = (cls: string) => cls.split("-")[0]!;
export const gradeNum = (cls: string) => {
  const g = gradeOf(cls);
  return g in EARLY ? EARLY[g]! : +((cls.match(/\d+/) || ["0"])[0]!);
};
export const clsIc = (cls: string) => `${CLASS_CODE[gradeOf(cls)] || ""}${cls.split("-")[1] || ""}`;
export const cTotal = (c: FeeChallan) => challanTotal(c);
export const cBal = (c: FeeChallan) => challanBalance(c);
/** Design cStatus(): Paid / Partial / Due (no overdue). */
export const cStatus = (c: FeeChallan) => (c.paid >= cTotal(c) ? "Paid" : c.paid > 0 ? "Partial" : "Due");
export const dueOn = (c: FeeChallan) => nextDueDate(c, cTotal(c));
export const isOverdue = (c: FeeChallan, today = getAppToday()) => cBal(c) > 0 && dueOn(c) < today;
/** What is owed today: the balance plus a late fine that is due but not yet on the voucher (database mode; mock keeps the design). */
export const owedNow = (c: FeeChallan, lateFine: number, today = getAppToday()) =>
  cBal(c) + (isSupabaseConfigured() ? lateFineDue({ total: cTotal(c), paid: c.paid, fine: c.fine, dueDate: c.dueDate, installments: c.installments }, lateFine, today) : 0);
/**
 * The one challan status used by Challans, Collections, Class Fees, exports, the bell and the Overview.
 * Paid = nothing left to pay; Partial = something paid and a balance left (even past the due date: the row
 * still carries its "Overdue Nd" tag and counts in Defaulters through isOverdue); Overdue = nothing paid and
 * past the due date; Due = nothing paid and not yet due. Design feeSt() let Overdue win over Partial.
 */
export const feeSt = (c: FeeChallan | undefined) => (!c ? "No voucher" : cBal(c) === 0 ? "Paid" : c.paid > 0 ? "Partial" : isOverdue(c) ? "Overdue" : "Due");
export const FEE_K: Record<string, string> = { Paid: "green", Partial: "amber", Due: "blue", Overdue: "red", "No voucher": "gray" };
export const PAY_K: Record<string, string> = { Paid: "green", Approved: "blue", Draft: "amber" };
/** Design challan.issued: app challans carry no issue date → first of the voucher month. */
export const issuedOf = (c: FeeChallan) => `${c.month}-01`;
export const nextMonth = (m: string) => {
  const [y, mm] = m.split("-").map(Number);
  return mm === 12 ? `${y! + 1}-01` : `${y}-${String(mm! + 1).padStart(2, "0")}`;
};
export const pad2 = (n: number) => String(n).padStart(2, "0");

/** Shared derived view data for accountant pages. */
export function useAcView() {
  const { session, activeSchool } = useAuth();
  const st = useAccountant();
  return useMemo(() => {
    const campusId = session?.user.campus_id ?? "cmp-1";
    const campus = activeSchool?.campuses.find((c) => c.id === campusId);
    const feats = (activeSchool?.features ?? {}) as Record<string, boolean>;
    const feat = (k: string) => feats[k] !== false;
    const students: Student[] = st.students;
    const classLabels = [...new Set(students.map((s) => s.className))].sort((a, b) => gradeNum(a) - gradeNum(b) || a.localeCompare(b));
    const studentsIn = (cls: string) => students.filter((s) => s.className === cls).sort((a, b) => a.roll - b.roll || a.name.localeCompare(b.name));
    // Vouchers and receipts of students who left still need their name and class.
    const stu = (id: string) => students.find((s) => s.id === id) ?? st.formerStudents.find((s) => s.id === id);
    const challan = (id: string) => st.challans.find((c) => c.id === id);
    const payslip = (id: string) => st.payrollSlips.find((p) => p.id === id);
    const pays = st.payments.slice().sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
    // Indexed once: large schools have thousands of vouchers, and these are asked for per student and per row.
    const paysBy = new Map<string, FeePayment[]>();
    for (const p of pays) (paysBy.get(p.challan_id) ?? paysBy.set(p.challan_id, []).get(p.challan_id)!).push(p);
    const paymentsFor = (cid: string): FeePayment[] => paysBy.get(cid)?.slice() ?? [];
    const voucherOf = new Map<string, FeeChallan>();
    for (const c of st.challans) if (!voucherOf.has(`${c.student_id}|${c.month}`)) voucherOf.set(`${c.student_id}|${c.month}`, c);
    const clsFee = (cls: string, month: string) => {
      const kids = studentsIn(cls), ch = kids.map((s) => voucherOf.get(`${s.id}|${month}`));
      const issued = ch.filter(Boolean) as FeeChallan[];
      const billed = issued.reduce((a, c) => a + cTotal(c), 0), got = issued.reduce((a, c) => a + Math.min(c.paid, cTotal(c)), 0);
      return { kids, ch, issued: issued.length, billed, got, bal: billed - got, overdue: issued.filter((c) => isOverdue(c)).length, rate: billed ? (got / billed) * 100 : 0 };
    };
    const r = st.discountRules;
    const policy = { sibling: r.siblingSecondChildPct, staff: r.teacherChildPct, merit: r.meritDefaultPct, reference: r.referenceDefaultPct ?? 10, customMax: r.customMaxPct ?? 30, lateFine: st.lateFinePKR };
    /** Design sortStudents(): by class then roll. */
    const sortStudents = (a?: Student, b?: Student) => gradeNum(a?.className ?? "") - gradeNum(b?.className ?? "") || (a?.roll ?? 0) - (b?.roll ?? 0);
    return {
      ...st,
      students,
      school: activeSchool?.name ?? "",
      campusName: campus?.name ?? "",
      slug: activeSchool?.slug ?? "",
      person: session?.user.name ?? "",
      email: session?.user.email ?? "",
      sess: st.academicSession ?? DEFAULT_SESSION,
      feat,
      today: getAppToday(),
      curMonth: getAppToday().slice(0, 7),
      classLabels,
      studentsIn,
      stu,
      challan,
      payslip,
      payments: pays,
      paymentsFor,
      clsFee,
      policy,
      sortStudents,
      /** Database mode: an accountant cannot set, approve or pay their own salary. */
      isSelf: (staffId: string) => isSupabaseConfigured() && staffId === session?.user.id,
    };
  }, [session, activeSchool, st]);
}
export type AcView = ReturnType<typeof useAcView>;
