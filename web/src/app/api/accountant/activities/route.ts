import {
  apiError,
  apiOk,
  fetchAllRows,
  isUuid,
  isValidMonth,
  MAX_FEE_PKR,
  parseJsonBody,
  requireApiAuth,
} from "@/lib/supabase/apiGuard";

const MOCK_ACTIVITIES = [
  {
    id: "act-1",
    billing_month: "2026-12",
    target_class: "All",
    label: "Sports Week",
    amount_pkr: 1500,
  },
];

export async function GET(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["accountant", "admin", "group"],
    feature: "fees",
    allowMockRead: true,
  });
  if (!guard.ok) return guard.response;

  const url = new URL(request.url);
  const monthFilter = url.searchParams.get("month");
  const campusFilter = url.searchParams.get("campusId");

  if (guard.mode === "mock") {
    const rows = monthFilter
      ? MOCK_ACTIVITIES.filter((a) => a.billing_month === monthFilter)
      : MOCK_ACTIVITIES;
    return apiOk({ mode: "mock", activities: rows });
  }

  const schoolId = guard.profile.school_id;
  if (!schoolId) return apiError("No school scope assigned.", 400);

  let query = guard.supabase
    .from("monthly_activities")
    .select("*")
    .eq("school_id", schoolId)
    .order("created_at", { ascending: false });

  if (guard.profile.role === "group") {
    if (campusFilter) query = query.eq("campus_id", campusFilter);
  } else {
    if (!guard.profile.campus_id) return apiError("Campus scope missing.", 403);
    query = query.eq("campus_id", guard.profile.campus_id);
  }

  if (monthFilter) query = query.eq("billing_month", monthFilter);

  const { data, error } = await query;
  if (error) return apiError(error.message, 500);
  return apiOk({ mode: "supabase", activities: data ?? [] });
}

interface CreateActivityPayload {
  billing_month?: string; // "YYYY-MM"
  month?: string;
  target_class?: string; // "All" or specific class e.g. "Class One-A"
  class_name?: string;
  label?: string; // e.g. "Sports Week"
  amount_pkr?: number;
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

  const body = await parseJsonBody<CreateActivityPayload>(request);
  if (!body) return apiError("Invalid JSON payload.", 400);

  const billingMonth = (body.billing_month ?? body.month ?? "").trim();
  const rawTarget = (body.target_class ?? body.class_name ?? "All").trim();
  const targetClass =
    !rawTarget || rawTarget.toLowerCase() === "all" ? "All" : rawTarget.slice(0, 60);
  const label = body.label?.trim() ?? "";
  const amountPKR = Number(body.amount_pkr ?? 0);

  if (!isValidMonth(billingMonth)) {
    return apiError("billing_month must be in YYYY-MM format.", 400);
  }
  if (!label) {
    return apiError("Activity label is required (e.g. Sports Week).", 400);
  }
  if (!Number.isFinite(amountPKR) || Math.round(amountPKR) <= 0 || amountPKR > MAX_FEE_PKR) {
    return apiError("amount_pkr must be a positive number.", 400);
  }

  const { data: session, error: sessErr } = await guard.supabase
    .from("academic_sessions")
    .select("id")
    .eq("school_id", schoolId)
    .eq("is_default", true)
    .limit(1)
    .single();

  if (sessErr || !session) {
    return apiError("Active academic session not found.", 400);
  }

  const { data: activity, error: actErr } = await guard.supabase
    .from("monthly_activities")
    .insert({
      school_id: schoolId,
      campus_id: campusId,
      session_id: session.id,
      billing_month: billingMonth,
      target_class: targetClass,
      label: label.slice(0, 100),
      amount_pkr: Math.round(amountPKR),
    })
    .select()
    .single();

  if (actErr || !activity) {
    return apiError(actErr?.message ?? "Failed to add monthly activity.", 500);
  }

  // Auto-apply to existing unpaid/partial/overdue challans for matching students in this month & campus
  const { data: matchingStudents, error: stuErr } = await fetchAllRows((from, to) => {
    let q = guard.supabase
      .from("students")
      .select("id")
      .eq("school_id", schoolId)
      .eq("campus_id", campusId)
      .eq("is_active", true);
    if (targetClass !== "All") q = q.eq("class_name", targetClass);
    return q.order("id").range(from, to);
  });
  if (stuErr) {
    return apiError(`Activity saved, but student lookup failed: ${stuErr.message}`, 500);
  }

  const studentIds = new Set(matchingStudents.map((s) => s.id));
  let updatedChallansCount = 0;

