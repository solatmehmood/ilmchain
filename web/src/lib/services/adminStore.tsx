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
  FeeChallan,
  FeeDiscountType,
  Student,
} from "@/lib/types/domain";
import { MOCK_STUDENTS } from "@/lib/services/mockData";
import { DEMO_CHALLANS, DEMO_EXTRA_STUDENTS, DEMO_GENDER, DEMO_SECTIONS } from "@/lib/services/demoRoster";
import { useAuth } from "@/components/auth/AuthProvider";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { designToast } from "@/lib/design/toasts";
import {
  apiAddAsset,
  apiAddExpense,
  apiAdmitStudent,
  apiCreateClass,
  apiCreateStaffMember,
  apiCreateTest,
  apiDeleteClass,
  apiDeleteExpenseOrAsset,
  apiDeleteTest,
  apiPatchTest,
  apiDeleteStaffMember,
  apiFetchAdmin,
  apiImportStudents,
  apiPatchClass,
  apiPatchStaffMember,
  apiSaveCampusProfile,
  apiSaveClassFee,
  apiSaveClassFeeParts,
  apiSavePtms,
  apiSaveRules,
  apiSaveSubjects,
  apiUpdateIssue,
  type BulkImportResult,
  type CampusProfileData,
  type EmailDelivery,
  type FeeParts,
  type StaffOnboarding,
} from "@/lib/services/adminApi";
import type { BulkStudentRowInput } from "@/lib/utils/studentCsv";

export interface CampusClassSection {
  id: string;
  school_id: string;
  campus_id: string;
  grade: string;
  section: string;
  teacher: string;
  teacherId?: string;
  room: string;
  capacity: number;
  monthlyFeePKR: number;
}

