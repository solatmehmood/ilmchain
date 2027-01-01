import { appDate } from "@/lib/config/demoDate";
import {
  apiError,
  apiOk,
  asTrimmedString,
  fetchAllRows,
  isValidIsoDate,
  MAX_FEE_PKR,
  parseBoundedInt,
  parseJsonBody,
  requireApiAuth,
} from "@/lib/supabase/apiGuard";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { fromDbId } from "@/lib/supabase/idMap";
import { schoolModuleOn } from "@/lib/supabase/schoolFeatures";

/**
 * School Owner finance rows. Reads use the caller's client (RLS: group may select expenses/assets);
 * writes use the service-role client because RLS limits expense/asset inserts to admin/accountant, while the
 * design lets the principal record a campus expense. Role + tenant + campus are validated here first.
 */

interface DbExpense {
  id: string;
  campus_id: string;
  expense_date: string;
  category: string;
  title: string;
  amount_pkr: number;
}
interface DbAsset {
  id: string;
  campus_id: string;
  name: string;
  category: string;
  value_pkr: number;
  qty: number;
  created_at: string;
}

function mapExpense(r: DbExpense) {
  return {
    id: r.id,
    campus_id: fromDbId(r.campus_id) ?? r.campus_id,
    date: r.expense_date,
    type: "OpEx" as const,
    cat: r.category,
    desc: r.title,
    amount: r.amount_pkr,
  };
}

function mapAsset(r: DbAsset) {
  return {
    id: r.id,
    campus_id: fromDbId(r.campus_id) ?? r.campus_id,
    date: r.created_at.slice(0, 10),
    type: "CapEx" as const,
    cat: r.category,
    desc: r.name,
    amount: r.value_pkr * (r.qty || 1),
  };
}

export async function GET() {
  const guard = await requireApiAuth({ allowedRoles: ["group"], allowMockRead: true });
  if (!guard.ok) return guard.response;

  if (guard.mode === "mock") return apiOk({ mode: "mock", expenses: [] });

  const schoolId = guard.profile.school_id;
  if (!schoolId) return apiError("No school scope assigned.", 400);

  const [{ data: expenses, error: e1 }, { data: assets, error: e2 }, { data: slips, error: e3 }, { data: pays, error: e4 }] = await Promise.all([
    // Totals must cover every row (the project caps one response at 1000), so page through them.
    fetchAllRows((from, to) =>
      guard.supabase
        .from("expenses")
        .select("id, campus_id, expense_date, category, title, amount_pkr")
        .eq("school_id", schoolId)
        .order("expense_date", { ascending: false })
        .order("id")
        .range(from, to)
    ),
    fetchAllRows((from, to) =>
      guard.supabase
        .from("assets")
        .select("id, campus_id, name, category, value_pkr, qty, created_at")
        .eq("school_id", schoolId)
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to)
    ),
    // Net Surplus counts salaries actually paid, in the month the money went out.
    fetchAllRows((from, to) =>
      guard.supabase
        .from("payroll_slips")
        .select("campus_id, payroll_month, paid_date, net_payable_pkr")
        .eq("school_id", schoolId)
        .eq("status", "Paid")
        .order("id")
        .range(from, to)
    ),
    // Net Surplus counts the money received in the month, whichever month's voucher it paid.
    fetchAllRows((from, to) =>
      guard.supabase.from("fee_payments").select("campus_id, paid_date, amount_pkr").eq("school_id", schoolId).order("id").range(from, to)
    ),
  ]);

  if (e1) return apiError(e1.message, 500);
  if (e2) return apiError(e2.message, 500);
  if (e3) return apiError(e3.message, 500);
  if (e4) return apiError(e4.message, 500);
  const receivedTotals = new Map<string, { campus_id: string; month: string; amount: number }>();
  for (const p of pays ?? []) {
    const month = String(p.paid_date).slice(0, 7);
    const key = `${p.campus_id}|${month}`;
    const row = receivedTotals.get(key) ?? { campus_id: fromDbId(p.campus_id) ?? p.campus_id, month, amount: 0 };
    row.amount += Number(p.amount_pkr ?? 0);
    receivedTotals.set(key, row);
  }
  const received = [...receivedTotals.values()];
  const payrollTotals = new Map<string, { campus_id: string; month: string; amount: number }>();
  for (const sl of slips ?? []) {
    const month = sl.paid_date ? String(sl.paid_date).slice(0, 7) : sl.payroll_month;
    const key = `${sl.campus_id}|${month}`;
    const row = payrollTotals.get(key) ?? { campus_id: fromDbId(sl.campus_id) ?? sl.campus_id, month, amount: 0 };
    row.amount += Number(sl.net_payable_pkr ?? 0);
    payrollTotals.set(key, row);
  }
  const payroll = [...payrollTotals.values()];
  if (!(await schoolModuleOn(guard.supabase, schoolId, "expenses"))) return apiOk({ mode: "supabase", expenses: [], payroll, received });

  return apiOk({
    mode: "supabase",
    payroll,
    received,
    expenses: [...(expenses ?? []).map(mapExpense), ...(assets ?? []).map(mapAsset)],
  });
}

