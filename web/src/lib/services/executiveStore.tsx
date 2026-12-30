"use client";

import { useLiveSessionName } from "@/lib/supabase/useLiveSessionName";
import { usePersistedState } from "@/lib/services/usePersistedState";
import { thisMonth } from "@/lib/config/months";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { getAppToday } from "@/lib/services/authService";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { designToast } from "@/lib/design/toasts";
import {
  apiCreateExpense,
  apiCreateNotice,
  apiCreateStaff,
  apiDeleteStaff,
  apiFetchExpenses,
  apiFetchCampusMarks,
  type PayrollMonthRow,
  apiFetchCampusStats,
  apiFetchIssues,
  apiFetchNotices,
  apiFetchStaff,
  apiPatchCampus,
  apiPatchIssue,
  apiPatchStaff,
  apiSetStaffAccess,
  SessionEndedError,
  type BulkDelivery,
  type EmailDelivery,
  type StaffOnboarding,
} from "@/lib/services/executiveApi";
import { featureOn } from "@/lib/supabase/schoolFeatures";
import {
  buildGpCampus,
  campusView,
  summarizeMarks,
  type CampusResults,
  type CampusExpenseRow,
  type CampusView,
  type GpCampus,
} from "@/lib/services/executiveCampus";

export type StaffRoleLabel = "School Admin" | "Accountant" | "Teacher";

export interface ExecutiveStaffMember {
  id: string;
  school_id: string;
  campus_id: string;
  campusName: string;
  name: string;
  role: StaffRoleLabel;
  assignment: string;
  email: string;
  phone: string;
  status: "Active" | "On Leave";
  /** Database mode: classes the person is class teacher of. Shown in place of the stored assignment. */
  classes?: string;
}

export interface CampusFinanceSummary {
  campus_id: string;
  campusName: string;
  headName: string;
  studentsCount: number;
  billedPKR: number;
  collectedPKR: number;
  overduePKR: number;
  attendancePct: number;
  onlineClassesCount: number;
  testsCompleted: number;
  /** Supabase mode only. */
  attendanceMarked?: number;
  classesCount?: number;
  todayMarked?: number;
  todayPresent?: number;
  weeks?: Array<{ w: string; pct: number | null; marked?: number; present?: number }>;
  months?: Array<{ m: string; billed: number; collected: number }>;
}

export interface ExecutiveNotice {
  id: string;
  school_id: string;
  campusScope: string; // "All Campuses" or campus name
  kind: "Notice" | "PTM";
  title: string;
  date: string;
  audience: "Parents & Staff" | "All Staff" | "Parents Only";
  summary: string;
}

export type IssueType = "Complaint" | "Suggestion" | "Feedback";
export type IssueStatus = "Open" | "In Review" | "Resolved";

export interface ExecutiveIssue {
  id: string;
  school_id: string;
  campus_id: string;
  campusName: string;
  type: IssueType;
  subject: string;
  detail: string;
  reporterName: string;
  reporterRole: "Parent" | "Teacher" | "School Admin";
  date: string;
  status: IssueStatus;
  response: string;
  /** Reply author and date; empty on replies saved before they were recorded. */
  responseBy?: string;
  responseRole?: string;
  responseAt?: string;
}

const INITIAL_CAMPUS_STATS: CampusFinanceSummary[] = [
  {
    campus_id: "cmp-1",
    campusName: "Campus 1 — DHA",
    headName: "Dr. Nadia Karim",
    studentsCount: 412,
    billedPKR: 6180000,
    collectedPKR: 5620000,
    overduePKR: 560000,
    attendancePct: 94.6,
    onlineClassesCount: 28,
    testsCompleted: 19,
  },
  {
    campus_id: "cmp-2",
    campusName: "Campus 2 — Clifton",
    headName: "Mr. Tariq Mahmood",
    studentsCount: 328,
    billedPKR: 492000,
    collectedPKR: 443000,
    overduePKR: 49000,
    attendancePct: 91.8,
    onlineClassesCount: 22,
    testsCompleted: 15,
  },
  {
    campus_id: "cmp-3",
    campusName: "Campus 3 — PECHS",
    headName: "Ms. Hina Qureshi",
    studentsCount: 295,
    billedPKR: 442500,
    collectedPKR: 402000,
    overduePKR: 40500,
    attendancePct: 93.2,
    onlineClassesCount: 18,
    testsCompleted: 14,
  },
];

