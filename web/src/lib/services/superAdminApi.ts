import type { Campus, FeatureKey, PlanTier, School } from "@/lib/types/domain";
import { fromDbId, toDbId } from "@/lib/supabase/idMap";
import type { BillingRuleConfig, DeletedSchoolRecord, NewSchoolInput, PlanConfig } from "./superAdminStore";

export interface EmailDelivery {
  status: "sent" | "queued" | "failed";
  provider: string;
  error?: string;
}

export interface SchoolOnboarding {
  loginUrl: string;
  principalEmail: string;
  tempPassword: string;
  mustChangePassword: boolean;
  emailStatus?: EmailDelivery | null;
}

/** Thin client for /api/super-admin/*. Used by superAdminStore only when the Supabase backend flag is on. */

interface ApiOk { ok: true; [k: string]: unknown }
async function call(method: string, url: string, body?: unknown): Promise<ApiOk> {
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: "same-origin",
    });
  } catch (err) {
    if (err instanceof TypeError) throw new Error(method === "GET" ? "Could not reach the server." : "Could not reach the server. Nothing was saved.");
    throw err;
  }
  const json = (await res.json().catch(() => null)) as (ApiOk & { error?: string }) | null;
  if (!res.ok || !json || json.ok !== true) throw new Error(json?.error ?? `Request failed (${res.status}).`);
  return json;
}

interface DbCampus { id: string; slug: string; name: string; city: string; head_name: string; features?: Campus["features"] | null }
interface DbCount { count: number }
interface DbSchool {
  id: string; slug: string; name: string; city: string; country: string; principal_email: string; plan: PlanTier;
  monthly_fee_pkr: number; student_limit: number | null; status: School["status"]; lockout_mode: School["lockoutMode"];
  accent_color: string; logo_url: string | null; assistant_name: string; enabled_roles: School["enabledRoles"];
  features: School["features"]; next_invoice_date: string; trial_ends_at: string | null; deleted_at: string | null;
  delete_reason: string | null; created_at: string; campuses?: DbCampus[];
  students?: DbCount[]; profiles?: DbCount[];
  credentials_bounce?: { reason: string; at: string } | null;
  extra?: { paymentMethod?: string; address?: string; expectedStudents?: number; graceOverride?: School["graceOverride"] | null } | null;
}

export function dbSchoolToSchool(r: DbSchool): School {
  const id = fromDbId(r.id) as string;
  return {
    id,
    slug: r.slug,
    name: r.name,
    city: r.city,
    country: r.country,
    principalEmail: r.principal_email,
    plan: r.plan,
    monthlyFeePKR: r.monthly_fee_pkr,
    studentLimit: r.student_limit,
    status: r.status,
    lockoutMode: r.lockout_mode,
    accentColor: r.accent_color,
    logoUrl: r.logo_url ?? undefined,
    assistantName: r.assistant_name,
    enabledRoles: r.enabled_roles,
    features: r.features,
    createdAt: r.created_at.slice(0, 10),
    nextInvoiceDate: r.next_invoice_date,
    trialEndsAt: r.trial_ends_at ?? undefined,
    studentsCount: r.students?.[0]?.count ?? 0,
    campuses: (r.campuses ?? [])
      .slice()
      .sort((a, b) => a.slug.localeCompare(b.slug, undefined, { numeric: true }))
      .map((c) => ({
        id: fromDbId(c.id) as string,
        school_id: id,
        slug: c.slug,
        name: c.name,
        city: c.city,
        headName: c.head_name,
        studentsCount: 0,
        staffCount: 0,
        features: c.features ?? {},
      })),
    paymentMethod: r.extra?.paymentMethod,
    address: r.extra?.address,
    expectedStudents: r.extra?.expectedStudents,
    graceOverride: r.extra?.graceOverride ?? undefined,
    credentialsBounce: r.credentials_bounce ?? undefined,
  };
}

