import { apiFetch } from "@/lib/services/apiFetch";
import { sessionEnded } from "@/lib/services/sessionEnded";
import { getAppToday } from "@/lib/config/demoDate";
import type { BillingEmailSettings } from "@/lib/config/billingEmailSettings";
import type { NewPayment, SchoolPayment } from "@/lib/config/payments";
import type { Campus, FeatureKey, School } from "@/lib/types/domain";
import { billingState, dueDay } from "@/lib/config/billing";
import { fromDbId, toDbId } from "@/lib/supabase/idMap";
import type { DeletedSchoolRecord, NewSchoolInput } from "./superAdminStore";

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
    res = await apiFetch(url, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: "same-origin",
    });
  } catch (err) {
    if (err instanceof TypeError) throw new Error(method === "GET" ? "Could not reach the server." : "Could not reach the server. Nothing was saved.");
    throw err;
  }
  if (res.status === 401) return sessionEnded();
  const json = (await res.json().catch(() => null)) as (ApiOk & { error?: string }) | null;
  if (!res.ok || !json || json.ok !== true) throw new Error(json?.error ?? `Request failed (${res.status}).`);
  return json;
}

interface DbCampus { id: string; slug: string; name: string; city: string; head_name: string; features?: Campus["features"] | null }
interface DbCount { count: number }
interface DbSchool {
  id: string; slug: string; name: string; city: string; country: string; principal_email: string; plan: School["plan"];
  monthly_fee_pkr: number; billing_cycle?: "monthly" | "yearly"; student_limit: number | null; status: School["status"]; lockout_mode: School["lockoutMode"];
  accent_color: string; logo_url: string | null; assistant_name: string; enabled_roles: School["enabledRoles"];
  features: School["features"]; next_invoice_date: string; trial_ends_at: string | null; deleted_at: string | null;
  delete_reason: string | null; created_at: string; campuses?: DbCampus[];
  students?: DbCount[]; profiles?: DbCount[];
  credentials_bounce?: { reason: string; at: string } | null;
  grace_until?: string | null;
  owner?: { name: string; phone: string } | null;
  extra?: { paymentMethod?: string; address?: string; expectedStudents?: number; graceOverride?: School["graceOverride"] | null; activity?: School["activityLog"] } | null;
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
    ownerName: r.owner?.name ?? "",
    ownerPhone: r.owner?.phone ?? "",
    plan: r.plan,
    monthlyFeePKR: r.monthly_fee_pkr,
    billingCycle: r.billing_cycle ?? "monthly",
    studentLimit: r.student_limit,
    status: billingState(r, getAppToday()),
    lockoutMode: "force_signout",
    accentColor: r.accent_color,
    logoUrl: r.logo_url ?? undefined,
    assistantName: r.assistant_name,
    enabledRoles: r.enabled_roles,
    features: { ...r.features, assistant: r.features.assistant ?? true },
    createdAt: r.created_at.slice(0, 10),
    // For a trial the next payment is due when it ends.
    nextInvoiceDate: dueDay(r),
    onTrial: r.status === "Trial",
    manualLock: r.status === "Locked",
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
    graceUntil: r.grace_until ?? undefined,
    activityLog: r.extra?.activity ?? [],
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
    const ageDays = Math.floor((Date.parse(getAppToday()) - Date.parse(deletedAt)) / 86400000);
    return {
      school: dbSchoolToSchool(r),
      deletedAt,
      daysLeftToRestore: Math.max(0, 30 - Math.max(0, ageDays)),
      reason: r.delete_reason ?? "",
    } satisfies DeletedSchoolRecord;
  });
  return { schools, deleted };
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
    monthlyFeePKR: input.monthlyFeePKR,
    billingCycle: input.billingCycle,
    status: school.status,
    paymentMethod: school.paymentMethod,
    principalEmail: input.principalEmail,
    principalName: school.ownerName,
    principalPhone: school.ownerPhone,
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


export async function apiPatchSchool(id: string, patch: Partial<School>): Promise<void> {
  const body: Record<string, unknown> = {};
  if (patch.name !== undefined) body.name = patch.name;
  if (patch.city !== undefined) body.city = patch.city;
  if (patch.slug !== undefined) body.slug = patch.slug;
  if (patch.country !== undefined) body.country = patch.country;
  if (patch.address !== undefined) body.address = patch.address;
  if ("logoUrl" in patch) body.logo_url = patch.logoUrl ?? null;
  if (patch.principalEmail !== undefined) body.principal_email = patch.principalEmail;
  if (patch.ownerName !== undefined) body.owner_name = patch.ownerName;
  if (patch.ownerPhone !== undefined) body.owner_phone = patch.ownerPhone;
  // "in": clearing the field sends expectedStudents: undefined, which must reach the server as null.
  if ("expectedStudents" in patch) body.expected_students = patch.expectedStudents ?? null;
  if (patch.paymentMethod !== undefined) body.payment_method = patch.paymentMethod;
  // "in": removing an exception sends graceOverride: undefined, which must reach the server as null.
  if ("graceOverride" in patch) body.grace_override = patch.graceOverride ?? null;
  if (patch.status !== undefined) body.status = patch.status;
  if (patch.activityLog !== undefined) body.activity_log = patch.activityLog;
  if (patch.monthlyFeePKR !== undefined) body.monthly_fee_pkr = patch.monthlyFeePKR;
  if (patch.billingCycle !== undefined) body.billing_cycle = patch.billingCycle;
  if (patch.lockoutMode !== undefined) body.lockout_mode = patch.lockoutMode;
  if (patch.assistantName !== undefined) body.assistant_name = patch.assistantName;
  if (patch.features !== undefined) body.features = patch.features;
  if (patch.enabledRoles !== undefined) body.enabled_roles = patch.enabledRoles;
  if (patch.nextInvoiceDate !== undefined) body.next_invoice_date = patch.nextInvoiceDate;
  if (patch.trialEndsAt !== undefined) body.trial_ends_at = patch.trialEndsAt ?? null;
  if (Object.keys(body).length === 0) return; // fields the API has no column for (campuses, invoices) stay local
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

export type { FeatureKey };

export async function apiMarkPaid(id: string, due: string, payment: NewPayment): Promise<void> {
  await call("POST", `/api/super-admin/schools/${toDbId(id)}`, { action: "mark_paid", due, ...payment });
}

export async function apiFetchPayments(): Promise<SchoolPayment[]> {
  const j = await call("GET", "/api/super-admin/payments");
  return (j.payments ?? []) as SchoolPayment[];
}

export async function apiFetchPaymentProof(id: string): Promise<string> {
  const j = await call("GET", `/api/super-admin/payments/${id}`);
  return j.proof as string;
}

export async function apiFetchBillingEmails(): Promise<BillingEmailSettings> {
  const j = await call("GET", "/api/super-admin/billing-emails");
  return j.settings as BillingEmailSettings;
}
export async function apiSaveBillingEmails(settings: BillingEmailSettings): Promise<void> {
  await call("PATCH", "/api/super-admin/billing-emails", { settings });
}
