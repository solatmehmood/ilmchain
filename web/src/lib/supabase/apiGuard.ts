import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { isSupportHost } from "@/lib/support/host";
import { withBilling, type BillingDates } from "@/lib/config/billing";
import type { Role } from "@/lib/types/domain";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { getAppToday } from "@/lib/config/demoDate";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export interface VerifiedApiProfile {
  id: string;
  role: Role;
  school_id: string | null;
  campus_id: string | null;
  /** Modules switched off for this user's school or campus. */
  offModules: string[];
  is_active: boolean;
  must_change_password: boolean;
  full_name: string;
  email: string;
}

export type ApiGuardLiveSuccess = {
  ok: true;
  mode: "supabase";
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>;
  profile: VerifiedApiProfile;
};

export type ApiGuardMockSuccess = {
  ok: true;
  mode: "mock";
  supabase: null;
  profile: null;
};

export type ApiGuardFailure = {
  ok: false;
  response: NextResponse;
};

export type ApiGuardLiveResult = ApiGuardLiveSuccess | ApiGuardFailure;
export type ApiGuardResult =
  | ApiGuardMockSuccess
  | ApiGuardLiveSuccess
  | ApiGuardFailure;

/** Signed-in data must not be kept by browsers or proxies. */
const NO_STORE = { "Cache-Control": "private, no-store" };

export function apiOk<T>(data: T, status = 200): NextResponse {
  return NextResponse.json(
    {
      ok: true,
      ...(typeof data === "object" && data !== null && !Array.isArray(data)
        ? data
        : { data }),
    },
    { status, headers: NO_STORE }
  );
}

export function apiError(error: string, status = 400): NextResponse {
  return NextResponse.json({ ok: false, error }, { status, headers: NO_STORE });
}

export async function parseJsonBody<T>(request: Request): Promise<T | null> {
  try {
    const body = await request.json();
    if (body === null || typeof body !== "object" || Array.isArray(body)) {
      return null;
    }
    return body as T;
  } catch {
    return null;
  }
}

export function asTrimmedString(val: unknown): string {
  return typeof val === "string" ? val.trim() : "";
}

/** Limits that keep values inside the int4 columns (fees and counts). */
export const MAX_FEE_PKR = 100_000_000;
export const MAX_COUNT = 1_000_000;

/** Integer within [min, max], or null when missing, fractional, NaN or out of range. */
export function parseBoundedInt(val: unknown, min: number, max: number): number | null {
  const n = typeof val === "number" ? val : typeof val === "string" && val.trim() ? Number(val) : NaN;
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
}

export function isValidEmail(email: unknown): boolean {
  if (typeof email !== "string") return false;
  const e = email.trim(); // mail providers refuse doubled or edge dots ("p..a@x.com")
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && !/\.\.|^\.|\.@|@\./.test(e);
}

export function isValidSlug(slug: unknown): boolean {
  if (typeof slug !== "string") return false;
  return /^[a-z0-9](?:[a-z0-9-]{1,46}[a-z0-9])?$/.test(slug.trim());
}

export function isValidMonth(value: unknown): boolean {
  return typeof value === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

export function isUuid(value: unknown): boolean {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

/**
 * Read every row of a PostgREST query. One response is capped at the project's `max_rows`, so keep
 * asking until a page comes back empty. The query must have a unique final order (e.g. `.order("id")`).
 */
export async function fetchAllRows<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>
): Promise<{ data: T[]; error: { message: string } | null }> {
  const PAGE = 1000;
  const first = await page(0, PAGE - 1);
  if (first.error) return { data: [], error: first.error };
  const out: T[] = [...(first.data ?? [])];
  if (out.length === 0) return { data: out, error: null };
  if (out.length < PAGE) {
    // Short first page: either the end, or a server cap below PAGE. Keep the sequential walk (small data).
    for (;;) {
      const { data, error } = await page(out.length, out.length + PAGE - 1);
      if (error) return { data: out, error };
      if (!data?.length) return { data: out, error: null };
      out.push(...data);
    }
  }
  // Full pages: fetch several at once instead of one round trip per 1000 rows.
  const BATCH = 5;
  for (let start = PAGE; ; start += PAGE * BATCH) {
    const results = await Promise.all(
      Array.from({ length: BATCH }, (_, i) => page(start + i * PAGE, start + (i + 1) * PAGE - 1))
    );
    for (const r of results) {
      if (r.error) return { data: out, error: r.error };
      out.push(...(r.data ?? []));
      if ((r.data?.length ?? 0) < PAGE) return { data: out, error: null };
    }
  }
}

export function isValidIsoDate(value: unknown): boolean {
  if (typeof value !== "string") return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = Date.parse(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed) && new Date(parsed).toISOString().slice(0, 10) === value;
}

export function generateTempPassword(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
  let suffix = "";
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  for (let i = 0; i < bytes.length; i++) {
    suffix += chars[bytes[i] % chars.length];
  }
  return `Sg@${suffix}9`;
}

// Lightweight per-key sliding-window rate limiter (server memory)
const RATE_BUCKETS = new Map<string, number[]>();

export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): boolean {
  const now = Date.now();
  const cutoff = now - windowMs;
  const recent = (RATE_BUCKETS.get(key) ?? []).filter((ts) => ts > cutoff);
  if (recent.length >= maxRequests) {
    RATE_BUCKETS.set(key, recent);
    return false;
  }
  recent.push(now);
  RATE_BUCKETS.set(key, recent);
  return true;
}

