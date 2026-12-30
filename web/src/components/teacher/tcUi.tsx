"use client";

/**
 * Teacher UI state (design global `ui` for role teacher) + the design data shape derived from the
 * app teacher store (myTeach / attendance registers / diary / online / tests / marks / complaints / ptms).
 * App data stays in lib/services/teacherStore.tsx (never reseeded — user rule 2026-12-11).
 * Design writes without an app store action live in session-only `ext` (never persisted).
 */

import { replyAuthor } from "@/lib/utils/replyAuthor";
import { useLiveSession, withLiveSession } from "@/lib/supabase/useLiveSessionName";
import { useSharedPtms } from "@/lib/services/useSharedPtms";
import { usePersistedState } from "@/lib/services/usePersistedState";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { useTeacher, type AttendanceStatus } from "@/lib/services/teacherStore";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { DEFAULT_SESSION, MOCK_PROFILES } from "@/lib/services/mockData";
import { getAppToday } from "@/lib/services/authService";
import { appTime } from "@/lib/config/demoDate";
import { designToast } from "@/lib/design/toasts";
import { OC_DUR, to24, toMin, DEMO_NOW } from "@/components/admin/adDerive";
import { ocState } from "@/lib/utils/onlineClassState";
import { gradeFor as gradeAt, passPct } from "@/lib/config/passMark";

export { passPct };
import type { AdPtm } from "@/components/admin/adminUi";
import type { Student } from "@/lib/types/domain";

/* ---------- design constants ---------- */
export const SUBJECTS = ["English", "Mathematics", "Science", "Urdu", "Social Studies", "Computer Science"];
export const EXAM_TERMS = ["First Term", "Mid-Term", "Final Term"];
export const TEST_SUBJ: Record<string, string[]> = { "Nursery-A": ["English", "Mathematics", "Urdu"], "Prep-A": ["English", "Mathematics", "Urdu", "Science"], "Class One-A": SUBJECTS };
export const OC_SUBJ: Record<string, string[]> = {
  "Nursery-A": ["Story Time", "Phonics", "Art & Music"],
  "Prep-A": ["Phonics", "English", "Mathematics", "Urdu"],
  "Class One-A": ["English", "Mathematics", "Science", "Urdu", "Computer Science", "Social Studies"],
};
export const att2label: Record<string, string> = { P: "Present", A: "Absent", L: "Late", Lv: "Leave" };
export type AttV = "P" | "A" | "L" | "Lv";
/** Single rule for every attendance numerator: Present and Late both count as attended. */
export const isAttended = (x: AttV | undefined) => x === "P" || x === "L";
export const attendedCount = (reg: Record<string, AttV> | undefined, ids: string[]) => (reg ? ids.filter((id) => isAttended(reg[id])).length : 0);
const FROM_STORE: Record<AttendanceStatus, AttV> = { Present: "P", Absent: "A", Late: "L", Leave: "Lv" };
const TO_STORE: Record<AttV, AttendanceStatus> = { P: "Present", A: "Absent", L: "Late", Lv: "Leave" };

const EARLY: Record<string, number> = { Nursery: -1, Prep: 0, "Class One": 1, "Class Two": 2, "Class Three": 3 };
export const gradeNum = (cls: string) => {
  const g = cls.split("-")[0]!;
  return g in EARLY ? EARLY[g]! : +((cls.match(/\d+/) || ["0"])[0]!);
};
export const pad = (n: number, w = 2) => String(n).padStart(w, "0");
export const dow = (iso: string) => new Date(`${iso}T00:00:00`).getDay();
/** Clock for "is it live / already past" checks: school time in Supabase mode, the design's frozen 10:20 in mock mode. */
export const nowHM = () => (isSupabaseConfigured() ? appTime() : DEMO_NOW);
/** Design gradeFor / gradeKind. */
export const gradeFor = gradeAt;
export const gradeKind = (g: string) => (g === "A+" || g === "A" ? "green" : g === "B" || g === "C" ? "blue" : g === "D" ? "amber" : "red");