  if (studentIds.size > 0) {
    // Filter by student here: a long `.in()` list does not fit in one request URL.
    const { data: monthChallans, error: chErr } = await fetchAllRows((from, to) =>
      guard.supabase
        .from("fee_challans")
        .select("id, student_id, extra_charges")
        .eq("school_id", schoolId)
        .eq("campus_id", campusId)
        .eq("billing_month", billingMonth)
        .in("status", ["Unpaid", "Partial", "Overdue"])
        .order("id")
        .range(from, to)
    );
    const existingChallans = monthChallans.filter((c) => studentIds.has(c.student_id));

    if (chErr) {
      return apiError(`Activity saved, but challan sync failed: ${chErr.message}`, 500);
    }

    for (const ch of existingChallans ?? []) {
      const currentExtras = Array.isArray(ch.extra_charges)
        ? (ch.extra_charges as Array<{ id: string; label: string; amount: number }>)
        : [];
      const alreadyHas = currentExtras.some((e) => e.id === activity.id);
      if (alreadyHas) continue;

      const nextExtras = [
        ...currentExtras,
        { id: activity.id, label: activity.label, amount: activity.amount_pkr },
      ];
      const { error: upErr } = await guard.supabase
        .from("fee_challans")
        .update({ extra_charges: nextExtras })
        .eq("id", ch.id)
        .eq("school_id", schoolId)
        .eq("campus_id", campusId);

      if (upErr) {
        return apiError(`Activity saved, but challan sync failed: ${upErr.message}`, 500);
      }
      updatedChallansCount += 1;
    }
  }

  return apiOk({ activity, updatedChallansCount }, 201);
}

export async function DELETE(request: Request) {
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

  const id = new URL(request.url).searchParams.get("id");
  if (!id) return apiError("id is required.", 400);
  if (!isUuid(id)) return apiError("Activity not found in your campus.", 404);

  const { data: activity, error: actErr } = await guard.supabase
    .from("monthly_activities")
    .select("id, billing_month")
    .eq("id", id)
    .eq("school_id", schoolId)
    .eq("campus_id", campusId)
    .maybeSingle();
  if (actErr) return apiError(actErr.message, 500);
  if (!activity) return apiError("Activity not found in your campus.", 404);

  // Paid challans keep the charge they were paid with.
  const { data: challans, error: chErr } = await fetchAllRows((from, to) =>
    guard.supabase
      .from("fee_challans")
      .select("id, challan_no, extra_charges, tuition_pkr, activity_pkr, computer_pkr, fine_pkr, discount_amount_pkr, paid_pkr, status")
      .eq("school_id", schoolId)
      .eq("campus_id", campusId)
      .eq("billing_month", activity.billing_month)
      .order("id")
      .range(from, to)
  );
  if (chErr) return apiError(chErr.message, 500);

  // Refuse before changing anything if money was already collected against this charge.
  const netWithout = (ch: (typeof challans)[number]) => {
    const extras = Array.isArray(ch.extra_charges) ? (ch.extra_charges as Array<{ id: string; amount: number }>) : [];
    return Math.max(
      0,
      Number(ch.tuition_pkr) + Number(ch.activity_pkr) + Number(ch.computer_pkr) + Number(ch.fine_pkr) +
        extras.filter((e) => e.id !== activity.id).reduce((a, e) => a + Number(e.amount), 0) - Number(ch.discount_amount_pkr)
    );
  };
  const paidAgainst = challans.filter(
    (ch) => ch.status !== "Paid" && Array.isArray(ch.extra_charges) && (ch.extra_charges as Array<{ id: string }>).some((e) => e.id === activity.id) && Number(ch.paid_pkr ?? 0) > netWithout(ch)
  );
  if (paidAgainst.length) {
    return apiError(
      `This charge cannot be removed: ${paidAgainst.length} voucher${paidAgainst.length === 1 ? " has" : "s have"} already been paid more than the total without it (${paidAgainst.slice(0, 3).map((c) => c.challan_no).join(", ")}).`,
      409
    );
  }

  // Paid challans keep the charge they were paid with.
  for (const ch of challans) {
    if (ch.status === "Paid") continue;
    const extras = Array.isArray(ch.extra_charges) ? (ch.extra_charges as Array<{ id: string; amount: number }>) : [];
    const next = extras.filter((e) => e.id !== activity.id);
    if (next.length === extras.length) continue;
    const net = Math.max(
      0,
      Number(ch.tuition_pkr) + Number(ch.activity_pkr) + Number(ch.computer_pkr) + Number(ch.fine_pkr) +
        next.reduce((a, e) => a + Number(e.amount), 0) - Number(ch.discount_amount_pkr)
    );
    const paid = Number(ch.paid_pkr ?? 0);
    const { error: upErr } = await guard.supabase
      .from("fee_challans")
      .update({ extra_charges: next, status: paid >= net ? "Paid" : ch.status })
      .eq("id", ch.id)
      .eq("school_id", schoolId)
      .eq("campus_id", campusId);
    if (upErr) return apiError(upErr.message, 500);
  }

  const { error: delErr } = await guard.supabase
    .from("monthly_activities")
    .delete()
    .eq("id", activity.id)
    .eq("school_id", schoolId)
    .eq("campus_id", campusId);
  if (delErr) return apiError(delErr.message, 500);
  return apiOk({ removed: activity.id });
}
