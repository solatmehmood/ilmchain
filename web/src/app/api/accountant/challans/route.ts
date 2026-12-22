import { randomBytes } from "crypto";
import {
  apiError,
  apiOk,
  fetchAllRows,
  isUuid,
  isValidIsoDate,
  isValidMonth,
  MAX_FEE_PKR,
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
    feature: "fees",
    allowMockRead: true,
  });
  if (!guard.ok) return guard.response;

  const url = new URL(request.url);
  const monthFilter = url.searchParams.get("month");
  const statusFilter = url.searchParams.get("status");
  const studentId = url.searchParams.get("studentId");
  const campusFilter = url.searchParams.get("campusId");
  // Window for large schools: only months from `since`, plus (arrears=1) every older challan that still has a balance.
  const sinceMonth = url.searchParams.get("since");
  const withArrears = url.searchParams.get("arrears") === "1";
  // slim=1 skips the per-row student join (the caller already holds the student list).
  const slim = url.searchParams.get("slim") === "1";
  if (sinceMonth && !isValidMonth(sinceMonth)) return apiError("since must be YYYY-MM.", 400);

  if (guard.mode === "mock") {
    let rows = MOCK_CHALLANS;
    if (sinceMonth) rows = rows.filter((c) => c.month >= sinceMonth || (withArrears && c.status !== "Paid"));
    if (monthFilter) rows = rows.filter((c) => c.month === monthFilter);
    if (statusFilter && ALLOWED_STATUSES.has(statusFilter)) {
      rows = rows.filter((c) => c.status === statusFilter);
    }
    if (studentId) rows = rows.filter((c) => c.student_id === studentId);
    return apiOk({ mode: "mock", challans: rows });
  }

  const schoolId = guard.profile.school_id;
  if (!schoolId) return apiError("No school scope assigned.", 400);

  const isGroup = guard.profile.role === "group";
  const scopeCampus = isGroup ? campusFilter : guard.profile.campus_id;
  if (!isGroup && !scopeCampus) return apiError("Campus scope missing.", 403);
  if ([studentId, campusFilter].some((x) => x && !isUuid(x))) return apiError("Invalid id.", 400);

  // Bank details load alongside the rows: one less sequential round trip to the database.
  const bankQuery = scopeCampus
    ? Promise.resolve(guard.supabase.from("campuses").select("bank_name, bank_account_title, bank_account_no").eq("id", scopeCampus).maybeSingle())
    : null;
  const { data, error } = await fetchAllRows((from, to) => {
    let query = guard.supabase
      .from("fee_challans")
      .select(
        slim
          ? "*"
          : "*, students(id, admission_no, full_name, class_name, roll_no, guardian_name, guardian_phone, is_active)"
      )
      .eq("school_id", schoolId);
    if (sinceMonth) {
      query = withArrears
        ? query.or(`billing_month.gte.${sinceMonth},status.neq.Paid`)
        : query.gte("billing_month", sinceMonth);
    }
    if (scopeCampus) query = query.eq("campus_id", scopeCampus);
    if (monthFilter) query = query.eq("billing_month", monthFilter);
    if (statusFilter && ALLOWED_STATUSES.has(statusFilter)) query = query.eq("status", statusFilter);
    if (studentId) query = query.eq("student_id", studentId);
    return query.order("created_at", { ascending: false }).order("id").range(from, to);
  });
  if (error) return apiError(error.message, 500);
  const campus = (await bankQuery)?.data;
  const bank = campus ? { name: campus.bank_name, title: campus.bank_account_title, accountNo: campus.bank_account_no } : null;
  return apiOk({ mode: "supabase", challans: data, bank });
}

interface BulkGeneratePayload {
  billing_month?: string; // "YYYY-MM"
  month?: string;
  due_date?: string; // "YYYY-MM-DD"
  class_name?: string; // optional filter: one section
  admission_nos?: string[]; // optional filter: these students only
  grades?: string[]; // optional filter, e.g. ["Class One"]
  apply_discounts?: boolean; // default true
  extra_label?: string;
  extra_amount_pkr?: number;
}