/* ---------- design entity shapes ---------- */
export interface TcDiary { id: string; date: string; type: "Homework" | "Diary" | "Notice"; cls: string; subject: string; title: string; body: string; due: string; by: string }
export interface TcOnline { id: string; cls: string; subject: string; teacher: string; platform: string; date: string; start: string; dur: number; link: string; cancelled: boolean }
export interface TcTest { mine: boolean; hasMarks?: boolean; id: string; cls: string; subject: string; kind: string; title: string; topics: string; date: string; time: string; dur: number; marks: number; teacher: string; done: boolean; avg: number }
export interface TcMsg { by: string; role: string; date: string; text: string }
export interface TcCf { id: string; source: "Teacher"; type: string; from: string; category: string; subject: string; body: string; date: string; status: string; thread: TcMsg[] }
export type TcPtm = AdPtm;
export type MarkCell = { w?: string | number; p?: string | number };

/** Overlays opened from pages, toasts and quick search. */
export type TcOverlay =
  | { kind: "add-diary" }
  | { kind: "diary-view"; id: string }
  | { kind: "add-feedback" }
  | { kind: "fb-view"; id: string }
  | { kind: "add-online" }
  | { kind: "online"; id: string }
  | { kind: "add-test" }
  | { kind: "test"; id: string }
  | { kind: "ptm"; id?: string }
  | { kind: "export"; k: "att" | "marks" }
  | null;

/** Design ui defaults (initUI / addonUI) used by the teacher pages. */
const UI0 = {
  att: { cls: "Class One-A", date: getAppToday(), draft: null as Record<string, AttV> | null, savedAt: null as string | null },
  attF: "all",
  attQ: "",
  diaryType: "All",
  diaryCls: isSupabaseConfigured() ? "all" : "Class One-A",
  dSub: "all",
  dQ: "",
  dDate: "",
  marks: { term: "Mid-Term", cls: "Class One-A", subject: "Mathematics", draft: null as Record<string, MarkCell> | null, dirty: false, drafts: {} as Record<string, Record<string, MarkCell>> },
  myCf: "all",
  tFbCat: "all",
  tFbQ: "",
  ptmSt: "all",
  ptmCls: "all",
  ptmQ: "",
  tCls: "all",
  tSub: "all",
  tTab: "",
  tOc: "all",
  tOcCls: "all",
  tOcPlat: "all",
  tOcQ: "",
  tTs: "upcoming",
  tTsCls: "all",
  tTsSub: "all",
  tTsQ: "",
};
export type TcUiState = typeof UI0;

/** Session-only design writes (no app store action). Never persisted, never seeded. */
export interface TcExt {
  /** Saved attendance registers `${cls}|${date}` (overrides the app's register for that key). */
  att: Record<string, Record<string, AttV>>;
  /** Diary entry type / due date for posts made this session (app diary has neither): key date|cls|title. */
  diaryMeta: Record<string, { type: TcDiary["type"]; due: string }>;
  /** Online-class duration / cancel flag: by app id, or date|time|cls|subject for new rows. */
  onlineMeta: Record<string, { dur?: number; cancelled?: boolean }>;
  /** Test edits (by id) and type / time / duration / topics for new rows (key date|cls|subject|title). */
  testMeta: Record<string, Partial<TcTest>>;
  delTests: string[];
  /** Feedback category for submissions made this session: key date|subject. */
  cfMeta: Record<string, { category: string }>;
  /** Exam-mark sheets `${term}|${cls}|${subject}` saved this session. */
  marks: Record<string, Record<string, { w: number; p: number }>>;
  ptms: TcPtm[];
}
const EXT0: TcExt = { att: {}, diaryMeta: {}, onlineMeta: {}, testMeta: {}, delTests: [], cfMeta: {}, marks: {}, ptms: [] };