const INITIAL_STAFF: ExecutiveStaffMember[] = [
  {
    id: "stf-1",
    school_id: "sch-1",
    campus_id: "cmp-1",
    campusName: "Campus 1 — DHA",
    name: "Dr. Nadia Karim",
    role: "School Admin",
    assignment: "Campus Head · DHA",
    email: "admin.c1@beacons.edu",
    phone: "+92 300 331 5566",
    status: "Active",
  },
  {
    id: "stf-2",
    school_id: "sch-1",
    campus_id: "cmp-2",
    campusName: "Campus 2 — Clifton",
    name: "Mr. Tariq Mahmood",
    role: "School Admin",
    assignment: "Campus Head · Clifton",
    email: "admin.c2@beacons.edu",
    phone: "+92 300 662 8899",
    status: "Active",
  },
  {
    id: "stf-3",
    school_id: "sch-1",
    campus_id: "cmp-3",
    campusName: "Campus 3 — PECHS",
    name: "Ms. Hina Qureshi",
    role: "School Admin",
    assignment: "Campus Head · PECHS",
    email: "admin.c3@beacons.edu",
    phone: "+92 300 774 1122",
    status: "Active",
  },
  {
    id: "stf-4",
    school_id: "sch-1",
    campus_id: "cmp-1",
    campusName: "Campus 1 — DHA",
    name: "Bilal Ahmed",
    role: "Accountant",
    assignment: "Fee & Challan Desk",
    email: "accounts.c1@beacons.edu",
    phone: "+92 300 441 6677",
    status: "Active",
  },
  {
    id: "stf-5",
    school_id: "sch-1",
    campus_id: "cmp-1",
    campusName: "Campus 1 — DHA",
    name: "Ms. Sarah Ahmed",
    role: "Teacher",
    assignment: "Class One-A · English & Math",
    email: "sarah.ahmed@beacons.edu",
    phone: "+92 300 551 7788",
    status: "Active",
  },
  {
    id: "stf-6",
    school_id: "sch-1",
    campus_id: "cmp-2",
    campusName: "Campus 2 — Clifton",
    name: "Mr. Usman Raza",
    role: "Teacher",
    assignment: "Grade 6-B · Science",
    email: "usman.raza@beacons.edu",
    phone: "+92 321 884 9910",
    status: "Active",
  },
  {
    id: "stf-7",
    school_id: "sch-1",
    campus_id: "cmp-3",
    campusName: "Campus 3 — PECHS",
    name: "Ms. Ayesha Siddiqui",
    role: "Accountant",
    assignment: "Collections & Defaulters",
    email: "accounts.c3@beacons.edu",
    phone: "+92 333 901 4432",
    status: "On Leave",
  },
];

const INITIAL_NOTICES: ExecutiveNotice[] = [
  {
    id: "not-1",
    school_id: "sch-1",
    campusScope: "All Campuses",
    kind: "PTM",
    title: "Term 2 Parent-Teacher Meeting (All Campuses)",
    date: "2026-12-19",
    audience: "Parents & Staff",
    summary:
      "Report card review and mid-term academic progress discussions from 09:00 AM to 01:30 PM across DHA, Clifton, and PECHS.",
  },
  {
    id: "not-2",
    school_id: "sch-1",
    campusScope: "Campus 1 — DHA",
    kind: "Notice",
    title: "Winter Timings Effective From 14 December",
    date: "2026-12-14",
    audience: "Parents & Staff",
    summary:
      "Morning assembly will begin at 08:15 AM and dismissal will be at 01:45 PM for primary classes.",
  },
  {
    id: "not-3",
    school_id: "sch-1",
    campusScope: "All Campuses",
    kind: "Notice",
    title: "Annual Sports Week Registration Open",
    date: "2026-12-22",
    audience: "Parents Only",
    summary:
      "Parents may confirm student participation through class teachers by 16 December 2026.",
  },
];

