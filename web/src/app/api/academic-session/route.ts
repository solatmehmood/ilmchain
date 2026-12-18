import { apiError, apiOk, requireApiAuth } from "@/lib/supabase/apiGuard";

/** Name of the signed-in user's running academic session, for the sidebar and exports. */
export async function GET() {
  const guard = await requireApiAuth({ allowedRoles: ["group", "admin", "accountant", "teacher", "parent"] });
  if (!guard.ok) return guard.response;
  if (!guard.profile.school_id) return apiOk({ name: null, term: null, startDate: null, endDate: null });
  const { data, error } = await guard.supabase
    .from("academic_sessions")
    .select("name, term, start_date, end_date")
    .eq("school_id", guard.profile.school_id)
    .eq("is_default", true)
    .maybeSingle();
  if (error) return apiError("Could not load the academic session.", 500);
  return apiOk({ name: data?.name ?? null, term: data?.term ?? null, startDate: data?.start_date ?? null, endDate: data?.end_date ?? null });
}
