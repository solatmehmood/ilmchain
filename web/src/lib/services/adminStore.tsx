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
import type {
  DiscountRuleConfig,
  FeeDiscountType,
  Student,
} from "@/lib/types/domain";
import { MOCK_STUDENTS } from "@/lib/services/mockData";
import { useAuth } from "@/components/auth/AuthProvider";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { designToast } from "@/lib/design/toasts";
import {
  apiAddAsset,
  apiAddExpense,
  apiAdmitStudent,
  apiFetchAdmin,
  apiSaveClassFee,
  apiSaveRules,
  apiUpdateIssue,
  type FeeParts,
} from "@/lib/services/adminApi";

export interface CampusClassSection {
  id: string;
  school_id: string;
  campus_id: string;
  grade: string;
  section: string;
  teacher: string;
  room: string;
  capacity: number;
  monthlyFeePKR: number;
}

export interface CampusStaffMember {
  id: string;
  school_id: string;
  campus_id: string;
  name: string;
  email: string;
  phone: string;
  role: "School Admin" | "Accountant" | "Teacher";
  assignment: string;
  status: "Active" | "Inactive";
}

export interface OnlineClassLog {
  id: string;
  school_id: string;
  campus_id: string;
  date: string;
  time: string;
  className: string;
  subject: string;
  teacher: string;
  platform: "Zoom" | "Google Meet";
  attendees: number;
  status: "Completed" | "Scheduled";
}

export interface CampusTest {
  id: string;
  school_id: string;
  campus_id: string;
  date: string;
  className: string;
  subject: string;
  title: string;
  totalMarks: number;
  avgScore?: number;
  passPct?: number;
  status: "Scheduled" | "Completed";
}

export interface CampusExpense {
  id: string;
  school_id: string;
  campus_id: string;
  month: string; // "2026-12"
  date: string;
  category: "Utilities" | "Maintenance" | "Supplies" | "Events" | "Salaries";
  title: string;
  amountPKR: number;
  status: "Paid" | "Pending";
}

export interface CampusAsset {
  id: string;
  school_id: string;
  campus_id: string;
  name: string;
  category: "IT & Labs" | "Furniture" | "Sports" | "Facility";
  qty: number;
  valuePKR: number;
  condition: "Good" | "Needs Repair";
}

export interface CampusIssue {
  id: string;
  school_id: string;
  campus_id: string;
  type: "Complaint" | "Suggestion" | "Feedback";
  subject: string;
  detail: string;
  reporterName: string;
  reporterRole: "Parent" | "Teacher";
  date: string;
  status: "Open" | "In Review" | "Resolved";
  response: string;
}

const INITIAL_DISCOUNT_RULES: DiscountRuleConfig = {
  school_id: "sch-1",
  campus_id: "cmp-1",
  siblingSecondChildPct: 10,
  siblingThirdPlusPct: 15,
  teacherChildPct: 50,
  meritDefaultPct: 15,
  referenceDefaultPct: 10,
  referenceMaxPct: 25,
  customMaxPct: 30,
  requireReasonForCustomAndRef: true,
};

const INITIAL_CLASSES: CampusClassSection[] = [
  { id: "cls-1", school_id: "sch-1", campus_id: "cmp-1", grade: "Nursery", section: "A", teacher: "Ms. Sana Tariq", room: "Room 101", capacity: 25, monthlyFeePKR: 12500 },
  { id: "cls-2", school_id: "sch-1", campus_id: "cmp-1", grade: "Prep", section: "A", teacher: "Ms. Sarah Ahmed", room: "Room 102", capacity: 28, monthlyFeePKR: 13500 },
  { id: "cls-3", school_id: "sch-1", campus_id: "cmp-1", grade: "Class One", section: "A", teacher: "Ms. Sarah Ahmed", room: "Room 104", capacity: 30, monthlyFeePKR: 16500 },
  { id: "cls-4", school_id: "sch-1", campus_id: "cmp-1", grade: "Class Two", section: "A", teacher: "Mr. Kamran Ali", room: "Room 201", capacity: 30, monthlyFeePKR: 17000 },
];