const INITIAL_ISSUES: ExecutiveIssue[] = [
  {
    id: "iss-1",
    school_id: "sch-1",
    campus_id: "cmp-1",
    campusName: "Campus 1 — DHA",
    type: "Complaint",
    subject: "School Gate Dismissal Congestion",
    detail:
      "Between 01:30 PM and 01:50 PM, Gate 2 experiences heavy vehicle buildup. Staggering Nursery and Grade 1 dismissal by 10 minutes would help significantly.",
    reporterName: "Imran Malik",
    reporterRole: "Parent",
    date: "2026-12-06",
    status: "Open",
    response: "",
  },
  {
    id: "iss-2",
    school_id: "sch-1",
    campus_id: "cmp-2",
    campusName: "Campus 2 — Clifton",
    type: "Suggestion",
    subject: "Add Extra Science Lab Slot For Grade 6",
    detail:
      "Students in Grade 6-B would benefit from a second weekly lab period ahead of Term 2 practical assessments.",
    reporterName: "Mr. Usman Raza",
    reporterRole: "Teacher",
    date: "2026-12-05",
    status: "In Review",
    response: "Shared with Clifton timetable coordinator for next week's schedule.",
  },
  {
    id: "iss-3",
    school_id: "sch-1",
    campus_id: "cmp-3",
    campusName: "Campus 3 — PECHS",
    type: "Feedback",
    subject: "Appreciation For Online Revision Classes",
    detail:
      "The recorded weekend math revision sessions have been very helpful for exam preparation.",
    reporterName: "Mrs. Farah Zeeshan",
    reporterRole: "Parent",
    date: "2026-12-04",
    status: "Resolved",
    response: "Thank you for the feedback — shared with the PECHS teaching team.",
  },
];

const EX_STAFF_KEY = "ilmchain_ex_staff_v1";
const EX_NOTICES_KEY = "ilmchain_ex_notices_v1";
const EX_ISSUES_KEY = "ilmchain_ex_issues_v1";
const EX_CAMPUS_KEY = "ilmchain_ex_campus_overrides_v1";
const EX_EXPENSES_KEY = "ilmchain_ex_expenses_v1";

export type AddedExpense = CampusExpenseRow & { id: string; campus_id: string; by: string };

/**
 * Design `ui` state for the School Owner portal (gp-campus levels, filters, bell reads).
 * Lives in the provider so it survives page changes exactly like the design's global `ui`.
 */
export interface ExecutiveUi {
  gpCampusOpen: boolean;
  gpCampus: string | null;
  gpCampusSub: null | "students" | "staff" | "fees" | "expenses" | "attendance" | "results";
  gpCampQ: string;
  gpCampSt: string;
  gpCampPerf: string;
  gpTerm: string;
  gpStuCls: string;
  /** Campus shown on the Students and Results pages. */
  gpPageCamp: string;
  gpStuStand: string;
  gpStuQ: string;
  gpStRole: string;
  gpStQ: string;
  gpCampRevMon: string;
  gpExp: string;
  gpCf: string;
  tkPaused: boolean;
  /** Staff Directory campus filter (design ui.gsCampus, set by the org chart). */
  gsCampus: string;
  /** Staff Directory search + role segx (design ui.gsQ / ui.gsRole). */
  gsQ: string;
  gsRole: string;
  /** Fees & Expenses filters (design ui.gpFinMon / gpFinCamp / gpFinType). */
  gpFinMon: string;
  gpFinCamp: string;
  gpFinType: string;
  /** Open tab on Fees And Expenses: "fees" | "expenses". */
  gpFinView: string;
  /** Open tab on Attendance And Issues: "students" | "staff" | "issues". */
  gpOpsView: string;
  /** Complaints And Feedback status and search filters. */
  cfStat: string;
  cfQ: string;
  /** Attendance & Issues filters (design ui.gpOpsCamp / gpOpsStat / gpOpsTab / gpOpsQ). */
  gpOpsCamp: string;
  gpOpsStat: string;
  gpOpsTab: string;
  gpOpsQ: string;
  /** App-only Complaints And Feedback page filters. */
  cfType: string;
  cfCamp: string;
  /** Announcements scope filter (design ui.gpNotScope). */
  gpNotScope: string;
}

const NO_READS: Record<string, boolean> = {};
/** How long a deleted staff account stays restorable before it is removed for good. */
const UNDO_WINDOW_MS = 10_000;
const NO_OVERRIDES: Record<string, Partial<GpCampus>> = {};
const INITIAL_UI: ExecutiveUi = {
  gpCampusOpen: false, gpCampus: null, gpCampusSub: null, gpCampQ: "", gpCampSt: "all", gpCampPerf: "all",
  gpTerm: "", gpPageCamp: "", gpStuCls: "all", gpStuStand: "all", gpStuQ: "", gpStRole: "all", gpStQ: "",
  gpCampRevMon: thisMonth(), gpExp: "all", gpCf: "all", tkPaused: false, gsCampus: "all",
  gsQ: "", gsRole: "all", gpFinMon: thisMonth(), gpFinCamp: "all", gpFinType: "all", gpFinView: "fees", gpOpsView: "students",
  gpOpsCamp: "all", gpOpsStat: "all", gpOpsTab: "all", gpOpsQ: "", cfType: "all", cfCamp: "all", cfStat: "all", cfQ: "", gpNotScope: "all",
};

