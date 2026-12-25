import { apiError, apiOk, isUuid, parseJsonBody, requireApiAuth } from "@/lib/supabase/apiGuard";
import { getAppToday } from "@/lib/config/demoDate";

/** School Owner side of staff pay: sets anyone's salary and approves / pays their slips. */

function dbError(error: { code?: string; message: string }) {
  if (error.code === "P0002") return apiError(error.message, 404);
  if (error.code === "42501") return apiError(error.message, 403);
  if (error.code === "22023") return apiError(error.message, 400);
  return apiError(error.message, 500);
}

export async function GET(request: Request) {
  const guard = await requireApiAuth({ allowedRoles: ["group"], feature: "fees" });
  if (!guard.ok) return guard.response;
  const schoolId = guard.profile.school_id;
  const staffId = new URL(request.url).searchParams.get("staff_id");
  if (!schoolId || !isUuid(staffId)) return apiError("Staff member not found in your school.", 404);

  const { data: staff, error: staffErr } = await guard.supabase
    .from("profiles")
    .select("id")
    .eq("id", staffId!)
    .eq("school_id", schoolId)
    .in("role", ["accountant", "teacher", "admin"])
    .maybeSingle();
  if (staffErr) return apiError(staffErr.message, 500);
  if (!staff) return apiError("Staff member not found in your school.", 404);

  const [salary, slips] = await Promise.all([
    guard.supabase
      .from("staff_salaries")
      .select("base_salary_pkr, allowances_pkr, default_deduction_pkr, working_days_per_month")
      .eq("school_id", schoolId)
      .eq("staff_id", staffId!)
      .maybeSingle(),
    guard.supabase
      .from("payroll_slips")
      .select("id, slip_no, payroll_month, net_payable_pkr, status, paid_date, payment_method")
      .eq("school_id", schoolId)
      .eq("staff_id", staffId!)
      .order("payroll_month", { ascending: false })
      .limit(24),
  ]);
  const error = salary.error || slips.error;
  if (error) return apiError(error.message, 500);
  return apiOk({ salary: salary.data, slips: slips.data ?? [] });
}

export async function PATCH(request: Request) {
  const guard = await requireApiAuth({ allowedRoles: ["group"], requireWritable: true, feature: "fees" });
  if (!guard.ok) return guard.response;
  const body = await parseJsonBody<{ staff_id?: unknown; base?: unknown; allowances?: unknown; deduction?: unknown; working_days?: unknown }>(request);
  if (!body || !isUuid(body.staff_id)) return apiError("Staff member not found in your school.", 404);
  const nums = [body.base, body.allowances, body.deduction, body.working_days];
  if (!nums.every((n) => typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= 100_000_000)) {
    return apiError("Salary, allowances and deduction must be whole numbers between 0 and 100,000,000.", 400);
  }
  const { data, error } = await guard.supabase.rpc("sg_principal_set_accountant_salary", {
    p_staff: body.staff_id as string,
    p_base: body.base as number,
    p_allowances: body.allowances as number,
    p_deduction: body.deduction as number,
    p_days: body.working_days as number,
  });
  if (error) return dbError(error);
  return apiOk({ salary: data });
}

export async function POST(request: Request) {
  const guard = await requireApiAuth({ allowedRoles: ["group"], requireWritable: true, feature: "fees" });
  if (!guard.ok) return guard.response;
  const body = await parseJsonBody<{ id?: unknown; action?: unknown; method?: unknown }>(request);
  if (!body || !isUuid(body.id)) return apiError("Payslip not found in your school.", 404);
  if (body.action !== "approve" && body.action !== "pay") return apiError("action must be approve or pay.", 400);
  const { data, error } = await guard.supabase.rpc("sg_principal_payslip_action", {
    p_slip: body.id as string,
    p_action: body.action,
    p_method: body.action === "pay" ? String(body.method ?? "") : null,
    p_date: body.action === "pay" ? getAppToday() : null,
  });
  if (error) return dbError(error);
  return apiOk({ slip: data });
}