const INITIAL_STAFF: CampusStaffMember[] = [
  { id: "st-1", school_id: "sch-1", campus_id: "cmp-1", name: "Dr. Nadia Karim", email: "admin.c1@beacons.edu", phone: "+92 300 331 5566", role: "School Admin", assignment: "Campus Head · DHA", status: "Active" },
  { id: "st-2", school_id: "sch-1", campus_id: "cmp-1", name: "Bilal Ahmed", email: "accounts.c1@beacons.edu", phone: "+92 300 441 6677", role: "Accountant", assignment: "Fees & Challans Desk", status: "Active" },
  { id: "st-3", school_id: "sch-1", campus_id: "cmp-1", name: "Ms. Sarah Ahmed", email: "sarah.ahmed@beacons.edu", phone: "+92 300 551 7788", role: "Teacher", assignment: "Class One-A · Prep-A", status: "Active" },
  { id: "st-4", school_id: "sch-1", campus_id: "cmp-1", name: "Ms. Sana Tariq", email: "sana.tariq@beacons.edu", phone: "+92 321 442 1190", role: "Teacher", assignment: "Nursery-A", status: "Active" },
  { id: "st-5", school_id: "sch-1", campus_id: "cmp-1", name: "Mr. Kamran Ali", email: "kamran.ali@beacons.edu", phone: "+92 333 771 2233", role: "Teacher", assignment: "Class Two-A · Math", status: "Active" },
];

const INITIAL_STUDENTS: Array<Student & { admittedMonth: string }> = [
  { ...MOCK_STUDENTS[0], concessionType: "Sibling", concessionValue: 10, concessionUnit: "pct", concessionNote: "Family ID FAM-101", admittedMonth: "2026-08" },
  { ...MOCK_STUDENTS[1], concessionType: "None", admittedMonth: "2026-08" },
  { ...MOCK_STUDENTS[2], concessionType: "Merit", concessionValue: 15, concessionUnit: "pct", concessionNote: "Top Term 1 Score", admittedMonth: "2026-09" },
  { ...MOCK_STUDENTS[3], concessionType: "Sibling", concessionValue: 10, concessionUnit: "pct", concessionNote: "Family ID FAM-101", admittedMonth: "2026-12" },
];

const INITIAL_ONLINE: OnlineClassLog[] = [
  { id: "on-1", school_id: "sch-1", campus_id: "cmp-1", date: "2026-12-08", time: "10:00 AM", className: "Class One-A", subject: "English Grammar", teacher: "Ms. Sarah Ahmed", platform: "Zoom", attendees: 26, status: "Completed" },
  { id: "on-2", school_id: "sch-1", campus_id: "cmp-1", date: "2026-12-08", time: "11:30 AM", className: "Class Two-A", subject: "Mathematics", teacher: "Mr. Kamran Ali", platform: "Google Meet", attendees: 24, status: "Completed" },
  { id: "on-3", school_id: "sch-1", campus_id: "cmp-1", date: "2026-12-09", time: "09:30 AM", className: "Nursery-A", subject: "Phonics Circle", teacher: "Ms. Sana Tariq", platform: "Zoom", attendees: 21, status: "Scheduled" },
];

const INITIAL_TESTS: CampusTest[] = [
  { id: "tst-1", school_id: "sch-1", campus_id: "cmp-1", date: "2026-12-04", className: "Class One-A", subject: "Mathematics", title: "Chapter 5 Addition Quiz", totalMarks: 25, avgScore: 21.4, passPct: 94, status: "Completed" },
  { id: "tst-2", school_id: "sch-1", campus_id: "cmp-1", date: "2026-12-06", className: "Class Two-A", subject: "Science", title: "Plants & Living Things", totalMarks: 30, avgScore: 24.8, passPct: 91, status: "Completed" },
  { id: "tst-3", school_id: "sch-1", campus_id: "cmp-1", date: "2026-12-12", className: "Class One-A", subject: "English", title: "Reading Comprehension Test", totalMarks: 25, status: "Scheduled" },
];