interface ExecutiveContextValue {
  campusStats: CampusFinanceSummary[];
  /** Supabase mode: exam results per campus id (from exam_marks). */
  campusResults: Record<string, CampusResults>;
  /** Supabase mode: "loading" until the first full load, "error" when figures could not be counted. */
  statsStatus: "loading" | "ready" | "error";
  reloadStats: () => void;
  staff: ExecutiveStaffMember[];
  notices: ExecutiveNotice[];
  issues: ExecutiveIssue[];
  addedExpenses: AddedExpense[];
  /** Supabase mode: approved/paid salaries per campus and month. */
  payroll: PayrollMonthRow[];
  campusOverrides: Record<string, Partial<GpCampus>>;
  sessionName: string;
  ui: ExecutiveUi;
  readNotifs: Record<string, boolean>;
  setUi: (patch: Partial<ExecutiveUi>) => void;
  setSessionName: (name: string) => void;
  markNotifsRead: (ids: string[]) => void;
  /** Credentials for the staff member that was just created (shown once, then cleared). */
  lastStaffOnboarding: (StaffOnboarding & { staffName: string; campusName: string }) | null;
  clearStaffOnboarding: () => void;
  /** Resolves once the member is stored; rejects with the server's message so the form can stay open. */
  addStaffMember: (member: Omit<ExecutiveStaffMember, "id" | "school_id">) => Promise<void>;
  updateStaffMember: (id: string, patch: Partial<Omit<ExecutiveStaffMember, "id" | "school_id">>) => void;
  /** Removes a staff member; returns what Undo needs to restore it. */
  deleteStaffMember: (id: string) => { member: ExecutiveStaffMember; index: number } | null;
  restoreStaffMember: (member: ExecutiveStaffMember, index: number) => void;
  /** Installs the new Campus Admin first, then demotes or removes the previous one. False when any step failed. */
  replaceCampusAdmin: (input: {
    previousId: string;
    promoteId?: string;
    create?: Omit<ExecutiveStaffMember, "id" | "school_id">;
    assignment: string;
    previous: "Teacher" | "Accountant" | "remove";
  }) => Promise<boolean>;
  /** Resolves with the email delivery summary in Supabase mode; null in mock mode. */
  addNotice: (notice: Omit<ExecutiveNotice, "id" | "school_id">, campusId: string | null, emailNotify?: boolean) => Promise<{ ok: boolean; delivery: BulkDelivery | null }>;
  updateIssue: (
    id: string,
    patch: { status: IssueStatus; response: string; notify?: boolean }
  ) => Promise<EmailDelivery | null>;
  updateCampusInfo: (campusId: string, patch: Partial<GpCampus>) => void;
  addExpense: (row: Omit<AddedExpense, "id">) => void;
}

const ExecutiveContext = createContext<ExecutiveContextValue | null>(null);

function persist(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota errors
  }
}

