import {
  apiError,
  apiOk,
  asTrimmedString,
  isValidIsoDate,
  MAX_COUNT,
  MAX_FEE_PKR,
  parseBoundedInt,
  parseJsonBody,
  requireApiAuth,
  isValidEmail,
  isValidSlug,
} from "@/lib/supabase/apiGuard";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { FEATURE_KEYS, RESERVED_SLUGS, ROLE_KEYS, UUID_RE, saveSchoolExtra, type SchoolExtra } from "@/lib/supabase/schoolExtras";
import { checkEmailDomain } from "@/lib/supabase/emailDomain";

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
  expected_students?: unknown;
}

/** Boolean-only map with known keys, or an error message. */
function parseFlagMap(val: unknown, known: Set<string>, label: string): Record<string, boolean> | string {
  if (!val || typeof val !== "object" || Array.isArray(val)) return `${label} must be an object of true/false values.`;
  const out: Record<string, boolean> = {};
  for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
    if (!known.has(k)) return `Unknown ${label} key "${k}".`;
    if (typeof v !== "boolean") return `${label} "${k}" must be true or false.`;
    out[k] = v;
  }
  return out;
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

  // Typed text is saved as typed or rejected; it is never cut short.
  const name = asTrimmedString(body.name);
  if (name.length > 120) return apiError("School name can be at most 120 characters.", 400);
  if (name) patch.name = name;

  const city = asTrimmedString(body.city);
  if (city.length > 80) return apiError("City can be at most 80 characters.", 400);
  if (city) patch.city = city;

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
      const lim = parseBoundedInt(body.student_limit, 1, MAX_COUNT);
      if (lim === null) {
        return apiError(`Student limit must be a whole number from 1 to ${MAX_COUNT.toLocaleString("en-US")}, or empty for unlimited.`, 400);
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
      return apiError("Monthly price cannot be negative.", 400);
    }
    if (price > MAX_FEE_PKR) return apiError("Monthly price is too large.", 400);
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

  // Current row, needed to merge features / roles and to sync the principal login email.
  const needsCurrent = body.features !== undefined || body.enabled_roles !== undefined || body.principal_email !== undefined;
  const { data: current } = needsCurrent
    ? await guard.supabase.from("schools").select("features, enabled_roles, principal_email").eq("id", id).maybeSingle()
    : { data: null };
  if (needsCurrent && !current) return apiError("School not found.", 404);

  if (body.features !== undefined) {
    const flags = parseFlagMap(body.features, FEATURE_KEYS, "features");
    if (typeof flags === "string") return apiError(flags, 400);
    patch.features = { ...(current?.features as Record<string, boolean>), ...flags };
  }

  if (body.enabled_roles !== undefined) {
    const flags = parseFlagMap(body.enabled_roles, ROLE_KEYS, "enabled_roles");
    if (typeof flags === "string") return apiError(flags, 400);
    // Admin and Teacher can never be switched off (the school would be locked out); the Executive Principal may be.
    patch.enabled_roles = { ...(current?.enabled_roles as Record<string, boolean>), ...flags, admin: true, teacher: true };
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
    if (country.length > 80) return apiError("Country can be at most 80 characters.", 400);
    patch.country = country;
  }

  if (body.principal_email !== undefined) {
    const email = asTrimmedString(body.principal_email).toLowerCase();
    if (!isValidEmail(email)) return apiError("A valid admin email is required.", 400);
    if (email !== current?.principal_email) {
      const domainErr = await checkEmailDomain(email);
      if (domainErr) return apiError(domainErr, 400);
    }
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
      return apiError(`Student limit cannot exceed ${cfg.student_limit.toLocaleString("en-US")} on the ${plan} plan.`, 400);
    }
  }

  const extra: SchoolExtra = {};
  if (body.payment_method !== undefined) {
    const method = asTrimmedString(body.payment_method);
    if (method.length > 80) return apiError("Payment method can be at most 80 characters.", 400);
    extra.paymentMethod = method;
  }
  if (body.address !== undefined) {
    const address = asTrimmedString(body.address);
    if (address.length > 240) return apiError("School address can be at most 240 characters.", 400);
    extra.address = address;
  }
  if (body.grace_override !== undefined) {
    if (body.grace_override === null) extra.graceOverride = null;
    else {
      const g = body.grace_override as { days?: unknown; reason?: unknown };
      const days = Number(g.days);
      if (!Number.isInteger(days) || days < 1 || days > 30) return apiError("Grace days must be 1 to 30.", 400);
      const reason = asTrimmedString(g.reason);
      if (reason.length > 240) return apiError("The exception reason can be at most 240 characters.", 400);
      extra.graceOverride = { days, reason };
    }
  }
  if (body.expected_students !== undefined) {
    if (body.expected_students === null) {
      extra.expectedStudents = undefined; // key is dropped when stored, so the value is "not set"
    } else {
      // Numbers only (a string such as "5" is rejected).
      const n = typeof body.expected_students === "number" ? parseBoundedInt(body.expected_students, 0, MAX_COUNT) : null;
      if (n === null) return apiError(`Students (approx.) must be a whole number from 0 to ${MAX_COUNT.toLocaleString("en-US")}.`, 400);
      // Same cap as Add: the approximation cannot exceed the student limit of the school's (new or current) plan.
      let plan = patch.plan as string | undefined;
      if (!plan) {
        const { data: cur } = await guard.supabase.from("schools").select("plan").eq("id", id).maybeSingle();
        if (!cur) return apiError("School not found.", 404);
        plan = cur.plan as string;
      }
      const { data: cfg } = await guard.supabase.from("plan_configs").select("student_limit").eq("tier", plan).single();
      if (cfg?.student_limit != null && n > cfg.student_limit) {
        return apiError(`Students (approx.) cannot exceed the ${cfg.student_limit.toLocaleString("en-US")} student limit of the ${plan} plan.`, 400);
      }
      extra.expectedStudents = n;
    }
  }
  if (Object.keys(extra).length) {
    const { data: exists } = await guard.supabase.from("schools").select("id").eq("id", id).maybeSingle();
    if (!exists) return apiError("School not found.", 404);
    const err = await saveSchoolExtra(id, extra);
    if (err) return apiError(err, 500);
    if (Object.keys(patch).length <= 1) {
      // Settings kept outside the schools table: answer with the school like every other field does.
      const { data: row } = await guard.supabase.from("schools").select(SCHOOL_SAFE_COLUMNS).eq("id", id).single();
      return apiOk({ school: row });
    }
  }

  if (Object.keys(patch).length <= 1) {
    return apiError("No valid fields provided to update.", 400);
  }

  // Principal login follows the school's principal email (no credentials email is sent).
  const oldEmail = typeof current?.principal_email === "string" ? current.principal_email : null;
  const newEmail = typeof patch.principal_email === "string" ? patch.principal_email : null;
  let principalSync: { userId: string; oldEmail: string } | null = null;
  if (oldEmail && newEmail && newEmail !== oldEmail) {
    const admin = createSupabaseAdminClient();
    const { data: prof } = await admin
      .from("profiles")
      .select("id")
      .eq("school_id", id)
      .eq("role", "group")
      .eq("email", oldEmail.toLowerCase())
      .maybeSingle();
    if (prof) {
      const { error: authErr } = await admin.auth.admin.updateUserById(prof.id, { email: newEmail, email_confirm: true });
      if (authErr) return apiError("That email is already used by another account.", 409);
      await admin.from("profiles").update({ email: newEmail }).eq("id", prof.id);
      principalSync = { userId: prof.id, oldEmail };
    }
  }

  const { data, error } = await guard.supabase
    .from("schools")
    .update(patch)
    .eq("id", id)
    .select(SCHOOL_SAFE_COLUMNS)
    .single();

  if (error) {
    if (principalSync) {
      const admin = createSupabaseAdminClient();
      await admin.auth.admin.updateUserById(principalSync.userId, { email: principalSync.oldEmail });
      await admin.from("profiles").update({ email: principalSync.oldEmail }).eq("id", principalSync.userId);
    }
    if (error.code === "PGRST116") return apiError("School not found.", 404);
    console.error("schools PATCH failed", error.message);
    return apiError("Could not save.", 500);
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
