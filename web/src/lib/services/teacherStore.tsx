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
import { DEMO_STUDENTS } from "@/lib/services/demoRoster";
import { useAuth } from "@/components/auth/AuthProvider";
import { apiAddDiary, apiAddFeedback, apiAddOnline, apiAddTest, apiFetchTeacher, apiRemoveDiary, apiRemoveOnline, apiRemoveTest, apiSaveAttendance, apiSaveMarks, apiSetOnlineStatus, apiUpdateTest, type MarkSheets } from "@/lib/services/teacherApi";
import { getAppToday } from "@/lib/config/demoDate";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { designToast } from "@/lib/design/toasts";

export type AttendanceStatus = "Present" | "Late" | "Absent" | "Leave";

export interface DiaryEntry {
  id: string;
  school_id: string;
  campus_id: string;
  date: string;
  className: string;
  subject: string;
  title: string;
  instructions: string;
  type?: "Homework" | "Diary" | "Notice";
  due?: string;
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
  status: "Scheduled" | "Completed" | "Cancelled";
  durationMin?: number;
}

export interface TeacherTest {
  /** Supabase mode: false for a colleague's or the office's test (read-only). */
  mine?: boolean;
  hasMarks?: boolean;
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
  testType?: string;
  startTime?: string;
  durationMin?: number;
  topics?: string;
}

export interface TeacherFeedbackItem {
  id: string;
  school_id: string;
  campus_id: string;
  date: string;
  type: "Suggestion" | "Complaint" | "Feedback";
  subject: string;
  detail: string;
  category?: string;
  status: "Open" | "In Review" | "Resolved";
  response?: string;
  replyBy?: string;
  replyRole?: string;
  replyAt?: string;
}

const TEACHER_STUDENTS: Student[] = DEMO_STUDENTS.filter(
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
  loading: boolean;
  /** Database mode: the first load failed, so there is nothing truthful to show. */
  loadFailed: boolean;
  classTeacherOf: string[];
  /** Database mode: fetch again after a write made outside this store. */
  reload: () => Promise<void>;
  students: Student[];
  attendance: Record<string, AttendanceStatus>;
  attendanceByDate: Record<string, Record<string, AttendanceStatus>>;
  diary: DiaryEntry[];
  onlineClasses: TeacherOnlineClass[];
  tests: TeacherTest[];
  examMarks: Record<string, number>;
  feedback: TeacherFeedbackItem[];
  setStudentAttendance: (studentId: string, status: AttendanceStatus, date?: string) => void;
  markAllPresent: (studentIds: string[], date?: string) => void;
  addDiaryEntry: (entry: Omit<DiaryEntry, "id" | "school_id" | "campus_id">) => void;
  addOnlineClass: (
    item: Omit<TeacherOnlineClass, "id" | "school_id" | "campus_id" | "status">
  ) => void;
  addTest: (
    test: Omit<TeacherTest, "id" | "school_id" | "campus_id" | "status">
  ) => void;
  updateTest: (
    id: string,
    patch: Partial<Pick<TeacherTest, "className" | "subject" | "date" | "title" | "totalMarks" | "status" | "testType" | "startTime" | "durationMin" | "topics">>
  ) => void;
  setExamMark: (studentId: string, score: number) => void;
  /** Supabase mode only. */
  setOnlineStatus: (id: string, status: TeacherOnlineClass["status"]) => void;
  removeOnline: (id: string) => void;
  removeDiary: (id: string) => void;
  /** Supabase mode only. */
  removeTest: (id: string) => void;
  /** Returns the new row id (design toast "<id> submitted. Status: Open."). */
  addFeedback: (
    item: Omit<TeacherFeedbackItem, "id" | "school_id" | "campus_id" | "status">
  ) => string;
  /** Saved exam sheets from the DB; null in mock mode. */
  markSheets: MarkSheets | null;
  /** Persists a saved sheet (no-op in mock mode, where the view keeps it for the session). */
  saveMarks: (term: string, cls: string, subject: string, sheet: Record<string, { w: number; p: number }>, clear?: string[]) => void;
}

