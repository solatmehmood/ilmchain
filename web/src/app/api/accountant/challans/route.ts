import {
  apiError,
  apiOk,
  isValidIsoDate,
  parseJsonBody,
  requireApiAuth,
} from "@/lib/supabase/apiGuard";
import { MOCK_CHALLANS } from "@/lib/services/mockData";

const ALLOWED_STATUSES = new Set(["Paid", "Partial", "Unpaid", "Overdue"]);
const ALLOWED_DISCOUNTS = new Set([
  "None",
  "Sibling",
  "Merit",
  "Teacher Child",
  "Reference",
  "Custom",
]);

interface ExtraChargeInput {
  id: string;
  label: string;
  amount: number;
}

interface InstallmentInput {
  id: string;
  label: string;
  dueDate: string;
  amount: number;
  paid?: number;
  status?: "Paid" | "Partial" | "Unpaid" | "Overdue";
}

export async function GET(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["accountant", "admin", "group"],
    allowMockRead: true,
  });
  if (!guard.ok) return guard.response;

  const url = new URL(request.url);
  const monthFilter = url.searchParams.get("month");
  const statusFilter = url.searchParams.get("status");
  const studentId = url.searchParams.get("studentId");
  const campusFilter = url.searchParams.get("campusId");

  if (guard.mode === "mock") {
    let rows = MOCK_CHALLANS;
    if (monthFilter) rows = rows.filter((c) => c.month === monthFilter);
    if (statusFilter && ALLOWED_STATUSES.has(statusFilter)) {
      rows = rows.filter((c) => c.status === statusFilter);
    }
    if (studentId) rows = rows.filter((c) => c.student_id === studentId);
    return apiOk({ mode: "mock", challans: rows });
  }

  const schoolId = guard.profile.school_id;
  if (!schoolId) return apiError("No school scope assigned.", 400);

  let query = guard.supabase
    .from("fee_challans")
    .select(
      "*, students(id, admission_no, full_name, class_name, guardian_name, guardian_phone)"
    )
    .eq("school_id", schoolId)
    .order("created_at", { ascending: false });

  if (guard.profile.role === "group") {
    if (campusFilter) query = query.eq("campus_id", campusFilter);
  } else {
    if (!guard.profile.campus_id) return apiError("Campus scope missing.", 403);
    query = query.eq("campus_id", guard.profile.campus_id);
  }

  if (monthFilter) query = query.eq("billing_month", monthFilter);
  if (statusFilter && ALLOWED_STATUSES.has(statusFilter)) {
    query = query.eq("status", statusFilter);
  }
  if (studentId) query = query.eq("student_id", studentId);

  const { data, error } = await query;
  if (error) return apiError(error.message, 500);
  return apiOk({ mode: "supabase", challans: data ?? [] });
}

interface BulkGeneratePayload {
  billing_month?: string; // "YYYY-MM"
  month?: string;
  due_date?: string; // "YYYY-MM-DD"
  class_name?: string; // optional filter
  grades?: string[]; // optional filter, e.g. ["Class One"]
  apply_discounts?: boolean; // default true
  extra_label?: string;
  extra_amount_pkr?: number;
}

