"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { FeeChallan, FeePayment, Student } from "@/lib/types/domain";
import { MOCK_CHALLANS, MOCK_STUDENTS } from "@/lib/services/mockData";
import { useAuth } from "@/components/auth/AuthProvider";
import { INITIAL_PAYMENTS } from "@/lib/services/accountantStore";
import { apiFetchParent, apiSendFeedback } from "@/lib/services/parentApi";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { designToast } from "@/lib/design/toasts";

export interface ParentAttendanceDay {
  date: string;
  status: "Present" | "Late" | "Absent";
  note?: string;
}

export interface ParentDiaryCard {
  id: string;
  className: string;
  date: string;
  subject: string;
  title: string;
  details: string;
  type?: "Homework" | "Diary" | "Notice";
  due?: string;
}

export interface ParentOnlineSession {
  id: string;
  className: string;
  date: string;
  time: string;
  subject: string;
  teacher: string;
  joinUrl: string;
  status: "Upcoming" | "Completed" | "Cancelled";
  durationMin?: number;
}

export interface ParentTestItem {
  testType?: string;
  startTime?: string;
  durationMin?: number;
  topics?: string;
  totalMarks?: number;
  id: string;
  className: string;
  date: string;
  subject: string;
  title: string;
  marks?: string;
  status: "Upcoming" | "Graded";
  /** Database mode: this family's own scores, by child id. */
  childScores?: Record<string, number>;
  /** Database mode: class average and pass rate the teacher entered for the test. */
  avgScore?: number;
  passPct?: number;
}

export interface ReportCardRow {
  subject: string;
  obtained: number;
  total: number;
  grade: string;
  remark: string;
  /** Exam term; the mock card has none and reads as "First Term". */
  term?: string;
}

export interface ParentMessage {
  id: string;
  date: string;
  type: "Feedback" | "Suggestion" | "Complaint";
  subject: string;
  message: string;
  status: "Open" | "In Review" | "Resolved";
  reply?: string;
  replyBy?: string;
  replyRole?: string;
  replyAt?: string;
  /** Parent-portal design fields (session-only additions; the seed message carries none). */
  category?: string;
  childId?: string;
}

export const PARENT_CHILDREN: Student[] = MOCK_STUDENTS.filter(
  (s) => s.familyId === "FAM-101"
);

export const CHILD_ATTENDANCE: Record<string, ParentAttendanceDay[]> = {
  "ST-2601": [
    { date: "2026-12-08", status: "Present" },
    { date: "2026-12-07", status: "Present" },
    { date: "2026-12-04", status: "Late", note: "Arrived 10 mins after assembly" },
    { date: "2026-12-03", status: "Present" },
    { date: "2026-12-02", status: "Present" },
  ],
  "ST-2604": [
    { date: "2026-12-08", status: "Present" },
    { date: "2026-12-07", status: "Present" },
    { date: "2026-12-04", status: "Present" },
    { date: "2026-12-03", status: "Present" },
  ],
};

export const CHILD_DIARY: ParentDiaryCard[] = [
  {
    id: "pd-1",
    className: "Class One-A",
    date: "2026-12-08",
    subject: "English",
    title: "Workbook Page 42 — Nouns & Verbs",
    details: "Complete Exercises A & B neatly and read the short passage aloud.",
  },
  {
    id: "pd-2",
    className: "Class One-A",
    date: "2026-12-08",
    subject: "Mathematics",
    title: "2-Digit Addition Practice",
    details: "Solve questions 1 to 10 on page 58.",
  },
  {
    id: "pd-3",
    className: "Nursery-A",
    date: "2026-12-08",
    subject: "Phonics",
    title: "Letter Sounds M, N, O",
    details: "Trace the letters and color the matching pictures.",
  },
];

export const CHILD_ONLINE: ParentOnlineSession[] = [
  {
    id: "po-1",
    className: "Class One-A",
    date: "2026-12-09",
    time: "10:00 AM",
    subject: "English Grammar",
    teacher: "Ms. Sarah Ahmed",
    joinUrl: "https://zoom.us/j/8849201122",
    status: "Upcoming",
  },
  {
    id: "po-2",
    className: "Nursery-A",
    date: "2026-12-09",
    time: "09:30 AM",
    subject: "Phonics Circle",
    teacher: "Ms. Sana Tariq",
    joinUrl: "https://zoom.us/j/7744112233",
    status: "Upcoming",
  },
];

export const CHILD_TESTS: ParentTestItem[] = [
  {
    id: "pt-1",
    className: "Class One-A",
    date: "2026-12-12",
    subject: "English",
    title: "Reading Comprehension Quiz",
    status: "Upcoming",
  },
  {
    id: "pt-2",
    className: "Class One-A",
    date: "2026-12-04",
    subject: "Mathematics",
    title: "Chapter 5 Addition Quiz",
    marks: "23 / 25",
    status: "Graded",
  },
  {
    id: "pt-3",
    className: "Nursery-A",
    date: "2026-12-11",
    subject: "Phonics",
    title: "Oral Letter Recognition",
    status: "Upcoming",
  },
];

