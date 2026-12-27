"use client";

import { nextDueDate } from "@/lib/services/installments";
import { getAppToday } from "@/lib/config/demoDate";
import { usePersistedState } from "@/lib/services/usePersistedState";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { cutNote, readSalaryRules, salaryCut } from "@/lib/services/salaryRules";
import type {
  CampusBank,
  DiscountRuleConfig,
  ExtraChargeItem,
  FeeChallan,
  FeeDiscountType,
  FeePayment,
  InstallmentPlanItem,
  PayrollPaymentMethod,
  PayrollSlip,
  PayrollStaffMember,
  PayrollStaffRole,
  PayrollStatus,
  StaffSalaryConfig,
  Student,
} from "@/lib/types/domain";
import { MOCK_CHALLANS } from "@/lib/services/mockData";
import { DEMO_EXTRA_CHALLANS, DEMO_RECEIPTS, DEMO_SECTIONS, DEMO_STUDENTS } from "@/lib/services/demoRoster";
import { useAuth } from "@/components/auth/AuthProvider";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { designToast } from "@/lib/design/toasts";
import { apiSaveRules } from "./adminApi";
import {
  apiAddActivity,
  apiCustomizeChallan,
  apiFetchAccountant,
  apiGenerateChallans,
  apiGeneratePayroll,
  apiPayPayslips,
  apiPreviewPayroll,
  apiRecordPayment,
  apiAttachProof,
  apiProofUrl,
  apiRemoveProof,
  prepareProofFile,
  apiRemoveActivity,
  apiSaveFeeStructure,
  apiSaveStaffSalary,
  apiUpdatePayslip,
  type PayrollPreview,
  type StaffAttendanceTally,
} from "./accountantApi";

export interface ClassFeeRule {
  grade: string;
  tuition: number;
  activity: number;
  computer: number;
}

export interface MonthlyActivityRule {
  id: string;
  month: string; // "2026-12"
  className: string; // "All" or e.g. "Class One-A"
  label: string;
  amount: number;
}

const INITIAL_CLASS_FEES: ClassFeeRule[] = [
  { grade: "Nursery", tuition: 1500, activity: 0, computer: 0 },
  { grade: "Prep", tuition: 1500, activity: 0, computer: 0 },
  { grade: "Class One", tuition: 1500, activity: 0, computer: 0 },
  { grade: "Class Two", tuition: 1500, activity: 0, computer: 0 },
  { grade: "Class Three", tuition: 1500, activity: 0, computer: 0 },
  { grade: "Class Four", tuition: 1500, activity: 0, computer: 0 },
  { grade: "Class Five", tuition: 1500, activity: 0, computer: 0 },
];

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

const INITIAL_CHALLANS: FeeChallan[] = [
  {
    ...MOCK_CHALLANS[0],
    discountType: "Sibling",
    discountReason: "Family ID FAM-101",
    extraCharges: [],
  },
  {
    ...MOCK_CHALLANS[1],
    discountType: "Sibling",
    discountReason: "Family ID FAM-101",
    extraCharges: [],
  },
  {
    ...MOCK_CHALLANS[2],
    discountType: "None",
    extraCharges: [],
  },
  {
    id: "CH-2612-03",
    school_id: "sch-1",
    campus_id: "cmp-1",
    session_id: "ses-2026-27",
    student_id: "ST-2603",
    month: "2026-12",
    dueDate: "2026-12-10",
    tuition: 1500,
    activity: 0,
    computer: 0,
    extraCharges: [],
    discountType: "Merit",
    discountReason: "Top Term 1 Score",
    discountAmount: 225,
    fine: 0,
    paid: 1275,
    status: "Paid",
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
    extraCharges: [],
    discountType: "Sibling",
    discountReason: "Family ID FAM-101",
    discountAmount: 150,
    fine: 0,
    paid: 0,
    status: "Unpaid",
  },
  ...DEMO_EXTRA_CHALLANS.map((c) => ({ ...c, extraCharges: [] })),
];

export const INITIAL_PAYMENTS: FeePayment[] = [
  {
    id: "RC-10041",
    school_id: "sch-1",
    campus_id: "cmp-1",
    session_id: "ses-2026-27",
    challan_id: "CH-2611-01",
    student_id: "ST-2601",
    date: "2026-11-08",
    amount: 1350,
    method: "Bank Transfer",
  },
  {
    id: "RC-10042",
    school_id: "sch-1",
    campus_id: "cmp-1",
    session_id: "ses-2026-27",
    challan_id: "CH-2612-02",
    student_id: "ST-2602",
    date: "2026-12-04",
    amount: 800,
    method: "Cash",
  },
  {
    id: "RC-10043",
    school_id: "sch-1",
    campus_id: "cmp-1",
    session_id: "ses-2026-27",
    challan_id: "CH-2612-03",
    student_id: "ST-2603",
    date: "2026-12-06",
    amount: 1275,
    method: "Online (1Link)",
  },
  ...DEMO_RECEIPTS.map((r, i) => ({ id: `RC-${10044 + i}`, school_id: "sch-1", campus_id: "cmp-1", session_id: "ses-2026-27", ...r })),
];

