"use client";

/**
 * Parent UI state (design global `ui` for role parent) + the design data shape derived from the app
 * parent store (children / attendance / challans / diary / online / tests / report cards / messages).
 * App data stays in lib/services/parentStore.tsx and accountantStore INITIAL_PAYMENTS (never reseeded —
 * user rule 2026-12-11). Design values the app has no field for are derived and documented in
 * docs/progress/parent.md ("Derivations"); PTMs do not exist in the app (empty state).
 */

import { usePersistedState } from "@/lib/services/usePersistedState";
import { replyAuthor } from "@/lib/utils/replyAuthor";
import { useLiveSession, withLiveSession } from "@/lib/supabase/useLiveSessionName";
import { useSharedPtms } from "@/lib/services/useSharedPtms";
import type { AdPtm } from "@/components/admin/adminUi";
import React, { createContext, useCallback, useContext, useMemo, useState } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { useParent } from "@/lib/services/parentStore";
import { DEFAULT_SESSION } from "@/lib/services/mockData";
import { getAppToday } from "@/lib/services/authService";
import { designToast } from "@/lib/design/toasts";
import { to24, toMin, DEMO_NOW } from "@/components/admin/adDerive";
import { ocState } from "@/lib/utils/onlineClassState";
import { gradeFor } from "@/lib/config/passMark";
import { appTime } from "@/lib/config/demoDate";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { cBal, cStatus, cTotal, isOverdue } from "@/components/accountant/acUi";
import type { FeeChallan, FeePayment, Student } from "@/lib/types/domain";

/* ---------- design constants ---------- */
export const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const REMARK: Record<string, string> = { "A+": "Outstanding work", A: "Excellent understanding", B: "Good progress", C: "Satisfactory — more practice needed", D: "Needs improvement", F: "Requires additional support" };
export const EXAM_TERMS = ["First Term", "Mid-Term", "Final Term"];
export const att2label: Record<string, string> = { P: "Present", A: "Absent", L: "Late", Lv: "Leave" };
export const PTM_K: Record<string, string> = { Upcoming: "blue", Completed: "green", Cancelled: "gray" };
export const OC_ATT_K: Record<string, string> = { Present: "green", "In class": "green", Late: "amber", "Late · in class": "amber", "Left early": "amber", Absent: "red", "Not joined": "gray", "Waiting room": "blue" };
export type AttV = "P" | "A" | "L" | "Lv";
export const pad = (n: number, w = 2) => String(n).padStart(w, "0");
export const dow = (iso: string) => new Date(`${iso}T00:00:00`).getDay();
export { gradeFor };
export const gradeKind = (g: string) => (g === "A+" || g === "A" ? "green" : g === "B" || g === "C" ? "blue" : g === "D" ? "amber" : "red");
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
export const avgOf = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);

/* ---------- design entity shapes ---------- */
export interface PcDiary { id: string; date: string; type: "Homework" | "Diary" | "Notice"; cls: string; subject: string; title: string; body: string; due: string; by: string }
export interface PcOnline { id: string; cls: string; subject: string; teacher: string; platform: string; date: string; start: string; dur: number; link: string; cancelled: boolean }
export interface PcTest { id: string; cls: string; subject: string; kind: string; title: string; topics: string; date: string; time: string; dur: number; marks: number; teacher: string; scores?: Record<string, number | null>; avg: number | null }
export interface PcMsg { by: string; role: string; date: string; text: string }
export interface PcCf { id: string; type: string; category: string; subject: string; body: string; date: string; status: string; thread: PcMsg[]; rel: string }
export interface PcPtm { id: string; date: string; start: string; end: string; cls: string; sids: string[]; teacher: string; agenda: string; mode: "Online" | "In-person"; venue: string; link: string; status: "Upcoming" | "Completed" | "Cancelled"; notes: string }
export interface PcChallan { c: FeeChallan; sid: string; month: string; due: string; fine: number; paid: number }
export type PcPay = FeePayment;

/** Overlays opened from pages, toasts and quick search. */
export type PcOverlay =
  | { kind: "voucher"; id: string }
  | { kind: "receipt"; id: string }
  | { kind: "diary-view"; id: string }
  | { kind: "fb-view"; id: string }
  | { kind: "add-cf" }
  | { kind: "ptm-view"; id: string }
  | { kind: "oc-view"; id: string }
  | { kind: "ts-view"; id: string }
  | { kind: "tf-view"; id: string }
  | { kind: "pay"; id: string }
  | { kind: "export"; k: "pfees" }
  | null;