interface TcUiValue {
  overlay: TcOverlay;
  open: (o: Exclude<TcOverlay, null>) => void;
  close: () => void;
  ui: TcUiState;
  setUi: (patch: Partial<TcUiState> | ((u: TcUiState) => Partial<TcUiState>)) => void;
  readNotifs: Record<string, boolean>;
  markNotifsRead: (ids: string[]) => void;
  tkPaused: boolean;
  setTkPaused: (v: boolean) => void;
  guard: () => boolean;
  locked: boolean;
  ext: TcExt;
  setExt: (f: (e: TcExt) => TcExt) => void;
  subjects: string[];
}

const Ctx = createContext<TcUiValue | null>(null);

/** Design nowTime(). */
export const nowTime = () => new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });

const READ_ONLY: Array<Exclude<TcOverlay, null>["kind"]> = ["diary-view", "fb-view", "online", "test", "export"];

export function TeacherUiProvider({ children }: { children: React.ReactNode }) {
  const [overlay, setOverlay] = useState<TcOverlay>(null);
  const [ui, setUiState] = useState<TcUiState>(UI0);
  const [readNotifs, setRead] = useState<Record<string, boolean>>({});
  const [tkPaused, setTkPaused] = useState(false);
  const [subjects, setSubjects] = useState<string[]>(SUBJECTS);
  const { activeSchool, session } = useAuth();
  const mustChangePassword = Boolean(session?.mustChangePassword);
  // Read notifications survive a reload, kept per signed-in user.
  const readKey = session ? `ilm:tc-bell-read:${session.user.id}` : "";
  useEffect(() => {
    try {
      const raw = readKey ? window.localStorage.getItem(readKey) : null;
      if (raw) setRead((r) => ({ ...(JSON.parse(raw) as Record<string, boolean>), ...r }));
    } catch {
      /* storage unavailable: read state stays in memory */
    }
  }, [readKey]);
  useEffect(() => {
    try {
      if (readKey && Object.keys(readNotifs).length) window.localStorage.setItem(readKey, JSON.stringify(readNotifs));
    } catch {
      /* storage unavailable */
    }
  }, [readKey, readNotifs]);
  const [local, setExtState] = usePersistedState<TcExt>("teacher", EXT0, mustChangePassword ? undefined : session?.user.id, ["att", "marks", "ptms"]);
  // Meetings live in the campus list the office and families read, not in this teacher's own data.
  const [shared, saveShared, sharedRef] = useSharedPtms<TcPtm>(mustChangePassword ? undefined : session?.user.id);
  const live = isSupabaseConfigured();
  const ext = useMemo(() => (live ? { ...local, ptms: shared } : local), [live, local, shared]);
  const setExt = useCallback(
    (f: (e: TcExt) => TcExt) => {
      if (!live) return setExtState(f);
      const base = { ...local, ptms: sharedRef.current };
      const next = f(base);
      if (next.ptms !== base.ptms) saveShared(next.ptms);
      setExtState((e) => ({ ...f({ ...e, ptms: base.ptms }), ptms: e.ptms }));
    },
    [live, local, saveShared, sharedRef, setExtState]
  );
  useEffect(() => {
    if (isSupabaseConfigured()) {
      if (!session || mustChangePassword) return;
      let alive = true;
      fetch("/api/admin/subjects", { credentials: "same-origin" })
        .then((r) => (r.ok ? r.json() : null))
        .then((j: { ok?: boolean; subjects?: unknown } | null) => {
          if (!alive || !j?.ok || !Array.isArray(j.subjects)) return;
          const list = j.subjects.map((x) => String(x).trim()).filter(Boolean);
          if (list.length > 0) setSubjects(list);
        })
        .catch(() => {});
      return () => {
        alive = false;
      };
    }
    try {
      const raw = window.localStorage.getItem("ilmchain_ad_subjects_v1");
      if (raw) {
        const parsed = JSON.parse(raw) as string[];
        if (Array.isArray(parsed) && parsed.length > 0) setSubjects(parsed);
      }
    } catch {
      // ignore storage errors
    }
  }, [session, mustChangePassword]);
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
    (o: Exclude<TcOverlay, null>) => {
      if (!READ_ONLY.includes(o.kind) && !guard()) return;
      setOverlay(o);
    },
    [guard]
  );
  const close = useCallback(() => setOverlay(null), []);
  const setUi = useCallback(
    (patch: Partial<TcUiState> | ((u: TcUiState) => Partial<TcUiState>)) => setUiState((u) => ({ ...u, ...(typeof patch === "function" ? patch(u) : patch) })),
    []
  );
  const markNotifsRead = useCallback((ids: string[]) => setRead((r) => ({ ...r, ...Object.fromEntries(ids.map((i) => [i, true])) })), []);
  const value = useMemo(
    () => ({ overlay, open, close, ui, setUi, readNotifs, markNotifsRead, tkPaused, setTkPaused, guard, locked, ext, setExt, subjects }),
    [overlay, open, close, ui, setUi, readNotifs, markNotifsRead, tkPaused, guard, locked, ext, setExt, subjects]
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTcUi() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useTcUi must be used inside <TeacherUiProvider>");
  return c;
}

