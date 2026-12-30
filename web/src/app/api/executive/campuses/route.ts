import { oversightOff } from "@/lib/supabase/schoolFeatures";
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

  if (await oversightOff(guard.supabase, schoolId, guard.profile.offModules)) return apiOk({ mode: "supabase", campuses: [] });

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
  if (name.length > 120 || headName.length > 120) return apiError("Campus and head names can be at most 120 characters.", 400);
  if (city.length > 80) return apiError("City can be at most 80 characters.", 400);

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


  const { data: campus, error } = await guard.supabase
    .from("campuses")
    .insert({
      school_id: schoolId,
      slug,
      name: name,
      city: city,
      head_name: headName,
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
  if (name.length > 120 || headName.length > 120) return apiError("Campus and head names can be at most 120 characters.", 400);
  if (city.length > 80) return apiError("City can be at most 80 characters.", 400);
  if (["bank_name", "bank_account_title", "bank_account_no"].some((k) => asTrimmedString((body as unknown as Record<string, unknown>)[k]).length > 120)) return apiError("Bank details can be at most 120 characters each.", 400);
  if (name) patch.name = name;
  if (city) patch.city = city;
  if (body.head_name !== undefined) patch.head_name = headName;
  for (const k of ["bank_name", "bank_account_title", "bank_account_no"] as const) {
    if (body[k] !== undefined) patch[k] = asTrimmedString(body[k]);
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
