import { apiError, apiOk, asTrimmedString, isValidIsoDate, parseJsonBody, requireApiAuth } from "@/lib/supabase/apiGuard";

/** The school's current academic session (one row per school, shared by all its campuses). */

const COLS = "id, name, term, start_date, end_date";

export async function GET() {
  const guard = await requireApiAuth({ allowedRoles: ["admin", "accountant"] });
  if (!guard.ok) return guard.response;
  const schoolId = guard.profile.school_id;
  if (!schoolId) return apiError("No school scope assigned.", 400);
  const { data, error } = await guard.supabase
    .from("academic_sessions")
    .select(COLS)
    .eq("school_id", schoolId)
    .order("is_default", { ascending: false })
    .order("start_date", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) return apiError("Could not load the academic session.", 500);
  return apiOk({ session: data });
}

export async function PATCH(request: Request) {
  const guard = await requireApiAuth({ allowedRoles: ["admin"], requireWritable: true });
  if (!guard.ok) return guard.response;
  const schoolId = guard.profile.school_id;
  if (!schoolId) return apiError("No school scope assigned.", 400);

  const body = await parseJsonBody<{ term?: unknown; start_date?: unknown; end_date?: unknown }>(request);
  const term = asTrimmedString(body?.term);
  const start = asTrimmedString(body?.start_date);
  const end = asTrimmedString(body?.end_date);
  if (!term || term.length > 40) return apiError("term is required.", 400);
  if (!isValidIsoDate(start) || !isValidIsoDate(end)) return apiError("start_date and end_date must be YYYY-MM-DD.", 400);
  if (end <= start) return apiError("End date must be after the start date.", 400);

  const { data: current } = await guard.supabase
    .from("academic_sessions")
    .select("id")
    .eq("school_id", schoolId)
    .order("is_default", { ascending: false })
    .order("start_date", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!current) return apiError("No academic session is configured for this school.", 404);

  const { data, error } = await guard.supabase
    .from("academic_sessions")
    .update({ term, start_date: start, end_date: end })
    .eq("id", current.id)
    .eq("school_id", schoolId)
    .select(COLS)
    .maybeSingle();
  if (error || !data) return apiError("Could not save the academic session.", 500);
  return apiOk({ session: data });
}
