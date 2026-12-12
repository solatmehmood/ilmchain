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
import type { Student } from "@/lib/types/domain";
import { MOCK_STUDENTS } from "@/lib/services/mockData";
import { useAuth } from "@/components/auth/AuthProvider";
import { apiAddDiary, apiAddFeedback, apiAddOnline, apiAddTest, apiFetchTeacher, apiSaveAttendance, apiSaveMarks, type MarkSheets } from "@/lib/services/teacherApi";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { designToast } from "@/lib/design/toasts";

export type AttendanceStatus = "Present" | "Late" | "Absent";

export interface DiaryEntry {
  id: string;
  school_id: string;
  campus_id: string;
  date: string;
  className: string;
  subject: string;
  title: string;
  instructions: string;
}

export interface TeacherOnlineClass {
  id: string;
  school_id: string;
  campus_id: string;
  date: string;
  time: string;
  className: string;
  subject: string;
  platform: "Zoom" | "Google Meet";
  meetingUrl: string;
  status: "Scheduled" | "Completed";
}

export interface TeacherTest {
  id: string;
  school_id: string;
  campus_id: string;
  date: string;
  className: string;
  subject: string;
  title: string;
  totalMarks: number;
  avgScore?: number;
  status: "Scheduled" | "Completed";
}

export interface TeacherFeedbackItem {
  id: string;
  school_id: string;
  campus_id: string;
  date: string;
  type: "Suggestion" | "Complaint" | "Feedback";
  subject: string;
  detail: string;
  status: "Open" | "In Review" | "Resolved";
  response?: string;
}

const TEACHER_STUDENTS: Student[] = MOCK_STUDENTS.filter(
  (s) => s.className === "Class One-A" || s.className === "Nursery-A"
);

const INITIAL_DIARY: DiaryEntry[] = [
  {
    id: "dry-1",
    school_id: "sch-1",
    campus_id: "cmp-1",
    date: "2026-12-08",
    className: "Class One-A",
    subject: "English",
    title: "Workbook Page 42 — Nouns & Verbs",
    instructions:
      "Complete Exercises A & B neatly in the English notebook and practice reading aloud.",
  },
  {
    id: "dry-2",
    school_id: "sch-1",
    campus_id: "cmp-1",
    date: "2026-12-08",
    className: "Class One-A",
    subject: "Mathematics",
    title: "2-Digit Addition Practice Sheet",
    instructions:
      "Solve questions 1–10 on page 58. Show carry-over steps clearly.",
  },
  {
    id: "dry-3",
    school_id: "sch-1",
    campus_id: "cmp-1",
    date: "2026-12-07",
    className: "Nursery-A",
    subject: "Phonics",
    title: "Letter Sounds M, N, O",
    instructions: "Trace the letters and color the matching pictures.",
  },
];

const INITIAL_ONLINE: TeacherOnlineClass[] = [
  {
    id: "ton-1",
    school_id: "sch-1",
    campus_id: "cmp-1",
    date: "2026-12-09",
    time: "10:00 AM",
    className: "Class One-A",
    subject: "English Grammar",
    platform: "Zoom",
    meetingUrl: "https://zoom.us/j/8849201122",
    status: "Scheduled",
  },
  {
    id: "ton-2",
    school_id: "sch-1",
    campus_id: "cmp-1",
    date: "2026-12-08",
    time: "10:00 AM",
    className: "Class One-A",
    subject: "Reading Circle",
    platform: "Google Meet",
    meetingUrl: "https://meet.google.com/abc-defg-hij",
    status: "Completed",
  },
];

const INITIAL_TESTS: TeacherTest[] = [
  {
    id: "tt-1",
    school_id: "sch-1",
    campus_id: "cmp-1",
    date: "2026-12-12",
    className: "Class One-A",
    subject: "English",
    title: "Reading Comprehension Quiz",
    totalMarks: 25,
    status: "Scheduled",
  },
  {
    id: "tt-2",
    school_id: "sch-1",
    campus_id: "cmp-1",
    date: "2026-12-04",
    className: "Class One-A",
    subject: "Mathematics",
    title: "Chapter 5 Addition Quiz",
    totalMarks: 25,
    avgScore: 21.4,
    status: "Completed",
  },
];

const INITIAL_FEEDBACK: TeacherFeedbackItem[] = [
  {
    id: "tf-1",
    school_id: "sch-1",
    campus_id: "cmp-1",
    date: "2026-12-05",
    type: "Suggestion",
    subject: "Add Extra Reading Corner Books",
    detail:
      "Class One-A students finish weekly storybooks quickly and would love a refreshed Urdu & English shelf.",
    status: "In Review",
    response: "Order sent to library vendor by School Admin.",
  },
];

