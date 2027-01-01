import { apiFetch } from "@/lib/services/apiFetch";
import { sessionEnded } from "@/lib/services/sessionEnded";
import type {
  CampusBank,
  DiscountRuleConfig,
  ExtraChargeItem,
  FeeChallan,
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
import { fromDbId } from "@/lib/supabase/idMap";
import { compressImageFile } from "@/lib/utils/imageCompression";
import { mapStudentRows } from "./adminApi";
import type { ClassFeeRule, MonthlyActivityRule } from "./accountantStore";

/** Thin client for /api/accountant/* (+ students, classes, discount rules from /api/admin/*). Used by accountantStore only when the Supabase backend flag is on. */

type Row = Record<string, unknown>;
const num = (v: unknown) => Number(v ?? 0);
const str = (v: unknown) => (v == null ? "" : String(v));

async function call(method: string, url: string, body?: unknown): Promise<Row> {
  const res = await apiFetch(url, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: "same-origin",
  });
  if (res.status === 401) return sessionEnded();
  const json = (await res.json().catch(() => null)) as (Row & { error?: string }) | null;
  if (!res.ok || !json || json.ok !== true) throw new Error(json?.error ?? `Request failed (${res.status}).`);
  return json;
}

export interface StaffAttendanceTally {
  present: number;
  late: number;
  leave: number;
  absent: number;
}

export interface AccountantSnapshot {
  rules: DiscountRuleConfig | null;
  lateFinePKR: number;
  students: Student[];
  /** Students who left the school but still appear on vouchers. */
  formerStudents: Student[];
  bank: CampusBank | null;
  /** The school's academic session, or null when it has none. */
  session: { name: string; term: string; startDate: string; endDate: string } | null;
  classFees: ClassFeeRule[];
  /** grade -> one class row id; the fee structure is stored per grade. */
  classIds: Record<string, string>;
  activities: MonthlyActivityRule[];
  /** `id` = challan number; `dbIds[id]` = row uuid. */
  challans: FeeChallan[];
  dbIds: Record<string, string>;
  payments: FeePayment[];
  staff: PayrollStaffMember[];
  staffSalaries: StaffSalaryConfig[];
  payrollSlips: PayrollSlip[];
  /** `id` = slip_no; `payrollDbIds[id]` = row uuid. */
  payrollDbIds: Record<string, string>;
  staffAttendanceByStaff: Record<string, StaffAttendanceTally>;
}

const ROLE_LABEL: Record<string, PayrollStaffRole> = {
  teacher: "Teacher",
  admin: "School Admin",
  accountant: "Accountant",
};

const GRADE_ORDER = ["Playgroup", "Nursery", "Prep", "KG", "Class One", "Class Two", "Class Three", "Class Four", "Class Five", "Class Six", "Class Seven", "Class Eight", "Class Nine", "Class Ten"];
const rank = (g: string) => { const k = GRADE_ORDER.indexOf(g); return k < 0 ? GRADE_ORDER.length : k; };