export async function apiFetchSchools(): Promise<{ schools: School[]; deleted: DeletedSchoolRecord[] }> {
  const [live, del] = await Promise.all([
    call("GET", "/api/super-admin/schools"),
    call("GET", "/api/super-admin/schools?deleted=true"),
  ]);
  const schools = (live.schools as DbSchool[]).map(dbSchoolToSchool);
  const deleted = (del.schools as DbSchool[]).map((r) => {
    const deletedAt = (r.deleted_at ?? new Date().toISOString()).slice(0, 10);
    const ageDays = Math.floor((Date.parse("2026-12-08") - Date.parse(deletedAt)) / 86400000);
    return {
      school: dbSchoolToSchool(r),
      deletedAt,
      daysLeftToRestore: Math.max(0, 30 - Math.max(0, ageDays)),
      reason: r.delete_reason ?? "",
    } satisfies DeletedSchoolRecord;
  });
  return { schools, deleted };
}

export async function apiFetchPlans(): Promise<PlanConfig[]> {
  const j = await call("GET", "/api/super-admin/plans");
  return (j.plans as Array<{ tier: PlanTier; monthly_fee_pkr: number; student_limit: number | null; campus_limit: number | null; tagline: string; highlights: string[] }>).map((p) => ({
    tier: p.tier,
    monthlyFeePKR: p.monthly_fee_pkr,
    studentLimit: p.student_limit,
    campusLimit: p.campus_limit,
    tagline: p.tagline,
    highlights: p.highlights,
  }));
}

export async function apiCreateSchool(input: NewSchoolInput, school: School): Promise<SchoolOnboarding | null> {
  const campuses = school.campuses;
  const j = await call("POST", "/api/super-admin/schools", {
    name: input.name,
    slug: school.slug,
    city: school.city,
    country: school.country,
    address: school.address,
    logoUrl: school.logoUrl,
    plan: input.plan,
    status: school.status,
    paymentMethod: school.paymentMethod,
    principalEmail: input.principalEmail,
    studentLimit: school.studentLimit ?? undefined,
    expectedStudents: school.expectedStudents,
    campusCount: Math.max(1, campuses.length),
    campusNames: campuses.map((c) => c.name),
    assistantName: school.assistantName,
    enabledRoles: input.enabledRoles,
    features: school.features,
  });
  const onboarding = j.onboarding as SchoolOnboarding | undefined;
  return onboarding ?? null;
}

/** Create or rename a campus. The DB stores slug/name/city/head; the form's email/phone/status stay local. */
export async function apiSaveCampus(
  schoolId: string,
  campus: Pick<Campus, "id" | "slug" | "name" | "city" | "headName">,
  mode: "add" | "edit"
): Promise<void> {
  if (mode === "add") {
    await call("POST", `/api/super-admin/schools/${toDbId(schoolId)}/campuses`, {
      slug: campus.slug,
      name: campus.name,
      city: campus.city,
      headName: campus.headName,
    });
    return;
  }
  await call("PATCH", `/api/super-admin/schools/${toDbId(schoolId)}/campuses`, {
    campusId: toDbId(campus.id),
    name: campus.name,
    city: campus.city,
    headName: campus.headName,
  });
}

export async function apiSaveCampusFeatures(schoolId: string, campusId: string, features: Campus["features"]): Promise<void> {
  await call("PATCH", `/api/super-admin/schools/${toDbId(schoolId)}/campuses`, { campusId: toDbId(campusId), features });
}

export async function apiDeleteCampus(schoolId: string, campusId: string): Promise<void> {
  await call(
    "DELETE",
    `/api/super-admin/schools/${toDbId(schoolId)}/campuses?campusId=${encodeURIComponent(String(toDbId(campusId) ?? campusId))}`
  );
}

/** Students and staff linked to a campus (for the delete-campus confirm). */
export async function apiCampusUsage(schoolId: string, campusId: string): Promise<{ students: number; staff: number }> {
  const j = await call("GET", `/api/super-admin/schools/${toDbId(schoolId)}/campuses?campusId=${encodeURIComponent(String(toDbId(campusId) ?? campusId))}`);
  return { students: Number(j.students) || 0, staff: Number(j.staff) || 0 };
}

export async function apiSendOnboardingEmail(params: {
  schoolName: string;
  recipientName?: string;
  roleLabel?: string;
  loginUrl: string;
  email: string;
  tempPassword: string;
}): Promise<EmailDelivery> {
  const j = await call("POST", "/api/super-admin/onboarding-email", params);
  return (j.emailStatus as EmailDelivery) ?? { status: "queued", provider: "unconfigured" };
}