export async function POST(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["accountant", "admin"],
    allowMockRead: false,
    requireWritable: true,
  });
  if (!guard.ok) return guard.response;

  const schoolId = guard.profile.school_id;
  const campusId = guard.profile.campus_id;
  if (!schoolId || !campusId) return apiError("Campus scope missing.", 403);

  const body = await parseJsonBody<BulkGeneratePayload>(request);
  if (!body) return apiError("Invalid JSON payload.", 400);

  const billingMonth = (body.billing_month ?? body.month ?? "").trim();
  const dueDate = body.due_date?.trim() ?? "";
  const rawClassFilter = body.class_name?.trim() || "";
  const classNameFilter =
    rawClassFilter.toLowerCase() === "all" ? "" : rawClassFilter;

  if (!/^\d{4}-\d{2}$/.test(billingMonth)) {
    return apiError("billing_month must be in YYYY-MM format.", 400);
  }
  if (!isValidIsoDate(dueDate)) {
    return apiError("due_date must be in YYYY-MM-DD format.", 400);
  }

  const grades = Array.isArray(body.grades) ? new Set(body.grades.map(String)) : null;
  const applyDiscounts = body.apply_discounts !== false;
  const extraLabel = body.extra_label?.trim().slice(0, 100) ?? "";
  const extraAmount = Math.round(Number(body.extra_amount_pkr ?? 0));
  if (!Number.isFinite(extraAmount) || extraAmount < 0) return apiError("extra_amount_pkr must be non-negative.", 400);

  const { data: session, error: sessErr } = await guard.supabase
    .from("academic_sessions")
    .select("id")
    .eq("school_id", schoolId)
    .eq("is_default", true)
    .limit(1)
    .single();

  if (sessErr || !session) return apiError("Active academic session not found.", 400);

  let stuQuery = guard.supabase
    .from("students")
    .select(
      "id, class_id, class_name, concession_type, concession_value, concession_unit, concession_note"
    )
    .eq("school_id", schoolId)
    .eq("campus_id", campusId)
    .eq("is_active", true);

  if (classNameFilter) {
    stuQuery = stuQuery.eq("class_name", classNameFilter);
  }

  const [stuRes, clsRes, feeRes, actRes, existingRes] = await Promise.all([
    stuQuery,
    guard.supabase
      .from("classes_sections")
      .select("id, grade")
      .eq("school_id", schoolId)
      .eq("campus_id", campusId),
    guard.supabase
      .from("fee_structures")
      .select("grade, tuition_pkr, activity_pkr, computer_pkr")
      .eq("school_id", schoolId)
      .eq("campus_id", campusId)
      .eq("session_id", session.id),
    guard.supabase
      .from("monthly_activities")
      .select("id, target_class, label, amount_pkr")
      .eq("school_id", schoolId)
      .eq("campus_id", campusId)
      .eq("billing_month", billingMonth),
    guard.supabase
      .from("fee_challans")
      .select("student_id")
      .eq("school_id", schoolId)
      .eq("campus_id", campusId)
      .eq("billing_month", billingMonth),
  ]);

  const queryErr =
    stuRes.error || clsRes.error || feeRes.error || actRes.error || existingRes.error;
  if (queryErr) return apiError(queryErr.message, 500);

  const gradeByClassId = new Map((clsRes.data ?? []).map((c) => [c.id, c.grade]));
  const feeByGrade = new Map((feeRes.data ?? []).map((f) => [f.grade, f]));
  const existingSet = new Set((existingRes.data ?? []).map((e) => e.student_id));
  const activities = actRes.data ?? [];

  const toInsert = [];
  let seq = 1;
  for (const stu of stuRes.data ?? []) {
    if (existingSet.has(stu.id)) continue;

    const grade =
      (stu.class_id ? gradeByClassId.get(stu.class_id) : undefined) ||
      stu.class_name.split("-")[0]?.trim() ||
      stu.class_name;
    if (grades && !grades.has(grade)) continue;
    const fs = feeByGrade.get(grade);
    const tuitionPKR = Number(fs?.tuition_pkr ?? 14000);
    const activityPKR = Number(fs?.activity_pkr ?? 1000);
    const computerPKR = Number(fs?.computer_pkr ?? 500);

    const extraCharges = activities
      .filter(
        (a) =>
          a.target_class.toLowerCase() === "all" || a.target_class === stu.class_name
      )
      .map((a) => ({ id: a.id, label: a.label, amount: Number(a.amount_pkr) }));

    if (extraLabel && extraAmount > 0) extraCharges.push({ id: `ext-${Date.now()}-${seq}`, label: extraLabel, amount: extraAmount });
    const concession = applyDiscounts ? stu.concession_type ?? "None" : "None";

    const baseGross = tuitionPKR + activityPKR + computerPKR;
    let discountAmountPKR = 0;
    if (concession !== "None") {
      discountAmountPKR =
        stu.concession_unit === "pkr"
          ? Math.min(baseGross, Math.round(Number(stu.concession_value ?? 0)))
          : Math.round((tuitionPKR * Number(stu.concession_value ?? 0)) / 100);
    }

    const extrasSum = extraCharges.reduce((s, e) => s + e.amount, 0);
    const netPayable = Math.max(0, baseGross + extrasSum - discountAmountPKR);

    toInsert.push({
      challan_no: `CH-${billingMonth.replace("-", "")}-${Date.now().toString().slice(-4)}${String(seq++).padStart(2, "0")}`,
      school_id: schoolId,
      campus_id: campusId,
      session_id: session.id,
      student_id: stu.id,
      billing_month: billingMonth,
      due_date: dueDate,
      tuition_pkr: tuitionPKR,
      activity_pkr: activityPKR,
      computer_pkr: computerPKR,
      extra_charges: extraCharges,
      discount_type: concession,
      discount_reason: concession === "None" ? null : stu.concession_note ?? null,
      discount_amount_pkr: discountAmountPKR,
      fine_pkr: 0,
      installments: [],
      paid_pkr: 0,
      status: netPayable === 0 ? "Paid" : "Unpaid",
    });
  }

  if (toInsert.length === 0) {
    return apiOk({ generatedCount: 0, challans: [] });
  }

  const { data: created, error: insErr } = await guard.supabase
    .from("fee_challans")
    .insert(toInsert)
    .select();

  if (insErr) return apiError(insErr.message, 500);
  return apiOk({ generatedCount: (created ?? []).length, challans: created ?? [] }, 201);
}

