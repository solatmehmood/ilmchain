import { appDate } from "@/lib/config/demoDate";
import {
  apiError,
  apiOk,
  isValidIsoDate,
  parseJsonBody,
  requireApiAuth,
} from "@/lib/supabase/apiGuard";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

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

const ALLOWED_METHODS = new Set([
  "Bank Transfer",
  "Cash",
  "Online (1Link)",
  "Card",
  "Cheque",
]);

export async function GET(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["accountant", "admin", "group"],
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

  let query = guard.supabase
    .from("fee_payments")
    .select("*, students(full_name, class_name), fee_challans(challan_no, billing_month)")
    .eq("school_id", schoolId)
    .order("paid_date", { ascending: false });

  if (guard.profile.role === "group") {
    if (campusFilter) query = query.eq("campus_id", campusFilter);
  } else {
    if (!guard.profile.campus_id) return apiError("Campus scope missing.", 403);
    query = query.eq("campus_id", guard.profile.campus_id);
  }

  if (challanId) query = query.eq("challan_id", challanId);
  if (studentId) query = query.eq("student_id", studentId);

  const { data, error } = await query;
  if (error) return apiError(error.message, 500);
  return apiOk({ mode: "supabase", payments: data ?? [] });
}

interface RecordPaymentPayload {
  challan_id?: string;
  amount_pkr?: number;
  method?: string;
  paid_date?: string;
  paid_on?: string;
  receipt_no?: string; // client-chosen so the receipt already on screen keeps its number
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

  const body = await parseJsonBody<RecordPaymentPayload>(request);
  if (!body?.challan_id) return apiError("challan_id is required.", 400);

  const amountPKR = Number(body.amount_pkr ?? 0);
  const method = body.method?.trim() ?? "Cash";
  const paidDate =
    (body.paid_date ?? body.paid_on ?? "").trim() ||
    appDate();

  if (!Number.isFinite(amountPKR) || amountPKR <= 0) {
    return apiError("amount_pkr must be a positive number.", 400);
  }
  const roundedAmount = Math.round(amountPKR);

  if (!ALLOWED_METHODS.has(method)) {
    return apiError(
      "Invalid payment method. Use Bank Transfer, Cash, Online (1Link), Card, or Cheque.",
      400
    );
  }
  if (!isValidIsoDate(paidDate)) {
    return apiError("paid_date must be YYYY-MM-DD.", 400);
  }

  // Fetch challan strictly scoped to caller's school & campus
  const { data: challan, error: chErr } = await guard.supabase
    .from("fee_challans")
    .select("*")
    .eq("id", body.challan_id)
    .eq("school_id", schoolId)
    .eq("campus_id", campusId)
    .single();

  if (chErr || !challan) {
    return apiError("Fee challan not found in your campus.", 404);
  }

  const extrasSum = Array.isArray(challan.extra_charges)
    ? (challan.extra_charges as Array<{ amount?: number }>).reduce(
        (s, e) => s + Number(e.amount ?? 0),
        0
      )
    : 0;

  const netPayable = Math.max(
    0,
    Number(challan.tuition_pkr) +
      Number(challan.activity_pkr) +
      Number(challan.computer_pkr) +
      extrasSum +
      Number(challan.fine_pkr) -
      Number(challan.discount_amount_pkr)
  );
  const currentPaid = Number(challan.paid_pkr ?? 0);
  const remaining = Math.max(0, netPayable - currentPaid);

  if (remaining <= 0) {
    return apiError("This fee challan is already fully paid.", 400);
  }
  if (roundedAmount > remaining) {
    return apiError(
      `Payment amount (PKR ${roundedAmount}) exceeds remaining balance (PKR ${remaining}).`,
      400
    );
  }

  const clientNo = body.receipt_no?.trim() ?? "";
  if (clientNo && !/^RC-\d{4,10}$/.test(clientNo)) return apiError("Invalid receipt_no.", 400);
  const receiptNo = clientNo || `RCP-${paidDate.replace(/-/g, "")}-${Math.floor(1000 + Math.random() * 9000)}`;
  const { data: payment, error: payErr } = await guard.supabase
    .from("fee_payments")
    .insert({
      receipt_no: receiptNo,
      school_id: schoolId,
      campus_id: campusId,
      session_id: challan.session_id,
      challan_id: challan.id,
      student_id: challan.student_id,
      paid_date: paidDate,
      amount_pkr: roundedAmount,
      method,
      recorded_by: guard.profile.id,
    })
    .select()
    .single();

  if (payErr || !payment) {
    return apiError(payErr?.message ?? "Failed to record payment.", 500);
  }

  const nextPaid = currentPaid + roundedAmount;
  const nextStatus = nextPaid >= netPayable ? "Paid" : "Partial";

  // Optimistic concurrency check on paid_pkr prevents concurrent overpayment races
  const { data: updatedChallan, error: upErr } = await guard.supabase
    .from("fee_challans")
    .update({
      paid_pkr: nextPaid,
      status: nextStatus,
    })
    .eq("id", challan.id)
    .eq("school_id", schoolId)
    .eq("campus_id", campusId)
    .eq("paid_pkr", currentPaid)
    .select()
    .maybeSingle();

  if (upErr || !updatedChallan) {
    // Roll back orphaned payment via admin client (fee_payments RLS intentionally disallows client DELETE)
    const adminClient = createSupabaseAdminClient();
    await adminClient.from("fee_payments").delete().eq("id", payment.id);
    if (!upErr && !updatedChallan) {
      return apiError(
        "Concurrent payment detected on this challan. Please refresh and retry.",
        409
      );
    }
    return apiError(
      `Payment rollback: failed to update challan (${upErr?.message ?? "conflict"}).`,
      500
    );
  }

  return apiOk(
    {
      payment,
      challan: updatedChallan,
      remainingBalancePKR: Math.max(0, netPayable - nextPaid),
    },
    201
  );
}
