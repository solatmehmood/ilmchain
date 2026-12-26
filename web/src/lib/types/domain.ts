/* =====================================================================
   Ilmchain Strict Domain Types (Multi-Tenant · Multi-Campus · Multi-Session)
   Every operational entity includes school_id, campus_id, and session_id
   so swapping the mock service layer to Supabase + PostgreSQL RLS is seamless.
   ===================================================================== */

export type Role =
  | "superadmin"
  | "group"
  | "admin"
  | "accountant"
  | "teacher"
  | "parent";

export type BillingState = "Trial" | "Active" | "Grace" | "Locked";

export type LockoutMode = "blur" | "force_signout";

export type PlanTier = "Starter" | "Growth" | "Enterprise";

export type FeatureKey =
  | "campuses"
  | "students"
  | "siblings"
  | "attendance"
  | "online"
  | "diary"
  | "testsched"
  | "testreports"
  | "exams"
  | "fees"
  | "expenses"
  | "ptm"
  | "complaints"
  | "guides"
  | "syllabus"
  | "timetable"
  | "assistant";

export interface EnabledRoles {
  admin: true; // Required
  teacher: true; // Required
  group: boolean; // School Owner (auto-enabled on Multi-Campus)
  accountant: boolean; // When false, Class Fee Setup unlocks in School Admin
  parent: boolean; // Parent / Student portal
}

export interface AcademicSession {
  id: string;
  name: string; // e.g. "2026–27"
  term: string; // e.g. "Term 2"
  startDate: string;
  endDate: string;
  isDefault: boolean;
}

export interface Campus {
  id: string;
  school_id: string;
  slug: string; // e.g. "campus-1"
  name: string; // e.g. "Campus 1 — DHA"
  city: string;
  headName: string;
  studentsCount: number;
  staffCount: number;
  features: Partial<Record<FeatureKey, boolean>>;
}

export interface School {
  id: string;
  slug: string; // e.g. "beacons"
  name: string; // e.g. "Beaconwood Academy"
  city: string;
  country: string;
  address?: string;
  principalEmail: string;
  /** School Owner's name and phone, kept on their account. */
  ownerName?: string;
  ownerPhone?: string;
  plan: PlanTier;
  monthlyFeePKR: number;
  billingCycle?: "monthly" | "yearly";
  onTrial?: boolean;
  /** Locked by the Super Admin, not by an unpaid date. */
  manualLock?: boolean;
  studentLimit: number | null;
  status: BillingState;
  lockoutMode: LockoutMode;
  accentColor: string;
  logoUrl?: string;
  assistantName?: string; // Custom per-school AI chatbot name (defaults to "Mushir")
  enabledRoles: EnabledRoles;
  features: Record<FeatureKey, boolean>;
  campuses: Campus[];
  createdAt: string;
  nextInvoiceDate: string;
  trialEndsAt?: string;
  /** School-wide student total used by Super Admin (design-preview parity). */
  studentsCount?: number;
  /** Approximate student count typed by the Super Admin (Supabase mode); never used for KPI totals. */
  expectedStudents?: number;
  /* ---- Super Admin billing extras (optional so tenant mocks stay valid) ---- */
  paymentMethod?: string;
  invoices?: SchoolInvoice[];
  activityLog?: SchoolActivity[];
  /** Set when the principal's credentials email bounced (Supabase mode). */
  credentialsBounce?: { reason: string; at: string };
  /** Per-school grace window that overrides the platform default */
  graceOverride?: { days: number; reason: string };
  /** Server-computed last day of Grace (Supabase mode, school users). */
  graceUntil?: string;
}

export interface SchoolInvoice {
  id: string; // e.g. "INV-2026-12-0007"
  period: string; // "2026-12"
  issued: string; // ISO date — also the due date (First-Payment Anniversary)
  amount: number; // PKR
  paidOn?: string; // ISO date when paid
}

export interface SchoolActivity {
  date: string; // ISO date
  text: string;
  by: string;
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  phone: string;
  avatarUrl?: string;
  role: Role; // Immutable in Profile self-edit
  school_id: string | null; // Immutable in Profile self-edit
  campus_id: string | null; // Immutable in Profile self-edit
  title: string;
}

export interface Student {
  id: string;
  school_id: string;
  campus_id: string;
  session_id: string;
  roll: number;
  name: string;
  photoUrl?: string;
  className: string;
  guardianName: string;
  guardianPhone: string;
  guardianEmail?: string;
  familyId?: string;
  discount: string;
  concessionType?: FeeDiscountType;
  concessionValue?: number;
  concessionUnit?: "pct" | "pkr";
  concessionNote?: string; // e.g. Teacher name or Reference name set at admission
  attendancePct: number;
}

export type FeeDiscountType =
  | "None"
  | "Sibling"
  | "Merit"
  | "Teacher Child"
  | "Reference"
  | "Custom";

export interface DiscountRuleConfig {
  school_id: string;
  campus_id: string;
  siblingSecondChildPct: number; // e.g. 10
  siblingThirdPlusPct: number; // e.g. 15
  teacherChildPct: number; // e.g. 50
  meritDefaultPct: number; // e.g. 15
  referenceDefaultPct: number; // e.g. 10
  referenceMaxPct: number; // e.g. 25
  customMaxPct: number; // e.g. 30
  requireReasonForCustomAndRef: boolean;
}