/** Design ui defaults (initUI / addonUI) used by the parent pages. */
const UI0 = {
  pMonth: getAppToday().slice(0, 7),
  pAttF: "all",
  pfTab: "challans",
  pfSt: "all",
  pfMonth: "",
  pDiaryType: "All",
  dSub: "all",
  dMonth: "",
  dQ: "",
  reportTerm: "First Term",
  pRepF: "all",
  myCf: "all",
  pPtmSt: "all",
  ptmKid: "all",
  cfMonth: "",
  tfMonth: "",
  tfType: "all",
  ptmMonth: "",
  pOcSt: "all",
  pOcSub: "all",
  pTsTab: "upcoming",
  pTsSub: "all",
  pTsMonth: "",
  pOcMonth: "",
};
export type PcUiState = typeof UI0;

interface PcUiValue {
  overlay: PcOverlay;
  open: (o: Exclude<PcOverlay, null>) => void;
  close: () => void;
  ui: PcUiState;
  setUi: (patch: Partial<PcUiState> | ((u: PcUiState) => Partial<PcUiState>)) => void;
  readNotifs: Record<string, boolean>;
  markNotifsRead: (ids: string[]) => void;
  tkPaused: boolean;
  setTkPaused: (v: boolean) => void;
  guard: () => boolean;
  locked: boolean;
}
const Ctx = createContext<PcUiValue | null>(null);

const NO_READS: Record<string, boolean> = {};

/** Read-only overlays stay open while the tenant is locked (design data-write guard). */
const READ_ONLY: Array<Exclude<PcOverlay, null>["kind"]> = ["voucher", "receipt", "diary-view", "fb-view", "ptm-view", "oc-view", "ts-view", "export"];