export interface CampusPtm {
  id: string;
  date: string;
  start: string;
  end: string;
  cls: string;
  teacher: string;
  sids: string[];
  mode: "In person" | "Online";
  venue: string;
  link: string;
  agenda: string;
  notes: string;
  status: "Upcoming" | "Completed" | "Cancelled";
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
  meetingUrl?: string;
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

const INITIAL_CLASSES: CampusClassSection[] = DEMO_SECTIONS.map(([grade, section, , tuition, activity, computer, teacher, room], i) => ({
  id: `cls-${i + 1}`, school_id: "sch-1", campus_id: "cmp-1", grade, section, teacher, room, capacity: 34, monthlyFeePKR: tuition + activity + computer,
}));

const INITIAL_STAFF: CampusStaffMember[] = [
  { id: "st-1", school_id: "sch-1", campus_id: "cmp-1", name: "Dr. Nadia Karim", email: "admin.c1@beacons.edu", phone: "+92 300 331 5566", role: "School Admin", assignment: "Campus Head · DHA", status: "Active" },
  { id: "st-2", school_id: "sch-1", campus_id: "cmp-1", name: "Bilal Ahmed", email: "accounts.c1@beacons.edu", phone: "+92 300 441 6677", role: "Accountant", assignment: "Fees & Challans Desk", status: "Active" },
  { id: "st-3", school_id: "sch-1", campus_id: "cmp-1", name: "Ms. Sarah Ahmed", email: "sarah.ahmed@beacons.edu", phone: "+92 300 551 7788", role: "Teacher", assignment: "Class One-A · Prep-A", status: "Active" },
  { id: "st-4", school_id: "sch-1", campus_id: "cmp-1", name: "Ms. Sana Tariq", email: "sana.tariq@beacons.edu", phone: "+92 321 442 1190", role: "Teacher", assignment: "Nursery-A", status: "Active" },
  { id: "st-5", school_id: "sch-1", campus_id: "cmp-1", name: "Mr. Kamran Ali", email: "kamran.ali@beacons.edu", phone: "+92 333 771 2233", role: "Teacher", assignment: "Class Two-A · Math", status: "Active" },
  // One class teacher per remaining section, then subject teachers, up to 34 staff.
  ...[
    ...DEMO_SECTIONS.slice(4).map(([g, s, , , , , t]) => [t, `${g}-${s}`]),
    ...["Ms. Kiran Shahzad|English", "Mr. Zeeshan Haider|Mathematics", "Ms. Uzma Rafiq|Science", "Mr. Waleed Akram|Computer", "Ms. Bushra Naz|Urdu", "Mr. Sohail Anjum|Physical Education", "Ms. Farah Yousuf|Art", "Ms. Lubna Idrees|Islamiat", "Mr. Rizwan Latif|Social Studies", "Ms. Anum Zahid|Library", "Ms. Tehmina Gul|Montessori Assistant", "Mr. Noman Saeed|Mathematics", "Ms. Ayesha Rauf|English", "Mr. Jawad Karim|Science", "Ms. Sidra Munir|Urdu", "Ms. Komal Riaz|Activities", "Mr. Shoaib Ilyas|Computer", "Ms. Madiha Noor|Counselling", "Mr. Asad Ullah|Music"].map((x) => x.split("|")),
  ].map(([name, assignment], i) => ({ id: `st-${i + 6}`, school_id: "sch-1", campus_id: "cmp-1", name, email: `${name.replace(/^\w+\.\s/, "").toLowerCase().replace(/\s+/g, ".")}@beacons.edu`, phone: `+92 300 ${600 + i} ${4100 + i * 7}`, role: "Teacher" as const, assignment, status: "Active" as const })),
];

const INITIAL_STUDENTS: Array<Student & { admittedMonth: string; admittedOn: string; gender?: string }> = [
  { ...MOCK_STUDENTS[0], gender: DEMO_GENDER["ST-2601"], concessionType: "Sibling", concessionValue: 10, concessionUnit: "pct", concessionNote: "Family ID FAM-101", admittedMonth: "2026-08", admittedOn: "2026-08-12" },
  { ...MOCK_STUDENTS[1], gender: DEMO_GENDER["ST-2602"], concessionType: "None", admittedMonth: "2026-08", admittedOn: "2026-08-15" },
  { ...MOCK_STUDENTS[2], gender: DEMO_GENDER["ST-2603"], concessionType: "Merit", concessionValue: 15, concessionUnit: "pct", concessionNote: "Top Term 1 Score", admittedMonth: "2026-09", admittedOn: "2026-09-04" },
  { ...MOCK_STUDENTS[3], gender: DEMO_GENDER["ST-2604"], concessionType: "Sibling", concessionValue: 10, concessionUnit: "pct", concessionNote: "Family ID FAM-101", admittedMonth: "2026-12", admittedOn: "2026-12-03" },
  ...DEMO_EXTRA_STUDENTS.map((s, i) => {
    const mo = i % 45 === 8 ? "2026-12" : i % 6 === 5 ? "2026-08" : "2025-08";
    const day = String(((i * 7) % 24) + 1).padStart(2, "0");
    return {
      ...s,
      concessionType: s.discount === "None" ? ("None" as const) : s.discount.startsWith("Sibling") ? ("Sibling" as const) : ("Merit" as const),
      ...(s.discount === "None" ? {} : { concessionValue: s.discount.startsWith("Sibling") ? 10 : 15, concessionUnit: "pct" as const }),
      gender: DEMO_GENDER[s.id],
      admittedMonth: mo,
      admittedOn: `${mo}-${day}`,
    };
  }),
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
  { id: "exp-1", school_id: "sch-1", campus_id: "cmp-1", month: "2026-12", date: "2026-12-01", category: "Utilities", title: "Fibre Internet — December", amountPKR: 8000, status: "Paid" },
  { id: "exp-2", school_id: "sch-1", campus_id: "cmp-1", month: "2026-12", date: "2026-12-03", category: "Supplies", title: "Kitchen Supplies — December", amountPKR: 14000, status: "Paid" },
  { id: "exp-3", school_id: "sch-1", campus_id: "cmp-1", month: "2026-12", date: "2026-12-04", category: "Utilities", title: "K-Electric Monthly Bill", amountPKR: 145000, status: "Paid" },
  { id: "exp-4", school_id: "sch-1", campus_id: "cmp-1", month: "2026-12", date: "2026-12-05", category: "Events", title: "Sports Week Banners & Kits", amountPKR: 35000, status: "Paid" },
  { id: "exp-5", school_id: "sch-1", campus_id: "cmp-1", month: "2026-12", date: "2026-12-07", category: "Maintenance", title: "Generator Service & Filters", amountPKR: 18000, status: "Paid" },
  { id: "exp-6", school_id: "sch-1", campus_id: "cmp-1", month: "2026-11", date: "2026-11-05", category: "Utilities", title: "K-Electric Bill — October", amountPKR: 142000, status: "Paid" },
  { id: "exp-7", school_id: "sch-1", campus_id: "cmp-1", month: "2026-11", date: "2026-11-18", category: "Supplies", title: "Classroom Stationery Restock", amountPKR: 28000, status: "Paid" },
  { id: "exp-8", school_id: "sch-1", campus_id: "cmp-1", month: "2026-11", date: "2026-11-22", category: "Maintenance", title: "Washroom Plumbing Repairs", amountPKR: 15000, status: "Paid" },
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
export type AdminStudent = Student & { admittedMonth: string; admittedOn?: string; dbId?: string; genChallan?: boolean };

interface AdminContextValue {
  discountRules: DiscountRuleConfig;
  lateFinePKR: number;
  classes: CampusClassSection[];
  staff: CampusStaffMember[];
  students: AdminStudent[];
  onlineClasses: OnlineClassLog[];
  challans: FeeChallan[];
  feeParts: FeeParts;
  tests: CampusTest[];
  expenses: CampusExpense[];
  assets: CampusAsset[];
  issues: CampusIssue[];
  campusProfile: CampusProfileData;
  saveCampusProfile: (profile: CampusProfileData) => void;
  subjects: string[];
  addSubject: (name: string) => { ok: boolean; error?: string };
  deleteSubject: (name: string) => { ok: boolean; error?: string };
  updateDiscountRules: (patch: Partial<DiscountRuleConfig>, nextLateFine?: number) => void;
  updateClassFee: (classId: string, monthlyFeePKR: number) => void;
  updateClassFeeParts: (classId: string, parts: { tuition: number; activity: number; computer: number }) => void;
  addClass: (input: { grade: string; section: string; room: string; capacity: number; teacher?: string; teacherId?: string | null; monthlyFeePKR?: number }) => void;
  updateClass: (classId: string, patch: { room?: string; capacity?: number; teacher?: string; teacherId?: string | null }) => void;
  deleteClass: (classId: string) => { ok: boolean; error?: string };
  /** Credentials of the staff member just created (shown once, then cleared). */
  lastStaffOnboarding: (StaffOnboarding & { staffName: string }) | null;
  clearStaffOnboarding: () => void;
  addStaffMember: (member: Omit<CampusStaffMember, "id" | "school_id" | "campus_id">, notify?: boolean) => void;
  updateStaffMember: (staffId: string, patch: Partial<Pick<CampusStaffMember, "name" | "phone" | "assignment">>) => void;
  deleteStaffMember: (staffId: string, currentUserEmail?: string) => { ok: boolean; error?: string };
  updateStaffRole: (staffId: string, nextRole: CampusStaffMember["role"], currentUserEmail: string) => { ok: boolean; error?: string };
  toggleStaffStatus: (staffId: string, currentUserEmail: string) => { ok: boolean; error?: string };
  addStudent: (student: Omit<AdminStudent, "id" | "school_id" | "campus_id" | "session_id" | "roll" | "attendancePct">) => void;
  importStudents: (rows: Array<{ rowNum: number; data: BulkStudentRowInput }>, genChallan?: boolean) => Promise<BulkImportResult>;
  addTest: (test: Omit<CampusTest, "id" | "school_id" | "campus_id" | "status">) => void;
  deleteTest: (id: string) => void;
  updateTest: (id: string, patch: { className?: string; subject?: string; title?: string; date?: string; totalMarks?: number }) => void;
  ptms: CampusPtm[];
  savePtm: (ptm: CampusPtm) => void;
  addExpense: (exp: Omit<CampusExpense, "id" | "school_id" | "campus_id">) => void;
  deleteExpense: (id: string) => void;
  addAsset: (asset: Omit<CampusAsset, "id" | "school_id" | "campus_id">) => void;
  deleteAsset: (id: string) => void;
  updateIssue: (
    id: string,
    patch: { status: CampusIssue["status"]; response: string; notify?: boolean }
  ) => Promise<EmailDelivery | null>;
  getDefaultDiscountPct: (type: FeeDiscountType) => number;
}

const AD_RULES_KEY = "ilmchain_ad_discount_rules_v1";
const AD_STUDENTS_KEY = "ilmchain_ad_students_v1";
const AD_STAFF_KEY = "ilmchain_ad_staff_v1";
const AD_SUBJECTS_KEY = "ilmchain_ad_subjects_v1";
const INITIAL_SUBJECTS = ["English", "Mathematics", "Science", "Urdu", "Social Studies", "Computer Science"];

const AdminContext = createContext<AdminContextValue | null>(null);

export function AdminProvider({ children }: { children: React.ReactNode }) {
  const [discountRules, setDiscountRules] = useState<DiscountRuleConfig>(INITIAL_DISCOUNT_RULES);
  const [lateFinePKR, setLateFinePKR] = useState<number>(100);
  const [classes, setClasses] = useState<CampusClassSection[]>(isSupabaseConfigured() ? [] : INITIAL_CLASSES);
  const [staff, setStaff] = useState<CampusStaffMember[]>(isSupabaseConfigured() ? [] : INITIAL_STAFF);
  const [staffOnboarding, setStaffOnboarding] =
    useState<(StaffOnboarding & { staffName: string }) | null>(null);
  const [students, setStudents] = useState<AdminStudent[]>(isSupabaseConfigured() ? [] : INITIAL_STUDENTS);
  const [onlineClasses, setOnlineClasses] = useState<OnlineClassLog[]>(isSupabaseConfigured() ? [] : INITIAL_ONLINE);
  const [challans, setChallans] = useState<FeeChallan[]>(isSupabaseConfigured() ? [] : DEMO_CHALLANS);
  const [feeParts, setFeeParts] = useState<FeeParts>({});
  const [tests, setTests] = useState<CampusTest[]>(isSupabaseConfigured() ? [] : INITIAL_TESTS);
  const [ptms, setPtms] = useState<CampusPtm[]>([]);
  const [expenses, setExpenses] = useState<CampusExpense[]>(isSupabaseConfigured() ? [] : INITIAL_EXPENSES);
  const [assets, setAssets] = useState<CampusAsset[]>(isSupabaseConfigured() ? [] : INITIAL_ASSETS);
  const [issues, setIssues] = useState<CampusIssue[]>(isSupabaseConfigured() ? [] : INITIAL_ISSUES);
  const [campusProfile, setCampusProfile] = useState<CampusProfileData>({});
  const [subjects, setSubjects] = useState<string[]>(INITIAL_SUBJECTS);

  const { session } = useAuth();
  const backend = isSupabaseConfigured();
  const feePartsRef = useRef<FeeParts>({});
  const classesRef = useRef<CampusClassSection[]>(isSupabaseConfigured() ? [] : INITIAL_CLASSES);
  const defaultPctRef = useRef<(type: FeeDiscountType) => number>(() => 0);
  classesRef.current = classes;

  // Supabase mode: the database is the source of truth (also used to roll back / replace temporary ids after a write).
  const syncFromDb = useCallback(async () => {
    try {
      const snap = await apiFetchAdmin();
      feePartsRef.current = snap.feeParts;
      setFeeParts(snap.feeParts);
      if (snap.rules) setDiscountRules(snap.rules);
      setLateFinePKR(snap.lateFinePKR);
      setClasses(snap.classes);
      setStudents(snap.students);
      setStaff(snap.staff);
      setOnlineClasses(snap.onlineClasses);
      setChallans(snap.challans);
      setTests(snap.tests);
      setPtms(snap.ptms);
      setExpenses(snap.expenses);
      setAssets(snap.assets);
      setIssues(snap.issues);
      setCampusProfile(snap.campusProfile);
      if (snap.subjects.length > 0) setSubjects(snap.subjects);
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
      // A forced password change blocks every data call (403): data loads after the new password is set.
      if (session?.user.role === "admin" && !session.mustChangePassword && new URLSearchParams(window.location.search).get("forcePasswordChange") !== "1") void syncFromDb();
      return;
    }
    try {
      const rRaw = window.localStorage.getItem(AD_RULES_KEY);
      if (rRaw) setDiscountRules(JSON.parse(rRaw) as DiscountRuleConfig);
      const sRaw = window.localStorage.getItem(AD_STUDENTS_KEY);
      if (sRaw) {
        const parsed = JSON.parse(sRaw) as AdminStudent[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setStudents(
            parsed.map((s, idx) =>
              s.admittedOn
                ? s
                : {
                    ...s,
                    admittedOn: s.admittedMonth
                      ? `${s.admittedMonth.slice(0, 7)}-${String(((idx * 7) % 24) + 1).padStart(2, "0")}`
                      : undefined,
                  }
            )
          );
        }
      }
      const stRaw = window.localStorage.getItem(AD_STAFF_KEY);
      if (stRaw) {
        const parsed = JSON.parse(stRaw) as CampusStaffMember[];
        if (Array.isArray(parsed) && parsed.length > 0) setStaff(parsed);
      }
      const subRaw = window.localStorage.getItem(AD_SUBJECTS_KEY);
      if (subRaw) {
        const parsed = JSON.parse(subRaw) as string[];
        if (Array.isArray(parsed) && parsed.length > 0) setSubjects(parsed);
      }
    } catch {
      // Ignore storage errors
    }
  }, [backend, session?.user.role, session?.mustChangePassword, syncFromDb]);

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

  const addClass = useCallback(
    (input: { grade: string; section: string; room: string; capacity: number; teacher?: string; teacherId?: string | null; monthlyFeePKR?: number }) => {
      setClasses((prev) => [
        ...prev,
        {
          id: `cls-${Date.now()}`,
          school_id: "sch-1",
          campus_id: "cmp-1",
          grade: input.grade,
          section: input.section,
          teacher: input.teacher || "Unassigned",
          teacherId: input.teacherId ?? undefined,
          room: input.room,
          capacity: input.capacity,
          monthlyFeePKR: input.monthlyFeePKR ?? prev.find((c) => c.grade === input.grade)?.monthlyFeePKR ?? 0,
        },
      ]);
      writeThrough(() => apiCreateClass(input), true);
    },
    [writeThrough]
  );

  const updateClass = useCallback(
    (classId: string, patch: { room?: string; capacity?: number; teacher?: string; teacherId?: string | null }) => {
      setClasses((prev) =>
        prev.map((c) =>
          c.id === classId
            ? {
                ...c,
                ...(patch.room !== undefined ? { room: patch.room } : {}),
                ...(patch.capacity !== undefined ? { capacity: patch.capacity } : {}),
                ...(patch.teacher !== undefined ? { teacher: patch.teacher } : {}),
                ...(patch.teacherId !== undefined ? { teacherId: patch.teacherId ?? undefined } : {}),
              }
            : c
        )
      );
      writeThrough(
        () =>
          apiPatchClass(classId, {
            room: patch.room,
            capacity: patch.capacity,
            teacherId: patch.teacherId,
          }),
        true
      );
    },
    [writeThrough]
  );

  const deleteClass = useCallback(
    (classId: string): { ok: boolean; error?: string } => {
      const target = classes.find((c) => c.id === classId);
      if (!target) return { ok: false, error: "Class section not found." };
      setClasses((prev) => prev.filter((c) => c.id !== classId));
      writeThrough(() => apiDeleteClass(classId), true);
      return { ok: true };
    },
    [classes, writeThrough]
  );

  const updateClassFee = useCallback((classId: string, monthlyFeePKR: number) => {
    setClasses((prev) =>
      prev.map((c) => (c.id === classId ? { ...c, monthlyFeePKR } : c))
    );
    writeThrough(() => apiSaveClassFee(classId, monthlyFeePKR, feePartsRef.current[classId] ?? { activity: 0, computer: 0 }));
  }, [writeThrough]);

  const updateClassFeeParts = useCallback(
    (classId: string, parts: { tuition: number; activity: number; computer: number }) => {
      const total = Math.max(0, Math.round(parts.tuition)) + Math.max(0, Math.round(parts.activity)) + Math.max(0, Math.round(parts.computer));
      feePartsRef.current = {
        ...feePartsRef.current,
        [classId]: { tuition: Math.max(0, Math.round(parts.tuition)), activity: Math.max(0, Math.round(parts.activity)), computer: Math.max(0, Math.round(parts.computer)) },
      };
      setFeeParts(feePartsRef.current);
      setClasses((prev) => prev.map((c) => (c.id === classId ? { ...c, monthlyFeePKR: total } : c)));
      writeThrough(
        () =>
          apiSaveClassFeeParts(classId, {
            tuition_pkr: parts.tuition,
            activity_pkr: parts.activity,
            computer_pkr: parts.computer,
          }),
        true
      );
    },
    [writeThrough]
  );

  const addStaffMember = useCallback(
    (member: Omit<CampusStaffMember, "id" | "school_id" | "campus_id">, notify = true) => {
      setStaff((prev) => {
        const next: CampusStaffMember[] = [
          { ...member, id: `st-${Date.now()}`, school_id: "sch-1", campus_id: "cmp-1" },
          ...prev,
        ];
        if (!backend) {
          try {
            window.localStorage.setItem(AD_STAFF_KEY, JSON.stringify(next));
          } catch {
            // Ignore quota errors
          }
        }
        return next;
      });
      writeThrough(async () => {
        const onboarding = await apiCreateStaffMember(member, notify);
        if (onboarding) setStaffOnboarding({ ...onboarding, staffName: member.name });
      }, true);
    },
    [backend, writeThrough]
  );

  const updateStaffMember = useCallback(
    (staffId: string, patch: Partial<Pick<CampusStaffMember, "name" | "phone" | "assignment">>) => {
      setStaff((prev) => {
        const next = prev.map((s) => (s.id === staffId ? { ...s, ...patch } : s));
        if (!backend) {
          try {
            window.localStorage.setItem(AD_STAFF_KEY, JSON.stringify(next));
          } catch {
            // Ignore quota errors
          }
        }
        return next;
      });
      writeThrough(() => apiPatchStaffMember(staffId, patch), true);
    },
    [backend, writeThrough]
  );

  const deleteStaffMember = useCallback(
    (staffId: string, currentUserEmail?: string): { ok: boolean; error?: string } => {
      const target = staff.find((s) => s.id === staffId);
      if (!target) return { ok: false, error: "Staff member not found." };
      if (currentUserEmail && target.email.toLowerCase() === currentUserEmail.toLowerCase()) {
        return { ok: false, error: "You cannot delete your own active admin account." };
      }
      const activeAdmins = staff.filter((s) => s.role === "School Admin" && s.status === "Active");
      if (target.role === "School Admin" && target.status === "Active" && activeAdmins.length <= 1) {
        return { ok: false, error: "Last-active-admin lock: campus must keep at least one active School Admin." };
      }
      setStaff((prev) => prev.filter((s) => s.id !== staffId));
      writeThrough(() => apiDeleteStaffMember(staffId), true);
      return { ok: true };
    },
    [staff, writeThrough]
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
        if (!backend) {
          try {
            window.localStorage.setItem(AD_STAFF_KEY, JSON.stringify(next));
          } catch {
            // Ignore quota errors
          }
        }
        return next;
      });
      writeThrough(() => apiPatchStaffMember(staffId, { role: nextRole }), true);
      return { ok: true };
    },
    [backend, staff, writeThrough]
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
      const nextStatus = target.status === "Active" ? "Inactive" : "Active";
      setStaff((prev) =>
        prev.map((s) => (s.id === staffId ? { ...s, status: nextStatus } : s))
      );
      writeThrough(() => apiPatchStaffMember(staffId, { status: nextStatus }), true);
      return { ok: true };
    },
    [backend, staff, writeThrough]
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

  const importStudents = useCallback(
    async (
      rows: Array<{ rowNum: number; data: BulkStudentRowInput }>,
      genChallan = false
    ): Promise<BulkImportResult> => {
      if (rows.length === 0) return { imported: 0, challansCreated: 0, failed: [] };
      if (backend) {
        const res = await apiImportStudents(
          rows.map(({ rowNum, data }) => ({
            rowNum,
            full_name: data.full_name,
            class_name: data.class_name,
            guardian_name: data.guardian_name,
            guardian_phone: data.guardian_phone,
            guardian_email: data.guardian_email,
            concession_type: data.concession_type,
            concession_value: data.concession_value,
            concession_unit: data.concession_unit,
            concession_note: data.concession_note,
          })),
          genChallan
        );
        await syncFromDb();
        return res;
      }

      // Mock / local preview mode
      setStudents((prev) => {
        const rollByClass: Record<string, number> = {};
        prev.forEach((s) => {
          rollByClass[s.className] = Math.max(rollByClass[s.className] ?? 0, s.roll);
        });
        const baseNum = 2605 + prev.length;
        const created: AdminStudent[] = rows.map(({ data }, i) => {
          const roll = (rollByClass[data.class_name] ?? 0) + 1;
          rollByClass[data.class_name] = roll;
          const discount =
            data.concession_type === "None"
              ? "None"
              : !data.concession_value
                ? data.concession_type
                : data.concession_unit === "pkr"
                  ? `${data.concession_type} PKR ${data.concession_value}`
                  : `${data.concession_type} ${data.concession_value}%`;
          return {
            id: `ST-${baseNum + i}`,
            school_id: "sch-1",
            campus_id: "cmp-1",
            session_id: "ses-2026-27",
            roll,
            name: data.full_name,
            className: data.class_name,
            guardianName: data.guardian_name,
            guardianPhone: data.guardian_phone,
            guardianEmail: data.guardian_email,
            discount,
            concessionType: data.concession_type,
            concessionValue: data.concession_value,
            concessionUnit: data.concession_unit,
            concessionNote: data.concession_note,
            admittedMonth: (data.admitted_month || "2026-12").slice(0, 7),
            admittedOn:
              data.admitted_month && /^\d{4}-\d{2}-\d{2}/.test(data.admitted_month)
                ? data.admitted_month.slice(0, 10)
                : `${(data.admitted_month || "2026-12").slice(0, 7)}-01`,
            attendancePct: 100,
            ...(data.gender ? { gender: data.gender } : {}),
          } as AdminStudent;
        });
        const next = [...created.reverse(), ...prev];
        try {
          window.localStorage.setItem(AD_STUDENTS_KEY, JSON.stringify(next));
        } catch {
          // Ignore quota errors
        }
        return next;
      });
      return { imported: rows.length, challansCreated: genChallan ? rows.length : 0, failed: [] };
    },
    [backend, syncFromDb]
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
      writeThrough(
        () =>
          apiCreateTest({
            className: test.className,
            subject: test.subject,
            title: test.title,
            date: test.date,
            totalMarks: test.totalMarks,
          }),
        true
      );
    },
    [writeThrough]
  );

  const deleteTest = useCallback(
    (id: string) => {
      setTests((prev) => prev.filter((t) => t.id !== id));
      writeThrough(() => apiDeleteTest(id), true);
    },
    [writeThrough]
  );

  const updateTest = useCallback(
    (id: string, patch: { className?: string; subject?: string; title?: string; date?: string; totalMarks?: number }) => {
      setTests((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
      writeThrough(() => apiPatchTest(id, patch), true);
    },
    [writeThrough]
  );

  const savePtm = useCallback(
    (ptm: CampusPtm) => {
      setPtms((prev) => {
        const next = prev.some((p) => p.id === ptm.id)
          ? prev.map((p) => (p.id === ptm.id ? { ...p, ...ptm } : p))
          : [...prev, ptm];
        writeThrough(() => apiSavePtms(next), true);
        return next;
      });
    },
    [writeThrough]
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

  const deleteExpense = useCallback(
    (id: string) => {
      setExpenses((prev) => prev.filter((e) => e.id !== id));
      writeThrough(() => apiDeleteExpenseOrAsset("expense", id), true);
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

  const deleteAsset = useCallback(
    (id: string) => {
      setAssets((prev) => prev.filter((a) => a.id !== id));
      writeThrough(() => apiDeleteExpenseOrAsset("asset", id), true);
    },
    [writeThrough]
  );

  const updateIssue = useCallback(
    async (
      id: string,
      patch: { status: CampusIssue["status"]; response: string; notify?: boolean }
    ): Promise<EmailDelivery | null> => {
      setIssues((prev) => prev.map((i) => (i.id === id ? { ...i, ...patch } : i)));
      if (!backend) return null;
      try {
        const delivery = await apiUpdateIssue(id, patch);
        await syncFromDb();
        return delivery;
      } catch (err) {
        designToast(err instanceof Error ? err.message : "Could not save the response.", "error");
        await syncFromDb();
        return null;
      }
    },
    [backend, syncFromDb]
  );

  const saveCampusProfile = useCallback(
    (patch: CampusProfileData) => {
      setCampusProfile((prev) => ({ ...prev, ...patch }));
      writeThrough(() => apiSaveCampusProfile(patch));
    },
    [writeThrough]
  );

  const addSubject = useCallback(
    (rawName: string): { ok: boolean; error?: string } => {
      const clean = rawName.trim().slice(0, 60);
      if (!clean) return { ok: false, error: "Enter a subject name." };
      if (subjects.some((s) => s.toLowerCase() === clean.toLowerCase())) {
        return { ok: false, error: `"${clean}" already exists.` };
      }
      const next = [...subjects, clean];
      setSubjects(next);
      if (!backend) {
        try {
          window.localStorage.setItem(AD_SUBJECTS_KEY, JSON.stringify(next));
        } catch {
          // Ignore quota errors
        }
      }
      writeThrough(() => apiSaveSubjects(next), true);
      return { ok: true };
    },
    [backend, subjects, writeThrough]
  );

  const deleteSubject = useCallback(
    (name: string): { ok: boolean; error?: string } => {
      if (subjects.length <= 1) {
        return { ok: false, error: "Campus must keep at least one subject." };
      }
      const next = subjects.filter((s) => s !== name);
      if (next.length === subjects.length) return { ok: false, error: "Subject not found." };
      setSubjects(next);
      if (!backend) {
        try {
          window.localStorage.setItem(AD_SUBJECTS_KEY, JSON.stringify(next));
        } catch {
          // Ignore quota errors
        }
      }
      writeThrough(() => apiSaveSubjects(next), true);
      return { ok: true };
    },
    [backend, subjects, writeThrough]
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
      onlineClasses,
      challans,
      feeParts,
      tests,
      expenses,
      assets,
      issues,
      campusProfile,
      saveCampusProfile,
      subjects,
      addSubject,
      deleteSubject,
      updateDiscountRules,
      updateClassFee,
      updateClassFeeParts,
      addClass,
      updateClass,
      deleteClass,
      lastStaffOnboarding: staffOnboarding,
      clearStaffOnboarding: () => setStaffOnboarding(null),
      addStaffMember,
      updateStaffMember,
      deleteStaffMember,
      updateStaffRole,
      toggleStaffStatus,
      addStudent,
      importStudents,
      addTest,
      deleteTest,
      updateTest,
      ptms,
      savePtm,
      addExpense,
      deleteExpense,
      addAsset,
      deleteAsset,
      updateIssue,
      getDefaultDiscountPct,
    }),
    [
      addAsset,
      deleteAsset,
      addClass,
      addExpense,
      deleteExpense,
      addStaffMember,
      updateStaffMember,
      deleteStaffMember,
      staffOnboarding,
      addStudent,
      importStudents,
      addTest,
      deleteTest,
      updateTest,
      ptms,
      savePtm,
      assets,
      campusProfile,
      challans,
      classes,
      discountRules,
      expenses,
      feeParts,
      getDefaultDiscountPct,
      issues,
      lateFinePKR,
      onlineClasses,
      saveCampusProfile,
      subjects,
      addSubject,
      deleteSubject,
      staff,
      students,
      tests,
      toggleStaffStatus,
      updateClassFee,
      updateClassFeeParts,
      updateClass,
      deleteClass,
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
