import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  apiError,
  apiOk,
  asTrimmedString,
  isValidSlug,
  parseJsonBody,
  requireApiAuth,
} from "@/lib/supabase/apiGuard";
import { MOCK_SCHOOLS } from "@/lib/services/mockData";

export async function GET() {
  const guard = await requireApiAuth({
    allowedRoles: ["group"],
    allowMockRead: true,
  });
  if (!guard.ok) return guard.response;

  if (guard.mode === "mock") {
    return apiOk({ mode: "mock", campuses: MOCK_SCHOOLS[0].campuses });
  }

  const schoolId = guard.profile.school_id;
  if (!schoolId) return apiError("No school scope assigned.", 400);

  const { data, error } = await guard.supabase
    .from("campuses")
    .select("id, school_id, slug, name, city, head_name, features, bank_name, bank_account_title, bank_account_no, created_at")
    .eq("school_id", schoolId)
    .order("created_at", { ascending: true });

  if (error) return apiError(error.message, 500);
  return apiOk({ mode: "supabase", campuses: data ?? [] });
}

interface CreateCampusPayload {
  name?: unknown;
  slug?: unknown;
  city?: unknown;
  head_name?: unknown;
}

export async function POST(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["group"],
    allowMockRead: false,
    requireWritable: true,
  });
  if (!guard.ok) return guard.response;

  const schoolId = guard.profile.school_id;
  if (!schoolId) return apiError("No school scope assigned.", 400);

  const body = await parseJsonBody<CreateCampusPayload>(request);
  if (!body) return apiError("Invalid JSON payload.", 400);

  const name = asTrimmedString(body.name);
  const slug = asTrimmedString(body.slug).toLowerCase();
  const city = asTrimmedString(body.city);
  const headName = asTrimmedString(body.head_name);

  if (!name || !city) {
    return apiError("Campus name and city are required.", 400);
  }
  if (!isValidSlug(slug)) {
    return apiError(
      "Campus slug must be 3–48 lowercase alphanumeric characters or hyphens.",
      400
    );
  }

  const { count } = await guard.supabase
    .from("campuses")
    .select("id", { count: "exact", head: true })
    .eq("school_id", schoolId);

  if ((count ?? 0) >= 30) {
    return apiError("Maximum limit of 30 campuses per school reached.", 400);
  }

  // Plan campus limit (plan_configs.campus_limit; null = unlimited).
  const admin = createSupabaseAdminClient();
  const { data: sch } = await admin.from("schools").select("plan").eq("id", schoolId).single();
  const { data: planCfg } = sch ? await admin.from("plan_configs").select("campus_limit").eq("tier", sch.plan).maybeSingle() : { data: null };
  if (planCfg?.campus_limit != null && (count ?? 0) >= planCfg.campus_limit) {
    return apiError(`Your ${sch!.plan} plan allows ${planCfg.campus_limit} campus${planCfg.campus_limit === 1 ? "" : "es"}. Upgrade your plan to add more.`, 403);
  }

  const { data: campus, error } = await guard.supabase
    .from("campuses")
    .insert({
      school_id: schoolId,
      slug,
      name: name.slice(0, 120),
      city: city.slice(0, 80),
      head_name: headName.slice(0, 120),
    })
    .select("id, school_id, slug, name, city, head_name, created_at")
    .single();

  if (error) {
    const status = error.code === "23505" ? 409 : 500;
    return apiError(
      status === 409 ? `Campus slug "${slug}" already exists in this school.` : error.message,
      status
    );
  }

  // Seed default discount_rules for the new campus
  const { error: rulesErr } = await guard.supabase.from("discount_rules").insert({
    school_id: schoolId,
    campus_id: campus.id,
  });
  if (rulesErr) {
    await guard.supabase.from("campuses").delete().eq("id", campus.id);
    return apiError(`Failed to initialize campus discount rules: ${rulesErr.message}`, 500);
  }

  return apiOk({ campus }, 201);
}

interface UpdateCampusPayload {
  campusId?: unknown;
  name?: unknown;
  city?: unknown;
  head_name?: unknown;
  bank_name?: unknown;
  bank_account_title?: unknown;
  bank_account_no?: unknown;
}

/** Rename / relocate a campus and set its fee-collection bank account. Email, phone and "setting up" status have no column in the schema. */
export async function PATCH(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["group"],
    allowMockRead: false,
    requireWritable: true,
  });
  if (!guard.ok) return guard.response;

  const schoolId = guard.profile.school_id;
  if (!schoolId) return apiError("No school scope assigned.", 400);

  const body = await parseJsonBody<UpdateCampusPayload>(request);
  if (!body) return apiError("Invalid JSON payload.", 400);

  const campusId = asTrimmedString(body.campusId);
  if (!campusId) return apiError("campusId is required.", 400);

  const patch: Record<string, unknown> = {};
  const name = asTrimmedString(body.name);
  const city = asTrimmedString(body.city);
  const headName = asTrimmedString(body.head_name);
  if (name) patch.name = name.slice(0, 120);
  if (city) patch.city = city.slice(0, 80);
  if (body.head_name !== undefined) patch.head_name = headName.slice(0, 120);
  for (const k of ["bank_name", "bank_account_title", "bank_account_no"] as const) {
    if (body[k] !== undefined) patch[k] = asTrimmedString(body[k]).slice(0, 120);
  }
  if (Object.keys(patch).length === 0) return apiError("Nothing to update.", 400);

  const { data, error } = await guard.supabase
    .from("campuses")
    .update(patch)
    .eq("id", campusId)
    .eq("school_id", schoolId)
    .select("id, school_id, slug, name, city, head_name, features, bank_name, bank_account_title, bank_account_no, created_at")
    .maybeSingle();

  if (error) return apiError(error.message, 500);
  if (!data) return apiError("Campus not found for your school.", 404);
  return apiOk({ campus: data });
}
