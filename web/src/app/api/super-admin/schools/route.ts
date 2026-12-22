import { appDate } from "@/lib/config/demoDate";
import {
  apiError,
  apiOk,
  asTrimmedString,
  generateTempPassword,
  isValidEmail,
  isValidSlug,
  MAX_COUNT,
  parseBoundedInt,
  parseJsonBody,
  requireApiAuth,
} from "@/lib/supabase/apiGuard";
import { checkEmailDomain } from "@/lib/supabase/emailDomain";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { RESERVED_SLUGS, readSchoolExtras, saveSchoolExtra, type SchoolExtra } from "@/lib/supabase/schoolExtras";
import { sendEmailAndLog } from "@/lib/services/notifyEmail";
import { MOCK_SCHOOLS } from "@/lib/services/mockData";

const ALLOWED_PLANS = new Set(["Starter", "Growth", "Enterprise"]);
const ALLOWED_STATUSES = new Set(["Active", "Trial", "Grace", "Locked"]);

const SCHOOL_SAFE_COLUMNS =
  "id, slug, name, city, country, principal_email, plan, monthly_fee_pkr, student_limit, status, lockout_mode, accent_color, logo_url, assistant_name, enabled_roles, features, next_invoice_date, trial_ends_at, deleted_at, delete_reason, created_at, updated_at";

export async function GET(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["superadmin"],
    allowMockRead: true,
  });
  if (!guard.ok) return guard.response;

  const url = new URL(request.url);
  const includeDeleted = url.searchParams.get("deleted") === "true";
  const statusFilter = url.searchParams.get("status");
  const planFilter = url.searchParams.get("plan");
  const search = url.searchParams.get("search")?.trim().toLowerCase() ?? "";

  if (guard.mode === "mock") {
    let schools = MOCK_SCHOOLS;
    if (statusFilter && ALLOWED_STATUSES.has(statusFilter)) {
      schools = schools.filter((s) => s.status === statusFilter);
    }
    if (planFilter && ALLOWED_PLANS.has(planFilter)) {
      schools = schools.filter((s) => s.plan === planFilter);
    }
    if (search) {
      schools = schools.filter(
        (s) =>
          s.name.toLowerCase().includes(search) ||
          s.slug.toLowerCase().includes(search) ||
          s.city.toLowerCase().includes(search)
      );
    }
    return apiOk({ mode: "mock", schools: includeDeleted ? [] : schools });
  }

  let query = guard.supabase
    .from("schools")
    .select(`${SCHOOL_SAFE_COLUMNS}, campuses(id, slug, name, city, head_name, features), students(count), profiles(count)`)
    .order("created_at", { ascending: false });

  query = includeDeleted
    ? query.not("deleted_at", "is", null)
    : query.is("deleted_at", null);

  if (statusFilter && ALLOWED_STATUSES.has(statusFilter)) {
    query = query.eq("status", statusFilter);
  }
  if (planFilter && ALLOWED_PLANS.has(planFilter)) {
    query = query.eq("plan", planFilter);
  }

  const { data, error } = await query;
  if (error) return apiError(error.message, 500);

  const filtered = search
    ? (data ?? []).filter(
        (s) =>
          s.name.toLowerCase().includes(search) ||
          s.slug.toLowerCase().includes(search) ||
          s.city.toLowerCase().includes(search)
      )
    : data ?? [];

  const ids = filtered.map((s) => s.id);
  const extras = await readSchoolExtras(ids);
  // A school whose latest credentials email bounced (see /api/webhooks/brevo) is flagged for the Super Admin.
  const { data: credLogs } = ids.length
    ? await guard.supabase
        .from("notification_logs")
        .select("school_id, status, error_message, created_at")
        .eq("event_type", "credentials")
        .in("school_id", ids)
        .order("created_at", { ascending: false })
        .limit(500)
    : { data: [] };
  const latestCred = new Map<string, { status: string; error_message: string | null; created_at: string }>();
  for (const l of credLogs ?? []) if (!latestCred.has(l.school_id)) latestCred.set(l.school_id, l);
  return apiOk({
    mode: "supabase",
    schools: filtered.map((s) => {
      const c = latestCred.get(s.id);
      const bounced = c?.status === "failed" && String(c.error_message ?? "").startsWith("Bounced:");
      return {
        ...s,
        extra: extras.get(s.id) ?? null,
        credentials_bounce: bounced ? { reason: String(c!.error_message).slice("Bounced:".length).trim(), at: c!.created_at } : null,
      };
    }),
  });
}

