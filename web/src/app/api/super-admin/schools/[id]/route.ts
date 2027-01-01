import { isValidPhone, PHONE_ERROR } from "@/lib/utils/phone";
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
import { MAX_PROOF_CHARS, PAYMENT_METHODS_RECEIVED } from "@/lib/config/payments";
import { appDate } from "@/lib/config/demoDate";
import { dueDay, nextDue } from "@/lib/config/billing";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { FEATURE_KEYS, RESERVED_SLUGS, ROLE_KEYS, UUID_RE, saveSchoolExtra, type SchoolExtra } from "@/lib/supabase/schoolExtras";
import { checkEmailDomain } from "@/lib/supabase/emailDomain";

const ALLOWED_STATUSES = new Set(["Active", "Trial", "Grace", "Locked"]);
const ALLOWED_LOCKOUT_MODES = new Set(["blur", "force_signout"]);

const SCHOOL_SAFE_COLUMNS =
  "id, slug, name, city, country, principal_email, plan, monthly_fee_pkr, billing_cycle, student_limit, status, lockout_mode, accent_color, logo_url, assistant_name, enabled_roles, features, next_invoice_date, trial_ends_at, deleted_at, delete_reason, created_at, updated_at";

interface UpdateSchoolPayload {
  name?: unknown;
  city?: unknown;
  billing_cycle?: unknown;
  status?: unknown;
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
  owner_name?: unknown;
  owner_phone?: unknown;
  payment_method?: unknown;
  grace_override?: unknown;
  expected_students?: unknown;
  activity_log?: unknown;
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

  // Same rule as Add School: no two live schools share a name.
  if (name) {
    const { data: sameName } = await guard.supabase
      .from("schools")
      .select("id")
      .is("deleted_at", null)
      .neq("id", id)
      .ilike("name", name.replace(/[\\%_]/g, "\\$&"))
      .limit(1);
    if (sameName?.length) return apiError("A school with this name already exists.", 409);
  }
  const city = asTrimmedString(body.city);
  if (city.length > 80) return apiError("City can be at most 80 characters.", 400);
  if (city) patch.city = city;