export async function apiFetchAccountant(payrollMonth?: string): Promise<AccountantSnapshot> {
  const payrollUrl = payrollMonth
    ? `/api/accountant/payroll?month=${encodeURIComponent(payrollMonth)}`
    : "/api/accountant/payroll";
  // With the Fees module switched off the fee APIs answer 403; the portal then shows no fee data.
  const off = (empty: Row) => (err: unknown) => {
    if (err instanceof Error && /turned off for your school/.test(err.message)) return empty;
    throw err;
  };
  const [r, s, c, a, ch, p, pr, se] = await Promise.all([
    call("GET", "/api/admin/discount-rules"),
    call("GET", "/api/admin/students"),
    call("GET", "/api/admin/classes"),
    call("GET", "/api/accountant/activities").catch(off({ activities: [] })),
    call("GET", "/api/accountant/challans").catch(off({ challans: [] })),
    call("GET", "/api/accountant/payments").catch(off({ payments: [] })),
    // Only a switched-off module may read as empty; any other failure must surface, not show PKR 0.
    call("GET", payrollUrl).catch(off({
      staff: [],
      salaries: [],
      slips: [],
      attendanceByStaff: {},
    })),
    call("GET", "/api/admin/session").catch(() => ({ session: null }) as Row),
  ]);
  const ses = se.session as Row | null;

  const rr = r.rules as Row | null;
  const rules: DiscountRuleConfig | null = rr
    ? {
        school_id: fromDbId(str(rr.school_id)) as string,
        campus_id: fromDbId(str(rr.campus_id)) as string,
        siblingSecondChildPct: num(rr.sibling_second_child_pct),
        siblingThirdPlusPct: num(rr.sibling_third_plus_pct),
        teacherChildPct: num(rr.teacher_child_pct),
        meritDefaultPct: num(rr.merit_default_pct),
        referenceDefaultPct: num(rr.reference_default_pct),
        referenceMaxPct: num(rr.reference_max_pct),
        customMaxPct: num(rr.custom_max_pct),
        requireReasonForCustomAndRef: Boolean(rr.require_reason_for_custom_and_ref),
      }
    : null;

  const classFees: ClassFeeRule[] = [];
  const classIds: Record<string, string> = {};
  for (const x of (c.classes as Row[]).slice().sort((m, n) => rank(str(m.grade)) - rank(str(n.grade)))) {
    const grade = str(x.grade);
    if (classIds[grade]) continue;
    classIds[grade] = str(x.id);
    classFees.push({ grade, tuition: num(x.tuition_pkr), activity: num(x.activity_pkr), computer: num(x.computer_pkr) });
  }

  const activities: MonthlyActivityRule[] = (a.activities as Row[]).map((x) => ({
    id: str(x.id),
    month: str(x.billing_month),
    className: str(x.target_class),
    label: str(x.label),
    amount: num(x.amount_pkr),
  }));

  const dbIds: Record<string, string> = {};
  const challans: FeeChallan[] = (ch.challans as Row[]).map((x) => {
    const id = str(x.challan_no);
    dbIds[id] = str(x.id);
    const inst = (x.installments ?? []) as InstallmentPlanItem[];
    return {
      id,
      school_id: fromDbId(str(x.school_id)) as string,
      campus_id: fromDbId(str(x.campus_id)) as string,
      session_id: "ses-2026-27",
      student_id: str((x.students as Row | null)?.admission_no),
      month: str(x.billing_month),
      dueDate: str(x.due_date),
      tuition: num(x.tuition_pkr),
      activity: num(x.activity_pkr),
      computer: num(x.computer_pkr),
      extraCharges: (x.extra_charges ?? []) as ExtraChargeItem[],
      discountType: str(x.discount_type) as FeeChallan["discountType"],
      discountReason: x.discount_reason ? str(x.discount_reason) : undefined,
      discountAmount: num(x.discount_amount_pkr),
      fine: num(x.fine_pkr),
      installments: inst.length ? inst : undefined,
      paid: num(x.paid_pkr),
      status: str(x.status) as FeeChallan["status"],
    };
  });

  const students = mapStudentRows(s.students as Row[]).map((x) => ({ ...x, attendancePct: x.attendancePct ?? 100 }));
  const known = new Set(students.map((x) => x.id));
  const formerStudents: Student[] = [];
  for (const x of ch.challans as Row[]) {
    const st = x.students as Row | null;
    const id = str(st?.admission_no);
    if (!st || !id || known.has(id)) continue;
    known.add(id);
    formerStudents.push({
      id,
      school_id: fromDbId(str(x.school_id)) as string,
      campus_id: fromDbId(str(x.campus_id)) as string,
      session_id: "ses-2026-27",
      roll: num(st.roll_no),
      name: str(st.full_name),
      className: str(st.class_name),
      guardianName: str(st.guardian_name),
      guardianPhone: str(st.guardian_phone),
      attendancePct: 100,
      discount: "None",
    });
  }

  const studentByChallan = new Map(challans.map((k) => [dbIds[k.id], k.student_id]));
  const payments: FeePayment[] = (p.payments as Row[]).map((x) => ({
    by: str((x.recorder as Row | null)?.full_name) || undefined,
    reference: x.reference ? str(x.reference) : undefined,
    proofPath: x.proof_path ? str(x.proof_path) : undefined,
    id: str(x.receipt_no),
    school_id: fromDbId(str(x.school_id)) as string,
    campus_id: fromDbId(str(x.campus_id)) as string,
    session_id: "ses-2026-27",
    challan_id: str((x.fee_challans as Row | null)?.challan_no),
    student_id: studentByChallan.get(str(x.challan_id)) ?? "",
    date: str(x.paid_date),
    amount: num(x.amount_pkr),
    method: str(x.method) as FeePayment["method"],
  }));

  const staff: PayrollStaffMember[] = ((pr.staff as Row[]) ?? []).map((x) => ({
    id: str(x.id),
    school_id: fromDbId(str(x.school_id)) as string,
    campus_id: fromDbId(str(x.campus_id)) as string,
    name: str(x.full_name),
    email: str(x.email),
    phone: str(x.phone),
    role: ROLE_LABEL[str(x.role)] ?? "Teacher",
    assignment: str(x.assignment) || str(x.title) || "Campus Staff",
    status: x.is_active === false ? "Inactive" : "Active",
  }));

  const salMap = new Map<string, Row>(((pr.salaries as Row[]) ?? []).map((x) => [str(x.staff_id), x]));
  // Only saved salary structures: staff without one show as "Not set".
  const staffSalaries: StaffSalaryConfig[] = staff.flatMap((st) => {
    const row = salMap.get(st.id);
    if (!row) return [];
    return [{
      staff_id: st.id,
      baseSalary: num(row.base_salary_pkr),
      allowances: num(row.allowances_pkr),
      defaultDeduction: num(row.default_deduction_pkr),
      deductionType: row.deduction_type ? String(row.deduction_type) : undefined,
      workingDaysPerMonth: num(row.working_days_per_month) || 26,
      bankName: str(row.bank_name),
      bankAccount: str(row.bank_account),
    }];
  });

  const payrollDbIds: Record<string, string> = {};
  const payrollSlips: PayrollSlip[] = ((pr.slips as Row[]) ?? []).map((x) => {
    const id = str(x.slip_no);
    payrollDbIds[id] = str(x.id);
    return {
      id,
      school_id: fromDbId(str(x.school_id)) as string,
      campus_id: fromDbId(str(x.campus_id)) as string,
      session_id: "ses-2026-27",
      staff_id: str(x.staff_id),
      month: str(x.payroll_month),
      baseSalary: num(x.base_salary_pkr),
      allowances: num(x.allowances_pkr),
      bonus: num(x.bonus_pkr),
      workingDays: num(x.working_days) || 26,
      absentDays: num(x.absent_days),
      attendanceDeduction: num(x.attendance_deduction_pkr),
      otherDeduction: num(x.other_deduction_pkr),
      deductionNote: x.deduction_note ? str(x.deduction_note) : undefined,
      netPayable: num(x.net_payable_pkr),
      status: str(x.status) as PayrollStatus,
      paidDate: x.paid_date ? str(x.paid_date) : undefined,
      paymentMethod: x.payment_method ? (str(x.payment_method) as PayrollPaymentMethod) : undefined,
      paymentRef: x.payment_ref ? str(x.payment_ref) : undefined,
    };
  });

  const staffAttendanceByStaff = (pr.attendanceByStaff ?? {}) as Record<string, StaffAttendanceTally>;

  return {
    rules,
    lateFinePKR: rr ? num(rr.late_fine_pkr) : 500,
    students,
    formerStudents,
    bank: (ch.bank as CampusBank | null) ?? null,
    session: ses ? { name: str(ses.name), term: str(ses.term), startDate: str(ses.start_date), endDate: str(ses.end_date) } : null,
    classFees,
    classIds,
    activities,
    challans,
    dbIds,
    payments,
    staff,
    staffSalaries,
    payrollSlips,
    payrollDbIds,
    staffAttendanceByStaff,
  };
}