interface TeacherContextValue {
  students: Student[];
  attendance: Record<string, AttendanceStatus>;
  diary: DiaryEntry[];
  onlineClasses: TeacherOnlineClass[];
  tests: TeacherTest[];
  examMarks: Record<string, number>;
  feedback: TeacherFeedbackItem[];
  setStudentAttendance: (studentId: string, status: AttendanceStatus) => void;
  markAllPresent: (studentIds: string[]) => void;
  addDiaryEntry: (entry: Omit<DiaryEntry, "id" | "school_id" | "campus_id">) => void;
  addOnlineClass: (
    item: Omit<TeacherOnlineClass, "id" | "school_id" | "campus_id" | "status">
  ) => void;
  addTest: (
    test: Omit<TeacherTest, "id" | "school_id" | "campus_id" | "status">
  ) => void;
  setExamMark: (studentId: string, score: number) => void;
  /** Returns the new row id (design toast "<id> submitted. Status: Open."). */
  addFeedback: (
    item: Omit<TeacherFeedbackItem, "id" | "school_id" | "campus_id" | "status">
  ) => string;
  /** Saved exam sheets from the DB; null in mock mode. */
  markSheets: MarkSheets | null;
  /** Persists a saved sheet (no-op in mock mode, where the view keeps it for the session). */
  saveMarks: (term: string, cls: string, subject: string, totals: Record<string, number>) => void;
}

const TeacherContext = createContext<TeacherContextValue | null>(null);