interface CustomizeChallanPayload {
  id?: string;
  discount_type?: string;
  discount_amount_pkr?: number;
  discount_amount?: number;
  discount_reason?: string | null;
  extra_charges?: ExtraChargeInput[];
  fine_pkr?: number;
  fine?: number;
  installments?: InstallmentInput[];
}

export async function PATCH(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["accountant", "admin"],
    allowMockRead: false,
    requireWritable: true,
  });
  if (!guard.ok) return guard.response;

  const schoolId = guard.profile.school_id;
  const campusId = guard.profile.campus_id;
  if (!schoolId || !campusId) return apiError("Campus scope missing.", 403);

  const body = await parseJsonBody<CustomizeChallanPayload>(request);
  if (!body?.id) return apiError("Challan id is required.", 400);

  const { data: existing, error: fetchErr } = await guard.supabase
    .from("fee_challans")
    .select("*")
    .eq("id", body.id)
    .eq("school_id", schoolId)
    .eq("campus_id", campusId)
    .single();

  if (fetchErr || !existing) {
    return apiError("Fee challan not found in your campus.", 404);
  }

  if (existing.status === "Paid") {
    return apiError("Cannot customize an already Paid fee challan.", 400);
  }

  const nextDiscountType = body.discount_type ?? existing.discount_type;
  if (!ALLOWED_DISCOUNTS.has(nextDiscountType)) {
    return apiError("Invalid discount_type.", 400);
  }

  const rawDiscountInput =
    body.discount_amount_pkr !== undefined
      ? body.discount_amount_pkr
      : body.discount_amount;

  const nextDiscountAmountPKR =
    nextDiscountType === "None"
      ? 0
      : rawDiscountInput !== undefined
      ? Number(rawDiscountInput)
      : Number(existing.discount_amount_pkr);

  if (!Number.isFinite(nextDiscountAmountPKR) || nextDiscountAmountPKR < 0) {
    return apiError("discount_amount_pkr must be non-negative.", 400);
  }

  const nextReason =
    nextDiscountType === "None"
      ? null
      : body.discount_reason !== undefined
      ? body.discount_reason?.trim() || null
      : existing.discount_reason;

  if (
    (nextDiscountType === "Reference" || nextDiscountType === "Custom") &&
    !nextReason
  ) {
    return apiError(
      "discount_reason is mandatory for Reference and Custom discounts.",
      400
    );
  }

  // Enforce campus discount_rules caps on Reference & Custom discounts
  if (nextDiscountType === "Reference" || nextDiscountType === "Custom") {
    const { data: rules } = await guard.supabase
      .from("discount_rules")
      .select("reference_max_pct, custom_max_pct")
      .eq("school_id", schoolId)
      .eq("campus_id", campusId)
      .maybeSingle();

    if (rules) {
      const maxPct =
        nextDiscountType === "Reference"
          ? Number(rules.reference_max_pct)
          : Number(rules.custom_max_pct);
      const maxPKR = Math.round((Number(existing.tuition_pkr) * maxPct) / 100);
      if (Math.round(nextDiscountAmountPKR) > maxPKR) {
        return apiError(
          `${nextDiscountType} discount (PKR ${Math.round(nextDiscountAmountPKR)}) exceeds campus cap (PKR ${maxPKR} / ${maxPct}%).`,
          400
        );
      }
    }
  }

  const rawFineInput = body.fine_pkr !== undefined ? body.fine_pkr : body.fine;
  const nextFinePKR =
    rawFineInput !== undefined ? Number(rawFineInput) : Number(existing.fine_pkr);
  if (!Number.isFinite(nextFinePKR) || nextFinePKR < 0) {
    return apiError("fine_pkr must be non-negative.", 400);
  }

  const nextExtras: ExtraChargeInput[] =
    body.extra_charges !== undefined
      ? body.extra_charges
      : Array.isArray(existing.extra_charges)
      ? (existing.extra_charges as ExtraChargeInput[])
      : [];

  if (!Array.isArray(nextExtras)) {
    return apiError("extra_charges must be an array.", 400);
  }
  for (const item of nextExtras) {
    if (
      !item?.label?.trim() ||
      !Number.isFinite(Number(item.amount)) ||
      Number(item.amount) < 0
    ) {
      return apiError(
        "Each extra charge must have a label and non-negative amount.",
        400
      );
    }
  }

  const extrasSum = nextExtras.reduce((s, e) => s + Math.round(Number(e.amount)), 0);
  const netPayable = Math.max(
    0,
    Number(existing.tuition_pkr) +
      Number(existing.activity_pkr) +
      Number(existing.computer_pkr) +
      extrasSum +
      Math.round(nextFinePKR) -
      Math.round(nextDiscountAmountPKR)
  );

  const paidPKR = Number(existing.paid_pkr ?? 0);
  if (netPayable < paidPKR) {
    return apiError(
      `Net payable (PKR ${netPayable}) cannot be reduced below already paid amount (PKR ${paidPKR}).`,
      400
    );
  }

  // Validate optional 2/3 Installments plan
  const nextInstallments =
    body.installments !== undefined ? body.installments : existing.installments;

  if (Array.isArray(nextInstallments) && nextInstallments.length > 0) {
    if (nextInstallments.length < 2 || nextInstallments.length > 3) {
      return apiError("Installment plans must have 2 or 3 installments.", 400);
    }
    let instSum = 0;
    for (const inst of nextInstallments as InstallmentInput[]) {
      if (!inst.label?.trim() || !isValidIsoDate(inst.dueDate)) {
        return apiError(
          "Each installment requires a label and valid YYYY-MM-DD dueDate.",
          400
        );
      }
      const amt = Math.round(Number(inst.amount));
      if (!Number.isFinite(amt) || amt <= 0) {
        return apiError("Each installment amount must be positive.", 400);
      }
      instSum += amt;
    }
    if (Math.abs(instSum - netPayable) > 1) {
      return apiError(
        `Installment sum (PKR ${instSum}) must match net payable (PKR ${netPayable}).`,
        400
      );
    }
  }

  const nextStatus =
    paidPKR >= netPayable
      ? "Paid"
      : paidPKR > 0
      ? "Partial"
      : existing.status === "Overdue"
      ? "Overdue"
      : "Unpaid";

  const { data: updated, error: upErr } = await guard.supabase
    .from("fee_challans")
    .update({
      discount_type: nextDiscountType,
      discount_amount_pkr: Math.round(nextDiscountAmountPKR),
      discount_reason: nextReason,
      extra_charges: nextExtras,
      fine_pkr: Math.round(nextFinePKR),
      installments: nextInstallments,
      status: nextStatus,
    })
    .eq("id", existing.id)
    .eq("school_id", schoolId)
    .eq("campus_id", campusId)
    .select()
    .single();

  if (upErr) return apiError(upErr.message, 500);
  return apiOk({ challan: updated, netPayable });
}