export function ParentUiProvider({ children }: { children: React.ReactNode }) {
  const [overlay, setOverlay] = useState<PcOverlay>(null);
  const [ui, setUiState] = useState<PcUiState>(UI0);
  const [tkPaused, setTkPaused] = useState(false);
  const { activeSchool, session } = useAuth();
  // Read notifications survive a reload, kept per signed-in parent.
  const [readNotifs, setRead] = usePersistedState<Record<string, boolean>>("readNotifs", NO_READS, session?.mustChangePassword ? undefined : session?.user.id);
  const locked = activeSchool?.status === "Locked";
  /** Design guard(): read-only lockout blocks every write. */
  const guard = useCallback(() => {
    if (locked) {
      designToast("Action blocked — read-only lockout", "locked", `${activeSchool?.name} can view records but can’t create or edit anything until its subscription is paid.`);
      return false;
    }
    return true;
  }, [locked, activeSchool]);
  const open = useCallback(
    (o: Exclude<PcOverlay, null>) => {
      if (!READ_ONLY.includes(o.kind) && !guard()) return;
      setOverlay(o);
    },
    [guard]
  );
  const close = useCallback(() => setOverlay(null), []);
  const setUi = useCallback(
    (patch: Partial<PcUiState> | ((u: PcUiState) => Partial<PcUiState>)) => setUiState((u) => ({ ...u, ...(typeof patch === "function" ? patch(u) : patch) })),
    []
  );
  const markNotifsRead = useCallback((ids: string[]) => setRead((r) => ({ ...r, ...Object.fromEntries(ids.map((i) => [i, true])) })), [setRead]);
  const value = useMemo(
    () => ({ overlay, open, close, ui, setUi, readNotifs, markNotifsRead, tkPaused, setTkPaused, guard, locked }),
    [overlay, open, close, ui, setUi, readNotifs, markNotifsRead, tkPaused, guard, locked]
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function usePcUi() {
  const c = useContext(Ctx);
  if (!c) throw new Error("usePcUi must be used inside <ParentUiProvider>");
  return c;
}

const kindOf = (title: string) => (/quiz/i.test(title) ? "Quiz" : /practical/i.test(title) ? "Practical" : "Unit Test");
const platformOf = (url: string) => (/zoom/i.test(url) ? "Zoom" : "Google Meet");

/** Parent view model: the design getters (child, attSummary, challans, diary, online, tests, report, complaints) over the app store. */
export function usePcView() {
  const { session, activeSchool } = useAuth();
  const forced = !!session?.mustChangePassword;
  const liveSession = useLiveSession(undefined, !forced);
  const [sharedPtms] = useSharedPtms<AdPtm>(forced ? undefined : session?.user.id);
  const st = useParent();
  return useMemo(() => {
    const PARENT = session?.user.name ?? "";
    const campusId = session?.user.campus_id ?? "cmp-1";
    const campus = activeSchool?.campuses.find((c) => c.id === campusId);
    const feats = (activeSchool?.features ?? {}) as Record<string, boolean>;
    const feat = (k: string) => feats[k] !== false;
    const today = getAppToday();
    const kids: Student[] = st.childrenList;
    const child = st.activeChild;
    const kidIds = new Set(kids.map((k) => k.id));
    const clsOf = (s: Student) => s.className;
    const stu = (id: string) => kids.find((k) => k.id === id);

    /* attendance */
    const attRecs = (s: Student): Array<[string, AttV]> =>
      (st.data.attendance[s.id] ?? [])
        .map((d): [string, AttV] => [d.date, d.status === "Present" ? "P" : d.status === "Late" ? "L" : d.note === "Leave" ? "Lv" : "A"])
        .sort((a, b) => b[0].localeCompare(a[0]));
    const attSummary = (s: Student) => {
      const o = { P: 0, A: 0, L: 0, Lv: 0, total: 0, pct: null as number | null };
      for (const [, v] of attRecs(s)) {
        o[v]++;
        o.total++;
      }
      o.pct = o.total ? Math.round(((o.P + o.L) / o.total) * 1000) / 10 : null;
      return o;
    };

    /* fees */
    const challansOf = (s: Student): FeeChallan[] => st.data.challans.filter((c) => c.student_id === s.id).sort((a, b) => b.month.localeCompare(a.month));
    const paymentsOf = (s: Student): FeePayment[] => st.data.payments.filter((p) => p.student_id === s.id).sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
    /** Supabase mode: the late fine is added when the payment is recorded; once overdue the parent already sees it in the balance. */
    const lateFineOf = (c: FeeChallan) => (isSupabaseConfigured() && !c.fine && isOverdue(c, today) ? st.data.campusFees?.[c.campus_id]?.lateFine ?? 0 : 0);
    const balOf = (c: FeeChallan) => cBal(c) + lateFineOf(c);
    const challan = (id: string) => st.data.challans.find((c) => c.id === id);
    const payment = (id: string) => st.data.payments.find((p) => p.id === id);
    const paymentsFor = (cid: string) => st.data.payments.filter((p) => p.challan_id === cid).sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));

    /* diary (type Homework, no due date, posted by the class teacher — app diary cards carry neither) */
    const teacherOf = (cls: string) => {
      const kid = kids.find((k) => k.className === cls);
      return (kid && st.data.classTeacher?.[kid.id]) || st.data.online.find((o) => o.className === cls)?.teacher || "Class Teacher";
    };
    const diary: PcDiary[] = st.data.diary.map((d) => ({ id: d.id, date: d.date, type: d.type ?? "Homework", cls: d.className, subject: d.subject, title: d.title, body: d.details, due: d.due ?? "", by: teacherOf(d.className) }));

    /* online classes (40 min; platform from the link) */
    const online: PcOnline[] = st.data.online.map((o) => ({ id: o.id, cls: o.className, subject: o.subject, teacher: o.teacher, platform: platformOf(o.joinUrl), date: o.date, start: to24(o.time), dur: o.durationMin ?? 40, link: o.joinUrl, cancelled: o.status === "Cancelled" }));
    const ocStatus = (o: PcOnline) => {
      if (o.cancelled) return "Cancelled";
      return ocState(o.date, o.start, o.dur, today, isSupabaseConfigured() ? appTime() : DEMO_NOW);
    };
    /** Design ocAtt(): the app has no join logs → past classes of this child read "Absent". */
    const ocAtt = (o: PcOnline) => ({ st: ocStatus(o) === "Live" ? "Not joined" : isSupabaseConfigured() ? "Not recorded" : "Absent", join: null as string | null, leave: null as string | null, mins: 0 });

    /* tests (kind from title, 09:00, 20 min; class average = the child's own % — the app has no class average) */
    const tests: PcTest[] = st.data.tests.map((t) => {
      const m = (t.marks ?? "").match(/^(\d+)\s*\/\s*(\d+)$/);
      const kid = kids.find((k) => k.className === t.className);
      const total = m ? +m[2]! : t.totalMarks ?? 25;
      const done = t.status === "Graded";
      return {
        id: t.id, cls: t.className, subject: t.subject, kind: t.testType ?? kindOf(t.title), title: t.title, topics: t.topics ?? t.title, date: t.date, time: t.startTime ?? "09:00", dur: t.durationMin ?? 20, marks: total, teacher: teacherOf(t.className),
        scores: done && t.childScores ? t.childScores : done && kid && m ? { [kid.id]: +m[1]! } : done ? {} : undefined,
        avg: isSupabaseConfigured() ? (t.avgScore != null && total ? Math.min(100, Math.max(0, (t.avgScore / total) * 100)) : null) : m ? (+m[1]! / total) * 100 : 0,
      };
    });
    const tsDone = (t: PcTest) => !!t.scores;
    const tsAvg = (t: PcTest) => t.avg;

    /* report card: rows without a term are "First Term" (design default); a term with no marks lists the First Term subjects blank */
    const termRows = (s: Student, term: string) => (st.data.reportCards[s.id] ?? []).filter((r) => (r.term ?? "First Term") === term);
    const live = isSupabaseConfigured();
    /** One row per subject. `o` obtained, `max` out of; the mock card has no totals (out of 100, with the design's 70/30 split). Database mode shows only what was recorded. */
    type RRow = { sub: string; m: { w: number; p: number } | undefined; r: { t: number; g: string; o: number; max: number; pct: number; remark: string } | null };
    const marked = (s: Student, term: string): RRow[] =>
      termRows(s, term).length || term === "First Term"
        ? termRows(s, term).map((r) => {
            if (live) {
              const max = r.total || 100, pct = (r.obtained / max) * 100;
              return { sub: r.subject, m: undefined, r: { t: r.obtained, g: gradeFor(pct), o: r.obtained, max, pct, remark: r.remark } };
            }
            const w = Math.round(r.obtained * 0.7), p = r.obtained - w;
            return { sub: r.subject, m: { w, p }, r: { t: r.obtained, g: gradeFor(r.obtained), o: r.obtained, max: 100, pct: r.obtained, remark: "" } };
          })
        : termRows(s, "First Term").map((r) => ({ sub: r.subject, m: undefined, r: null }));
    /* database mode: a part-marked term also lists the class subjects that have no marks yet */
    const reportRows = (s: Student, term: string): RRow[] => {
      const rows = marked(s, term);
      if (!live || !rows.some((x) => x.r)) return rows;
      const have = new Set(rows.map((x) => x.sub));
      return [...rows, ...(st.data.classSubjects?.[s.id] ?? []).filter((n) => !have.has(n)).map((n): RRow => ({ sub: n, m: undefined, r: null }))];
    };
    const subjectCount = (s: Student) => termRows(s, "First Term").length;
    const posOf = (s: Student, term: string) => {
      if (live) return st.data.classRanks?.[s.id]?.[term] ?? { pos: 0, of: 0 };
      const peers = kids.filter((k) => k.className === s.className);
      const tot = (k: Student) => reportRows(k, term).reduce((a, x) => a + (x.r ? x.r.t : 0), 0);
      const sorted = peers.map((p) => ({ id: p.id, t: tot(p) })).sort((a, b) => b.t - a.t);
      return { pos: sorted.findIndex((p) => p.id === s.id) + 1, of: sorted.length };
    };

    /* complaints / feedback (reply → one-message thread; category defaults to "General") */
    const complaints: PcCf[] = st.messages.map((m) => ({
      id: m.id, type: m.type === "Complaint" ? "Complaint" : "Feedback", category: m.category ?? "General", subject: m.subject, body: m.message, date: m.date, status: m.status,
      thread: m.reply ? [{ ...(isSupabaseConfigured() ? replyAuthor(m.replyBy, m.replyRole) : { by: "Administration", role: "Admin" }), date: m.replyAt ?? (isSupabaseConfigured() ? "" : m.date), text: m.reply }] : [],
      rel: `Parent · ${(m.childId ? stu(m.childId) : child)?.name ?? ""}, ${(m.childId ? stu(m.childId) : child)?.className ?? ""}`,
    }));

    /* PTMs: the campus list, already narrowed to this parent's children by the API (empty in mock mode) */
    const ptms: PcPtm[] = sharedPtms.map((p) => ({ ...p, mode: p.mode === "Online" ? "Online" : "In-person" }));
    const ptmForKid = (p: PcPtm, k: Student) => (p.sids.length ? p.sids.includes(k.id) : p.cls === "All classes" || p.cls === k.className);

    return {
      store: st,
      teacherNotes: st.data.feedback ?? [],
      PARENT,
      person: PARENT,
      email: session?.user.email ?? "",
      school: activeSchool?.name ?? "",
      campusName: campus?.name ?? "",
      slug: activeSchool?.slug ?? "",
      sess: withLiveSession(DEFAULT_SESSION, liveSession),
      today,
      feat,
      kids,
      kidIds,
      child,
      clsOf,
      stu,
      teacherOf,
      attRecs,
      attSummary,
      challansOf,
      paymentsOf,
      challan,
      payment,
      paymentsFor,
      cTotal,
      cBal: balOf,
      lateFineOf,
      cStatus,
      isOverdue: (c: FeeChallan) => isOverdue(c, today),
      diary,
      online,
      ocStatus,
      ocAtt,
      tests,
      tsDone,
      tsAvg,
      reportRows,
      subjectCount,
      posOf,
      complaints,
      ptms,
      ptmForKid,
      remarkOf: () => (live ? "" : "Keep up the consistent effort."),
      live,
    };
  }, [session, activeSchool, st, sharedPtms, liveSession]);
}
export type PcView = ReturnType<typeof usePcView>;