export function ExecutiveProvider({ children }: { children: React.ReactNode }) {
  const [staff, setStaff] = useState<ExecutiveStaffMember[]>(isSupabaseConfigured() ? [] : INITIAL_STAFF);
  const [notices, setNotices] = useState<ExecutiveNotice[]>(isSupabaseConfigured() ? [] : INITIAL_NOTICES);
  const [liveStats, setLiveStats] = useState<CampusFinanceSummary[]>([]);
  const [campusResults, setCampusResults] = useState<Record<string, CampusResults>>({});
  const [statsStatus, setStatsStatus] = useState<"loading" | "ready" | "error">(isSupabaseConfigured() ? "loading" : "ready");
  const [issues, setIssues] = useState<ExecutiveIssue[]>(isSupabaseConfigured() ? [] : INITIAL_ISSUES);
  const [addedExpenses, setAddedExpenses] = useState<AddedExpense[]>([]);
  const [payroll, setPayroll] = useState<PayrollMonthRow[]>([]);
  const [staffOnboarding, setStaffOnboarding] =
    useState<(StaffOnboarding & { staffName: string; campusName: string }) | null>(null);
  const authSession = useAuth().session;
  // No saved-state call while a password change is forced (the API answers 403).
  const userId = authSession?.mustChangePassword ? undefined : authSession?.user.id;
  const [campusOverrides, setCampusOverrides] = usePersistedState<Record<string, Partial<GpCampus>>>("campusInfo", NO_OVERRIDES, userId);
  const [pickedSession, setSessionName] = usePersistedState<string>("sessionName", "2026–27", userId);
  const liveSession = useLiveSessionName(userId, !authSession?.mustChangePassword);
  const sessionName = liveSession ?? pickedSession;
  const [ui, setUiState] = useState<ExecutiveUi>(INITIAL_UI);
  const [readNotifs, setReadNotifs] = usePersistedState<Record<string, boolean>>("readNotifs", NO_READS, userId);

  // Callbacks read the latest lists through refs so actions fired later (toast Undo) never use stale state.
  const staffRef = useRef(staff);
  staffRef.current = staff;

  const { session, activeSchool, signOut } = useAuth();
  const backend = isSupabaseConfigured();
  const campusesRef = useRef(activeSchool?.campuses ?? []);
  // Renames made in this portal live in campusOverrides until the school reloads.
  campusesRef.current = (activeSchool?.campuses ?? []).map((c) => ({ ...c, name: campusOverrides[c.id]?.name ?? c.name }));
  const sessionEnded = useRef(false);
  /** Shows a failed request once. A dead session gets one message and is signed out to the user's own login page. */
  const failed = useCallback((err: unknown, fallback: string) => {
    if (sessionEnded.current) return;
    if (err instanceof SessionEndedError) {
      sessionEnded.current = true;
      signOut(err.message);
      return;
    }
    designToast(err instanceof Error ? err.message : fallback, "error");
  }, [signOut]);
  const pendingDeletes = useRef(new Map<string, { timer: ReturnType<typeof setTimeout>; suspended: Promise<void> }>());

  // Supabase mode: the database is the source of truth. Reload staff/notices/issues (also rolls back a failed write).
  const syncFromDb = useCallback(async () => {
    const cname = (id: string) => campusesRef.current.find((c) => c.id === id)?.name ?? "";
    try {
      const [st, no, is, ex, stats] = await Promise.all([
        apiFetchStaff(cname),
        apiFetchNotices(cname),
        apiFetchIssues(cname),
        apiFetchExpenses(),
        apiFetchCampusStats(),
      ]);
      if (stats.partial) {
        setStatsStatus((s) => (s === "ready" ? s : "error"));
      } else {
        setLiveStats(stats.stats);
        setStatsStatus("ready");
      }
      const visible = st.filter((s) => !pendingDeletes.current.has(s.id));
      staffRef.current = visible;
      setStaff(visible);
      setNotices(no);
      setIssues(is);
      setPayroll(ex.payroll);
      setAddedExpenses(ex.expenses.map((e) => ({ id: e.id, campus_id: e.campus_id, date: e.date, type: e.type, cat: e.cat, desc: e.desc, amount: e.amount, by: "" })));
    } catch (err) {
      setStatsStatus((s) => (s === "ready" ? s : "error"));
      failed(err, "Could not load data from the server.");
    }
  }, [failed]);

  const reloadStats = useCallback(() => {
    setStatsStatus("loading");
    void syncFromDb();
  }, [syncFromDb]);

  // Exam results per campus: loaded once the campus list is known, in the background (never blocks the figures).
  const campusKey = (activeSchool?.campuses ?? []).map((c) => c.id).join(",");
  useEffect(() => {
    if (!backend || !campusKey) return;
    let live = true;
    void Promise.all(
      campusKey.split(",").map((id) => apiFetchCampusMarks(id).then((marks) => [id, summarizeMarks(marks)] as const).catch(() => null))
    ).then((rows) => {
      if (live) setCampusResults(Object.fromEntries(rows.filter((r): r is readonly [string, CampusResults] => r !== null)));
    });
    return () => { live = false; };
  }, [backend, campusKey]);

  // Write-through: API call after the optimistic local update; on failure show the real error and reload the truth.
  const writeThrough = useCallback(
    (task: () => Promise<unknown>, resync = false) => {
      if (!backend) return;
      void task()
        .then(() => (resync ? syncFromDb() : undefined))
        .catch((err) => {
          failed(err, "Could not save to the server.");
          if (!(err instanceof SessionEndedError)) void syncFromDb();
        });
    },
    [backend, syncFromDb, failed]
  );

  const sessionRole = session?.user.role;
  const hasCampuses = (activeSchool?.campuses.length ?? 0) > 0;
  useEffect(() => {
    if (!backend) return;
    // A forced password change blocks every data call (403): data loads after the new password is set.
    if (session?.mustChangePassword || new URLSearchParams(window.location.search).get("forcePasswordChange") === "1") return;
    if (sessionRole === "group" && hasCampuses) void syncFromDb();
  }, [backend, sessionRole, session?.mustChangePassword, hasCampuses, syncFromDb]);

  useEffect(() => {
    if (backend) return; // DB is the source of truth; localStorage only in mock mode
    try {
      const sRaw = window.localStorage.getItem(EX_STAFF_KEY);
      if (sRaw) {
        const parsed = JSON.parse(sRaw) as ExecutiveStaffMember[];
        if (Array.isArray(parsed) && parsed.length > 0) setStaff(parsed);
      }
      const nRaw = window.localStorage.getItem(EX_NOTICES_KEY);
      if (nRaw) {
        const parsed = JSON.parse(nRaw) as ExecutiveNotice[];
        if (Array.isArray(parsed) && parsed.length > 0) setNotices(parsed);
      }
      const iRaw = window.localStorage.getItem(EX_ISSUES_KEY);
      if (iRaw) {
        const parsed = JSON.parse(iRaw) as ExecutiveIssue[];
        if (Array.isArray(parsed) && parsed.length > 0) setIssues(parsed);
      }
      const cRaw = window.localStorage.getItem(EX_CAMPUS_KEY);
      if (cRaw) setCampusOverrides(JSON.parse(cRaw) as Record<string, Partial<GpCampus>>);
      const eRaw = window.localStorage.getItem(EX_EXPENSES_KEY);
      if (eRaw) {
        const parsed = JSON.parse(eRaw) as AddedExpense[];
        if (Array.isArray(parsed)) setAddedExpenses(parsed);
      }
    } catch {
      // Ignore storage errors
    }
  }, [backend]);

  const setUi = useCallback((patch: Partial<ExecutiveUi>) => setUiState((u) => ({ ...u, ...patch })), []);
  const markNotifsRead = useCallback(
    (ids: string[]) => setReadNotifs((r) => ({ ...r, ...Object.fromEntries(ids.map((id) => [id, true])) })),
    [setReadNotifs]
  );

  const writeStaff = useCallback((next: ExecutiveStaffMember[]) => {
    staffRef.current = next;
    setStaff(next);
    if (!backend) persist(EX_STAFF_KEY, next);
  }, [backend]);

  const addStaffMember = useCallback(
    async (member: Omit<ExecutiveStaffMember, "id" | "school_id">) => {
      if (!backend) {
        writeStaff([{ ...member, id: `stf-${Date.now()}`, school_id: "sch-1" }, ...staffRef.current]);
        return;
      }
      try {
        const onboarding = await apiCreateStaff(member);
        if (onboarding) {
          setStaffOnboarding({ ...onboarding, staffName: member.name, campusName: member.campusName });
        }
      } catch (err) {
        if (err instanceof SessionEndedError) failed(err, "");
        throw err;
      }
      void syncFromDb();
    },
    [backend, writeStaff, syncFromDb, failed]
  );

  const updateStaffMember = useCallback(
    (id: string, patch: Partial<Omit<ExecutiveStaffMember, "id" | "school_id">>) => {
      writeStaff(staffRef.current.map((s) => (s.id === id ? { ...s, ...patch } : s)));
      writeThrough(() => apiPatchStaff(id, patch));
    },
    [writeStaff, writeThrough]
  );

  // Leaving or reloading the page ends the Undo window: finish the pending deletes now.
  useEffect(() => {
    const flush = () => {
      pendingDeletes.current.forEach(({ timer }, id) => {
        clearTimeout(timer);
        void fetch(`/api/executive/staff?id=${encodeURIComponent(id)}`, { method: "DELETE", keepalive: true });
      });
      pendingDeletes.current.clear();
    };
    window.addEventListener("pagehide", flush);
    return () => window.removeEventListener("pagehide", flush);
  }, []);

  const deleteStaffMember = useCallback(
    (id: string) => {
      const index = staffRef.current.findIndex((s) => s.id === id);
      if (index < 0) return null;
      const member = staffRef.current[index]!;
      writeStaff(staffRef.current.filter((s) => s.id !== id));
      if (!backend) return { member, index };
      // Access ends now; the row is removed after the Undo window, so Undo gives back the same account.
      const suspended = apiSetStaffAccess(id, false);
      const timer = setTimeout(() => {
        void suspended
          .then(() => apiDeleteStaff(id))
          .catch((err) => failed(err, "Could not remove the staff member."))
          .finally(() => {
            pendingDeletes.current.delete(id);
            void syncFromDb();
          });
      }, UNDO_WINDOW_MS);
      pendingDeletes.current.set(id, { timer, suspended });
      suspended.catch((err) => {
        clearTimeout(timer);
        pendingDeletes.current.delete(id);
        failed(err, "Could not remove the staff member.");
        void syncFromDb();
      });
      return { member, index };
    },
    [backend, writeStaff, syncFromDb]
  );

  const restoreStaffMember = useCallback(
    (member: ExecutiveStaffMember, index: number) => {
      const next = staffRef.current.filter((s) => s.id !== member.id);
      next.splice(Math.min(index, next.length), 0, member);
      writeStaff(next);
      if (!backend) return;
      const pending = pendingDeletes.current.get(member.id);
      if (!pending) {
        designToast("This account was already removed.", "error", "Add the staff member again from the directory.");
        void syncFromDb();
        return;
      }
      clearTimeout(pending.timer);
      pendingDeletes.current.delete(member.id);
      writeThrough(() => pending.suspended.then(() => apiSetStaffAccess(member.id, true)), true);
    },
    [backend, writeStaff, writeThrough, syncFromDb]
  );

  const replaceCampusAdmin = useCallback<ExecutiveContextValue["replaceCampusAdmin"]>(
    async ({ previousId, promoteId, create, assignment, previous }) => {
      const prevPatch = { role: previous as StaffRoleLabel, assignment: previous === "Accountant" ? "Accounts & cashier" : "Teacher" };
      if (!backend) {
        let next = staffRef.current;
        if (create) next = [{ ...create, id: `stf-${Date.now()}`, school_id: "sch-1" }, ...next];
        if (promoteId) next = next.map((s) => (s.id === promoteId ? { ...s, role: "School Admin", assignment } : s));
        next = previous === "remove" ? next.filter((s) => s.id !== previousId) : next.map((s) => (s.id === previousId ? { ...s, ...prevPatch } : s));
        writeStaff(next);
        return true;
      }
      let installed = false;
      try {
        if (create) {
          const onboarding = await apiCreateStaff(create);
          if (onboarding) setStaffOnboarding({ ...onboarding, staffName: create.name, campusName: create.campusName });
        } else if (promoteId) {
          await apiPatchStaff(promoteId, { role: "School Admin", assignment });
        }
        installed = true;
        if (previous === "remove") await apiDeleteStaff(previousId);
        else await apiPatchStaff(previousId, prevPatch);
        await syncFromDb();
        return true;
      } catch (err) {
        if (err instanceof SessionEndedError) {
          failed(err, "");
          return false;
        }
        designToast(
          installed ? "New Campus Admin added, but the previous one was not changed." : "Campus Admin was not replaced.",
          "error",
          err instanceof Error ? err.message : undefined
        );
        await syncFromDb();
        return false;
      }
    },
    [backend, writeStaff, syncFromDb, failed]
  );

  const addNotice = useCallback(
    async (notice: Omit<ExecutiveNotice, "id" | "school_id">, campusId: string | null, emailNotify = true) => {
      if (!backend) {
        setNotices((prev) => {
          const next: ExecutiveNotice[] = [{ ...notice, id: `not-${Date.now()}`, school_id: "sch-1" }, ...prev];
          persist(EX_NOTICES_KEY, next);
          return next;
        });
        return { ok: true, delivery: null };
      }
      try {
        const delivery = await apiCreateNotice(notice, campusId, emailNotify);
        // Show it at once; the full reload (slow on big schools) replaces this row with the stored one.
        setNotices((prev) => [{ ...notice, id: `pending-${Date.now()}`, school_id: "" }, ...prev]);
        void syncFromDb();
        return { ok: true, delivery };
      } catch (err) {
        failed(err, "Could not publish the announcement.");
        void syncFromDb();
        return { ok: false, delivery: null };
      }
    },
    [backend, syncFromDb]
  );

  const updateIssue = useCallback(
    async (
      id: string,
      patch: { status: IssueStatus; response: string; notify?: boolean }
    ): Promise<EmailDelivery | null> => {
      setIssues((prev) => {
        const next = prev.map((item) =>
          item.id === id ? { ...item, ...patch } : item
        );
        if (!backend) persist(EX_ISSUES_KEY, next);
        return next;
      });
      if (!backend) return null;
      try {
        const delivery = await apiPatchIssue(id, patch);
        void syncFromDb();
        return delivery;
      } catch (err) {
        failed(err, "Could not save the response.");
        void syncFromDb();
        return null;
      }
    },
    [backend, syncFromDb]
  );

  const updateCampusInfo = useCallback(
    (campusId: string, patch: Partial<GpCampus>) => {
      setCampusOverrides((prev) => {
        const next = { ...prev, [campusId]: { ...prev[campusId], ...patch } };
        persist(EX_CAMPUS_KEY, next);
        return next;
      });
      // Only the columns the schema has: name, city (area) and head. Email/phone/status stay as local overrides.
      const dbPatch: { name?: string; city?: string; head_name?: string } = {};
      if (patch.name !== undefined) dbPatch.name = patch.name;
      if (patch.area !== undefined) dbPatch.city = patch.area;
      if (patch.head !== undefined) dbPatch.head_name = patch.head;
      if (Object.keys(dbPatch).length > 0) writeThrough(() => apiPatchCampus(campusId, dbPatch));
    },
    [writeThrough]
  );

  const addExpense = useCallback(
    (row: Omit<AddedExpense, "id">) => {
      setAddedExpenses((prev) => {
        const next = [{ ...row, id: `EXP-${Date.now() % 10000}` }, ...prev];
        if (!backend) persist(EX_EXPENSES_KEY, next);
        return next;
      });
      writeThrough(
        () =>
          apiCreateExpense({
            campus_id: row.campus_id,
            date: row.date,
            type: row.type,
            cat: row.cat,
            desc: row.desc,
            amount: row.amount,
          }),
        true
      );
    },
    [backend, writeThrough]
  );

  const value = useMemo<ExecutiveContextValue>(
    () => ({
      campusStats: isSupabaseConfigured() ? liveStats : INITIAL_CAMPUS_STATS,
      campusResults,
      statsStatus,
      reloadStats,
      staff,
      notices,
      issues,
      addedExpenses,
      payroll,
      campusOverrides,
      sessionName,
      ui,
      readNotifs,
      setUi,
      setSessionName,
      markNotifsRead,
      lastStaffOnboarding: staffOnboarding,
      clearStaffOnboarding: () => setStaffOnboarding(null),
      addStaffMember,
      updateStaffMember,
      deleteStaffMember,
      restoreStaffMember,
      replaceCampusAdmin,
      addNotice,
      updateIssue,
      updateCampusInfo,
      addExpense,
    }),
    [liveStats, campusResults, statsStatus, reloadStats, staff, notices, issues, addedExpenses, payroll, campusOverrides, sessionName, ui, readNotifs, setUi, markNotifsRead, staffOnboarding,
      addStaffMember, updateStaffMember, deleteStaffMember, restoreStaffMember, replaceCampusAdmin, addNotice, updateIssue, updateCampusInfo, addExpense]
  );

  return (
    <ExecutiveContext.Provider value={value}>
      {children}
    </ExecutiveContext.Provider>
  );
}