const TeacherContext = createContext<TeacherContextValue | null>(null);

export function TeacherProvider({ children }: { children: React.ReactNode }) {
  const backend = isSupabaseConfigured();
  const { session } = useAuth();
  // Data routes refuse a temporary password: do not ask them until it has been changed.
  const userId = session?.mustChangePassword ? undefined : session?.user.id;
  const role = session?.user.role;
  const schoolId = session?.user.school_id ?? "sch-1";
  const campusId = session?.user.campus_id ?? "cmp-1";
  // In Supabase mode start empty so demo rows never show as this teacher's data.
  const seed = <T,>(mock: T, empty: T) => (backend ? empty : mock);
  const [loading, setLoading] = useState<boolean>(backend);
  const [loadFailed, setLoadFailed] = useState(false);
  const loadedOnce = useRef(false);
  const [students, setStudents] = useState<Student[]>(seed(TEACHER_STUDENTS, []));
  const [classTeacherOf, setClassTeacherOf] = useState<string[]>([]);
  const [markSheets, setMarkSheets] = useState<MarkSheets | null>(seed(null, {}));
  const dbIds = useRef<Record<string, string>>({});
  const attQueue = useRef<Record<string, Record<string, AttendanceStatus>>>({});
  /** Register saves run one after the other, so two quick saves of the same students cannot land out of order. */
  const attChain = useRef<Promise<void>>(Promise.resolve());
  const pendingWrites = useRef(0);
  const fbCount = useRef(0);
  const initialMockAttendance = useMemo<Record<string, AttendanceStatus>>(
    () => ({
      ...Object.fromEntries(
        TEACHER_STUDENTS.map((s, i) => [
          s.id,
          (i % 19 === 11 ? "Absent" : i % 23 === 7 ? "Leave" : "Present") as AttendanceStatus,
        ])
      ),
      "ST-2601": "Present",
      "ST-2602": "Present",
      "ST-2603": "Late",
      "ST-2604": "Present",
    }),
    []
  );
  const [attendance, setAttendance] = useState<Record<string, AttendanceStatus>>(
    seed<Record<string, AttendanceStatus>>(initialMockAttendance, {})
  );
  const [attendanceByDate, setAttendanceByDate] = useState<Record<string, Record<string, AttendanceStatus>>>(
    seed<Record<string, Record<string, AttendanceStatus>>>({ [getAppToday()]: initialMockAttendance }, {})
  );
  const [diary, setDiary] = useState<DiaryEntry[]>(seed(INITIAL_DIARY, []));
  const [onlineClasses, setOnlineClasses] =
    useState<TeacherOnlineClass[]>(seed(INITIAL_ONLINE, []));
  const [tests, setTests] = useState<TeacherTest[]>(seed(INITIAL_TESTS, []));
  const [examMarks, setExamMarks] = useState<Record<string, number>>(
    seed<Record<string, number>>({ ...Object.fromEntries(TEACHER_STUDENTS.map((s, i) => [s.id, 58 + ((i * 17) % 40)])), "ST-2601": 88, "ST-2602": 79, "ST-2603": 92, "ST-2604": 85 }, {})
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
      setClassTeacherOf(next.classTeacherOf);
      setAttendance(next.attendance);
      setAttendanceByDate(next.attendanceByDate);
      setDiary(next.diary);
      setOnlineClasses(next.onlineClasses);
      setTests(next.tests);
      setMarkSheets(next.markSheets);
      setExamMarks(next.examMarks);
      setFeedback(next.feedback);
      loadedOnce.current = true;
      setLoadFailed(false);
    } catch (e) {
      // A failed refresh keeps the data already on screen.
      if (!loadedOnce.current) setLoadFailed(true);
      designToast("Could not load your data", "alert", e instanceof Error ? e.message : undefined);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    if (backend && role === "teacher") void syncFromDb();
  }, [backend, role, syncFromDb]);

  /** Optimistic write: re-sync once all in-flight writes settle (or on error to roll back). */
  const writeThrough = useCallback(
    (task: () => Promise<void>) => {
      if (!backend) return;
      pendingWrites.current += 1;
      let failed = false;
      task()
        .catch((e) => {
          failed = true;
          designToast("Not saved", "alert", e instanceof Error ? e.message : undefined);
        })
        .finally(() => {
          pendingWrites.current = Math.max(0, pendingWrites.current - 1);
          if (pendingWrites.current === 0 || failed) {
            void syncFromDb();
          }
        });
    },
    [backend, syncFromDb]
  );

  /** The register saves one student at a time: collect them per date and send one request per date. */
  const queueAttendance = useCallback(
    (studentId: string, status: AttendanceStatus, date: string = getAppToday()) => {
      if (!backend) return;
      const first = Object.keys(attQueue.current).length === 0;
      (attQueue.current[date] ||= {})[studentId] = status;
      if (!first) return;
      queueMicrotask(() => {
        const snapshot = attQueue.current;
        attQueue.current = {};
        Object.entries(snapshot).forEach(([attDate, byStudent]) => {
          const entries = Object.entries(byStudent)
            .map(([id, s]) => ({ student_id: dbIds.current[id], status: s }))
            .filter((e): e is { student_id: string; status: AttendanceStatus } => Boolean(e.student_id));
          if (entries.length > 0) {
            writeThrough(() => {
              const run = attChain.current.then(() => apiSaveAttendance(entries, attDate));
              attChain.current = run.catch(() => undefined);
              return run;
            });
          }
        });
      });
    },
    [backend, writeThrough]
  );

  const saveMarks = useCallback(
    (term: string, cls: string, subject: string, sheet: Record<string, { w: number; p: number }>, clear: string[] = []) => {
      if (!backend) return;
      const key = `${term}|${cls}|${subject}`;
      setMarkSheets((prev) => {
        const next = { ...prev, [key]: Object.fromEntries(Object.entries({ ...prev?.[key], ...sheet }).filter(([id]) => !clear.includes(id))) };
        if (!Object.keys(next[key]!).length) delete next[key];
        return next;
      });
      const entries = Object.entries(sheet)
        .map(([id, m]) => ({ student_id: dbIds.current[id]!, obtained_marks: m.w + m.p, written_marks: m.w, practical_marks: m.p }))
        .filter((e) => Boolean(e.student_id));
      const gone = clear.map((id) => dbIds.current[id]!).filter(Boolean);
      if (entries.length > 0 || gone.length > 0) {
        writeThrough(() => apiSaveMarks(term, subject, entries, gone));
      }
    },
    [backend, writeThrough]
  );

  const setStudentAttendance = useCallback(
    (studentId: string, status: AttendanceStatus, date: string = getAppToday()) => {
      if (date === getAppToday()) {
        setAttendance((prev) => ({ ...prev, [studentId]: status }));
      }
      setAttendanceByDate((prev) => ({
        ...prev,
        [date]: { ...(prev[date] ?? {}), [studentId]: status },
      }));
      queueAttendance(studentId, status, date);
    },
    [queueAttendance]
  );

  const markAllPresent = useCallback(
    (studentIds: string[], date: string = getAppToday()) => {
      if (date === getAppToday()) {
        setAttendance((prev) => {
          const next = { ...prev };
          studentIds.forEach((id) => {
            next[id] = "Present";
          });
          return next;
        });
      }
      setAttendanceByDate((prev) => {
        const nextDate = { ...(prev[date] ?? {}) };
        studentIds.forEach((id) => {
          nextDate[id] = "Present";
        });
        return { ...prev, [date]: nextDate };
      });
      studentIds.forEach((id) => queueAttendance(id, "Present", date));
    },
    [queueAttendance]
  );

  const addDiaryEntry = useCallback(
    (entry: Omit<DiaryEntry, "id" | "school_id" | "campus_id">) => {
      setDiary((prev) => [
        { ...entry, id: `dry-${Date.now()}`, school_id: schoolId, campus_id: campusId },
        ...prev,
      ]);
      writeThrough(() => apiAddDiary(entry));
    },
    [campusId, schoolId, writeThrough]
  );

  const addOnlineClass = useCallback(
    (
      item: Omit<TeacherOnlineClass, "id" | "school_id" | "campus_id" | "status">
    ) => {
      setOnlineClasses((prev) => [
        {
          ...item,
          id: `ton-${Date.now()}`,
          school_id: schoolId,
          campus_id: campusId,
          status: "Scheduled",
        },
        ...prev,
      ]);
      writeThrough(() => apiAddOnline(item));
    },
    [campusId, schoolId, writeThrough]
  );

  const addTest = useCallback(
    (test: Omit<TeacherTest, "id" | "school_id" | "campus_id" | "status">) => {
      setTests((prev) => [
        {
          ...test,
          id: `tt-${Date.now()}`,
          mine: true,
          school_id: schoolId,
          campus_id: campusId,
          status: "Scheduled",
        },
        ...prev,
      ]);
      writeThrough(() => apiAddTest(test));
    },
    [campusId, schoolId, writeThrough]
  );

  const updateTest = useCallback(
    (
      id: string,
      patch: Partial<Pick<TeacherTest, "className" | "subject" | "date" | "title" | "totalMarks" | "status" | "testType" | "startTime" | "durationMin" | "topics">>
    ) => {
      setTests((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
      writeThrough(() => apiUpdateTest(id, patch));
    },
    [writeThrough]
  );

  const setOnlineStatus = useCallback(
    (id: string, status: TeacherOnlineClass["status"]) => {
      setOnlineClasses((prev) => prev.map((o) => (o.id === id ? { ...o, status } : o)));
      writeThrough(() => apiSetOnlineStatus(id, status));
    },
    [writeThrough]
  );

  const removeDiary = useCallback(
    (id: string) => {
      setDiary((prev) => prev.filter((e) => e.id !== id));
      writeThrough(() => apiRemoveDiary(id));
    },
    [writeThrough]
  );

  const removeOnline = useCallback(
    (id: string) => {
      setOnlineClasses((prev) => prev.filter((o) => o.id !== id));
      writeThrough(() => apiRemoveOnline(id));
    },
    [writeThrough]
  );

  const removeTest = useCallback(
    (id: string) => {
      setTests((prev) => prev.filter((t) => t.id !== id));
      writeThrough(() => apiRemoveTest(id));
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
          school_id: schoolId,
          campus_id: campusId,
          status: "Open",
        },
        ...prev,
      ]);
      writeThrough(() => apiAddFeedback(item));
      return id;
    },
    [backend, campusId, schoolId, writeThrough]
  );

  const value = useMemo<TeacherContextValue>(
    () => ({
      loading,
      loadFailed,
      classTeacherOf,
      reload: syncFromDb,
      students,
      markSheets,
      saveMarks,
      attendance,
      attendanceByDate,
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
      updateTest,
      setExamMark,
      setOnlineStatus,
      removeOnline,
      removeDiary,
      removeTest,
      addFeedback,
    }),
    [
      addDiaryEntry,
      addFeedback,
      addOnlineClass,
      addTest,
      attendance,
      attendanceByDate,
      diary,
      examMarks,
      feedback,
      loading,
      loadFailed,
      classTeacherOf,
      syncFromDb,
      markAllPresent,
      markSheets,
      saveMarks,
      students,
      onlineClasses,
      setExamMark,
      setOnlineStatus,
      removeOnline,
      removeDiary,
      removeTest,
      setStudentAttendance,
      tests,
      updateTest,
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