interface CreateSchoolPayload {
  name?: unknown;
  slug?: unknown;
  city?: unknown;
  country?: unknown;
  address?: unknown;
  logoUrl?: unknown;
  plan?: unknown;
  status?: unknown;
  principalName?: unknown;
  principalEmail?: unknown;
  studentLimit?: unknown;
  campusCount?: unknown;
  campusNames?: unknown;
  assistantName?: unknown;
  enabledRoles?: unknown;
  features?: unknown;
  paymentMethod?: unknown;
  expectedStudents?: unknown;
}

const DEFAULT_FEATURES: Record<string, boolean> = {
  campuses: true,
  students: true,
  siblings: true,
  attendance: true,
  online: true,
  diary: true,
  testsched: true,
  testreports: true,
  exams: true,
  fees: true,
  expenses: true,
  ptm: true,
  complaints: true,
  guides: true,
  syllabus: true,
  timetable: true,
};

export async function POST(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["superadmin"],
    allowMockRead: false,
  });
  if (!guard.ok) return guard.response;

  const body = await parseJsonBody<CreateSchoolPayload>(request);
  if (!body) return apiError("Invalid JSON payload.", 400);

  const name = asTrimmedString(body.name);
  const slug = asTrimmedString(body.slug).toLowerCase();
  const city = asTrimmedString(body.city);
  const country = asTrimmedString(body.country) || "Pakistan";
  const address = asTrimmedString(body.address);
  const rawLogo = asTrimmedString(body.logoUrl);
  const logoUrl =
    rawLogo &&
    (rawLogo.startsWith("https://") || rawLogo.startsWith("data:image/")) &&
    rawLogo.length <= 450_000
      ? rawLogo
      : null;
  const plan = asTrimmedString(body.plan) || "Growth";
  const status = asTrimmedString(body.status) || "Trial";
  const principalName = asTrimmedString(body.principalName) || `${name} Principal`;
  const principalEmail = asTrimmedString(body.principalEmail).toLowerCase();
  const campusCount = Number(body.campusCount ?? 1);
  const assistantName = asTrimmedString(body.assistantName) || "Mushir";

  // Roles chosen in the Add School drawer must be persisted; admin/teacher are mandatory and the
  // provisioned principal signs in as `group`, so that role is always enabled for the account to work.
  const rolesInput =
    body.enabledRoles && typeof body.enabledRoles === "object"
      ? (body.enabledRoles as Record<string, unknown>)
      : {};
  const enabledRoles = {
    group: true,
    admin: true,
    teacher: true,
    accountant: rolesInput.accountant !== false,
    parent: rolesInput.parent !== false,
  };

  const featuresInput: Record<string, unknown> =
    body.features && typeof body.features === "object"
      ? Object.fromEntries(
          Object.entries(body.features as Record<string, unknown>).filter(([, v]) => typeof v === "boolean")
        )
      : {};
  // The principal is the only account a new school gets, and Staff Directory sits behind this feature.
  featuresInput.campuses = true;
  const features = { ...DEFAULT_FEATURES, ...featuresInput };

  if (!name || !city) {
    return apiError("School name and city are required.", 400);
  }
  const campusNameList = Array.isArray(body.campusNames) ? body.campusNames : [];
  const lengthLimits: [string, unknown, number][] = [
    ["School name", name, 120],
    ["City", city, 80],
    ["Country", country, 80],
    ["Address", body.address, 240],
    ["Assistant name", assistantName, 40],
    ["Principal name", body.principalName, 120],
    ["Payment method", body.paymentMethod, 80],
    ...campusNameList.map((v): [string, unknown, number] => ["Campus name", v, 120]),
  ];
  for (const [label, value, max] of lengthLimits) {
    if (asTrimmedString(value).length > max) return apiError(`${label} must be ${max} characters or fewer.`, 400);
  }
  if (!isValidSlug(slug)) {
    return apiError(
      "School slug must be 3–48 lowercase alphanumeric characters or hyphens.",
      400
    );
  }
  if (RESERVED_SLUGS.has(slug)) {
    return apiError(`"${slug}" is reserved.`, 400);
  }
  if (!isValidEmail(principalEmail)) {
    return apiError("A valid Principal Email is required.", 400);
  }
  // The four independent look-ups start together (each is a cross-region round trip); errors are still reported in the original order.
  const sameNameP = guard.supabase
    .from("schools")
    .select("id")
    .is("deleted_at", null)
    .ilike("name", name.replace(/[\\%_]/g, "\\$&"))
    .limit(1);
  const domainP = checkEmailDomain(principalEmail);
  const planP = guard.supabase.from("plan_configs").select("monthly_fee_pkr, student_limit, campus_limit").eq("tier", plan).single();
  const slugP = guard.supabase.from("schools").select("id").eq("slug", slug).maybeSingle();
  const { data: sameName } = await sameNameP;
  if (sameName && sameName.length > 0) return apiError("A school with this name already exists.", 409);
  const domainErr = await domainP;
  if (domainErr) return apiError(domainErr, 400);
  const expectedStudents =
    body.expectedStudents === undefined || body.expectedStudents === null
      ? undefined
      : parseBoundedInt(body.expectedStudents, 0, MAX_COUNT);
  if (expectedStudents === null) return apiError(`Students (approx.) must be a whole number from 0 to ${MAX_COUNT.toLocaleString("en-US")}.`, 400);
  if (!ALLOWED_PLANS.has(plan)) {
    return apiError("Invalid subscription plan.", 400);
  }
  if (!ALLOWED_STATUSES.has(status)) {
    return apiError("Invalid initial billing status.", 400);
  }
  if (!Number.isInteger(campusCount) || campusCount < 1 || campusCount > 30) {
    return apiError("Campus count must be an integer between 1 and 30.", 400);
  }

  // Load plan defaults from plan_configs (schema uses `tier` and `monthly_fee_pkr`)
  const { data: planCfg, error: planErr } = await planP;

  if (planErr || !planCfg) {
    return apiError("Selected plan configuration not found.", 400);
  }

  if (planCfg.campus_limit !== null && campusCount > planCfg.campus_limit) {
    return apiError(`The ${plan} plan allows ${planCfg.campus_limit} campus${planCfg.campus_limit === 1 ? "" : "es"}; ${campusCount} requested.`, 400);
  }

  let resolvedStudentLimit: number | null = planCfg.student_limit;
  if (body.studentLimit !== undefined && body.studentLimit !== null) {
    const reqLim = parseBoundedInt(body.studentLimit, 1, MAX_COUNT);
    if (reqLim === null) {
      return apiError(`studentLimit must be a whole number from 1 to ${MAX_COUNT.toLocaleString("en-US")}.`, 400);
    }
    if (planCfg.student_limit !== null && reqLim > planCfg.student_limit) {
      return apiError(
        `Student limit must be <= ${planCfg.student_limit} for the ${plan} plan.`,
        400
      );
    }
    resolvedStudentLimit = reqLim;
  }

  // Enforce slug uniqueness
  const { data: existingSlug } = await slugP;

  if (existingSlug) {
    return apiError(`Slug "${slug}" is already in use.`, 409);
  }

  const trialEndsAt =
    status === "Trial"
      ? appDate(new Date(Date.now() + 15 * 24 * 60 * 60 * 1000))
      : null;

  const { data: school, error: createErr } = await guard.supabase
    .from("schools")
    .insert({
      name,
      slug,
      city,
      country,
      principal_email: principalEmail,
      plan,
      status,
      student_limit: resolvedStudentLimit,
      monthly_fee_pkr: planCfg.monthly_fee_pkr,
      assistant_name: assistantName,
      logo_url: logoUrl,
      trial_ends_at: trialEndsAt,
      enabled_roles: enabledRoles,
      features,
    })
    .select(SCHOOL_SAFE_COLUMNS)
    .single();

  if (createErr || !school) {
    return apiError(createErr?.message ?? "Failed to create school.", 500);
  }

  const rollbackSchool = async () => {
    await guard.supabase.from("schools").delete().eq("id", school.id);
  };

  // Create initial campuses (1..campusCount)
  const rawNames = Array.isArray(body.campusNames) ? body.campusNames : [];
  const campusRows = Array.from({ length: campusCount }, (_, i) => ({
    school_id: school.id,
    slug: campusCount === 1 ? "main" : `campus-${i + 1}`,
    name: asTrimmedString(rawNames[i]) || `Campus ${i + 1} — ${city}`,
    city,
    head_name: "",
  }));

  const { data: createdCampuses, error: campusErr } = await guard.supabase
    .from("campuses")
    .insert(campusRows)
    .select("id, slug, name, city, head_name");

  if (campusErr) {
    await rollbackSchool();
    return apiError(`Campus creation failed: ${campusErr.message}`, 500);
  }

  // Default active academic session: April to March year that contains today (school time zone), never a fixed 2026-27.
  const todayIso = appDate();
  const startYear = Number(todayIso.slice(0, 4)) - (Number(todayIso.slice(5, 7)) < 4 ? 1 : 0);
  const { error: sessionErr } = await guard.supabase
    .from("academic_sessions")
    .insert({
      school_id: school.id,
      name: `${startYear}–${String((startYear + 1) % 100).padStart(2, "0")}`,
      start_date: `${startYear}-04-01`,
      end_date: `${startYear + 1}-03-31`,
      is_default: true,
    });

  if (sessionErr) {
    await rollbackSchool();
    return apiError(`Academic session setup failed: ${sessionErr.message}`, 500);
  }

  // Create default discount_rules for each campus
  if (createdCampuses && createdCampuses.length > 0) {
    // Super Admin has no RLS write policy on tenant tables; this server-side provisioning step uses the service-role client
    // (the caller was already verified as superadmin by requireApiAuth above).
    const { error: rulesErr } = await createSupabaseAdminClient().from("discount_rules").insert(
      createdCampuses.map((c) => ({
        school_id: school.id,
        campus_id: c.id,
      }))
    );
    if (rulesErr) {
      await rollbackSchool();
      return apiError(`Discount rules setup failed: ${rulesErr.message}`, 500);
    }
  }

  // Provision Principal Auth user + profile via service-role admin client
  const tempPassword = generateTempPassword();
  const adminClient = createSupabaseAdminClient();
  const { data: authUser, error: authCreateErr } =
    await adminClient.auth.admin.createUser({
      email: principalEmail,
      password: tempPassword,
      email_confirm: true,
      user_metadata: { full_name: principalName, role: "group" },
    });

  if (authCreateErr || !authUser.user) {
    await rollbackSchool();
    return apiError(
      `Principal account provisioning failed: ${authCreateErr?.message ?? "unknown"}`,
      500
    );
  }

  const { error: profileErr } = await adminClient.from("profiles").insert({
    id: authUser.user.id,
    school_id: school.id,
    campus_id: null,
    role: "group",
    full_name: principalName.slice(0, 120),
    email: principalEmail,
    title: "School Owner",
    must_change_password: true,
    is_active: true,
  });

  if (profileErr) {
    await adminClient.auth.admin.deleteUser(authUser.user.id);
    await rollbackSchool();
    return apiError(`Principal profile creation failed: ${profileErr.message}`, 500);
  }

  const paymentMethod = asTrimmedString(body.paymentMethod);
  const extraPatch: SchoolExtra = {};
  if (expectedStudents !== undefined) extraPatch.expectedStudents = expectedStudents;
  if (paymentMethod) extraPatch.paymentMethod = paymentMethod;
  if (address) extraPatch.address = address;
  if (Object.keys(extraPatch).length) await saveSchoolExtra(school.id, extraPatch);

  const loginUrl = `${process.env.NEXT_PUBLIC_APP_URL || "https://ilmchain.com"}/${slug}/login`;
  // Email the credentials (best effort) and return the true delivery status; the password is also
  // shown once to the Super Admin as the fallback.
  const emailStatus = await sendEmailAndLog({
    to: principalEmail,
    eventType: "credentials",
    schoolId: school.id,
    schoolName: name,
    payload: {
      recipientName: principalName,
      roleLabel: "Principal / School Admin",
      loginUrl,
      email: principalEmail,
      tempPassword,
    },
  });

  return apiOk(
    {
      school,
      campuses: createdCampuses ?? [],
      onboarding: {
        loginUrl,
        principalEmail,
        tempPassword,
        mustChangePassword: true,
        emailStatus,
      },
    },
    201
  );
}