export interface ExtraChargeItem {
  id: string;
  label: string; // e.g. "Sports Week", "Annual Day", "Field Trip"
  amount: number; // PKR
}

export interface InstallmentPlanItem {
  id: string;
  label: string; // e.g. "Installment 1 of 2"
  dueDate: string;
  amount: number; // PKR
  paid: number;
  status: "Paid" | "Partial" | "Unpaid" | "Overdue";
}

export interface FeeChallan {
  id: string;
  school_id: string;
  campus_id: string;
  session_id: string;
  student_id: string;
  month: string; // "2026-12"
  dueDate: string;
  tuition: number;
  activity: number;
  computer: number;
  extraCharges?: ExtraChargeItem[];
  discountType?: FeeDiscountType;
  discountReason?: string; // e.g. reference name or custom concession note
  discountAmount: number;
  fine: number;
  installments?: InstallmentPlanItem[];
  paid: number;
  status: "Paid" | "Partial" | "Unpaid" | "Overdue";
}

export interface FeePayment {
  id: string;
  school_id: string;
  campus_id: string;
  session_id: string;
  challan_id: string;
  student_id: string;
  date: string;
  amount: number;
  method: "Bank Transfer" | "Cash" | "Online (1Link)" | "Card" | "Cheque";
  /** Name of the user who recorded the payment (database rows only). */
  by?: string;
  reference?: string;
  /** Optional payment screenshot: storage path (database) or data URL (mock). */
  proofPath?: string;
}

/** Fee-collection bank account of a campus, printed on fee vouchers. */
export interface CampusBank {
  name: string;
  title: string;
  accountNo: string;
}

export type PayrollStatus = "Draft" | "Approved" | "Paid";
export type PayrollPaymentMethod = "Bank Transfer" | "Cash" | "Cheque";
export type PayrollStaffRole = "Teacher" | "School Admin" | "Accountant" | "Support";

export interface PayrollStaffMember {
  id: string;
  school_id: string;
  campus_id: string;
  name: string;
  email: string;
  phone: string;
  role: PayrollStaffRole;
  assignment: string;
  status: "Active" | "On Leave" | "Inactive";
}

export interface StaffSalaryConfig {
  staff_id: string;
  baseSalary: number;
  allowances: number;
  defaultDeduction: number;
  /** What the default deduction is for (mock mode; no database column yet). */
  deductionType?: string;
  workingDaysPerMonth: number;
  bankName: string;
  bankAccount: string;
}

export interface PayrollSlip {
  id: string; // slip_no e.g. "PAY-2612-01"
  school_id: string;
  campus_id: string;
  session_id: string;
  staff_id: string;
  month: string; // "YYYY-MM"
  baseSalary: number;
  allowances: number;
  bonus: number;
  workingDays: number;
  absentDays: number;
  attendanceDeduction: number;
  otherDeduction: number;
  deductionNote?: string;
  netPayable: number;
  status: PayrollStatus;
  paidDate?: string;
  paymentMethod?: PayrollPaymentMethod;
  paymentRef?: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  detail: string;
  time: string;
  tone: "blue" | "amber" | "red" | "green";
  read: boolean;
  targetRoute?: string;
}

export interface BackgroundPreset {
  id: string;
  name: string;
  hex: string;
}

export const BACKGROUND_PRESETS: BackgroundPreset[] = [
  { id: "slate-mist", name: "Slate Mist", hex: "#F4F6F9" },
  { id: "warm-ivory", name: "Warm Ivory", hex: "#FAF8F5" },
  { id: "cool-sage", name: "Cool Sage", hex: "#F2F6F4" },
  { id: "soft-sky", name: "Soft Sky", hex: "#F1F5FA" },
];

export const SCHOOL_ACCENT_PRESETS: BackgroundPreset[] = [
  { id: "classic-navy", name: "Classic Navy", hex: "#162B4D" },
  { id: "royal-emerald", name: "Royal Emerald", hex: "#065F46" },
  { id: "oxford-crimson", name: "Oxford Crimson", hex: "#7F1D1D" },
  { id: "deep-indigo", name: "Deep Indigo", hex: "#312E81" },
];

// ---- Syllabus + timetable (migration 202612240001) ----
export interface ClassSubject {
  id: string;
  classId: string;
  subject: string;
  teacherId: string | null;
  teacherName?: string;
}

export interface TimetablePeriod {
  id: string;
  position: number;
  label: string;
  start: string; // HH:MM
  end: string; // HH:MM
  isBreak: boolean;
  campusId?: string;
}

export interface TimetableSlot {
  id: string;
  classId: string;
  day: number; // 1 = Mon … 6 = Sat
  periodId: string;
  classSubjectId: string;
}

export interface SyllabusTopic {
  id: string;
  classSubjectId: string;
  term: string;
  unit: string;
  title: string;
  position: number;
}

export interface TopicProgress {
  topicId: string;
  coveredOn: string; // YYYY-MM-DD
  coveredBy: string | null;
  note?: string;
}
