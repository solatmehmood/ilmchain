import {
  apiError,
  apiOk,
  isUuid,
  MAX_FEE_PKR,
  parseJsonBody,
  requireApiAuth,
} from "@/lib/supabase/apiGuard";

interface UpsertSalaryPayload {
  staff_id?: string;
  base_salary_pkr?: number;
  allowances_pkr?: number;
  default_deduction_pkr?: number;
  working_days_per_month?: number;
  bank_name?: string;
  bank_account?: string;
  deduction_type?: string;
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

  const body = await parseJsonBody<UpsertSalaryPayload>(request);
  if (!body?.staff_id) return apiError("staff_id is required.", 400);
  if (!isUuid(body.staff_id)) return apiError("Staff member not found in your campus.", 404);
  if (guard.profile.role === "accountant" && body.staff_id === guard.profile.id) {
    return apiError("You cannot change your own salary.", 403);
  }

  const base = Math.round(Number(body.base_salary_pkr ?? 0));
  const allowances = Math.round(Number(body.allowances_pkr ?? 0));
  const defaultDed = Math.round(Number(body.default_deduction_pkr ?? 0));
  const workingDays = Math.round(Number(body.working_days_per_month ?? 26));
  const bankName = (body.bank_name ?? "").trim().slice(0, 100);
  const bankAccount = (body.bank_account ?? "").trim().slice(0, 80);

  if ([base, allowances, defaultDed].some((n) => !Number.isFinite(n) || n < 0 || n > MAX_FEE_PKR)) {
    return apiError("Salary, allowances, and default deduction must be between 0 and 100,000,000.", 400);
  }
  if (!Number.isFinite(workingDays) || workingDays < 1 || workingDays > 31) {
    return apiError("working_days_per_month must be between 1 and 31.", 400);
  }

  // Ensure target staff belongs to caller's school & campus
  const { data: staffRow, error: stErr } = await guard.supabase
    .from("profiles")
    .select("id")
    .eq("id", body.staff_id)
    .eq("school_id", schoolId)
    .eq("campus_id", campusId)
    .single();
  if (stErr || !staffRow) {
    return apiError("Staff member not found in your campus.", 404);
  }

  const { data: saved, error: upErr } = await guard.supabase
    .from("staff_salaries")
    .upsert(
      {
        school_id: schoolId,
        campus_id: campusId,
        staff_id: staffRow.id,
        base_salary_pkr: base,
        allowances_pkr: allowances,
        default_deduction_pkr: defaultDed,
        working_days_per_month: workingDays,
        bank_name: bankName,
        bank_account: bankAccount,
        // Left out by older callers: the stored type stays.
        ...(body.deduction_type === undefined ? {} : { deduction_type: defaultDed ? String(body.deduction_type).trim().slice(0, 80) || null : null }),
        updated_at: new Date().toISOString(),
      },
      { onConflict: "school_id,staff_id" }
    )
    .select()
    .single();

  if (upErr) return apiError(upErr.message, 500);
  return apiOk({ salary: saved });
}