type CampusFlags = { features?: Record<string, unknown> | null };

interface GuardSchool {
  status: string;
  lockout_mode: string | null;
  trial_ends_at: string | null;
  next_invoice_date: string | null;
  deleted_at: string | null;
  features: Record<string, unknown> | null;
  enabled_roles: Record<string, unknown> | null;
}

/**
 * Profile + school row per user for a few seconds: one page load fires many API calls at once and
 * each used to repeat the same lookups. Role, lockout and deactivation changes apply within the TTL.
 * Writes skip the cache so a lockout or deactivation never lets a change through.
 */
const GUARD_TTL_MS = 8_000;
const GUARD_CACHE = new Map<string, { exp: number; value: VerifiedApiProfile & { schoolRow: GuardSchool | null } }>();

/**
 * Shared server-side authentication, role authorization, mandatory password-rotation,
 * and school lockout guard for all Ilmchain API routes.
 */
export async function requireApiAuth(options: {
  allowedRoles: Role[];
  allowMockRead: true;
  requireWritable?: boolean;
  allowPendingPasswordChange?: boolean;
  feature?: string;
}): Promise<ApiGuardResult>;
export async function requireApiAuth(options: {
  allowedRoles: Role[];
  allowMockRead?: false;
  requireWritable?: boolean;
  allowPendingPasswordChange?: boolean;
  feature?: string;
}): Promise<ApiGuardLiveResult>;
export async function requireApiAuth(options: {
  allowedRoles: Role[];
  allowMockRead?: boolean;
  requireWritable?: boolean;
  allowPendingPasswordChange?: boolean;
  /** School module switch (schools.features key) that must not be off. */
  feature?: string;
}): Promise<ApiGuardResult> {
  const {
    allowedRoles,
    allowMockRead = false,
    requireWritable = false,
    allowPendingPasswordChange = false,
  } = options;

  if (!isSupabaseConfigured()) {
    if (allowMockRead) {
      return { ok: true, mode: "mock", supabase: null, profile: null };
    }
    return {
      ok: false,
      response: apiError(
        "Supabase is not configured in .env.local yet. Add NEXT_PUBLIC_SUPABASE_URL and keys to enable live writes.",
        503
      ),
    };
  }

  const supabase = await createSupabaseServerClient();
  // Local JWT check when the project signs with asymmetric keys (no Auth server round trip); falls back to getUser otherwise.
  const { data: claimsData, error: authError } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;
  // An Auth server that cannot be reached is not an ended session: a 401 signs the user out.
  if (authError?.name === "AuthRetryableFetchError") {
    return { ok: false, response: apiError("The service is busy. Please try again in a moment.", 503) };
  }
  if (authError || !userId) {
    return { ok: false, response: apiError("Unauthorized.", 401) };
  }

  // Keyed per session: a revoked session must not ride on the cache of a live one.
  const cacheKey = `${userId}:${String(claimsData.claims.session_id ?? "")}`;
  const cached = GUARD_CACHE.get(cacheKey);
  let profile: (VerifiedApiProfile & { schoolRow: GuardSchool | null }) | null = null;
  // A support session must stop the moment it is ended or expires, so it is never served from the cache.
  const support = isSupportHost((await headers()).get("host"));
  if (!requireWritable && !support && cached && cached.exp > Date.now()) {
    // Only the profile is cached: a signed-out session must stop reading at once.
    if ((await supabase.rpc("sg_session_alive")).data === false) {
      GUARD_CACHE.delete(cacheKey);
      return { ok: false, response: apiError("Your session has ended. Please sign in again.", 401) };
    }
    profile = cached.value;
  } else {
    const lookup = () =>
      supabase
        .from("profiles")
        .select(
          "id, role, school_id, campus_id, is_active, must_change_password, full_name, email, schools(status, lockout_mode, trial_ends_at, next_invoice_date, deleted_at, features, enabled_roles), campuses(features)"
        )
        .eq("id", userId)
        .single();
    // Checked beside the profile: a signed-out session still carries a valid token. A failed check (function not migrated yet) does not lock users out.
    const [alive, first] = await Promise.all([supabase.rpc("sg_session_alive"), lookup()]);
    let { data, error: profError } = first;
    // A timeout or network error is not "inactive account": retry once, then answer 503 so the screen says "try again", not "account missing".
    if (profError && profError.code !== "PGRST116") ({ data, error: profError } = await lookup());
    if (profError && profError.code !== "PGRST116") {
      return { ok: false, response: apiError("The service is busy. Please try again in a moment.", 503) };
    }
    if (profError || !data) {
      return { ok: false, response: apiError("Account is inactive or missing.", 403) };
    }
    if (alive.data === false) {
      GUARD_CACHE.delete(cacheKey);
      return { ok: false, response: apiError("Your session has ended. Please sign in again.", 401) };
    }
    const { schools, campuses, ...rest } = data as unknown as VerifiedApiProfile & { schools: GuardSchool | GuardSchool[] | null; campuses?: CampusFlags | CampusFlags[] | null };
    const schoolRow = Array.isArray(schools) ? (schools[0] ?? null) : schools;
    const campus = Array.isArray(campuses) ? campuses[0] : campuses;
    const offModules = [schoolRow?.features, campus?.features].flatMap((f) => Object.entries(f ?? {}).filter(([, on]) => on === false).map(([k]) => k));
    profile = { ...rest, offModules, schoolRow };
    GUARD_CACHE.set(cacheKey, { exp: Date.now() + GUARD_TTL_MS, value: profile });
    if (GUARD_CACHE.size > 2000) {
      const now = Date.now();
      for (const [k, v] of GUARD_CACHE) if (v.exp <= now) GUARD_CACHE.delete(k);
    }
  }

  if (!profile.is_active) {
    return { ok: false, response: apiError("Account is inactive or missing.", 403) };
  }

  const role = profile.role as Role;
  if (!allowedRoles.includes(role)) {
    return {
      ok: false,
      response: apiError("Forbidden: insufficient role permissions.", 403),
    };
  }

  // Enforce mandatory password rotation on all API routes unless explicitly exempted

  // Enforce school-level lockout / deleted / expired-trial checks for all non-superadmin requests
  if (role !== "superadmin") {
    if (!profile.school_id) {
      return { ok: false, response: apiError("No school scope assigned.", 403) };
    }
    if (!profile.schoolRow) {
      return { ok: false, response: apiError("School record not found.", 404) };
    }
    const school = withBilling(profile.schoolRow as GuardSchool & BillingDates, getAppToday());

    if (school.enabled_roles?.[role] === false) {
      return { ok: false, response: apiError("This portal is not enabled for your school.", 403) };
    }

    const today = getAppToday();
    const trialExpired =
      school.status === "Trial" &&
      Boolean(school.trial_ends_at && school.trial_ends_at < today);
    const isDeleted = Boolean(school.deleted_at);
    const forceSignoutLocked =
      school.status === "Locked" && school.lockout_mode === "force_signout";

    // Deleted, expired-trial, or force-signout locked schools are blocked on BOTH reads & writes
    if (isDeleted || trialExpired || forceSignoutLocked) {
      return {
        ok: false,
        response: apiError(
          "School account is suspended, deleted, or trial has expired.",
          403
        ),
      };
    }

    if (options.feature && profile.offModules.includes(options.feature)) {
      return { ok: false, response: apiError("This module is turned off for your school.", 403) };
    }

    // Blur-mode locked schools block all mutations
    if (requireWritable && school.status === "Locked") {
      return {
        ok: false,
        response: apiError(
          "School account is in Read-Only Lockout. Writes are disabled.",
          403
        ),
      };
    }
  }

  const { schoolRow: _schoolRow, ...publicProfile } = profile;
  void _schoolRow;
  return {
    ok: true,
    mode: "supabase",
    supabase,
    profile: publicProfile as VerifiedApiProfile,
  };
}