const INITIAL_EXPENSES: CampusExpense[] = [
  { id: "exp-1", school_id: "sch-1", campus_id: "cmp-1", month: "2026-12", date: "2026-12-03", category: "Utilities", title: "K-Electric Monthly Bill", amountPKR: 84500, status: "Paid" },
  { id: "exp-2", school_id: "sch-1", campus_id: "cmp-1", month: "2026-12", date: "2026-12-05", category: "Events", title: "Sports Week Banners & Kits", amountPKR: 42000, status: "Paid" },
  { id: "exp-3", school_id: "sch-1", campus_id: "cmp-1", month: "2026-11", date: "2026-11-22", category: "Maintenance", title: "Generator Service & Filters", amountPKR: 28000, status: "Paid" },
];

const INITIAL_ASSETS: CampusAsset[] = [
  { id: "ast-1", school_id: "sch-1", campus_id: "cmp-1", name: "Computer Lab Workstations", category: "IT & Labs", qty: 24, valuePKR: 1680000, condition: "Good" },
  { id: "ast-2", school_id: "sch-1", campus_id: "cmp-1", name: "Classroom Smart Projectors", category: "IT & Labs", qty: 8, valuePKR: 640000, condition: "Good" },
  { id: "ast-3", school_id: "sch-1", campus_id: "cmp-1", name: "Science Lab Microscopes", category: "IT & Labs", qty: 12, valuePKR: 216000, condition: "Needs Repair" },
];

const INITIAL_ISSUES: CampusIssue[] = [
  { id: "ci-1", school_id: "sch-1", campus_id: "cmp-1", type: "Complaint", subject: "Gate 2 Dismissal Traffic", detail: "Pickup cars block the main lane around 01:40 PM. Requesting staggered primary dismissal.", reporterName: "Imran Malik", reporterRole: "Parent", date: "2026-12-06", status: "Open", response: "" },
  { id: "ci-2", school_id: "sch-1", campus_id: "cmp-1", type: "Suggestion", subject: "Add Extra Reading Corner Books", detail: "Class One-A students finish weekly storybooks quickly and would love a refreshed Urdu & English shelf.", reporterName: "Ms. Sarah Ahmed", reporterRole: "Teacher", date: "2026-12-05", status: "In Review", response: "Order sent to library vendor." },
  { id: "ci-3", school_id: "sch-1", campus_id: "cmp-1", type: "Feedback", subject: "Smooth Monthly Challan WhatsApp Alerts", detail: "Receiving the fee due reminder 5 days ahead was very convenient.", reporterName: "Salman Raza", reporterRole: "Parent", date: "2026-12-03", status: "Resolved", response: "Thank you for the positive feedback." },
];

/** `dbId` (uuid) is set only in Supabase mode; `id` stays the admission number (ST-2601). */
export type AdminStudent = Student & { admittedMonth: string; dbId?: string };

interface AdminContextValue {
  discountRules: DiscountRuleConfig;
  lateFinePKR: number;
  classes: CampusClassSection[];
  staff: CampusStaffMember[];
  students: AdminStudent[];
  onlineClasses: OnlineClassLog[];
  tests: CampusTest[];
  expenses: CampusExpense[];
  assets: CampusAsset[];
  issues: CampusIssue[];
  updateDiscountRules: (patch: Partial<DiscountRuleConfig>, nextLateFine?: number) => void;
  updateClassFee: (classId: string, monthlyFeePKR: number) => void;
  addStaffMember: (member: Omit<CampusStaffMember, "id" | "school_id" | "campus_id">) => void;
  updateStaffRole: (staffId: string, nextRole: CampusStaffMember["role"], currentUserEmail: string) => { ok: boolean; error?: string };
  toggleStaffStatus: (staffId: string, currentUserEmail: string) => { ok: boolean; error?: string };
  addStudent: (student: Omit<AdminStudent, "id" | "school_id" | "campus_id" | "session_id" | "roll" | "attendancePct">) => void;
  addTest: (test: Omit<CampusTest, "id" | "school_id" | "campus_id" | "status">) => void;
  addExpense: (exp: Omit<CampusExpense, "id" | "school_id" | "campus_id">) => void;
  addAsset: (asset: Omit<CampusAsset, "id" | "school_id" | "campus_id">) => void;
  updateIssue: (id: string, patch: { status: CampusIssue["status"]; response: string }) => void;
  getDefaultDiscountPct: (type: FeeDiscountType) => number;
}