export const CHILD_REPORT_CARDS: Record<string, ReportCardRow[]> = {
  "ST-2601": [
    { subject: "English", obtained: 88, total: 100, grade: "A", remark: "Very good reading fluency" },
    { subject: "Mathematics", obtained: 92, total: 100, grade: "A+", remark: "Strong mental arithmetic" },
    { subject: "General Science", obtained: 85, total: 100, grade: "A", remark: "Curious and participates well" },
    { subject: "Urdu", obtained: 84, total: 100, grade: "A", remark: "Neat handwriting" },
  ],
  "ST-2604": [
    { subject: "Phonics & Reading", obtained: 94, total: 100, grade: "A+", remark: "Bright and cheerful learner" },
    { subject: "Early Numbers", obtained: 90, total: 100, grade: "A+", remark: "Counts confidently" },
    { subject: "Art & Craft", obtained: 96, total: 100, grade: "A+", remark: "Very creative" },
  ],
};

export const CHILD_CHALLANS: FeeChallan[] = [
  {
    ...MOCK_CHALLANS[0],
    discountType: "Sibling",
    discountReason: "Sibling 10% Concession",
    extraCharges: [{ id: "ext-sw", label: "Sports Week", amount: 200 }],
  },
  {
    ...MOCK_CHALLANS[1],
    discountType: "Sibling",
    discountReason: "Sibling 10% Concession",
    extraCharges: [],
  },
  {
    id: "CH-2612-04",
    school_id: "sch-1",
    campus_id: "cmp-1",
    session_id: "ses-2026-27",
    student_id: "ST-2604",
    month: "2026-12",
    dueDate: "2026-12-10",
    tuition: 1500,
    activity: 0,
    computer: 0,
    extraCharges: [{ id: "ext-sw-2", label: "Sports Week", amount: 200 }],
    discountType: "Sibling",
    discountReason: "Sibling 10% Concession",
    discountAmount: 150,
    fine: 0,
    paid: 0,
    status: "Unpaid",
  },
];

export const INITIAL_MESSAGES: ParentMessage[] = [
  {
    id: "pm-1",
    date: "2026-12-06",
    type: "Complaint",
    subject: "School Gate Dismissal Traffic",
    message:
      "Pickup around 01:40 PM at Gate 2 gets crowded. Staggering Nursery and Class One dismissal by 10 minutes would help.",
    status: "In Review",
    reply: "Thank you — Campus Admin is scheduling staggered dismissal from Monday.",
  },
];

/** Everything the parent portal reads, for ALL linked children (the view model slices per child). */
export interface ParentData {
  children: Student[];
  attendance: Record<string, ParentAttendanceDay[]>;
  diary: ParentDiaryCard[];
  online: ParentOnlineSession[];
  tests: ParentTestItem[];
  reportCards: Record<string, ReportCardRow[]>;
  challans: FeeChallan[];
  payments: FeePayment[];
  messages: ParentMessage[];
  /** Database mode: what each campus prints on its vouchers. */
  /** Database mode: class teacher name and the child\u2019s class rank per term, by child id. */
  classTeacher?: Record<string, string | null>;
  /** Subjects of the child\u2019s class: a term missing one of them is Incomplete. */
  classSubjects?: Record<string, string[]>;
  /** Campus calendar by child id (database mode). */
  events?: Record<string, import("@/lib/supabase/calendarEvents").CalendarEvent[]>;
  /** Teachers' notes about the children; `studentId` is the admission number. */
  feedback?: import("@/lib/config/studentFeedback").StudentFeedback[];
  classRanks?: Record<string, Record<string, { pos: number; of: number }>>;
  campusFees?: Record<string, { bank: import("@/lib/types/domain").CampusBank | null; lateFine: number }>;
}

const MOCK_DATA: ParentData = {
  children: PARENT_CHILDREN,
  attendance: CHILD_ATTENDANCE,
  diary: CHILD_DIARY,
  online: CHILD_ONLINE,
  tests: CHILD_TESTS,
  reportCards: CHILD_REPORT_CARDS,
  challans: CHILD_CHALLANS,
  payments: INITIAL_PAYMENTS,
  messages: INITIAL_MESSAGES,
};

/** Stands in while the DB loads or when no child is linked, so demo families never show to a real parent. */
const NO_CHILD: Student = { ...MOCK_STUDENTS[0]!, id: "", name: "—", className: "—", familyId: undefined };
const EMPTY_DATA: ParentData = { children: [], attendance: {}, diary: [], online: [], tests: [], reportCards: {}, challans: [], payments: [], messages: [] };

