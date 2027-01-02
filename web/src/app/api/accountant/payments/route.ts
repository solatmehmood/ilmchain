import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { randomInt } from "crypto";
import { after } from "next/server";
import { acceptWaitingProof } from "@/lib/services/acceptProof";
import { sendPaymentReceipt } from "@/lib/services/paymentReceipt";
import { appDate } from "@/lib/config/demoDate";
import {
  apiError,
  apiOk,
  fetchAllRows,
  isUuid,
  isValidIsoDate,
  MAX_FEE_PKR,
  parseJsonBody,
  requireApiAuth,
} from "@/lib/supabase/apiGuard";

const MOCK_PAYMENTS = [
  {
    id: "pay-1",
    receipt_no: "RCP-202612-1001",
    challan_id: "ch-1",
    student_id: "stu-1",
    paid_date: "2026-12-04",
    amount_pkr: 15500,
    method: "Bank Transfer",
  },
];

/** New fee payments: cash or 1Link only (user, 2026-12-26). Older records keep their method. */
const ALLOWED_METHODS = new Set(["Cash", "Online (1Link)"]);

export async function GET(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["accountant", "admin", "group"],
    feature: "fees",
    allowMockRead: true,
  });
  if (!guard.ok) return guard.response;

  const url = new URL(request.url);
  const challanId = url.searchParams.get("challanId");
  const studentId = url.searchParams.get("studentId");
  const campusFilter = url.searchParams.get("campusId");

  if (guard.mode === "mock") {
    let rows = MOCK_PAYMENTS;
    if (challanId) rows = rows.filter((p) => p.challan_id === challanId);
    if (studentId) rows = rows.filter((p) => p.student_id === studentId);
    return apiOk({ mode: "mock", payments: rows });
  }

  const schoolId = guard.profile.school_id;
  if (!schoolId) return apiError("No school scope assigned.", 400);

  const isGroup = guard.profile.role === "group";
  const scopeCampus = isGroup ? campusFilter : guard.profile.campus_id;
  if (!isGroup && !scopeCampus) return apiError("Campus scope missing.", 403);
  if ([challanId, studentId, campusFilter].some((x) => x && !isUuid(x))) return apiError("Invalid id.", 400);

  const { data, error } = await fetchAllRows((from, to) => {
    let query = guard.supabase
      .from("fee_payments")
      .select("*, fee_challans(challan_no, billing_month), recorder:profiles!recorded_by(full_name)")
      .eq("school_id", schoolId);
    if (scopeCampus) query = query.eq("campus_id", scopeCampus);
    if (challanId) query = query.eq("challan_id", challanId);
    if (studentId) query = query.eq("student_id", studentId);
    return query.order("paid_date", { ascending: false }).order("id").range(from, to);
  });
  if (error) return apiError(error.message, 500);
  return apiOk({ mode: "supabase", payments: data });
}

interface RecordPaymentPayload {
  challan_id?: string;
  amount_pkr?: number;
  method?: string;
  paid_date?: string;
  paid_on?: string;
  receipt_no?: string;
  reference?: string | null;
  apply_late_fine?: boolean; // default true: a payment dated after the due date includes the campus late fine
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

  const body = await parseJsonBody<RecordPaymentPayload>(request);
  if (!body?.challan_id) return apiError("challan_id is required.", 400);
  if (!isUuid(body.challan_id)) return apiError("Fee challan not found in your campus.", 404);

  const amountPKR = Number(body.amount_pkr ?? 0);
  const method = body.method?.trim() ?? "Cash";
  const paidDate =
    (body.paid_date ?? body.paid_on ?? "").trim() ||
    appDate();

  if (!Number.isFinite(amountPKR) || Math.round(amountPKR) <= 0 || amountPKR > MAX_FEE_PKR) {
    return apiError("amount_pkr must be a positive number.", 400);
  }
  if (!Number.isInteger(amountPKR)) return apiError("amount_pkr must be a whole number of rupees.", 400);
  const roundedAmount = amountPKR;

  if (!ALLOWED_METHODS.has(method)) {
    return apiError(
      "Invalid payment method. Use Cash or Online (1Link).",
      400
    );
  }
  if (!isValidIsoDate(paidDate)) {
    return apiError("paid_date must be YYYY-MM-DD.", 400);
  }

  // No back-dating (owner rule): a new payment is dated today.
  if (paidDate !== appDate()) return apiError("Payments are dated today. Refresh the page and try again.", 400);