export async function apiSaveFeeStructure(classId: string, fee: Omit<ClassFeeRule, "grade">): Promise<void> {
  await call("PATCH", "/api/admin/classes", { class_id: classId, tuition_pkr: fee.tuition, activity_pkr: fee.activity, computer_pkr: fee.computer });
}

export async function apiAddActivity(x: Omit<MonthlyActivityRule, "id">): Promise<number> {
  const r = await call("POST", "/api/accountant/activities", { billing_month: x.month, target_class: x.className, label: x.label, amount_pkr: x.amount });
  return num(r.updatedChallansCount);
}

export async function apiRemoveActivity(id: string): Promise<void> {
  await call("DELETE", `/api/accountant/activities?id=${encodeURIComponent(id)}`);
}

export async function apiGenerateChallans(x: { month: string; dueDate: string; grades: string[]; applyDiscounts: boolean; extraLabel?: string; extraAmount?: number; className?: string; admissionNos?: string[] }): Promise<{ count: number; skippedGrades: string[] }> {
  const r = await call("POST", "/api/accountant/challans", { billing_month: x.month, due_date: x.dueDate, grades: x.grades, class_name: x.className, admission_nos: x.admissionNos, apply_discounts: x.applyDiscounts, extra_label: x.extraLabel ?? "", extra_amount_pkr: x.extraAmount ?? 0 });
  return { count: num(r.generatedCount), skippedGrades: (r.skippedGrades ?? []) as string[] };
}