export function useExecutive() {
  const ctx = useContext(ExecutiveContext);
  if (!ctx) {
    throw new Error("useExecutive must be used inside <ExecutiveProvider>");
  }
  return ctx;
}

/**
 * Design gpCampuses() + cv(): the tenant's campuses (AuthProvider activeSchool, with
 * Executive edits applied) and their view models. Also design sfeat()/cfeat().
 */
export function useGpCampuses(): {
  C: GpCampus[];
  V: CampusView[];
  sfeat: (k: string) => boolean;
  cfeat: (c: GpCampus, k: string) => boolean;
} {
  const { activeSchool } = useAuth();
  const { campusStats, campusResults, staff, issues, addedExpenses, campusOverrides } = useExecutive();
  return useMemo(() => {
    const campuses = activeSchool?.campuses ?? [];
    const C = campuses.map((campus, index) =>
      buildGpCampus({ campus, index, staff, override: campusOverrides[campus.id] })
    );
    const V = C.map((c) =>
      campusView(c, getAppToday(), campusStats.find((s) => s.campus_id === c.id), staff, issues, addedExpenses, campusResults[c.id])
    );
    const feats = (activeSchool?.features ?? {}) as Record<string, boolean>;
    const sfeat = (k: string) => featureOn(feats, k, campuses.length);
    const cfeat = (c: GpCampus, k: string) => !!feats[k] && c.features[k] !== false;
    return { C, V, sfeat, cfeat };
  }, [activeSchool, campusStats, campusResults, staff, issues, addedExpenses, campusOverrides]);
}
