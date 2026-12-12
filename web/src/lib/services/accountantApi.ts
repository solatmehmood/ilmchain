import type { DiscountRuleConfig, ExtraChargeItem, FeeChallan, FeePayment, InstallmentPlanItem, Student } from "@/lib/types/domain";
import { fromDbId } from "@/lib/supabase/idMap";
import { mapStudentRows } from "./adminApi";
import type { ClassFeeRule, MonthlyActivityRule } from "./accountantStore";

/** Thin client for /api/accountant/* (+ students, classes, discount rules from /api/admin/*). Used by accountantStore only when the Supabase backend flag is on. */

type Row = Record<string, unknown>;
const num = (v: unknown) => Number(v ?? 0);
const str = (v: unknown) => (v == null ? "" : String(v));

async function call(method: string, url: string, body?: unknown): Promise<Row> {
  const res = await fetch(url, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: "same-origin",
  });
  const json = (await res.json().catch(() => null)) as (Row & { error?: string }) | null;
  if (!res.ok || !json || json.ok !== true) throw new Error(json?.error ?? `Request failed (${res.status}).`);
  return json;
}

export interface AccountantSnapshot {
  rules: DiscountRuleConfig | null;
  lateFinePKR: number;
  students: Student[];
  classFees: ClassFeeRule[];
  /** grade -> one class row id; the fee structure is stored per grade. */
  classIds: Record<string, string>;
  activities: MonthlyActivityRule[];
  /** `id` = challan number; `dbIds[id]` = row uuid. */
  challans: FeeChallan[];
  dbIds: Record<string, string>;
  payments: FeePayment[];
}

const GRADE_ORDER = ["Playgroup", "Nursery", "Prep", "KG", "Class One", "Class Two", "Class Three", "Class Four", "Class Five", "Class Six", "Class Seven", "Class Eight", "Class Nine", "Class Ten"];
const rank = (g: string) => { const k = GRADE_ORDER.indexOf(g); return k < 0 ? GRADE_ORDER.length : k; };

export async function apiFetchAccountant(): Promise<AccountantSnapshot> {
  const [r, s, c, a, ch, p] = await Promise.all([
    call("GET", "/api/admin/discount-rules"),
    call("GET", "/api/admin/students"),
    call("GET", "/api/admin/classes"),
    call("GET", "/api/accountant/activities"),
    call("GET", "/api/accountant/challans"),
    call("GET", "/api/accountant/payments"),
  ]);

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

  const payments: FeePayment[] = (p.payments as Row[]).map((x) => ({
    id: str(x.receipt_no),
    school_id: fromDbId(str(x.school_id)) as string,
    campus_id: fromDbId(str(x.campus_id)) as string,
    session_id: "ses-2026-27",
    challan_id: str((x.fee_challans as Row | null)?.challan_no),
    student_id: challans.find((k) => dbIds[k.id] === str(x.challan_id))?.student_id ?? "",
    date: str(x.paid_date),
    amount: num(x.amount_pkr),
    method: str(x.method) as FeePayment["method"],
  }));

  return { rules, lateFinePKR: rr ? num(rr.late_fine_pkr) : 500, students: mapStudentRows(s.students as Row[]), classFees, classIds, activities, challans, dbIds, payments };
}

export async function apiSaveFeeStructure(classId: string, fee: Omit<ClassFeeRule, "grade">): Promise<void> {
  await call("PATCH", "/api/admin/classes", { class_id: classId, tuition_pkr: fee.tuition, activity_pkr: fee.activity, computer_pkr: fee.computer });
}

export async function apiAddActivity(x: Omit<MonthlyActivityRule, "id">): Promise<void> {
  await call("POST", "/api/accountant/activities", { billing_month: x.month, target_class: x.className, label: x.label, amount_pkr: x.amount });
}

export async function apiRemoveActivity(id: string): Promise<void> {
  await call("DELETE", `/api/accountant/activities?id=${encodeURIComponent(id)}`);
}

export async function apiGenerateChallans(x: { month: string; dueDate: string; grades: string[]; applyDiscounts: boolean; extraLabel?: string; extraAmount?: number }): Promise<void> {
  await call("POST", "/api/accountant/challans", { billing_month: x.month, due_date: x.dueDate, grades: x.grades, apply_discounts: x.applyDiscounts, extra_label: x.extraLabel ?? "", extra_amount_pkr: x.extraAmount ?? 0 });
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

export async function apiRecordPayment(dbId: string, p: FeePayment): Promise<void> {
  await call("POST", "/api/accountant/payments", { challan_id: dbId, amount_pkr: p.amount, method: p.method, paid_date: p.date, receipt_no: p.id });
}
