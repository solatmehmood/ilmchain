import {
  apiError,
  apiOk,
  asTrimmedString,
  parseJsonBody,
  requireApiAuth,
} from "@/lib/supabase/apiGuard";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { UUID_RE } from "@/lib/supabase/schoolExtras";

interface CampusPayload {
  slug?: unknown;
  name?: unknown;
  city?: unknown;
  headName?: unknown;
}

interface UpdateCampusPayload extends CampusPayload {
  campusId?: unknown;
  features?: unknown;
}

const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,29}$/;

async function schoolExists(schoolId: string): Promise<boolean> {
  const admin = createSupabaseAdminClient();
  const { data } = await admin.from("schools").select("id").eq("id", schoolId).maybeSingle();
  return Boolean(data);
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireApiAuth({
    allowedRoles: ["superadmin"],
    allowMockRead: false,
  });
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  if (!UUID_RE.test(id)) return apiError("A valid school ID is required.", 400);
  if (!(await schoolExists(id))) return apiError("School not found.", 404);

  const body = await parseJsonBody<CampusPayload>(request);
  if (!body) return apiError("Invalid JSON payload.", 400);

  const slug = asTrimmedString(body.slug).toLowerCase() || asTrimmedString(body.name).toLowerCase().replace(/[^a-z0-9-]+/g, "-");
  const name = asTrimmedString(body.name);
  const city = asTrimmedString(body.city);
  const headName = asTrimmedString(body.headName);
  if (name.length > 120 || headName.length > 120) return apiError("Campus and head names can be at most 120 characters.", 400);
  if (city.length > 80) return apiError("City can be at most 80 characters.", 400);

  if (!name) return apiError("Campus name is required.", 400);
  if (!slug || !SLUG_RE.test(slug)) return apiError("Campus short code must be 2–30 letters or numbers.", 400);

  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("campuses")
    .insert({
      school_id: id,
      slug,
      name: name,
      city: city || "Karachi",
      head_name: headName,
    })
    .select("id, school_id, slug, name, city, head_name")
    .single();

  if (error) {
    if (error.code === "23505") return apiError("That campus short code is already used for this school.", 409);
    return apiError(error.message, 500);
  }
  return apiOk({ campus: data }, 201);
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireApiAuth({
    allowedRoles: ["superadmin"],
    allowMockRead: false,
  });
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  if (!UUID_RE.test(id)) return apiError("A valid school ID is required.", 400);

  const body = await parseJsonBody<UpdateCampusPayload>(request);
  if (!body) return apiError("Invalid JSON payload.", 400);

  const campusId = asTrimmedString(body.campusId);
  if (!UUID_RE.test(campusId)) return apiError("A valid campusId is required.", 400);

  const patch: Record<string, unknown> = {};
  const name = asTrimmedString(body.name);
  const city = asTrimmedString(body.city);
  const headName = asTrimmedString(body.headName);
  if (name.length > 120 || headName.length > 120) return apiError("Campus and head names can be at most 120 characters.", 400);
  if (city.length > 80) return apiError("City can be at most 80 characters.", 400);
  if (name) patch.name = name;
  if (city) patch.city = city;
  if (body.headName !== undefined) patch.head_name = headName;
  if (body.features && typeof body.features === "object" && !Array.isArray(body.features)) {
    patch.features = Object.fromEntries(Object.entries(body.features).filter(([k, v]) => typeof v === "boolean" && k !== "students"));
  }
  if (Object.keys(patch).length === 0) return apiError("Nothing to update.", 400);

  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("campuses")
    .update(patch)
    .eq("id", campusId)
    .eq("school_id", id)
    .select("id, school_id, slug, name, city, head_name, features")
    .maybeSingle();

  if (error) return apiError(error.message, 500);
  if (!data) return apiError("Campus not found for this school.", 404);
  return apiOk({ campus: data });
}

/** What deleting a campus would affect: enrolled students and staff linked to it (for the confirm dialog). */
async function campusUsage(schoolId: string, campusId: string) {
  const admin = createSupabaseAdminClient();
  const [students, staff] = await Promise.all([
    admin.from("students").select("id", { count: "exact", head: true }).eq("school_id", schoolId).eq("campus_id", campusId),
    admin.from("profiles").select("id", { count: "exact", head: true }).eq("school_id", schoolId).eq("campus_id", campusId),
  ]);
  if (students.error) return { error: students.error.message } as const;
  if (staff.error) return { error: staff.error.message } as const;
  return { students: students.count ?? 0, staff: staff.count ?? 0 } as const;
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireApiAuth({
    allowedRoles: ["superadmin"],
    allowMockRead: false,
  });
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  if (!UUID_RE.test(id)) return apiError("A valid school ID is required.", 400);
  const campusId = asTrimmedString(new URL(request.url).searchParams.get("campusId"));
  if (!UUID_RE.test(campusId)) return apiError("A valid campusId is required.", 400);

  const usage = await campusUsage(id, campusId);
  if ("error" in usage) return apiError("Could not check the campus.", 500);
  return apiOk({ students: usage.students, staff: usage.staff });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireApiAuth({
    allowedRoles: ["superadmin"],
    allowMockRead: false,
  });
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  if (!UUID_RE.test(id)) return apiError("A valid school ID is required.", 400);

  const url = new URL(request.url);
  let campusId = asTrimmedString(url.searchParams.get("campusId"));
  if (!campusId) {
    const body = await parseJsonBody<{ campusId?: unknown }>(request);
    campusId = asTrimmedString(body?.campusId);
  }
  if (!UUID_RE.test(campusId)) return apiError("A valid campusId is required.", 400);

  const admin = createSupabaseAdminClient();
  const { data: list, error: listErr } = await admin
    .from("campuses")
    .select("id")
    .eq("school_id", id)
    .order("created_at", { ascending: true });

  if (listErr) return apiError(listErr.message, 500);
  if (!list || list.length <= 1) {
    return apiError("A school must keep at least one campus.", 400);
  }
  if (!list.some((c) => c.id === campusId)) return apiError("Campus not found for this school.", 404);

  // Deleting a campus removes its students, classes and records with it, so a campus that holds students cannot be deleted.
  const usage = await campusUsage(id, campusId);
  if ("error" in usage) return apiError("Could not check the campus.", 500);
  if (usage.students > 0) {
    return apiError(
      `This campus has ${usage.students.toLocaleString("en-US")} student${usage.students === 1 ? "" : "s"}. Move or remove them first, then delete the campus.`,
      409
    );
  }
  // School admins must never be left without a campus (every API would answer 403): move them to a remaining campus.
  const remaining = list.find((c) => c.id !== campusId);
  if (remaining) {
    const { error: moveErr } = await admin
      .from("profiles")
      .update({ campus_id: remaining.id })
      .eq("school_id", id)
      .eq("campus_id", campusId)
      .eq("role", "admin");
    if (moveErr) return apiError("Could not move the school admin to another campus.", 500);
  }

  const { data, error } = await admin
    .from("campuses")
    .delete()
    .eq("id", campusId)
    .eq("school_id", id)
    .select("id")
    .maybeSingle();

  if (error) return apiError(error.message, 500);
  if (!data) return apiError("Campus not found for this school.", 404);
  return apiOk({ deleted: true, id: data.id });
}