/** App online time "10:00 AM" → design "10:00". */
const kindOf = (title: string) => (/quiz/i.test(title) ? "Quiz" : /practical/i.test(title) ? "Practical" : "Unit Test");

/** Teacher view model: the design getters (myTeach, studentsIn, attSummary, …) over the app store + session ext. */
export function useTcView() {
  const { session, activeSchool } = useAuth();
  const liveSession = useLiveSession(undefined, !session?.mustChangePassword);
  const st = useTeacher();
  const { ext, subjects } = useTcUi();
  return useMemo(() => {
    const TEACHER = session?.user.name ?? "";
    const campusId = session?.user.campus_id ?? "cmp-1";
    const campus = activeSchool?.campuses.find((c) => c.id === campusId);
    const feats = (activeSchool?.features ?? {}) as Record<string, boolean>;
    const feat = (k: string) => feats[k] !== false;
    const today = getAppToday();
    const students: Array<Student & { cls: string }> = st.students.map((s) => ({ ...s, cls: s.className }));
    const studentsIn = (cls: string) => students.filter((s) => s.cls === cls).sort((a, b) => a.roll - b.roll);
    const stu = (id: string) => students.find((s) => s.id === id);

    /* diary (app entries carry no type / due date / author: Homework, no due, posted by the signed-in teacher) */
    const diary: TcDiary[] = st.diary.map((e) => {
      const m = ext.diaryMeta[`${e.date}|${e.className}|${e.title}`];
      return { id: e.id, date: e.date, type: e.type ?? m?.type ?? "Homework", cls: e.className, subject: e.subject, title: e.title, body: e.instructions, due: e.due || m?.due || "", by: TEACHER };
    });

    /* teaching assignments (design teachOf): the app's classes; class teacher of the class named in the profile title;
       subjects = subjects of the teacher's own diary / tests for that class */
    const ctName = (session?.user as { title?: string } | undefined)?.title?.match(/^(.+?) \(Class Teacher\)/)?.[1] ?? "";
    // A class teacher keeps their class even before it has students (new section, or the entry class after a new year).
    const clsList = [...new Set([...students.map((s) => s.cls), ...st.classTeacherOf])];
    const myTeach = clsList
      .map((cls) => ({
        cls,
        ct: cls === ctName || st.classTeacherOf.includes(cls),
        subjects: [...new Set([...st.diary.filter((e) => e.className === cls).map((e) => e.subject), ...st.tests.filter((t) => t.className === cls).map((t) => t.subject)].filter(Boolean))],
      }))
      // Supabase mode: only the class teacher's own classes (diary, tests, online classes and meetings are not for other classes).
      .filter((x) => !isSupabaseConfigured() || x.ct)
      .sort((a, b) => +b.ct - +a.ct || gradeNum(b.cls) - gradeNum(a.cls));
    const myClasses = myTeach.map((x) => x.cls);
    const ctClasses = myTeach.filter((x) => x.ct).map((x) => x.cls);
    /** Classes whose register and marks this teacher may write (class teacher only in Supabase mode). */
    const writeClasses = isSupabaseConfigured() ? ctClasses : myClasses;
    const mySubjects = (cls: string) => {
      const t = myTeach.find((x) => x.cls === cls);
      return t && t.subjects.length ? [...new Set([...t.subjects, ...subjects])] : subjects;
    };

    /* attendance registers: hydrate all dates from store (with today's attendance fallback); session saves override */
    const registers: Record<string, Record<string, AttV>> = {};
    const byDateEntries = Object.entries(st.attendanceByDate);
    if (byDateEntries.length > 0) {
      byDateEntries.forEach(([attDate, byStudent]) => {
        clsList.forEach((cls) => {
          const rec: Record<string, AttV> = {};
          studentsIn(cls).forEach((s) => {
            const a = byStudent[s.id];
            if (a && FROM_STORE[a]) rec[s.id] = FROM_STORE[a];
          });
          if (Object.keys(rec).length) registers[`${cls}|${attDate}`] = rec;
        });
      });
    } else {
      clsList.forEach((cls) => {
        const rec: Record<string, AttV> = {};
        studentsIn(cls).forEach((s) => {
          const a = st.attendance[s.id];
          if (a && FROM_STORE[a]) rec[s.id] = FROM_STORE[a];
        });
        if (Object.keys(rec).length) registers[`${cls}|${today}`] = rec;
      });
    }
    Object.assign(registers, ext.att);
    /** Design attSummary(): counts from the registers; term % = the app's attendance figure. */
    const attSummary = (s: Student & { cls: string }) => {
      const o = { P: 0, A: 0, L: 0, Lv: 0, total: 0, pct: null as number | null };
      Object.entries(registers).forEach(([k, rec]) => {
        if (!k.startsWith(`${s.cls}|`)) return;
        const v = rec[s.id];
        if (!v) return;
        o[v]++;
        o.total++;
      });
      o.pct = s.attendancePct ?? (o.total ? Math.round(((o.P + o.L) / o.total) * 1000) / 10 : null);
      return o;
    };

    /* online classes (app rows: time "10:00 AM", no duration → design default 40 min, hosted by the teacher) */
    const online: TcOnline[] = st.onlineClasses.map((o) => {
      const m = ext.onlineMeta[o.id] ?? ext.onlineMeta[`${o.date}|${o.time}|${o.className}|${o.subject}`] ?? {};
      return { id: o.id, cls: o.className, subject: o.subject, teacher: TEACHER, platform: o.platform, date: o.date, start: to24(o.time), dur: o.durationMin ?? m.dur ?? OC_DUR, link: o.meetingUrl, cancelled: isSupabaseConfigured() ? o.status === "Cancelled" : !!m.cancelled };
    });

    /* tests (app rows carry no type / time / duration / topics: type from the title, design form defaults) */
    const tests: TcTest[] = st.tests
      .filter((t) => isSupabaseConfigured() || !ext.delTests.includes(t.id))
      .map((t) => {
        const m = isSupabaseConfigured() ? {} : { ...(ext.testMeta[`${t.date}|${t.className}|${t.subject}|${t.title}`] ?? {}), ...(ext.testMeta[t.id] ?? {}) };
        const base: TcTest = {
          mine: t.mine ?? true,
          hasMarks: t.hasMarks,
          id: t.id, cls: t.className, subject: t.subject, kind: t.testType ?? kindOf(t.title), title: t.title, topics: t.topics ?? "", date: t.date, time: t.startTime ?? "09:00", dur: t.durationMin ?? 20, marks: t.totalMarks,
          teacher: TEACHER, done: t.status === "Completed", avg: t.avgScore != null && t.totalMarks ? Math.min(100, Math.max(0, (t.avgScore / t.totalMarks) * 100)) : 0,
        };
        return { ...base, ...m };
      });

    /* complaints (app feedback rows → design complaint shape; admin response → one thread message) */
    const adminName = isSupabaseConfigured() ? "School Admin" : (MOCK_PROFILES.admin?.name ?? "School Admin");
    const complaints: TcCf[] = st.feedback.map((f) => ({
      id: f.id, source: "Teacher", type: f.type, from: TEACHER, category: f.category ?? ext.cfMeta[`${f.date}|${f.subject}`]?.category ?? "General", subject: f.subject, body: f.detail, date: f.date, status: f.status,
      // Demo replies carry no author; in the database an old reply has none either.
      thread: f.response ? [{ ...(isSupabaseConfigured() ? replyAuthor(f.replyBy, f.replyRole) : { by: adminName, role: "School Admin" }), date: f.replyAt ?? (isSupabaseConfigured() ? "" : f.date), text: f.response }] : [],
    }));

    /* exam marks: the app's single score per student = the default Mid-Term sheet of the student's class
       (written / practical split 70 : 30 of the total); session saves override */
    const marks: Record<string, Record<string, { w: number; p: number }>> = {};
    const defSub = (cls: string) => (mySubjects(cls).includes("Mathematics") ? "Mathematics" : mySubjects(cls)[0] ?? "");
    const split = (sc: number) => {
      const w = Math.min(70, Math.round(sc * 0.7));
      return { w, p: Math.min(30, sc - w) };
    };
    Object.entries(st.markSheets ?? {}).forEach(([k, sheet]) => {
      marks[k] = { ...sheet };
    });
    (st.markSheets ? [] : students).forEach((s) => {
      const sc = st.examMarks[s.id];
      if (sc == null) return;
      (marks[`Mid-Term|${s.cls}|${defSub(s.cls)}`] ||= {})[s.id] = split(sc);
    });
    if (!st.markSheets) Object.assign(marks, ext.marks);

    const ptms: TcPtm[] = ext.ptms;
    const ptmScope = ptms.filter((p) => p.cls === "All classes" || myClasses.includes(p.cls) || (p.mine ?? p.teacher === TEACHER));

    /** Design ocStatus(). */
    const ocStatus = (o: TcOnline) => {
      if (o.cancelled) return "Cancelled";
      return ocState(o.date, o.start, o.dur, today, nowHM());
    };
    /** Design ocSum(): app classes carry no join logs → every student is absent / not joined. */
    const ocSum = (o: TcOnline) => {
      const kids = studentsIn(o.cls), s = ocStatus(o);
      const rows = kids.map((k) => ({ s: k, st: s === "Live" ? "Not joined" : "Absent", join: null as string | null, leave: null as string | null, mins: 0 }));
      return { kids, rows, joined: 0, marked: 0, total: kids.length, pct: 0, st: s };
    };

    return {
      TEACHER,
      person: TEACHER,
      email: session?.user.email ?? "",
      school: activeSchool?.name ?? "",
      campusName: campus?.name ?? "",
      slug: activeSchool?.slug ?? "",
      sess: withLiveSession(DEFAULT_SESSION, liveSession),
      feat,
      today,
      students,
      studentsIn,
      stu,
      myTeach,
      myClasses,
      ctClasses,
      writeClasses,
      live: isSupabaseConfigured(),
      mySubjects,
      subjects,
      registers,
      attSummary,
      diary,
      online,
      ocStatus,
      ocSum,
      tests,
      complaints,
      marks,
      ptms,
      ptmScope,
      store: st,
      toStoreAtt: TO_STORE,
    };
  }, [session, activeSchool, st, ext, subjects, liveSession]);
}
export type TcView = ReturnType<typeof useTcView>;
export type TcStudent = TcView["students"][number];