export async function apiSendBillingStatusEmail(params: {
  schoolId: string;
  schoolName: string;
  email: string;
  previousStatus: string;
  newStatus: string;
  summary: string;
  loginUrl: string;
}): Promise<EmailDelivery> {
  const j = await call("POST", "/api/super-admin/billing-status-email", params);
  return (j.emailStatus as EmailDelivery) ?? { status: "queued", provider: "unconfigured" };
}

export async function apiFetchBillingRules(): Promise<Partial<BillingRuleConfig> | null> {
  const j = await call("GET", "/api/super-admin/billing-rules");
  return (j.rules as Partial<BillingRuleConfig> | null) ?? null;
}

export async function apiSaveBillingRules(rules: BillingRuleConfig): Promise<void> {
  await call("PATCH", "/api/super-admin/billing-rules", { rules });
}

export async function apiPatchSchool(id: string, patch: Partial<School>): Promise<void> {
  const body: Record<string, unknown> = {};
  if (patch.name !== undefined) body.name = patch.name;
  if (patch.city !== undefined) body.city = patch.city;
  if (patch.slug !== undefined) body.slug = patch.slug;
  if (patch.country !== undefined) body.country = patch.country;
  if (patch.address !== undefined) body.address = patch.address;
  if ("logoUrl" in patch) body.logo_url = patch.logoUrl ?? null;
  if (patch.principalEmail !== undefined) body.principal_email = patch.principalEmail;
  // "in": clearing the field sends expectedStudents: undefined, which must reach the server as null.
  if ("expectedStudents" in patch) body.expected_students = patch.expectedStudents ?? null;
  if (patch.paymentMethod !== undefined) body.payment_method = patch.paymentMethod;
  // "in": removing an exception sends graceOverride: undefined, which must reach the server as null.
  if ("graceOverride" in patch) body.grace_override = patch.graceOverride ?? null;
  if (patch.plan !== undefined) body.plan = patch.plan;
  if (patch.status !== undefined) body.status = patch.status;
  if (patch.studentLimit !== undefined) body.student_limit = patch.studentLimit;
  if (patch.monthlyFeePKR !== undefined) body.monthly_fee_pkr = patch.monthlyFeePKR;
  if (patch.lockoutMode !== undefined) body.lockout_mode = patch.lockoutMode;
  if (patch.assistantName !== undefined) body.assistant_name = patch.assistantName;
  if (patch.features !== undefined) body.features = patch.features;
  if (patch.enabledRoles !== undefined) body.enabled_roles = patch.enabledRoles;
  if (patch.nextInvoiceDate !== undefined) body.next_invoice_date = patch.nextInvoiceDate;
  if (patch.trialEndsAt !== undefined) body.trial_ends_at = patch.trialEndsAt ?? null;
  if (Object.keys(body).length === 0) return; // fields the API has no column for (campuses, invoices, log) stay local
  await call("PATCH", `/api/super-admin/schools/${toDbId(id)}`, body);
}

export async function apiResendCredentials(id: string): Promise<"sent" | "queued" | "failed"> {
  const j = await call("POST", `/api/super-admin/schools/${toDbId(id)}/credentials`);
  return (j.emailStatus as { status: "sent" | "queued" | "failed" }).status;
}

export async function apiSoftDelete(id: string, name: string, reason: string): Promise<void> {
  await call("DELETE", `/api/super-admin/schools/${toDbId(id)}`, { confirmName: name, reason });
}

export async function apiRestore(id: string): Promise<void> {
  await call("POST", `/api/super-admin/schools/${toDbId(id)}`, { action: "restore" });
}

export async function apiPermanentDelete(id: string, name: string): Promise<void> {
  await call("DELETE", `/api/super-admin/schools/${toDbId(id)}?permanent=true`, { confirmName: name });
}

export async function apiPatchPlan(tier: PlanTier, patch: Partial<PlanConfig>): Promise<void> {
  const body: Record<string, unknown> = { tier };
  if (patch.monthlyFeePKR !== undefined) body.monthly_fee_pkr = patch.monthlyFeePKR;
  if (patch.studentLimit !== undefined) body.student_limit = patch.studentLimit;
  if (patch.campusLimit !== undefined) body.campus_limit = patch.campusLimit;
  if (patch.tagline !== undefined) body.tagline = patch.tagline;
  if (patch.highlights !== undefined) body.highlights = patch.highlights;
  await call("PATCH", "/api/super-admin/plans", body);
}

export type { FeatureKey };
