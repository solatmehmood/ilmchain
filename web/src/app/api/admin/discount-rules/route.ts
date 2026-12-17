import {
  apiError,
  apiOk,
  parseJsonBody,
  requireApiAuth,
} from "@/lib/supabase/apiGuard";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const MOCK_RULES = {
  school_id: "sch-1",
  campus_id: "cmp-1",
  sibling_second_child_pct: 10,
  sibling_third_plus_pct: 15,
  teacher_child_pct: 50,
  merit_default_pct: 15,
  reference_default_pct: 10,
  reference_max_pct: 25,
  custom_max_pct: 30,
  late_fine_pkr: 500,
  require_reason_for_custom_and_ref: true,
};

export async function GET(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["admin", "accountant", "group"],
    allowMockRead: true,
  });
  if (!guard.ok) return guard.response;

  if (guard.mode === "mock") {
    return apiOk({ mode: "mock", rules: MOCK_RULES });
  }

  const schoolId = guard.profile.school_id;
  if (!schoolId) return apiError("No school scope assigned.", 400);

  const url = new URL(request.url);
  let targetCampusId = guard.profile.campus_id;

  if (guard.profile.role === "group") {
    targetCampusId = url.searchParams.get("campusId") ?? null;
    if (!targetCampusId) {
      const { data, error } = await guard.supabase
        .from("discount_rules")
        .select("*")
        .eq("school_id", schoolId);
      if (error) return apiError(error.message, 500);
      return apiOk({ mode: "supabase", rules: data ?? [] });
    }
  } else if (!targetCampusId) {
    return apiError("Campus scope missing.", 403);
  }

  const { data, error } = await guard.supabase
    .from("discount_rules")
    .select("*")
    .eq("school_id", schoolId)
    .eq("campus_id", targetCampusId)
    .maybeSingle();

  if (error) return apiError(error.message, 500);
  return apiOk({ mode: "supabase", rules: data ?? null });
}

interface UpdateDiscountRulesPayload {
  sibling_second_child_pct?: number;
  sibling_third_plus_pct?: number;
  teacher_child_pct?: number;
  merit_default_pct?: number;
  reference_default_pct?: number;
  reference_max_pct?: number;
  custom_max_pct?: number;
  late_fine_pkr?: number;
  require_reason_for_custom_and_ref?: boolean;
}

const PCT_FIELDS = [
  "sibling_second_child_pct",
  "sibling_third_plus_pct",
  "teacher_child_pct",
  "merit_default_pct",
  "reference_default_pct",
  "reference_max_pct",
  "custom_max_pct",
] as const;

export async function PATCH(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["admin", "accountant"],
    allowMockRead: false,
    requireWritable: true,
  });
  if (!guard.ok) return guard.response;

  const schoolId = guard.profile.school_id;
  const campusId = guard.profile.campus_id;
  if (!schoolId || !campusId) {
    return apiError("School and campus scope are required.", 403);
  }

  const body = await parseJsonBody<UpdateDiscountRulesPayload>(request);
  if (!body) return apiError("Invalid JSON payload.", 400);

  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };

  for (const field of PCT_FIELDS) {
    if (body[field] !== undefined) {
      const val = Number(body[field]);
      if (!Number.isFinite(val) || val < 0 || val > 100) {
        return apiError(`${field} must be between 0 and 100.`, 400);
      }
      patch[field] = val;
    }
  }

  // The Reference default is what the voucher form applies, so the cap may not sit below it.
  if (patch.reference_default_pct !== undefined && body.reference_max_pct === undefined) {
    let q = guard.supabase.from("discount_rules").select("reference_max_pct").eq("school_id", schoolId);
    q = q.eq("campus_id", campusId);
    const { data: cur } = await q.maybeSingle();
    if (Number(patch.reference_default_pct) > Number(cur?.reference_max_pct ?? 25)) patch.reference_max_pct = patch.reference_default_pct;
  }

  if (body.late_fine_pkr !== undefined) {
    const fine = Number(body.late_fine_pkr);
    if (!Number.isFinite(fine) || fine < 0 || fine > 100_000_000) {
      return apiError("late_fine_pkr must be a non-negative number.", 400);
    }
    patch.late_fine_pkr = Math.round(fine);
  }

  if (typeof body.require_reason_for_custom_and_ref === "boolean") {
    patch.require_reason_for_custom_and_ref = body.require_reason_for_custom_and_ref;
  }

  if (Object.keys(patch).length <= 1) {
    return apiError("No valid discount rule fields provided.", 400);
  }

  // RLS allows only group/admin writes; the accountant UI also edits this policy. Scope comes from the profile, never the body.
  const writer = guard.profile.role === "accountant" ? createSupabaseAdminClient() : guard.supabase;
  const { data, error } = await writer
    .from("discount_rules")
    .upsert(
      { school_id: schoolId, campus_id: campusId, ...patch },
      { onConflict: "school_id,campus_id" }
    )
    .select()
    .single();

  if (error) return apiError(error.message, 500);
  return apiOk({ rules: data });
}