/* ---------- Staff Payroll seeds (IDs match School Admin INITIAL_STAFF for Staff Attendance sync) ---------- */
const INITIAL_PAYROLL_STAFF: PayrollStaffMember[] = [
  { id: "st-1", school_id: "sch-1", campus_id: "cmp-1", name: "Dr. Nadia Karim", email: "admin.c1@beacons.edu", phone: "+92 300 331 5566", role: "School Admin", assignment: "Campus Head · DHA", status: "Active" },
  { id: "st-2", school_id: "sch-1", campus_id: "cmp-1", name: "Bilal Ahmed", email: "accounts.c1@beacons.edu", phone: "+92 300 441 6677", role: "Accountant", assignment: "Fees & Challans Desk", status: "Active" },
  { id: "st-3", school_id: "sch-1", campus_id: "cmp-1", name: "Ms. Sarah Ahmed", email: "sarah.ahmed@beacons.edu", phone: "+92 300 551 7788", role: "Teacher", assignment: "Class One-A · Prep-A", status: "Active" },
  { id: "st-4", school_id: "sch-1", campus_id: "cmp-1", name: "Ms. Sana Tariq", email: "sana.tariq@beacons.edu", phone: "+92 321 442 1190", role: "Teacher", assignment: "Nursery-A", status: "Active" },
  { id: "st-5", school_id: "sch-1", campus_id: "cmp-1", name: "Mr. Kamran Ali", email: "kamran.ali@beacons.edu", phone: "+92 333 771 2233", role: "Teacher", assignment: "Class Two-A · Math", status: "Active" },
  ...[
    ...DEMO_SECTIONS.slice(4).map(([g, s, , , , , t]) => [t, `${g}-${s}`, "Teacher"] as const),
    ...[
      ["Ms. Kiran Shahzad", "English", "Teacher"],
      ["Mr. Zeeshan Haider", "Mathematics", "Teacher"],
      ["Ms. Uzma Rafiq", "Science", "Teacher"],
      ["Mr. Waleed Akram", "Computer", "Teacher"],
      ["Ms. Bushra Naz", "Urdu", "Teacher"],
      ["Mr. Sohail Anjum", "Physical Education", "Teacher"],
      ["Mr. Tariq Jamil", "Campus Maintenance", "Support"],
      ["Mr. Rashid Khan", "Security & Gate", "Support"],
    ] as const,
  ].map(([name, assignment, role], i) => ({
    id: `st-${i + 6}`,
    school_id: "sch-1",
    campus_id: "cmp-1",
    name,
    email: `${name.replace(/^\w+\.\s/, "").toLowerCase().replace(/\s+/g, ".")}@beacons.edu`,
    phone: `+92 300 ${600 + i} ${4100 + i * 7}`,
    role: role as PayrollStaffRole,
    assignment,
    status: "Active" as const,
  })),
];

const INITIAL_STAFF_SALARIES: StaffSalaryConfig[] = INITIAL_PAYROLL_STAFF.map((s, i) => {
  const baseSalary =
    s.role === "School Admin"
      ? 110000
      : s.role === "Accountant"
      ? 72000
      : s.role === "Support"
      ? 34000
      : 50000 + (i % 5) * 4000;
  const allowances =
    s.role === "School Admin" ? 15000 : s.role === "Accountant" ? 8000 : s.role === "Support" ? 4000 : 6000;
  return {
    staff_id: s.id,
    baseSalary,
    allowances,
    defaultDeduction: s.role === "Support" ? 0 : 1000,
    workingDaysPerMonth: 26,
    bankName: i % 3 === 0 ? "Meezan Bank" : i % 3 === 1 ? "HBL" : "UBL",
    bankAccount: `PK${String(14 + i).padStart(2, "0")}MEZN000101${String(104000 + i * 137)}`,
  };
});

export function payslipNet(p: {
  baseSalary: number;
  allowances: number;
  bonus: number;
  attendanceDeduction: number;
  otherDeduction: number;
}): number {
  return Math.max(
    0,
    Math.round(p.baseSalary + p.allowances + p.bonus - p.attendanceDeduction - p.otherDeduction)
  );
}

