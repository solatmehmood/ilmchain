import { cleanSalaryRules } from "@/lib/services/salaryRules";
import { apiError, apiOk, parseJsonBody, requireApiAuth } from "@/lib/supabase/apiGuard";

/** Campus salary-cut rules (Staff Payroll > Salary rules). Missing row = no rules. */
export async function GET() {
  return handle(null);
}

export async function PATCH(request: Request) {
  return handle(request);
}

async function handle(request: Request | null) {
  const guard = await requireApiAuth({
    allowedRoles: ["accountant", "admin"],
    feature: "fees",
    allowMockRead: false,
    requireWritable: Boolean(request),
  });
  if (!guard.ok) return guard.response;
  const schoolId = guard.profile.school_id;
  const campusId = guard.profile.campus_id;
  if (!schoolId || !campusId) return apiError("Campus scope missing.", 403);

  const table = () => guard.supabase.from("campus_salary_rules");
  if (request) {
    const body = await parseJsonBody<{ freeAbsences?: unknown; rules?: unknown }>(request);
    const clean = cleanSalaryRules(body);
    // Cleaning drops or caps bad values, so any change means something was out of range.
    const sent = Array.isArray(body?.rules) ? (body.rules as { every?: unknown; value?: unknown }[]) : null;
    if (!sent || clean.rules.length !== sent.length || clean.freeAbsences !== Number(body?.freeAbsences) || clean.rules.some((r, i) => r.every !== sent[i]?.every || r.value !== sent[i]?.value)) {
      return apiError("Check the rules: days are 1 to 31, percentages 1 to 100, amounts more than 0, at most 20 rules.", 400);
    }
    const { error } = await table().upsert({ campus_id: campusId, school_id: schoolId, rules: clean.rules, free_absences: clean.freeAbsences, updated_at: new Date().toISOString() }, { onConflict: "campus_id" });
    if (error) return apiError(error.message, 500);
    return apiOk({ rules: clean });
  }

  const { data, error } = await table().select("rules, free_absences").eq("campus_id", campusId).maybeSingle();
  if (error) return apiError(error.message, 500);
  return apiOk({ rules: cleanSalaryRules({ freeAbsences: data?.free_absences, rules: data?.rules }) });
}