  const clientNo = body.receipt_no?.trim() ?? "";
  if (clientNo && !/^RC-\d{4,10}$/.test(clientNo)) return apiError("Invalid receipt_no.", 400);
  const reference = typeof body.reference === "string" ? body.reference.trim().slice(0, 120) : "";
  if (reference) {
    // One transfer, one entry: a reference may not be used again anywhere in the school. Looked up with the service
    // role so other campuses count. It may repeat for months of one student saved together (one request each),
    // and for brothers and sisters paid the same day: one transfer can cover a family.
    const admin = createSupabaseAdminClient();
    const [{ data: challan }, { data: used, error: usedErr }] = await Promise.all([
      admin.from("fee_challans").select("student_id, students(family_id)").eq("id", body.challan_id).eq("school_id", schoolId).maybeSingle(),
      admin.from("fee_payments").select("receipt_no, student_id, recorded_by, created_at, paid_date, students(family_id)").eq("school_id", schoolId)
        .ilike("reference", reference.replace(/[\\%_]/g, "\\$&")).order("created_at").limit(100),
    ]);
    if (usedErr) return apiError("Could not record the payment. Please try again.", 500);
    // Siblings: the same parent login, or the same family number.
    const me = challan?.student_id as string | undefined;
    const ids = [...new Set([me, ...(used ?? []).map((p) => p.student_id)])].filter(Boolean) as string[];
    const { data: links, error: linkErr } = used?.length
      ? await admin.from("parent_students").select("parent_id, student_id").eq("school_id", schoolId).in("student_id", ids)
      : { data: [], error: null };
    if (linkErr) return apiError("Could not record the payment. Please try again.", 500);
    const parents = new Set((links ?? []).filter((l) => l.student_id === me).map((l) => l.parent_id));
    const familyOf = (x: unknown) => ([x].flat()[0] as { family_id?: string | null } | undefined)?.family_id;
    const family = familyOf(challan?.students);
    const clash = (used ?? []).find((p) => {
      if (p.student_id === me) return !(p.recorded_by === guard.profile.id && Date.now() - Date.parse(p.created_at) < 120_000);
      const sibling = (links ?? []).some((l) => l.student_id === p.student_id && parents.has(l.parent_id)) || Boolean(family && familyOf(p.students) === family);
      return !(sibling && p.paid_date === paidDate);
    });
    if (clash) return apiError(`Reference ${reference} is already on receipt ${clash.receipt_no}.`, 409);
  }

  // Receipt numbers are unique per school. The 4-digit random suffix collided in about 1 in 140 payments under load,
  // so use a 6-digit suffix and retry with a new number if a duplicate is reported (a client-chosen number is tried once first).
  const makeReceiptNo = () => `RCP-${paidDate.replace(/-/g, "")}-${randomInt(100000, 1000000)}`;
  let receiptNo = clientNo || makeReceiptNo();
  let data: unknown = null;
  let error: { code?: string; message: string } | null = null;
  for (let attempt = 0; attempt < 5; attempt++) {
    // Balance check, receipt insert and paid_pkr update happen in one locked transaction.
    const res = await guard.supabase.rpc("sg_record_fee_payment", {
      p_challan: body.challan_id,
      p_amount: roundedAmount,
      p_method: method,
      p_date: paidDate,
      p_receipt: receiptNo,
      p_reference: reference || null,
      p_apply_late_fine: body.apply_late_fine !== false,
    });
    data = res.data;
    error = res.error;
    if (!error || error.code !== "23505") break;
    receiptNo = makeReceiptNo();
  }
  if (error) {
    if (error.code === "P0002") return apiError(error.message, 404);
    if (error.code === "42501") return apiError(error.message, 403);
    if (error.code === "22023") return apiError(error.message, 400);
    if (error.code === "23505") return apiError("Could not allocate a receipt number. Please try again.", 409);
    return apiError("Could not record the payment. Please try again.", 500);
  }
  const out = data as { payment: unknown; challan: unknown; remaining: number };
  const paid = out.payment as { student_id: string; receipt_no: string; amount_pkr: number };
  await acceptWaitingProof(schoolId, body.challan_id, paid.receipt_no);
  // After the response: a slow mail provider must not hold up the cashier.
  after(() => sendPaymentReceipt({ schoolId, campusId, studentId: paid.student_id, receiptNo: paid.receipt_no, amountPKR: paid.amount_pkr, remainingPKR: out.remaining }));
  return apiOk({ payment: out.payment, challan: out.challan, remainingBalancePKR: out.remaining }, 201);
}