  if (body.status !== undefined) {
    const status = asTrimmedString(body.status);
    if (!ALLOWED_STATUSES.has(status)) return apiError("Invalid status.", 400);
    patch.status = status;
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

  if (body.billing_cycle !== undefined) {
    const cycle = asTrimmedString(body.billing_cycle);
    if (cycle !== "monthly" && cycle !== "yearly") return apiError("Billing must be monthly or yearly.", 400);
    patch.billing_cycle = cycle;
    // A new cycle restarts the due date from today.
    const { data: cur } = await guard.supabase.from("schools").select("billing_cycle, next_invoice_date").eq("id", id).maybeSingle();
    // Not while payment is overdue: that would unlock the school without a payment.
    if (cur && cur.billing_cycle !== cycle && cur.next_invoice_date >= appDate()) patch.next_invoice_date = nextDue(appDate(), cycle);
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
  const needsCurrent = body.features !== undefined || body.enabled_roles !== undefined || body.principal_email !== undefined ||
    body.owner_name !== undefined || body.owner_phone !== undefined;
  const { data: current } = needsCurrent
    ? await guard.supabase.from("schools").select("features, enabled_roles, principal_email").eq("id", id).maybeSingle()
    : { data: null };
  if (needsCurrent && !current) return apiError("School not found.", 404);

  if (body.features !== undefined) {
    const flags = parseFlagMap(body.features, FEATURE_KEYS, "features");
    if (typeof flags === "string") return apiError(flags, 400);
    patch.features = { ...(current?.features as Record<string, boolean>), ...flags, students: true };
  }

  if (body.enabled_roles !== undefined) {
    const flags = parseFlagMap(body.enabled_roles, ROLE_KEYS, "enabled_roles");
    if (typeof flags === "string") return apiError(flags, 400);
    // Admin and Teacher can never be switched off (the school would be locked out); the School Owner may be.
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

  const owner: { full_name?: string; phone?: string } = {};
  if (body.owner_name !== undefined) {
    const name = asTrimmedString(body.owner_name);
    if (!name || name.length > 120) return apiError("Enter the school owner name (up to 120 characters).", 400);
    owner.full_name = name;
  }
  if (body.owner_phone !== undefined) {
    const phone = asTrimmedString(body.owner_phone);
    if (!isValidPhone(phone)) return apiError(PHONE_ERROR, 400);
    owner.phone = phone;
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
      extra.expectedStudents = n;
    }
  }
  if (body.activity_log !== undefined) {
    if (!Array.isArray(body.activity_log)) return apiError("activity_log must be a list.", 400);
    const entries = body.activity_log.slice(0, 20) as Array<{ date?: unknown; text?: unknown; by?: unknown }>;
    if (entries.some((e) => !isValidIsoDate(e?.date) || !asTrimmedString(e?.text)))
      return apiError("An activity entry is not valid.", 400);
    extra.activity = entries.map((e) => ({ date: e.date as string, text: asTrimmedString(e.text).slice(0, 600), by: asTrimmedString(e.by).slice(0, 80) || "Super Admin" }));
  }
  if (patch.status === "Grace") {
    const { data: cur } = await guard.supabase.from("schools").select("status").eq("id", id).maybeSingle();
    if (cur && cur.status !== "Grace") extra.graceStartedAt = appDate();
  }
  // Leaving the trial starts paid billing: the first due date is one cycle from today.
  if (patch.status === "Active") {
    const { data: cur } = await guard.supabase.from("schools").select("status, billing_cycle, next_invoice_date, trial_ends_at").eq("id", id).maybeSingle();
    patch.trial_ends_at = null;
    // Leaving a trial (locked or not), or with no due date at all: the school must get one.
    if (cur && (cur.status === "Trial" || !cur.next_invoice_date || (cur.trial_ends_at && cur.next_invoice_date <= cur.trial_ends_at))) {
      const cycle = (patch.billing_cycle as "monthly" | "yearly" | undefined) ?? cur.billing_cycle;
      const due = nextDue(appDate(), cycle);
      // A date already paid ahead is kept: leaving a trial never moves the due date earlier.
      patch.next_invoice_date = cycle === cur.billing_cycle && cur.next_invoice_date > due ? cur.next_invoice_date : due;
    }
  }
  // A new trial gets 15 days; a locked trial that is put back keeps the days it had left.
  if (patch.status === "Trial" && body.trial_ends_at === undefined) {
    const { data: cur } = await guard.supabase.from("schools").select("status, trial_ends_at").eq("id", id).maybeSingle();
    if (cur && cur.status !== "Trial" && !(cur.trial_ends_at && cur.trial_ends_at >= appDate()))
      patch.trial_ends_at = appDate(new Date(Date.now() + 15 * 24 * 60 * 60 * 1000));
  }
  if (Object.keys(owner).length) {
    // Before any email change below, so the account is still found by its old address.
    const { error: ownerErr } = await createSupabaseAdminClient()
      .from("profiles").update(owner).eq("school_id", id).eq("role", "group").eq("email", String(current?.principal_email ?? "").toLowerCase());
    if (ownerErr) return apiError(ownerErr.message, 500);
    if (Object.keys(patch).length <= 1 && !Object.keys(extra).length) {
      const { data: row } = await guard.supabase.from("schools").select(SCHOOL_SAFE_COLUMNS).eq("id", id).single();
      return apiOk({ school: row });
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
  const body = await parseJsonBody<{ action?: unknown; due?: unknown; amount_pkr?: unknown; method?: unknown; reference?: unknown; paid_on?: unknown; proof?: unknown }>(request);
  const action = asTrimmedString(body?.action);
  if (action === "mark_paid") {
    const { data: cur, error: curErr } = await guard.supabase
      .from("schools").select("name, status, billing_cycle, next_invoice_date, trial_ends_at").eq("id", id).is("deleted_at", null).maybeSingle();
    if (curErr) return apiError(curErr.message, 500);
    if (!cur) return apiError("School not found.", 404);
    const due = dueDay(cur);
    // The due date on screen must still be the stored one, so a repeated click cannot pay two cycles.
    if (asTrimmedString(body?.due) !== due) return apiError("This payment is already recorded. Reload to see the new date.", 409);
    const amount = Number(body?.amount_pkr);
    const method = asTrimmedString(body?.method);
    const reference = asTrimmedString(body?.reference);
    const paidOn = asTrimmedString(body?.paid_on);
    if (!Number.isInteger(amount) || amount < 1 || amount > MAX_FEE_PKR) return apiError("Enter the amount received, in whole rupees.", 400);
    if (!(PAYMENT_METHODS_RECEIVED as readonly string[]).includes(method)) return apiError("Choose how it was paid.", 400);
    if (reference.length > 80) return apiError("Transaction ID can be at most 80 characters.", 400);
    if (!isValidIsoDate(paidOn) || paidOn > appDate()) return apiError("Enter the date it was paid (not in the future).", 400);
    const proof = asTrimmedString(body?.proof);
    if (proof && (proof.length > MAX_PROOF_CHARS || !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(proof)))
      return apiError("The screenshot must be a PNG, JPG or WebP picture.", 400);
    let next = nextDue(due, cur.billing_cycle);
    if (next < appDate()) next = nextDue(appDate(), cur.billing_cycle);
    const { data, error } = await guard.supabase
      .from("schools")
      .update({
        next_invoice_date: next,
        trial_ends_at: null,
        status: cur.status === "Locked" ? "Locked" : "Active", // the Super Admin's own lock stays
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .eq("next_invoice_date", cur.next_invoice_date)
      .select(SCHOOL_SAFE_COLUMNS)
      .maybeSingle();
    if (error) return apiError(error.message, 500);
    if (!data) return apiError("This payment is already recorded. Reload to see the new date.", 409);
    const { error: payErr } = await guard.supabase.from("school_payments").insert({
      school_id: id, school_name: cur.name, amount_pkr: amount, method, reference: reference || null,
      paid_on: paidOn, period_due: due, next_due: next, created_by: guard.profile?.id ?? null, proof: proof || null,
    });
    if (payErr) {
      // No record, no payment: put the dates back.
      await guard.supabase.from("schools").update({ next_invoice_date: cur.next_invoice_date, trial_ends_at: cur.trial_ends_at, status: cur.status }).eq("id", id);
      return apiError("Could not save the payment record. Nothing was changed.", 500);
    }
    return apiOk({ school: data });
  }
  if (action !== "restore") {
    return apiError("Unsupported action.", 400);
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
