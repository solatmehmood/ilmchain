import {
  apiError,
  apiOk,
  asTrimmedString,
  isValidIsoDate,
  parseJsonBody,
  requireApiAuth,
  isValidEmail,
  isValidSlug,
} from "@/lib/supabase/apiGuard";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { RESERVED_SLUGS, UUID_RE, saveSchoolExtra } from "@/lib/supabase/schoolExtras";

const ALLOWED_PLANS = new Set(["Starter", "Growth", "Enterprise"]);
const ALLOWED_STATUSES = new Set(["Active", "Trial", "Grace", "Locked"]);
const ALLOWED_LOCKOUT_MODES = new Set(["blur", "force_signout"]);

const SCHOOL_SAFE_COLUMNS =
  "id, slug, name, city, country, principal_email, plan, monthly_fee_pkr, student_limit, status, lockout_mode, accent_color, logo_url, assistant_name, enabled_roles, features, next_invoice_date, trial_ends_at, deleted_at, delete_reason, created_at, updated_at";

interface UpdateSchoolPayload {
  name?: unknown;
  city?: unknown;
  plan?: unknown;
  status?: unknown;
  student_limit?: unknown;
  monthly_fee_pkr?: unknown;
  monthly_price_pkr?: unknown;
  lockout_mode?: unknown;
  assistant_name?: unknown;
  features?: unknown;
  enabled_roles?: unknown;
  next_invoice_date?: unknown;
  trial_ends_at?: unknown;
  slug?: unknown;
  country?: unknown;
  address?: unknown;
  logo_url?: unknown;
  principal_email?: unknown;
  payment_method?: unknown;
  grace_override?: unknown;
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

  const body = await parseJsonBody<UpdateSchoolPayload>(request);
  if (!body) return apiError("Invalid JSON payload.", 400);

  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };

  const name = asTrimmedString(body.name);
  if (name) patch.name = name.slice(0, 120);

  const city = asTrimmedString(body.city);
  if (city) patch.city = city.slice(0, 80);

  if (body.plan !== undefined) {
    const plan = asTrimmedString(body.plan);
    if (!ALLOWED_PLANS.has(plan)) return apiError("Invalid plan.", 400);
    patch.plan = plan;
  }

  if (body.status !== undefined) {
    const status = asTrimmedString(body.status);
    if (!ALLOWED_STATUSES.has(status)) return apiError("Invalid status.", 400);
    patch.status = status;
  }

  if (body.student_limit !== undefined) {
    if (body.student_limit === null) {
      patch.student_limit = null;
    } else {
      const lim = Number(body.student_limit);
      if (!Number.isInteger(lim) || lim < 1) {
        return apiError("student_limit must be a positive integer or null.", 400);
      }
      patch.student_limit = lim;
    }
  }

  const rawFee =
    body.monthly_fee_pkr !== undefined
      ? body.monthly_fee_pkr
      : body.monthly_price_pkr;
  if (rawFee !== undefined) {
    const price = Number(rawFee);
    if (!Number.isFinite(price) || price < 0) {
      return apiError("monthly_fee_pkr cannot be negative.", 400);
    }
    patch.monthly_fee_pkr = Math.round(price);
  }

  if (body.lockout_mode !== undefined) {
    const mode = asTrimmedString(body.lockout_mode);
    if (!ALLOWED_LOCKOUT_MODES.has(mode)) return apiError("Invalid lockout_mode.", 400);
    patch.lockout_mode = mode;
  }

  const assistantName = asTrimmedString(body.assistant_name);
  if (assistantName) {
    patch.assistant_name = assistantName.slice(0, 40);
  }

  if (body.features && typeof body.features === "object" && !Array.isArray(body.features)) {
    patch.features = body.features;
  }

  if (
    body.enabled_roles &&
    typeof body.enabled_roles === "object" &&
    !Array.isArray(body.enabled_roles)
  ) {
    patch.enabled_roles = body.enabled_roles;
  }

  if (body.next_invoice_date !== undefined) {
    if (!isValidIsoDate(body.next_invoice_date)) {
      return apiError("next_invoice_date must be YYYY-MM-DD.", 400);
    }
    patch.next_invoice_date = body.next_invoice_date;
  }

  if (body.trial_ends_at !== undefined) {
    if (body.trial_ends_at !== null && !isValidIsoDate(body.trial_ends_at)) {
      return apiError("trial_ends_at must be YYYY-MM-DD or null.", 400);
    }
    patch.trial_ends_at = body.trial_ends_at;
  }

  if (body.country !== undefined) {
    const country = asTrimmedString(body.country);
    if (!country) return apiError("Country is required.", 400);
    patch.country = country.slice(0, 80);
  }

  if (body.principal_email !== undefined) {
    const email = asTrimmedString(body.principal_email).toLowerCase();
    if (!isValidEmail(email)) return apiError("A valid admin email is required.", 400);
    patch.principal_email = email;
  }

  if (body.slug !== undefined) {
    const slug = asTrimmedString(body.slug).toLowerCase();
    if (!isValidSlug(slug)) return apiError("Subdomains use 3–48 lowercase letters, numbers or hyphens.", 400);
    if (RESERVED_SLUGS.has(slug)) return apiError(`"${slug}" is reserved.`, 400);
    const { data: taken } = await guard.supabase.from("schools").select("id").eq("slug", slug).neq("id", id).maybeSingle();
    if (taken) return apiError(`Slug "${slug}" is already in use.`, 409);
    patch.slug = slug;
  }

  if (body.logo_url !== undefined) {
    if (body.logo_url === null || body.logo_url === "") {
      patch.logo_url = null;
    } else {
      const rawLogo = asTrimmedString(body.logo_url);
      if (
        (rawLogo.startsWith("https://") || rawLogo.startsWith("data:image/")) &&
        rawLogo.length <= 450_000
      ) {
        patch.logo_url = rawLogo;
      } else {
        return apiError("Invalid logo image.", 400);
      }
    }
  }

  // Student limit may never exceed the cap of the school's (new or current) plan; a null cap means unlimited.
  if (typeof patch.student_limit === "number") {
    let plan = patch.plan as string | undefined;
    if (!plan) {
      const { data: cur } = await guard.supabase.from("schools").select("plan").eq("id", id).maybeSingle();
      if (!cur) return apiError("School not found.", 404);
      plan = cur.plan as string;
    }
    const { data: cfg } = await guard.supabase.from("plan_configs").select("student_limit").eq("tier", plan).single();
    if (cfg?.student_limit != null && patch.student_limit > cfg.student_limit) {
      return apiError(`Student limit must be <= ${cfg.student_limit} for the ${plan} plan.`, 400);
    }
  }

  const extra: { paymentMethod?: string; address?: string; graceOverride?: { days: number; reason: string } | null } = {};
  if (body.payment_method !== undefined) extra.paymentMethod = asTrimmedString(body.payment_method).slice(0, 80);
  if (body.address !== undefined) extra.address = asTrimmedString(body.address).slice(0, 240);
  if (body.grace_override !== undefined) {
    if (body.grace_override === null) extra.graceOverride = null;
    else {
      const g = body.grace_override as { days?: unknown; reason?: unknown };
      const days = Number(g.days);
      if (!Number.isInteger(days) || days < 1 || days > 30) return apiError("Grace days must be 1 to 30.", 400);
      extra.graceOverride = { days, reason: asTrimmedString(g.reason).slice(0, 240) };
    }
  }
  if (Object.keys(extra).length) {
    const { data: exists } = await guard.supabase.from("schools").select("id").eq("id", id).maybeSingle();
    if (!exists) return apiError("School not found.", 404);
    const err = await saveSchoolExtra(id, extra);
    if (err) return apiError(err, 500);
    if (Object.keys(patch).length <= 1) return apiOk({ saved: true });
  }

  if (Object.keys(patch).length <= 1) {
    return apiError("No valid fields provided to update.", 400);
  }

  const { data, error } = await guard.supabase
    .from("schools")
    .update(patch)
    .eq("id", id)
    .select(SCHOOL_SAFE_COLUMNS)
    .single();

  if (error) {
    if (error.code === "PGRST116") return apiError("School not found.", 404);
    return apiError(error.message, 500);
  }
  return apiOk({ school: data });
}