export async function apiCustomizeChallan(dbId: string, c: FeeChallan): Promise<void> {
  await call("PATCH", "/api/accountant/challans", {
    id: dbId,
    discount_type: c.discountType,
    discount_amount_pkr: c.discountAmount,
    discount_reason: c.discountReason ?? null,
    extra_charges: c.extraCharges ?? [],
    installments: c.installments ?? [],
  });
}

export async function apiRecordPayment(dbId: string, p: FeePayment, applyLateFine: boolean): Promise<void> {
  await call("POST", "/api/accountant/payments", { challan_id: dbId, amount_pkr: p.amount, method: p.method, paid_date: p.date, receipt_no: p.id, reference: p.reference ?? null, apply_late_fine: applyLateFine });
}

/** Max stored size of a payment proof (the receipts bucket limit). */
export const PROOF_MAX_BYTES = 500 * 1024;

/** Turns the picked file into something the receipts bucket accepts: images become compact WebP/JPG, PDFs must already be small. */
export async function prepareProofFile(file: File): Promise<{ blob: Blob; mime: string; ext: string }> {
  if (file.type === "application/pdf") {
    if (file.size > PROOF_MAX_BYTES) throw new Error("PDF is too large (max 500 KB). Use a screenshot instead.");
    return { blob: file, mime: file.type, ext: "pdf" };
  }
  if (!file.type.startsWith("image/")) throw new Error("Choose a screenshot (PNG, JPG, WebP) or a small PDF.");
  const out = await compressImageFile(file, "voucher-receipt");
  const blob = await (await fetch(out.dataUrl)).blob();
  if (blob.size > PROOF_MAX_BYTES) throw new Error("Image is still too large after compression (max 500 KB).");
  return { blob, mime: out.mimeType, ext: out.mimeType === "image/webp" ? "webp" : "jpg" };
}

