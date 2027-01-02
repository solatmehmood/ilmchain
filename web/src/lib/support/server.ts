import { createHash, randomBytes } from "node:crypto";
import { withBilling, type BillingDates } from "@/lib/config/billing";
import { getAppToday } from "@/lib/config/demoDate";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { Role } from "@/lib/types/domain";

export const TICKET_SECONDS = 60;
export const SESSION_MINUTES = 60;

export const newTicket = () => randomBytes(32).toString("base64url");
export const hashTicket = (ticket: string) => createHash("sha256").update(ticket).digest("hex");

/** The session id inside a Supabase access token. */
export function sessionIdOf(accessToken: string): string | null {
  try {
    const claims = JSON.parse(Buffer.from(accessToken.split(".")[1] ?? "", "base64url").toString()) as { session_id?: string };
    return claims.session_id ?? null;
  } catch {
    return null;
  }
}

export interface SupportTarget {
  id: string;
  role: Role;
  school_id: string;
  full_name: string;
  school: { name: string; slug: string };
}

type School = BillingDates & { name: string; slug: string; deleted_at: string | null; enabled_roles: Record<string, unknown> | null };

/** Who Super Admin may sign in as. The same school rules that stop the person's own sign-in stop this one. */
export async function loadSupportTarget(userId: string): Promise<{ ok: true; target: SupportTarget } | { ok: false; error: string }> {
  const { data } = await createSupabaseAdminClient()
    .from("profiles")
    .select("id, role, school_id, full_name, is_active, schools(name, slug, status, trial_ends_at, next_invoice_date, deleted_at, enabled_roles)")
    .eq("id", userId)
    .maybeSingle();
  if (!data || !data.is_active) return { ok: false, error: "This account is not active." };
  const role = data.role as Role;
  if (role === "superadmin" || !data.school_id) return { ok: false, error: "Only school accounts can be opened." };
  const row = (Array.isArray(data.schools) ? data.schools[0] : data.schools) as School | null;
  if (!row || row.deleted_at) return { ok: false, error: "This school is deleted." };
  const school = withBilling(row, getAppToday());
  const trialOver = school.status === "Trial" && Boolean(school.trial_ends_at && school.trial_ends_at < getAppToday());
  if (school.status === "Locked" || trialOver) return { ok: false, error: "This school is locked or its trial has ended." };
  if (school.enabled_roles?.[role] === false) return { ok: false, error: "This portal is not enabled for the school." };
  return { ok: true, target: { id: data.id, role, school_id: data.school_id, full_name: data.full_name, school: { name: school.name, slug: school.slug } } };
}