const INITIAL_PAYROLL_SLIPS: PayrollSlip[] = [
  // December 2026 (current month): mix of Paid, Approved, and Draft with realistic attendance deductions
  ...INITIAL_PAYROLL_STAFF.slice(0, 12).map((s, i): PayrollSlip => {
    const cfg = INITIAL_STAFF_SALARIES.find((x) => x.staff_id === s.id)!;
    const absentDays = i === 3 ? 2 : i === 6 ? 1 : i === 9 ? 3 : 0;
    const attendanceDeduction = absentDays
      ? Math.round((cfg.baseSalary / cfg.workingDaysPerMonth) * absentDays)
      : 0;
    const bonus = i === 2 ? 5000 : 0;
    const status: PayrollStatus = i < 4 ? "Paid" : i < 8 ? "Approved" : "Draft";
    const netPayable = payslipNet({
      baseSalary: cfg.baseSalary,
      allowances: cfg.allowances,
      bonus,
      attendanceDeduction,
      otherDeduction: cfg.defaultDeduction,
    });
    return {
      id: `PAY-2612-${String(i + 1).padStart(2, "0")}`,
      school_id: "sch-1",
      campus_id: "cmp-1",
      session_id: "ses-2026-27",
      staff_id: s.id,
      month: "2026-12",
      baseSalary: cfg.baseSalary,
      allowances: cfg.allowances,
      bonus,
      workingDays: cfg.workingDaysPerMonth,
      absentDays,
      attendanceDeduction,
      otherDeduction: cfg.defaultDeduction,
      deductionNote: absentDays ? `${absentDays} absent day(s) auto-deducted` : cfg.defaultDeduction ? "EOBI / Staff welfare" : undefined,
      netPayable,
      status,
      ...(status === "Paid"
        ? {
            paidDate: "2026-12-05",
            paymentMethod: i === 1 ? ("Cash" as const) : ("Bank Transfer" as const),
            paymentRef: i === 1 ? "CASH-DEC-02" : `FT-261205-${101 + i}`,
          }
        : {}),
    };
  }),
  // November 2026: all Paid historical run
  ...INITIAL_PAYROLL_STAFF.slice(0, 8).map((s, i): PayrollSlip => {
    const cfg = INITIAL_STAFF_SALARIES.find((x) => x.staff_id === s.id)!;
    const absentDays = i === 4 ? 1 : 0;
    const attendanceDeduction = absentDays
      ? Math.round((cfg.baseSalary / cfg.workingDaysPerMonth) * absentDays)
      : 0;
    const netPayable = payslipNet({
      baseSalary: cfg.baseSalary,
      allowances: cfg.allowances,
      bonus: 0,
      attendanceDeduction,
      otherDeduction: cfg.defaultDeduction,
    });
    return {
      id: `PAY-2611-${String(i + 1).padStart(2, "0")}`,
      school_id: "sch-1",
      campus_id: "cmp-1",
      session_id: "ses-2026-27",
      staff_id: s.id,
      month: "2026-11",
      baseSalary: cfg.baseSalary,
      allowances: cfg.allowances,
      bonus: 0,
      workingDays: cfg.workingDaysPerMonth,
      absentDays,
      attendanceDeduction,
      otherDeduction: cfg.defaultDeduction,
      deductionNote: absentDays ? "1 absent day auto-deducted" : undefined,
      netPayable,
      status: "Paid",
      paidDate: "2026-11-30",
      paymentMethod: "Bank Transfer",
      paymentRef: `FT-261130-${201 + i}`,
    };
  }),
];