export async function POST(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["accountant", "admin"],
    feature: "fees",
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

  if (!isValidMonth(billingMonth)) {
    return apiError("billing_month must be in YYYY-MM format.", 400);
  }
  if (!isValidIsoDate(dueDate)) {
    return apiError("due_date must be in YYYY-MM-DD format.", 400);
  }

  const grades = Array.isArray(body.grades) ? new Set(body.grades.map(String)) : null;
  const admissionNos = Array.isArray(body.admission_nos) ? new Set(body.admission_nos.map(String)) : null;
  const applyDiscounts = body.apply_discounts !== false;
  const extraLabel = body.extra_label?.trim().slice(0, 100) ?? "";
  const extraAmount = Math.round(Number(body.extra_amount_pkr ?? 0));
  if (!Number.isFinite(extraAmount) || extraAmount < 0 || extraAmount > MAX_FEE_PKR) return apiError("extra_amount_pkr must be between 0 and 100,000,000.", 400);

  const { data: session, error: sessErr } = await guard.supabase
    .from("academic_sessions")
    .select("id")
    .eq("school_id", schoolId)
    .eq("is_default", true)
    .limit(1)
    .single();

  if (sessErr || !session) return apiError("Active academic session not found.", 400);

  const stuQuery = () => {
    let q = guard.supabase
      .from("students")
      .select(
        "id, admission_no, class_id, class_name, concession_type, concession_value, concession_unit, concession_note"
      )
      .eq("school_id", schoolId)
      .eq("campus_id", campusId)
      .eq("is_active", true);
    if (classNameFilter) q = q.eq("class_name", classNameFilter);
    return q.order("id");
  };

  const [stuRes, clsRes, feeRes, actRes, existingRes] = await Promise.all([
    fetchAllRows((from, to) => stuQuery().range(from, to)),
    guard.supabase
      .from("classes_sections")
      .select("id, grade")
      .eq("school_id", schoolId)
      .eq("campus_id", campusId)
      .eq("session_id", session.id),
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
    fetchAllRows((from, to) =>
      guard.supabase
        .from("fee_challans")
        .select("student_id")
        .eq("school_id", schoolId)
        .eq("campus_id", campusId)
        .eq("billing_month", billingMonth)
        .order("id")
        .range(from, to)
    ),
  ]);

  const queryErr =
    stuRes.error || clsRes.error || feeRes.error || actRes.error || existingRes.error;
  if (queryErr) return apiError(queryErr.message, 500);

  const gradeByClassId = new Map((clsRes.data ?? []).map((c) => [c.id, c.grade]));
  const feeByGrade = new Map((feeRes.data ?? []).map((f) => [f.grade, f]));
  const existingSet = new Set((existingRes.data ?? []).map((e) => e.student_id));
  const activities = actRes.data ?? [];

  const toInsert = [];
  const gradesWithoutFees = new Set<string>();
  let seq = 1;
  // Per-batch random tag: the old Date.now() tail repeated every 10 s and could collide across campuses.
  const batchTag = randomBytes(3).toString("hex").toUpperCase();
  for (const stu of stuRes.data ?? []) {
    if (existingSet.has(stu.id)) continue;
    if (admissionNos && !admissionNos.has(stu.admission_no)) continue;

    const grade =
      (stu.class_id ? gradeByClassId.get(stu.class_id) : undefined) ||
      stu.class_name.split("-")[0]?.trim() ||
      stu.class_name;
    if (grades && !grades.has(grade)) continue;
    const fs = feeByGrade.get(grade);
    const tuitionPKR = Number(fs?.tuition_pkr ?? 0);
    const activityPKR = Number(fs?.activity_pkr ?? 0);
    const computerPKR = Number(fs?.computer_pkr ?? 0);
    // Never bill an invented amount: a grade needs its fee structure first.
    if (tuitionPKR + activityPKR + computerPKR <= 0) {
      gradesWithoutFees.add(grade);
      continue;
    }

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
      challan_no: `CH-${billingMonth.replace("-", "")}-${batchTag}${String(seq++).padStart(3, "0")}`,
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

  const skippedGrades = [...gradesWithoutFees];
  if (toInsert.length === 0) {
    if (skippedGrades.length) return apiError(`Set the fee structure for ${skippedGrades.join(", ")} first (Fees And Challans, Fee Structure And Rules).`, 400);
    return apiOk({ generatedCount: 0, challans: [], skippedGrades });
  }

  const { data: created, error: insErr } = await guard.supabase
    .from("fee_challans")
    .insert(toInsert)
    .select();

  if (insErr) {
    if (insErr.code === "23505") return apiError("These vouchers were just generated in another request. Refresh to see them.", 409);
    return apiError(insErr.message, 500);
  }
  return apiOk({ generatedCount: (created ?? []).length, challans: created ?? [], skippedGrades }, 201);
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
    feature: "fees",
    allowMockRead: false,
    requireWritable: true,
  });
  if (!guard.ok) return guard.response;

  const schoolId = guard.profile.school_id;
  const campusId = guard.profile.campus_id;
  if (!schoolId || !campusId) return apiError("Campus scope missing.", 403);

  const body = await parseJsonBody<CustomizeChallanPayload>(request);
  if (!body?.id) return apiError("Challan id is required.", 400);
  if (!isUuid(body.id)) return apiError("Fee challan not found in your campus.", 404);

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

  if (!Number.isFinite(nextDiscountAmountPKR) || nextDiscountAmountPKR < 0 || nextDiscountAmountPKR > MAX_FEE_PKR) {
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
  if (!Number.isFinite(nextFinePKR) || nextFinePKR < 0 || nextFinePKR > MAX_FEE_PKR) {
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
      Number(item.amount) < 0 ||
      Number(item.amount) > MAX_FEE_PKR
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