interface ParentContextValue {
  data: ParentData;
  /** Database mode: true until the first load from the server finished (success or failure). */
  loading: boolean;
  /** Database mode: the first load failed, so there is nothing truthful to show. */
  loadFailed: boolean;
  childrenList: Student[];
  activeChild: Student;
  setActiveChildId: (id: string) => void;
  attendanceLog: ParentAttendanceDay[];
  diaryList: ParentDiaryCard[];
  onlineList: ParentOnlineSession[];
  testsList: ParentTestItem[];
  challansList: FeeChallan[];
  reportRows: ReportCardRow[];
  messages: ParentMessage[];
  sendMessage: (
    input: Omit<ParentMessage, "id" | "date" | "status">
  ) => string;
  /** Database mode: resolves with the new id only after the server saved it; rejects with the server's message. */
  sendMessageLive: (input: Omit<ParentMessage, "id" | "date" | "status">) => Promise<string>;
}

const ParentContext = createContext<ParentContextValue | null>(null);

export function ParentProvider({ children }: { children: React.ReactNode }) {
  const backend = isSupabaseConfigured();
  const { session } = useAuth();
  const role = session?.user.role;
  const [data, setData] = useState<ParentData>(backend ? EMPTY_DATA : MOCK_DATA);
  const [loading, setLoading] = useState<boolean>(backend);
  const [loadFailed, setLoadFailed] = useState(false);
  const loadedOnce = useRef(false);
  const signedIn = Boolean(session);
  const [activeChildId, setActiveChildId] = useState<string>(
    PARENT_CHILDREN[0]?.id ?? "ST-2601"
  );
  // Design ids: CF-1006 is the latest seeded message → next is CF-1007.
  const seq = useRef(1006);

  const syncFromDb = useCallback(async () => {
    try {
      const next = await apiFetchParent();
      seq.current = 1000 + next.messages.length;
      setData(next);
      loadedOnce.current = true;
      setLoadFailed(false);
    } catch (e) {
      // A failed refresh keeps the data already on screen.
      if (!loadedOnce.current) setLoadFailed(true);
      designToast("Could not load your data", "alert", e instanceof Error ? e.message : undefined);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // The server refuses every call until a forced password change is done: do not fire them (403s) on that page.
    // Until the session is known, stay loading: ending it here showed "All fees paid" while the data was on its way.
    if (backend && !signedIn) return;
    if (backend && role === "parent" && !session?.mustChangePassword) {
      setLoading(true);
      void syncFromDb();
    } else setLoading(false);
  }, [backend, signedIn, role, session?.mustChangePassword, syncFromDb]);

  // Whatever is stuck (session or data), the placeholder gives way to "Could Not Load" with Try Again.
  useEffect(() => {
    if (!loading) return;
    const timer = setTimeout(() => {
      if (loadedOnce.current) return;
      setLoadFailed(true);
      setLoading(false);
    }, 60_000);
    return () => clearTimeout(timer);
  }, [loading]);

  const activeChild = useMemo(
    () =>
      data.children.find((c) => c.id === activeChildId) ?? data.children[0] ?? NO_CHILD,
    [data.children, activeChildId]
  );

  const sendMessage = useCallback(
    (input: Omit<ParentMessage, "id" | "date" | "status">) => {
      const id = `CF-${++seq.current}`;
      setData((prev) => ({
        ...prev,
        messages: [{ ...input, id, date: "2026-12-08", status: "Open" }, ...prev.messages],
      }));
      return id;
    },
    []
  );

  const sendMessageLive = useCallback(
    async (input: Omit<ParentMessage, "id" | "date" | "status">) => {
      await apiSendFeedback(input, input.childId);
      await syncFromDb();
      return `CF-${seq.current}`;
    },
    [syncFromDb]
  );

  const value = useMemo<ParentContextValue>(
    () => ({
      data,
      loading,
      loadFailed,
      childrenList: data.children,
      activeChild,
      setActiveChildId,
      attendanceLog: data.attendance[activeChild.id] ?? [],
      diaryList: data.diary.filter((d) => d.className === activeChild.className),
      onlineList: data.online.filter((o) => o.className === activeChild.className),
      testsList: data.tests.filter((t) => t.className === activeChild.className),
      challansList: data.challans.filter((c) => c.student_id === activeChild.id),
      reportRows: data.reportCards[activeChild.id] ?? [],
      messages: data.messages,
      sendMessage,
      sendMessageLive,
    }),
    [data, loading, loadFailed, activeChild, sendMessage, sendMessageLive]
  );

  return (
    <ParentContext.Provider value={value}>{children}</ParentContext.Provider>
  );
}

export function useParent() {
  const ctx = useContext(ParentContext);
  if (!ctx) {
    throw new Error("useParent must be used inside <ParentProvider>");
  }
  return ctx;
}