/** Read local Staff Attendance register (shared with School Admin AttendanceView) for a given YYYY-MM. */
export function readLocalStaffAbsentCounts(month: string): Record<string, StaffAttendanceTally> {
  if (typeof window === "undefined" || isSupabaseConfigured()) return {};
  try {
    const raw = window.localStorage.getItem("ilmchain_staff_attendance_v1");
    if (!raw) return {};
    const reg = JSON.parse(raw) as Record<string, Record<string, { status: string }>>;
    const out: Record<string, StaffAttendanceTally> = {};
    const prefix = `${month}-`;
    for (const [dt, day] of Object.entries(reg)) {
      if (!dt.startsWith(prefix)) continue;
      for (const [sid, entry] of Object.entries(day)) {
        const cur = (out[sid] ??= { present: 0, late: 0, leave: 0, absent: 0 });
        if (entry.status === "P") cur.present += 1;
        else if (entry.status === "L") cur.late += 1;
        else if (entry.status === "Lv") cur.leave += 1;
        else if (entry.status === "A") cur.absent += 1;
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function challanExtraTotal(c: FeeChallan): number {
  return (c.extraCharges ?? []).reduce((a, x) => a + x.amount, 0);
}

export function challanTotal(c: FeeChallan): number {
  return Math.max(
    0,
    c.tuition +
      c.activity +
      c.computer +
      challanExtraTotal(c) -
      c.discountAmount +
      c.fine
  );
}

export function challanBalance(c: FeeChallan): number {
  return Math.max(0, challanTotal(c) - c.paid);
}

function deriveStatus(c: FeeChallan): FeeChallan["status"] {
  const tot = challanTotal(c);
  if (c.paid >= tot) return "Paid";
  if (c.paid > 0) return "Partial";
  if (nextDueDate(c, challanTotal(c)) < "2026-12-08") return "Overdue";
  return "Unpaid";
}

function addDaysISO(iso: string, days: number): string {
  const d = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

interface AccountantContextValue {
  students: Student[];
  formerStudents: Student[];
  /** Campus fee-collection account; null = not loaded / mock mode. */
  bank: CampusBank | null;
  academicSession: { name: string; term: string; startDate: string; endDate: string } | null;
  loadState: "loading" | "ready" | "error";
  classFees: ClassFeeRule[];
  discountRules: DiscountRuleConfig;
  lateFinePKR: number;
  monthlyActivities: MonthlyActivityRule[];
  challans: FeeChallan[];
  payments: FeePayment[];
  remindedIds: Record<string, string>;
  /* Every write resolves only after the server accepted it, and rejects with the server's message. */
  updateClassFee: (grade: string, patch: Omit<ClassFeeRule, "grade">) => Promise<void>;
  updateDiscountRules: (
    patch: Partial<DiscountRuleConfig>,
    nextLateFine?: number
  ) => Promise<void>;
  addMonthlyActivity: (input: Omit<MonthlyActivityRule, "id">) => Promise<number>;
  removeMonthlyActivity: (id: string) => Promise<void>;
  generateBulkChallans: (input: {
    month: string;
    dueDate: string;
    grades: string[];
    applyDiscounts: boolean;
    extraLabel?: string;
    extraAmount?: number;
    /** Restrict to one section / to these students. */
    className?: string;
    admissionNos?: string[];
  }) => Promise<number>;
  customizeChallan: (
    challanId: string,
    patch: {
      discountType: FeeDiscountType;
      discountAmount: number;
      discountReason: string;
      extraCharges: ExtraChargeItem[];
      installmentCount: 1 | 2 | 3;
    }
  ) => Promise<void>;
  recordPayment: (input: {
    challan_id: string;
    amount: number;
    method: FeePayment["method"];
    date: string;
    reference?: string;
    applyLateFine?: boolean;
  }) => Promise<FeePayment>;
  /** Attach or replace the payment screenshot (optional, never changes the challan status). */
  attachProof: (receiptId: string, file: File) => Promise<void>;
  removeProof: (receiptId: string) => Promise<void>;
  /** Short-lived link (database) or data URL (mock) to the proof, or null when there is none. */
  proofUrl: (receiptId: string) => Promise<string | null>;
  markReminded: (studentId: string) => void;
  getStudent: (studentId: string) => Student | undefined;
  /* ---- Staff Payroll ---- */
  staff: PayrollStaffMember[];
  staffSalaries: StaffSalaryConfig[];
  payrollSlips: PayrollSlip[];
  getStaff: (staffId: string) => PayrollStaffMember | undefined;
  getStaffSalary: (staffId: string) => StaffSalaryConfig | undefined;
  getStaffAttendanceTally: (staffId: string, month: string) => StaffAttendanceTally;
  updateStaffSalary: (staffId: string, patch: Omit<StaffSalaryConfig, "staff_id">) => Promise<void>;
  /** Server-side preview of a payroll run; null in mock mode. */
  previewPayroll: (input: { month: string; roleFilter: string; useAttendanceDeductions: boolean }) => Promise<PayrollPreview | null>;
  generateMonthlyPayroll: (input: {
    month: string;
    roleFilter: string;
    useAttendanceDeductions: boolean;
  }) => Promise<number>;
  customizePayslip: (
    slipId: string,
    patch: {
      baseSalary: number;
      allowances: number;
      bonus: number;
      workingDays: number;
      absentDays: number;
      attendanceDeduction: number;
      otherDeduction: number;
      deductionNote: string;
      status: "Draft" | "Approved";
    }
  ) => Promise<void>;
  markPayslipsPaid: (
    slipIds: string[],
    input: { method: PayrollPaymentMethod; paidDate: string; ref?: string }
  ) => Promise<number>;
}

const AD_RULES_KEY = "ilmchain_ad_discount_rules_v1";

const AccountantContext = createContext<AccountantContextValue | null>(null);

const NO_REMINDERS: Record<string, string> = {};
/** "2026-12-08" -> "08 Dec 2026" */
const dateChipDay = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });

export function AccountantProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [classFees, setClassFees] = useState<ClassFeeRule[]>(isSupabaseConfigured() ? [] : INITIAL_CLASS_FEES);
  const [discountRules, setDiscountRules] = useState<DiscountRuleConfig>(
    INITIAL_DISCOUNT_RULES
  );
  const [lateFinePKR, setLateFinePKR] = useState<number>(100);
  const [monthlyActivities, setMonthlyActivities] = useState<
    MonthlyActivityRule[]
  >([]);
  const [challans, setChallans] = useState<FeeChallan[]>(isSupabaseConfigured() ? [] : INITIAL_CHALLANS);
  const [payments, setPayments] = useState<FeePayment[]>(isSupabaseConfigured() ? [] : INITIAL_PAYMENTS);
  const { session } = useAuth();
  const [remindedIds, setRemindedIds] = usePersistedState<Record<string, string>>("reminded", NO_REMINDERS, session?.mustChangePassword ? undefined : session?.user.id);

  const [students, setStudents] = useState<Student[]>(isSupabaseConfigured() ? [] : DEMO_STUDENTS);
  const [formerStudents, setFormerStudents] = useState<Student[]>([]);
  const [bank, setBank] = useState<CampusBank | null>(null);
  const [academicSession, setAcademicSession] = useState<AccountantContextValue["academicSession"]>(null);
  const [staff, setStaff] = useState<PayrollStaffMember[]>(isSupabaseConfigured() ? [] : INITIAL_PAYROLL_STAFF);
  const [staffSalaries, setStaffSalaries] = useState<StaffSalaryConfig[]>(isSupabaseConfigured() ? [] : INITIAL_STAFF_SALARIES);
  const [payrollSlips, setPayrollSlips] = useState<PayrollSlip[]>(isSupabaseConfigured() ? [] : INITIAL_PAYROLL_SLIPS);
  const [dbStaffAtt, setDbStaffAtt] = useState<Record<string, StaffAttendanceTally>>({});
  const backend = isSupabaseConfigured();
  // Database mode: figures are not shown until the first load has finished (they would read PKR 0).
  const [loadState, setLoadState] = useState<"loading" | "ready" | "error">(isSupabaseConfigured() ? "loading" : "ready");
  const dbIdsRef = useRef<Record<string, string>>({});
  const payrollDbIdsRef = useRef<Record<string, string>>({});
  const classIdsRef = useRef<Record<string, string>>({});

  // Supabase mode: the database is the source of truth.
  const syncFromDb = useCallback(async () => {
    try {
      const snap = await apiFetchAccountant();
      dbIdsRef.current = snap.dbIds;
      payrollDbIdsRef.current = snap.payrollDbIds;
      classIdsRef.current = snap.classIds;
      if (snap.rules) setDiscountRules(snap.rules);
      setLateFinePKR(snap.lateFinePKR);
      setStudents(snap.students);
      setFormerStudents(snap.formerStudents);
      setBank(snap.bank);
      setAcademicSession(snap.session);
      setClassFees(snap.classFees);
      setMonthlyActivities(snap.activities);
      setChallans(snap.challans);
      setPayments(snap.payments);
      setStaff(snap.staff);
      setStaffSalaries(snap.staffSalaries);
      setPayrollSlips(snap.payrollSlips);
      setDbStaffAtt(snap.staffAttendanceByStaff);
      setLoadState("ready");
    } catch (err) {
      setLoadState((s) => (s === "loading" ? "error" : s));
      designToast(err instanceof Error ? err.message : "Could not load data from the server.", "error");
    }
  }, []);

  // Supabase mode: run the request, then reload (also after a failure, so the screen shows what is really stored).
  const commit = useCallback(
    async <T,>(task: () => Promise<T>): Promise<T> => {
      try {
        return await task();
      } finally {
        await syncFromDb();
      }
    },
    [syncFromDb]
  );

  const dbIdOf = (challanId: string) => {
    const id = dbIdsRef.current[challanId];
    if (!id) throw new Error("This challan is still saving. Try again in a moment.");
    return id;
  };

  // Supabase mode loads from the API; mock mode syncs shared Discount Rules with School Admin via localStorage.
  useEffect(() => {
    if (backend) {
      // No data calls while a password change is forced (the APIs answer 403).
      if (session?.user.role === "accountant" && !session.mustChangePassword) void syncFromDb();
      return;
    }
    try {
      const rRaw = window.localStorage.getItem(AD_RULES_KEY);
      if (rRaw) setDiscountRules(JSON.parse(rRaw) as DiscountRuleConfig);
    } catch {
      // Ignore storage errors
    }
  }, [backend, session?.user.role, session?.mustChangePassword, syncFromDb]);

  const getStudent = useCallback(
    (studentId: string) => students.find((s) => s.id === studentId),
    [students]
  );

  const updateClassFee = useCallback(
    async (grade: string, patch: Omit<ClassFeeRule, "grade">) => {
      if (backend) {
        return commit(async () => {
          const classId = classIdsRef.current[grade];
          if (!classId) throw new Error(`No class found for ${grade}.`);
          await apiSaveFeeStructure(classId, patch);
        });
      }
      setClassFees((prev) => prev.map((f) => (f.grade === grade ? { ...f, ...patch } : f)));
    },
    [backend, commit]
  );

  const updateDiscountRules = useCallback(
    async (patch: Partial<DiscountRuleConfig>, nextLateFine?: number) => {
      const fine = typeof nextLateFine === "number" && nextLateFine >= 0 ? nextLateFine : undefined;
      if (backend) return commit(() => apiSaveRules(patch, fine));
      setDiscountRules((prev) => {
        const next = { ...prev, ...patch };
        try {
          window.localStorage.setItem(AD_RULES_KEY, JSON.stringify(next));
        } catch {
          // Ignore quota errors
        }
        return next;
      });
      if (fine !== undefined) setLateFinePKR(fine);
    },
    [backend, commit]
  );

  const addMonthlyActivity = useCallback(
    async (input: Omit<MonthlyActivityRule, "id">): Promise<number> => {
      if (backend) return commit(() => apiAddActivity(input));
      const newRule: MonthlyActivityRule = {
        ...input,
        id: `ACT-${Date.now()}`,
      };
      const matches = (c: FeeChallan) => {
        const st = students.find((s) => s.id === c.student_id);
        return c.month === input.month && (input.className === "All" || st?.className === input.className);
      };
      const updatedCount = challans.filter(matches).length;
      setMonthlyActivities((prev) => [newRule, ...prev]);
      setChallans((prev) =>
        prev.map((c) => {
          if (!matches(c)) return c;
          const nextCh: FeeChallan = {
            ...c,
            extraCharges: [...(c.extraCharges ?? []), { id: `${newRule.id}-${c.id}`, label: input.label, amount: input.amount }],
          };
          return { ...nextCh, status: deriveStatus(nextCh) };
        })
      );
      return updatedCount;
    },
    [backend, challans, commit, students]
  );

  const removeMonthlyActivity = useCallback(
    async (id: string) => {
      if (backend) return commit(() => apiRemoveActivity(id));
      const target = monthlyActivities.find((a) => a.id === id);
      setMonthlyActivities((prev) => prev.filter((a) => a.id !== id));
      if (!target) return;
      setChallans((prev) =>
        prev.map((c) => {
          const st = students.find((s) => s.id === c.student_id);
          const matchCls =
            target.className === "All" || st?.className === target.className;
          if (c.month === target.month && matchCls && c.extraCharges) {
            const nextCh: FeeChallan = {
              ...c,
              extraCharges: c.extraCharges.filter(
                (x) => !(x.label === target.label && x.amount === target.amount)
              ),
            };
            return { ...nextCh, status: deriveStatus(nextCh) };
          }
          return c;
        })
      );
    },
    [backend, commit, monthlyActivities, students]
  );

  const generateBulkChallans = useCallback(
    async (input: {
      month: string;
      dueDate: string;
      grades: string[];
      applyDiscounts: boolean;
      extraLabel?: string;
      extraAmount?: number;
      className?: string;
      admissionNos?: string[];
    }): Promise<number> => {
      if (backend) return (await commit(() => apiGenerateChallans(input))).count;
      const created: FeeChallan[] = [];
      students.forEach((s, idx) => {
        const grade = s.className.split("-")[0];
        if (!input.grades.includes(grade!)) return;
        if (input.className && s.className !== input.className) return;
        if (input.admissionNos && !input.admissionNos.includes(s.id)) return;
        const exists = challans.some(
          (c) => c.student_id === s.id && c.month === input.month
        );
        if (exists) return;
        const fee = classFees.find((f) => f.grade === grade);
        if (!fee) return;
        const autoExtras: ExtraChargeItem[] = monthlyActivities
          .filter(
            (a) =>
              a.month === input.month &&
              (a.className === "All" || a.className === s.className)
          )
          .map((a) => ({ id: `${a.id}-${s.id}`, label: a.label, amount: a.amount }));
        if (input.extraLabel?.trim() && (input.extraAmount ?? 0) > 0) {
          autoExtras.push({
            id: `ext-${Date.now()}-${idx}`,
            label: input.extraLabel.trim(),
            amount: input.extraAmount ?? 0,
          });
        }
        let discType: FeeDiscountType = "None";
        let discPct = 0;
        if (input.applyDiscounts) {
          if (s.discount.includes("Sibling")) {
            discType = "Sibling";
            discPct = discountRules.siblingSecondChildPct;
          } else if (s.discount.includes("Merit")) {
            discType = "Merit";
            discPct = discountRules.meritDefaultPct;
          } else if (s.discount.includes("Teacher")) {
            discType = "Teacher Child";
            discPct = discountRules.teacherChildPct;
          }
        }
        const ch: FeeChallan = {
          id: `CH-${input.month.slice(2, 4)}${input.month.slice(5, 7)}-${String(
            challans.length + created.length + 1
          ).padStart(2, "0")}`,
          school_id: "sch-1",
          campus_id: "cmp-1",
          session_id: "ses-2026-27",
          student_id: s.id,
          month: input.month,
          dueDate: input.dueDate,
          tuition: fee.tuition,
          activity: fee.activity,
          computer: fee.computer,
          extraCharges: autoExtras,
          discountType: discType,
          discountAmount: Math.round((fee.tuition * discPct) / 100),
          fine: 0,
          paid: 0,
          status: "Unpaid",
        };
        created.push({ ...ch, status: deriveStatus(ch) });
      });
      if (created.length > 0) setChallans((prev) => [...created, ...prev]);
      return created.length;
    },
    [backend, challans, classFees, commit, discountRules, monthlyActivities, students]
  );

  const customizeChallan = useCallback(
    async (
      challanId: string,
      patch: {
        discountType: FeeDiscountType;
        discountAmount: number;
        discountReason: string;
        extraCharges: ExtraChargeItem[];
        installmentCount: 1 | 2 | 3;
      }
    ) => {
      const c = challans.find((x) => x.id === challanId);
      if (!c) throw new Error("This voucher no longer exists. Refresh the page.");
      const draft: FeeChallan = {
        ...c,
        discountType: patch.discountType,
        discountAmount: Math.max(0, Math.round(patch.discountAmount)),
        discountReason: patch.discountReason.trim() || undefined,
        extraCharges: patch.extraCharges,
      };
      const tot = challanTotal(draft);
      let installments: InstallmentPlanItem[] | undefined = undefined;
      if (patch.installmentCount > 1 && tot >= patch.installmentCount) {
        const part = Math.floor(tot / patch.installmentCount);
        installments = Array.from({ length: patch.installmentCount }, (_, i) => ({
          id: `inst-${i + 1}`,
          label: `Installment ${i + 1} of ${patch.installmentCount}`,
          dueDate: addDaysISO(c.dueDate, i * 15),
          amount: i === patch.installmentCount - 1 ? tot - part * (patch.installmentCount - 1) : part,
          paid: 0,
          status: "Unpaid",
        }));
      }
      const finalCh: FeeChallan = { ...draft, installments };
      const next = { ...finalCh, status: deriveStatus(finalCh) };
      if (backend) return commit(() => apiCustomizeChallan(dbIdOf(challanId), next));
      setChallans((prev) => prev.map((x) => (x.id === challanId ? next : x)));
    },
    [backend, challans, commit]
  );

  // Receipt numbers for mock mode: several months can be saved before the list re-renders.
  const receiptSeq = useRef(0);
  const recordPayment = useCallback(
    async (input: {
      challan_id: string;
      amount: number;
      method: FeePayment["method"];
      date: string;
      reference?: string;
      applyLateFine?: boolean;
    }): Promise<FeePayment> => {
      const target = challans.find((c) => c.id === input.challan_id);
      if (!target || input.amount <= 0) throw new Error("This voucher no longer exists. Refresh the page.");
      const applyLateFine = input.applyLateFine !== false;
      const receipt: FeePayment = {
        // Supabase: receipt numbers are unique per school and this campus cannot see the others, so use a time-based number.
        id: backend ? `RC-${String(Date.now()).slice(-8)}` : `RC-${10044 + (receiptSeq.current = Math.max(payments.length, receiptSeq.current + 1))}`,
        school_id: "sch-1",
        campus_id: "cmp-1",
        session_id: "ses-2026-27",
        challan_id: target.id,
        student_id: target.student_id,
        date: input.date,
        amount: Math.round(input.amount),
        method: input.method,
        reference: input.reference?.trim() || undefined,
      };
      if (backend) {
        await commit(() => apiRecordPayment(dbIdOf(target.id), receipt, applyLateFine));
        return receipt;
      }
      setPayments((prev) => [receipt, ...prev]);
      setChallans((prev) =>
        prev.map((c) => {
          if (c.id !== target.id) return c;
          const fine = applyLateFine && !c.fine && input.date > nextDueDate(c, challanTotal(c)) ? lateFinePKR : c.fine;
          const nextCh: FeeChallan = { ...c, fine, paid: c.paid + receipt.amount };
          return { ...nextCh, status: deriveStatus(nextCh) };
        })
      );
      return receipt;
    },
    [backend, challans, commit, lateFinePKR, payments.length]
  );

  const attachProof = useCallback(
    async (receiptId: string, file: File) => {
      if (backend) {
        const path = await apiAttachProof(receiptId, file);
        setPayments((prev) => prev.map((p) => (p.id === receiptId ? { ...p, proofPath: path } : p)));
        return;
      }
      const { blob } = await prepareProofFile(file);
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result));
        r.onerror = () => reject(new Error("Could not read the file."));
        r.readAsDataURL(blob);
      });
      setPayments((prev) => prev.map((p) => (p.id === receiptId ? { ...p, proofPath: dataUrl } : p)));
    },
    [backend]
  );

  const removeProof = useCallback(
    async (receiptId: string) => {
      if (backend) await apiRemoveProof(receiptId);
      setPayments((prev) => prev.map((p) => (p.id === receiptId ? { ...p, proofPath: undefined } : p)));
    },
    [backend]
  );

  const proofUrl = useCallback(
    async (receiptId: string) => {
      const p = payments.find((x) => x.id === receiptId);
      if (!p?.proofPath) return null;
      return backend ? apiProofUrl(receiptId) : p.proofPath;
    },
    [backend, payments]
  );

  const markReminded = useCallback((studentId: string) => {
    setRemindedIds((prev) => ({ ...prev, [studentId]: dateChipDay(getAppToday()) }));
  }, []);

  /* ---- Staff Payroll actions ---- */
  const getStaff = useCallback(
    (staffId: string) => staff.find((s) => s.id === staffId),
    [staff]
  );

  const getStaffSalary = useCallback(
    (staffId: string) => staffSalaries.find((s) => s.staff_id === staffId),
    [staffSalaries]
  );

  const getStaffAttendanceTally = useCallback(
    (staffId: string, month: string): StaffAttendanceTally => {
      if (backend && dbStaffAtt[staffId]) return dbStaffAtt[staffId]!;
      const local = readLocalStaffAbsentCounts(month)[staffId];
      return local ?? { present: 0, late: 0, leave: 0, absent: 0 };
    },
    [backend, dbStaffAtt]
  );

  const updateStaffSalary = useCallback(
    async (staffId: string, patch: Omit<StaffSalaryConfig, "staff_id">) => {
      const nextCfg: StaffSalaryConfig = { staff_id: staffId, ...patch };
      if (backend) return commit(() => apiSaveStaffSalary(nextCfg));
      setStaffSalaries((prev) =>
        prev.some((s) => s.staff_id === staffId) ? prev.map((s) => (s.staff_id === staffId ? nextCfg : s)) : [...prev, nextCfg]
      );
    },
    [backend, commit]
  );

  const previewPayroll = useCallback(
    async (input: { month: string; roleFilter: string; useAttendanceDeductions: boolean }) =>
      backend ? apiPreviewPayroll({ month: input.month, role: input.roleFilter, useAttendanceDeductions: input.useAttendanceDeductions }) : null,
    [backend]
  );

  const generateMonthlyPayroll = useCallback(
    async (input: {
      month: string;
      roleFilter: string;
      useAttendanceDeductions: boolean;
    }): Promise<number> => {
      if (backend) return commit(() => apiGeneratePayroll({ month: input.month, role: input.roleFilter, useAttendanceDeductions: input.useAttendanceDeductions }));
      const localAtt = readLocalStaffAbsentCounts(input.month);
      const created: PayrollSlip[] = [];
      staff.forEach((s) => {
        if (s.status === "Inactive") return;
        if (input.roleFilter !== "all" && s.role !== input.roleFilter) return;
        if (payrollSlips.some((p) => p.staff_id === s.id && p.month === input.month)) return;
        const cfg = staffSalaries.find((x) => x.staff_id === s.id);
        if (!cfg) return;
        const tally = localAtt[s.id];
        const counted = input.useAttendanceDeductions ? tally : undefined;
        const { days: cutDaysCount, amount: attendanceDeduction } = salaryCut(counted, readSalaryRules(), cfg.baseSalary, cfg.workingDaysPerMonth);
        const absentDays = Math.min(counted?.absent ?? 0, cfg.workingDaysPerMonth);
        const netPayable = payslipNet({
          baseSalary: cfg.baseSalary,
          allowances: cfg.allowances,
          bonus: 0,
          attendanceDeduction,
          otherDeduction: cfg.defaultDeduction,
        });
        created.push({
          id: `PAY-${input.month.slice(2, 4)}${input.month.slice(5, 7)}-${String(
            payrollSlips.length + created.length + 1
          ).padStart(2, "0")}`,
          school_id: "sch-1",
          campus_id: "cmp-1",
          session_id: "ses-2026-27",
          staff_id: s.id,
          month: input.month,
          baseSalary: cfg.baseSalary,
          allowances: cfg.allowances,
          bonus: 0,
          workingDays: cfg.workingDaysPerMonth,
          absentDays,
          attendanceDeduction,
          otherDeduction: cfg.defaultDeduction,
          deductionNote: [cfg.defaultDeduction ? cfg.deductionType : "", cutNote(cutDaysCount, attendanceDeduction)].filter(Boolean).join(" · ") || undefined,
          netPayable,
          status: "Draft",
        });
      });
      if (created.length > 0) setPayrollSlips((prev) => [...created, ...prev]);
      return created.length;
    },
    [backend, commit, payrollSlips, staff, staffSalaries]
  );

  const customizePayslip = useCallback(
    async (
      slipId: string,
      patch: {
        baseSalary: number;
        allowances: number;
        bonus: number;
        workingDays: number;
        absentDays: number;
        attendanceDeduction: number;
        otherDeduction: number;
        deductionNote: string;
        status: "Draft" | "Approved";
      }
    ) => {
      const target = payrollSlips.find((p) => p.id === slipId);
      if (!target || target.status === "Paid") throw new Error("This payslip is already paid.");
      const next: PayrollSlip = {
        ...target,
        baseSalary: Math.max(0, Math.round(patch.baseSalary)),
        allowances: Math.max(0, Math.round(patch.allowances)),
        bonus: Math.max(0, Math.round(patch.bonus)),
        workingDays: Math.min(31, Math.max(1, Math.round(patch.workingDays))),
        absentDays: Math.max(0, Math.round(patch.absentDays)),
        attendanceDeduction: Math.max(0, Math.round(patch.attendanceDeduction)),
        otherDeduction: Math.max(0, Math.round(patch.otherDeduction)),
        deductionNote: patch.deductionNote.trim() || undefined,
        status: patch.status,
        netPayable: 0,
      };
      next.netPayable = payslipNet(next);
      if (backend) {
        return commit(async () => {
          const dbId = payrollDbIdsRef.current[slipId];
          if (!dbId) throw new Error("This payslip no longer exists. Refresh the page.");
          await apiUpdatePayslip(dbId, next);
        });
      }
      setPayrollSlips((prev) => prev.map((p) => (p.id === slipId ? next : p)));
    },
    [backend, commit, payrollSlips]
  );

  const markPayslipsPaid = useCallback(
    async (
      slipIds: string[],
      input: { method: PayrollPaymentMethod; paidDate: string; ref?: string }
    ): Promise<number> => {
      const targets = payrollSlips.filter((p) => slipIds.includes(p.id) && p.status !== "Paid");
      if (!targets.length) throw new Error("These payslips are already paid.");
      if (backend) {
        return commit(async () => {
          const dbIds = targets.map((t) => payrollDbIdsRef.current[t.id]).filter((x): x is string => Boolean(x));
          const n = await apiPayPayslips(dbIds, input);
          if (!n) throw new Error("Nothing was paid: these payslips were already paid or changed by someone else.");
          return n;
        });
      }
      const targetSet = new Set(targets.map((t) => t.id));
      const cleanRef = input.ref?.trim() || undefined;
      setPayrollSlips((prev) =>
        prev.map((p) =>
          targetSet.has(p.id)
            ? { ...p, status: "Paid", paidDate: input.paidDate, paymentMethod: input.method, paymentRef: cleanRef }
            : p
        )
      );
      return targets.length;
    },
    [backend, commit, payrollSlips]
  );

  const value = useMemo<AccountantContextValue>(
    () => ({
      students,
      formerStudents,
      bank,
      academicSession,
      loadState,
      classFees,
      discountRules,
      lateFinePKR,
      monthlyActivities,
      challans,
      payments,
      remindedIds,
      updateClassFee,
      updateDiscountRules,
      addMonthlyActivity,
      removeMonthlyActivity,
      generateBulkChallans,
      customizeChallan,
      recordPayment,
      attachProof,
      removeProof,
      proofUrl,
      markReminded,
      getStudent,
      staff,
      staffSalaries,
      payrollSlips,
      getStaff,
      getStaffSalary,
      getStaffAttendanceTally,
      updateStaffSalary,
      previewPayroll,
      generateMonthlyPayroll,
      customizePayslip,
      markPayslipsPaid,
    }),
    [
      addMonthlyActivity,
      students,
      formerStudents,
      bank,
      academicSession,
      loadState,
      previewPayroll,
      challans,
      classFees,
      customizeChallan,
      customizePayslip,
      discountRules,
      generateBulkChallans,
      generateMonthlyPayroll,
      getStaff,
      getStaffAttendanceTally,
      getStaffSalary,
      getStudent,
      lateFinePKR,
      markPayslipsPaid,
      markReminded,
      monthlyActivities,
      payments,
      payrollSlips,
      recordPayment,
      attachProof,
      removeProof,
      proofUrl,
      remindedIds,
      removeMonthlyActivity,
      staff,
      staffSalaries,
      updateClassFee,
      updateDiscountRules,
      updateStaffSalary,
    ]
  );

  return (
    <AccountantContext.Provider value={value}>
      {children}
    </AccountantContext.Provider>
  );
}

export function useAccountant() {
  const ctx = useContext(AccountantContext);
  if (!ctx) {
    throw new Error("useAccountant must be used inside <AccountantProvider>");
  }
  return ctx;
}