interface CreateExpensePayload {
  campus_id?: unknown;
  date?: unknown;
  type?: unknown;
  category?: unknown;
  description?: unknown;
  amount?: unknown;
}

export async function POST(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["group"],
    allowMockRead: false,
    requireWritable: true,
  });
  if (!guard.ok) return guard.response;
  if (guard.profile.role === "group") return apiError("Expenses are entered by the School Admin.", 403);

  const schoolId = guard.profile.school_id;
  if (!schoolId) return apiError("No school scope assigned.", 400);

  const body = await parseJsonBody<CreateExpensePayload>(request);
  if (!body) return apiError("Invalid JSON payload.", 400);

  const campusId = asTrimmedString(body.campus_id);
  const date = asTrimmedString(body.date);
  const type = asTrimmedString(body.type) || "OpEx";
  const category = asTrimmedString(body.category);
  const description = asTrimmedString(body.description);
  const amount = parseBoundedInt(body.amount, 1, MAX_FEE_PKR);

  if (!(await schoolModuleOn(guard.supabase, schoolId, "expenses"))) return apiError("Expenses is turned off for this school.", 403);
  if (!campusId) return apiError("campus_id is required.", 400);
  if (!category || !description) return apiError("Expense title and category are required.", 400);
  if (amount === null) return apiError(`Amount must be a whole number of PKR between 1 and ${MAX_FEE_PKR}.`, 400);
  if (date && !isValidIsoDate(date)) return apiError("Date must be a valid ISO date.", 400);
  if (type !== "OpEx" && type !== "CapEx") return apiError("type must be OpEx or CapEx.", 400);

  // Campus must belong to the caller's school.
  const { data: campus } = await guard.supabase
    .from("campuses")
    .select("id")
    .eq("id", campusId)
    .eq("school_id", schoolId)
    .maybeSingle();
  if (!campus) return apiError("Selected campus does not belong to your school.", 403);

  const admin = createSupabaseAdminClient();
  const expenseDate = date || appDate();

  if (type === "CapEx") {
    const { data, error } = await admin
      .from("assets")
      .insert({
        school_id: schoolId,
        campus_id: campusId,
        name: description.slice(0, 160),
        category: category.slice(0, 80),
        qty: 1,
        value_pkr: amount,
        condition: "Good",
        // assets has no purchase-date column: created_at is the purchase date everywhere it is read.
        created_at: `${expenseDate}T12:00:00Z`,
      })
      .select("id, campus_id, name, category, value_pkr, qty, created_at")
      .single();
    if (error) return apiError(error.message, 500);
    return apiOk({ expense: mapAsset(data as DbAsset) }, 201);
  }

  // OpEx needs the school's session for the not-null session_id column.
  const { data: sessions } = await admin
    .from("academic_sessions")
    .select("id, is_default, start_date")
    .eq("school_id", schoolId)
    .order("is_default", { ascending: false })
    .order("start_date", { ascending: false })
    .limit(1);
  const sessionId = sessions?.[0]?.id;
  if (!sessionId) return apiError("No academic session is configured for this school.", 400);

  const { data, error } = await admin
    .from("expenses")
    .insert({
      school_id: schoolId,
      campus_id: campusId,
      session_id: sessionId,
      expense_month: expenseDate.slice(0, 7),
      expense_date: expenseDate,
      category: category.slice(0, 80),
      title: description.slice(0, 160),
      amount_pkr: amount,
      status: "Paid",
    })
    .select("id, campus_id, expense_date, category, title, amount_pkr")
    .single();
  if (error) return apiError(error.message, 500);
  return apiOk({ expense: mapExpense(data as DbExpense) }, 201);
}