/** Uploads the proof to the receipts bucket and attaches it to the payment. Returns the stored path. */
export async function apiAttachProof(receiptNo: string, file: File): Promise<string> {
  const { blob, mime, ext } = await prepareProofFile(file);
  const form = new FormData();
  form.set("bucket", "receipts");
  form.set("file", new File([blob], `proof.${ext}`, { type: mime }));
  const up = await fetch("/api/storage/upload", { method: "POST", body: form, credentials: "same-origin" });
  const upJson = (await up.json().catch(() => null)) as { ok?: boolean; error?: string; path?: string } | null;
  if (!up.ok || !upJson?.ok || !upJson.path) throw new Error(upJson?.error ?? `Upload failed (${up.status}).`);
  await call("POST", "/api/accountant/payments/proof", { receipt_no: receiptNo, path: upJson.path });
  return upJson.path;
}

export async function apiProofUrl(receiptNo: string): Promise<string | null> {
  const r = await call("GET", `/api/accountant/payments/proof?receiptNo=${encodeURIComponent(receiptNo)}`);
  return r.url ? str(r.url) : null;
}

export async function apiRemoveProof(receiptNo: string): Promise<void> {
  await call("DELETE", `/api/accountant/payments/proof?receiptNo=${encodeURIComponent(receiptNo)}`);
}

export async function apiSaveStaffSalary(cfg: StaffSalaryConfig): Promise<void> {
  await call("PATCH", "/api/accountant/payroll/salaries", {
    staff_id: cfg.staff_id,
    base_salary_pkr: cfg.baseSalary,
    allowances_pkr: cfg.allowances,
    default_deduction_pkr: cfg.defaultDeduction,
    working_days_per_month: cfg.workingDaysPerMonth,
    bank_name: cfg.bankName,
    bank_account: cfg.bankAccount,
    deduction_type: cfg.deductionType ?? "",
  });
}

export interface PayrollPreview {
  eligible: number;
  newCount: number;
  totalNet: number;
  withoutSalary: string[];
}

const ROLE_API: Record<string, string> = { all: "all", Teacher: "teacher", "School Admin": "admin", Accountant: "accountant", Support: "support" };

export async function apiPreviewPayroll(x: { month: string; role: string; useAttendanceDeductions: boolean }): Promise<PayrollPreview> {
  const r = await call("POST", "/api/accountant/payroll", { payroll_month: x.month, role: ROLE_API[x.role] ?? "all", use_attendance_deductions: x.useAttendanceDeductions, dry_run: true });
  return { eligible: num(r.eligible), newCount: num(r.newCount), totalNet: num(r.totalNet), withoutSalary: (r.withoutSalary ?? []) as string[] };
}

export async function apiGeneratePayroll(x: { month: string; role: string; useAttendanceDeductions: boolean }): Promise<number> {
  const r = await call("POST", "/api/accountant/payroll", {
    payroll_month: x.month,
    role: ROLE_API[x.role] ?? "all",
    use_attendance_deductions: x.useAttendanceDeductions,
  });
  return num(r.generatedCount);
}

export async function apiUpdatePayslip(dbId: string, s: PayrollSlip): Promise<void> {
  await call("PATCH", "/api/accountant/payroll", {
    action: "update",
    id: dbId,
    base_salary_pkr: s.baseSalary,
    allowances_pkr: s.allowances,
    bonus_pkr: s.bonus,
    working_days: s.workingDays,
    absent_days: s.absentDays,
    attendance_deduction_pkr: s.attendanceDeduction,
    other_deduction_pkr: s.otherDeduction,
    deduction_note: s.deductionNote ?? null,
    status: s.status,
  });
}

export async function apiPayPayslips(
  dbIds: string[],
  input: { method: PayrollPaymentMethod; paidDate: string; ref?: string }
): Promise<number> {
  const r = await call("PATCH", "/api/accountant/payroll", {
    action: "pay",
    ids: dbIds,
    payment_method: input.method,
    paid_date: input.paidDate,
    payment_ref: input.ref ?? null,
  });
  return num(r.paidCount);
}