const AD_RULES_KEY = "ilmchain_ad_discount_rules_v1";
const AD_STUDENTS_KEY = "ilmchain_ad_students_v1";
const AD_STAFF_KEY = "ilmchain_ad_staff_v1";

const AdminContext = createContext<AdminContextValue | null>(null);

export function AdminProvider({ children }: { children: React.ReactNode }) {
  const [discountRules, setDiscountRules] = useState<DiscountRuleConfig>(INITIAL_DISCOUNT_RULES);
  const [lateFinePKR, setLateFinePKR] = useState<number>(500);
  const [classes, setClasses] = useState<CampusClassSection[]>(INITIAL_CLASSES);
  const [staff, setStaff] = useState<CampusStaffMember[]>(INITIAL_STAFF);
  const [students, setStudents] = useState<AdminStudent[]>(INITIAL_STUDENTS);
  const [tests, setTests] = useState<CampusTest[]>(INITIAL_TESTS);
  const [expenses, setExpenses] = useState<CampusExpense[]>(INITIAL_EXPENSES);
  const [assets, setAssets] = useState<CampusAsset[]>(INITIAL_ASSETS);
  const [issues, setIssues] = useState<CampusIssue[]>(INITIAL_ISSUES);

  const { session } = useAuth();
  const backend = isSupabaseConfigured();
  const feePartsRef = useRef<FeeParts>({});
  const classesRef = useRef<CampusClassSection[]>(INITIAL_CLASSES);
  const defaultPctRef = useRef<(type: FeeDiscountType) => number>(() => 0);
  classesRef.current = classes;

  // Supabase mode: the database is the source of truth (also used to roll back / replace temporary ids after a write).
  const syncFromDb = useCallback(async () => {
    try {
      const snap = await apiFetchAdmin();
      feePartsRef.current = snap.feeParts;
      if (snap.rules) setDiscountRules(snap.rules);
      setLateFinePKR(snap.lateFinePKR);
      setClasses(snap.classes);
      setStudents(snap.students);
      setExpenses(snap.expenses);
      setAssets(snap.assets);
      setIssues(snap.issues);
    } catch (err) {
      designToast(err instanceof Error ? err.message : "Could not load data from the server.", "error");
    }
  }, []);

  // Write-through: API call after the optimistic local update; on failure show the real error and reload the truth.
  const writeThrough = useCallback(
    (task: () => Promise<unknown>, resync = false) => {
      if (!backend) return;
      void task()
        .then(() => (resync ? syncFromDb() : undefined))
        .catch((err) => {
          designToast(err instanceof Error ? err.message : "Could not save to the server.", "error");
          void syncFromDb();
        });
    },
    [backend, syncFromDb]
  );

  useEffect(() => {
    if (backend) {
      if (session?.user.role === "admin") void syncFromDb();
      return;
    }
    try {
      const rRaw = window.localStorage.getItem(AD_RULES_KEY);
      if (rRaw) setDiscountRules(JSON.parse(rRaw) as DiscountRuleConfig);
      const sRaw = window.localStorage.getItem(AD_STUDENTS_KEY);
      if (sRaw) {
        const parsed = JSON.parse(sRaw) as AdminStudent[];
        if (Array.isArray(parsed) && parsed.length > 0) setStudents(parsed);
      }
      const stRaw = window.localStorage.getItem(AD_STAFF_KEY);
      if (stRaw) {
        const parsed = JSON.parse(stRaw) as CampusStaffMember[];
        if (Array.isArray(parsed) && parsed.length > 0) setStaff(parsed);
      }
    } catch {
      // Ignore storage errors
    }
  }, [backend, session?.user.role, syncFromDb]);

  const updateDiscountRules = useCallback(
    (patch: Partial<DiscountRuleConfig>, nextLateFine?: number) => {
      setDiscountRules((prev) => {
        const next = { ...prev, ...patch };
        try {
          window.localStorage.setItem(AD_RULES_KEY, JSON.stringify(next));
        } catch {
          // Ignore quota errors
        }
        return next;
      });
      if (typeof nextLateFine === "number" && nextLateFine >= 0) {
        setLateFinePKR(nextLateFine);
      }
      writeThrough(() => apiSaveRules(patch, typeof nextLateFine === "number" && nextLateFine >= 0 ? nextLateFine : undefined));
    },
    [writeThrough]
  );

  const updateClassFee = useCallback((classId: string, monthlyFeePKR: number) => {
    setClasses((prev) =>
      prev.map((c) => (c.id === classId ? { ...c, monthlyFeePKR } : c))
    );
    writeThrough(() => apiSaveClassFee(classId, monthlyFeePKR, feePartsRef.current[classId] ?? { activity: 0, computer: 0 }));
  }, [writeThrough]);

  const addStaffMember = useCallback(
    (member: Omit<CampusStaffMember, "id" | "school_id" | "campus_id">) => {
      setStaff((prev) => {
        const next: CampusStaffMember[] = [
          { ...member, id: `st-${Date.now()}`, school_id: "sch-1", campus_id: "cmp-1" },
          ...prev,
        ];
        try {
          window.localStorage.setItem(AD_STAFF_KEY, JSON.stringify(next));
        } catch {
          // Ignore quota errors
        }
        return next;
      });
    },
    []
  );

  // Enforces Self-Role Immutability & Last-Active-Admin Lock
  const updateStaffRole = useCallback(
    (
      staffId: string,
      nextRole: CampusStaffMember["role"],
      currentUserEmail: string
    ): { ok: boolean; error?: string } => {
      const target = staff.find((s) => s.id === staffId);
      if (!target) return { ok: false, error: "Staff member not found." };
      if (target.email.toLowerCase() === currentUserEmail.toLowerCase()) {
        return {
          ok: false,
          error: "Self-role immutability: you cannot change your own role.",
        };
      }
      const activeAdmins = staff.filter(
        (s) => s.role === "School Admin" && s.status === "Active"
      );
      if (
        target.role === "School Admin" &&
        nextRole !== "School Admin" &&
        activeAdmins.length <= 1
      ) {
        return {
          ok: false,
          error: "Last-active-admin lock: campus must keep at least one active School Admin.",
        };
      }
      setStaff((prev) => {
        const next = prev.map((s) =>
          s.id === staffId ? { ...s, role: nextRole } : s
        );
        try {
          window.localStorage.setItem(AD_STAFF_KEY, JSON.stringify(next));
        } catch {
          // Ignore quota errors
        }
        return next;
      });
      return { ok: true };
    },
    [staff]
  );

  const toggleStaffStatus = useCallback(
    (
      staffId: string,
      currentUserEmail: string
    ): { ok: boolean; error?: string } => {
      const target = staff.find((s) => s.id === staffId);
      if (!target) return { ok: false, error: "Staff member not found." };
      if (target.email.toLowerCase() === currentUserEmail.toLowerCase()) {
        return {
          ok: false,
          error: "You cannot deactivate your own active admin account.",
        };
      }
      const activeAdmins = staff.filter(
        (s) => s.role === "School Admin" && s.status === "Active"
      );
      if (
        target.role === "School Admin" &&
        target.status === "Active" &&
        activeAdmins.length <= 1
      ) {
        return {
          ok: false,
          error: "Last-active-admin lock: at least one active School Admin is required.",
        };
      }
      setStaff((prev) =>
        prev.map((s) =>
          s.id === staffId
            ? { ...s, status: s.status === "Active" ? "Inactive" : "Active" }
            : s
        )
      );
      return { ok: true };
    },
    [staff]
  );

  const addStudent = useCallback(
    (
      input: Omit<
        AdminStudent,
        "id" | "school_id" | "campus_id" | "session_id" | "roll" | "attendancePct"
      >
    ) => {
      setStudents((prev) => {
        const roll = prev.filter((s) => s.className === input.className).length + 1;
        const created: AdminStudent = {
          ...input,
          id: `ST-${2605 + prev.length}`,
          school_id: "sch-1",
          campus_id: "cmp-1",
          session_id: "ses-2026-27",
          roll,
          attendancePct: 100,
        };
        const next = [created, ...prev];
        if (!backend) {
          try {
            window.localStorage.setItem(AD_STUDENTS_KEY, JSON.stringify(next));
          } catch {
            // Ignore quota errors
          }
        }
        return next;
      });
      const cls = classesRef.current.find((c) => `${c.grade}-${c.section}` === input.className);
      writeThrough(() => apiAdmitStudent(input, cls?.id, defaultPctRef.current(input.concessionType ?? "None")), true);
    },
    [backend, writeThrough]
  );

  const addTest = useCallback(
    (test: Omit<CampusTest, "id" | "school_id" | "campus_id" | "status">) => {
      setTests((prev) => [
        {
          ...test,
          id: `tst-${Date.now()}`,
          school_id: "sch-1",
          campus_id: "cmp-1",
          status: "Scheduled",
        },
        ...prev,
      ]);
    },
    []
  );

  const addExpense = useCallback(
    (exp: Omit<CampusExpense, "id" | "school_id" | "campus_id">) => {
      setExpenses((prev) => [
        { ...exp, id: `exp-${Date.now()}`, school_id: "sch-1", campus_id: "cmp-1" },
        ...prev,
      ]);
      writeThrough(() => apiAddExpense(exp), true);
    },
    [writeThrough]
  );

  const addAsset = useCallback(
    (asset: Omit<CampusAsset, "id" | "school_id" | "campus_id">) => {
      setAssets((prev) => [
        { ...asset, id: `ast-${Date.now()}`, school_id: "sch-1", campus_id: "cmp-1" },
        ...prev,
      ]);
      writeThrough(() => apiAddAsset(asset), true);
    },
    [writeThrough]
  );

  const updateIssue = useCallback(
    (id: string, patch: { status: CampusIssue["status"]; response: string }) => {
      setIssues((prev) =>
        prev.map((i) => (i.id === id ? { ...i, ...patch } : i))
      );
      writeThrough(() => apiUpdateIssue(id, patch));
    },
    [writeThrough]
  );

  const getDefaultDiscountPct = useCallback(
    (type: FeeDiscountType): number => {
      switch (type) {
        case "Sibling":
          return discountRules.siblingSecondChildPct;
        case "Teacher Child":
          return discountRules.teacherChildPct;
        case "Merit":
          return discountRules.meritDefaultPct;
        case "Reference":
          return discountRules.referenceDefaultPct;
        default:
          return 0;
      }
    },
    [discountRules]
  );

  defaultPctRef.current = getDefaultDiscountPct;

  const value = useMemo<AdminContextValue>(
    () => ({
      discountRules,
      lateFinePKR,
      classes,
      staff,
      students,
      onlineClasses: INITIAL_ONLINE,
      tests,
      expenses,
      assets,
      issues,
      updateDiscountRules,
      updateClassFee,
      addStaffMember,
      updateStaffRole,
      toggleStaffStatus,
      addStudent,
      addTest,
      addExpense,
      addAsset,
      updateIssue,
      getDefaultDiscountPct,
    }),
    [
      addAsset,
      addExpense,
      addStaffMember,
      addStudent,
      addTest,
      assets,
      classes,
      discountRules,
      expenses,
      getDefaultDiscountPct,
      issues,
      lateFinePKR,
      staff,
      students,
      tests,
      toggleStaffStatus,
      updateClassFee,
      updateDiscountRules,
      updateIssue,
      updateStaffRole,
    ]
  );

  return (
    <AdminContext.Provider value={value}>{children}</AdminContext.Provider>
  );
}

export function useAdmin() {
  const ctx = useContext(AdminContext);
  if (!ctx) {
    throw new Error("useAdmin must be used inside <AdminProvider>");
  }
  return ctx;
}