// POST /api/super-admin/schools/[id] with { action: "restore" } restores a soft-deleted school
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
  const body = await parseJsonBody<{ action?: unknown }>(request);
  if (asTrimmedString(body?.action) !== "restore") {
    return apiError("Unsupported action. Expected { action: 'restore' }.", 400);
  }

  const { data, error } = await guard.supabase
    .from("schools")
    .update({ deleted_at: null, delete_reason: null, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select(SCHOOL_SAFE_COLUMNS)
    .single();

  if (error) {
    if (error.code === "PGRST116") return apiError("School not found.", 404);
    return apiError(error.message, 500);
  }
  return apiOk({ school: data, restored: true });
}

// DELETE /api/super-admin/schools/[id] — requires exact confirmName match (SA-MOD-14)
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
  const permanent = url.searchParams.get("permanent") === "true";

  const body = await parseJsonBody<{ confirmName?: unknown; reason?: unknown }>(request);
  const confirmName = asTrimmedString(body?.confirmName);
  const reason = asTrimmedString(body?.reason).slice(0, 240) || null;

  const { data: school, error: fetchErr } = await guard.supabase
    .from("schools")
    .select("id, name, deleted_at")
    .eq("id", id)
    .single();

  if (fetchErr || !school) {
    return apiError("School not found.", 404);
  }

  if (confirmName !== school.name) {
    return apiError(
      "Confirmation failed: confirmName must exactly match the school name.",
      400
    );
  }

  if (permanent) {
    if (!school.deleted_at) {
      return apiError(
        "School must be soft-deleted before permanent deletion.",
        400
      );
    }
    // Collect the school's sign-in accounts first: deleting the school removes the profiles but not the auth users.
    const admin = createSupabaseAdminClient();
    const { data: members, error: memberErr } = await admin.from("profiles").select("id, role").eq("school_id", id);
    if (memberErr) return apiError(memberErr.message, 500);
    const { error: delErr } = await guard.supabase
      .from("schools")
      .delete()
      .eq("id", id);
    if (delErr) return apiError(delErr.message, 500);
    for (const m of members ?? []) {
      if (m.role !== "superadmin") await admin.auth.admin.deleteUser(m.id);
    }
    await admin.from("platform_settings").delete().in("key", [`school_extra:${id}`, `ptms:${id}`]);
    return apiOk({ deleted: true, permanent: true });
  }

  const { data: softDeleted, error: softErr } = await guard.supabase
    .from("schools")
    .update({
      deleted_at: new Date().toISOString(),
      delete_reason: reason,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .select(SCHOOL_SAFE_COLUMNS)
    .single();

  if (softErr) return apiError(softErr.message, 500);
  return apiOk({ school: softDeleted, deleted: true, permanent: false });
}