export function TeacherProvider({ children }: { children: React.ReactNode }) {
  const backend = isSupabaseConfigured();
  const { session } = useAuth();
  const userId = session?.user.id;
  const role = session?.user.role;
  // In Supabase mode start empty so demo rows never show as this teacher's data.
  const seed = <T,>(mock: T, empty: T) => (backend ? empty : mock);
  const [students, setStudents] = useState<Student[]>(seed(TEACHER_STUDENTS, []));
  const [markSheets, setMarkSheets] = useState<MarkSheets | null>(seed(null, {}));
  const dbIds = useRef<Record<string, string>>({});
  const attQueue = useRef<Record<string, AttendanceStatus>>({});
  const fbCount = useRef(0);
  const [attendance, setAttendance] = useState<Record<string, AttendanceStatus>>(
    seed<Record<string, AttendanceStatus>>({ "ST-2601": "Present", "ST-2602": "Present", "ST-2603": "Late", "ST-2604": "Present" }, {})
  );
  const [diary, setDiary] = useState<DiaryEntry[]>(seed(INITIAL_DIARY, []));
  const [onlineClasses, setOnlineClasses] =
    useState<TeacherOnlineClass[]>(seed(INITIAL_ONLINE, []));
  const [tests, setTests] = useState<TeacherTest[]>(seed(INITIAL_TESTS, []));
  const [examMarks, setExamMarks] = useState<Record<string, number>>(
    seed<Record<string, number>>({ "ST-2601": 88, "ST-2602": 79, "ST-2603": 92, "ST-2604": 85 }, {})
  );
  const [feedback, setFeedback] =
    useState<TeacherFeedbackItem[]>(seed(INITIAL_FEEDBACK, []));

  const syncFromDb = useCallback(async () => {
    if (!userId) return;
    try {
      const next = await apiFetchTeacher(userId);
      dbIds.current = next.dbIds;
      fbCount.current = next.feedback.length;
      setStudents(next.students);
      setAttendance(next.attendance);
      setDiary(next.diary);
      setOnlineClasses(next.onlineClasses);
      setTests(next.tests);
      setMarkSheets(next.markSheets);
      setExamMarks(next.examMarks);
      setFeedback(next.feedback);
    } catch (e) {
      designToast("Could not load your data", "alert", e instanceof Error ? e.message : undefined);
    }
  }, [userId]);

  useEffect(() => {
    if (backend && role === "teacher") void syncFromDb();
  }, [backend, role, syncFromDb]);

  /** Optimistic write: re-sync on success (swaps temp ids for DB ids) and on failure (rolls back). */
  const writeThrough = useCallback(
    (task: () => Promise<void>) => {
      if (!backend) return;
      task()
        .catch((e) => designToast("Not saved", "alert", e instanceof Error ? e.message : undefined))
        .then(syncFromDb);
    },
    [backend, syncFromDb]
  );

  /** The register saves one student at a time: collect them and send a single request. */
  const queueAttendance = useCallback(
    (studentId: string, status: AttendanceStatus) => {
      if (!backend) return;
      const first = !Object.keys(attQueue.current).length;
      attQueue.current[studentId] = status;
      if (!first) return;
      queueMicrotask(() => {
        const entries = Object.entries(attQueue.current).map(([id, s]) => ({ student_id: dbIds.current[id]!, status: s }));
        attQueue.current = {};
        writeThrough(() => apiSaveAttendance(entries));
      });
    },
    [backend, writeThrough]
  );

  const saveMarks = useCallback(
    (term: string, cls: string, subject: string, totals: Record<string, number>) => {
      if (!backend) return;
      setMarkSheets((prev) => ({ ...prev, [`${term}|${cls}|${subject}`]: totals }));
      writeThrough(() => apiSaveMarks(term, subject, Object.entries(totals).map(([id, t]) => ({ student_id: dbIds.current[id]!, obtained_marks: t }))));
    },
    [backend, writeThrough]
  );

  const setStudentAttendance = useCallback(
    (studentId: string, status: AttendanceStatus) => {
      setAttendance((prev) => ({ ...prev, [studentId]: status }));
      queueAttendance(studentId, status);
    },
    [queueAttendance]
  );

  const markAllPresent = useCallback((studentIds: string[]) => {
    setAttendance((prev) => {
      const next = { ...prev };
      studentIds.forEach((id) => {
        next[id] = "Present";
      });
      return next;
    });
  }, []);

  const addDiaryEntry = useCallback(
    (entry: Omit<DiaryEntry, "id" | "school_id" | "campus_id">) => {
      setDiary((prev) => [
        { ...entry, id: `dry-${Date.now()}`, school_id: "sch-1", campus_id: "cmp-1" },
        ...prev,
      ]);
      writeThrough(() => apiAddDiary(entry));
    },
    [writeThrough]
  );

  const addOnlineClass = useCallback(
    (
      item: Omit<TeacherOnlineClass, "id" | "school_id" | "campus_id" | "status">
    ) => {
      setOnlineClasses((prev) => [
        {
          ...item,
          id: `ton-${Date.now()}`,
          school_id: "sch-1",
          campus_id: "cmp-1",
          status: "Scheduled",
        },
        ...prev,
      ]);
      writeThrough(() => apiAddOnline(item));
    },
    [writeThrough]
  );

  const addTest = useCallback(
    (test: Omit<TeacherTest, "id" | "school_id" | "campus_id" | "status">) => {
      setTests((prev) => [
        {
          ...test,
          id: `tt-${Date.now()}`,
          school_id: "sch-1",
          campus_id: "cmp-1",
          status: "Scheduled",
        },
        ...prev,
      ]);
      writeThrough(() => apiAddTest(test));
    },
    [writeThrough]
  );

  const setExamMark = useCallback((studentId: string, score: number) => {
    setExamMarks((prev) => ({
      ...prev,
      [studentId]: Math.max(0, Math.min(100, score)),
    }));
  }, []);

  const addFeedback = useCallback(
    (
      item: Omit<TeacherFeedbackItem, "id" | "school_id" | "campus_id" | "status">
    ) => {
      const id = backend ? `CF-${1000 + ++fbCount.current}` : `tf-${Date.now()}`;
      setFeedback((prev) => [
        {
          ...item,
          id,
          school_id: "sch-1",
          campus_id: "cmp-1",
          status: "Open",
        },
        ...prev,
      ]);
      writeThrough(() => apiAddFeedback(item));
      return id;
    },
    [backend, writeThrough]
  );

  const value = useMemo<TeacherContextValue>(
    () => ({
      students,
      markSheets,
      saveMarks,
      attendance,
      diary,
      onlineClasses,
      tests,
      examMarks,
      feedback,
      setStudentAttendance,
      markAllPresent,
      addDiaryEntry,
      addOnlineClass,
      addTest,
      setExamMark,
      addFeedback,
    }),
    [
      addDiaryEntry,
      addFeedback,
      addOnlineClass,
      addTest,
      attendance,
      diary,
      examMarks,
      feedback,
      markAllPresent,
      markSheets,
      saveMarks,
      students,
      onlineClasses,
      setExamMark,
      setStudentAttendance,
      tests,
    ]
  );

  return (
    <TeacherContext.Provider value={value}>{children}</TeacherContext.Provider>
  );
}

export function useTeacher() {
  const ctx = useContext(TeacherContext);
  if (!ctx) {
    throw new Error("useTeacher must be used inside <TeacherProvider>");
  }
  return ctx;
}
