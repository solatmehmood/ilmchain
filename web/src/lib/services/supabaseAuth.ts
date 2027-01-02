import type { Role, School, UserProfile } from "@/lib/types/domain";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { signOutScope } from "@/lib/support/host";
import { fromDbId } from "@/lib/supabase/idMap";
import { getAppToday } from "@/lib/config/demoDate";
import {
  ROLE_HOME_ROUTE,
  ROLE_LABELS,
  isRoleEnabledForSchool,
  isSchoolTrialExpired,
  validateCredentialsFormat,
  type AuthResult,
  type AuthSession,
} from "./authService";

interface ProfileRow {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  role: Role;
  school_id: string | null;
  campus_id: string | null;
  title: string;
  avatar_url: string | null;
  is_active: boolean;
  must_change_password?: boolean;
}

export function profileRowToUser(row: ProfileRow): UserProfile {
  return {
    id: row.id,
    name: row.full_name,
    email: row.email,
    phone: row.phone,
    role: row.role,
    school_id: fromDbId(row.school_id),
    campus_id: fromDbId(row.campus_id),
    title: row.title,
    avatarUrl: row.avatar_url ?? undefined,
  };
}

/** A request that fails or never answers throws: the caller keeps the signed-in user. Only a real answer signs out. */
const answered = <T,>(request: PromiseLike<T>) =>
  Promise.race([request, new Promise<never>((_, fail) => setTimeout(() => fail(new Error("Profile request timed out.")), 15_000))]);

const userOf = (row: ProfileRow | null | undefined) =>
  row && row.is_active ? { user: profileRowToUser(row), mustChange: false } : null; // Changing the password is optional (owner, 2026-12-25).

/** The signed-in user, asked of the server: the sign-in cookie cannot be read in the page. */
export async function fetchOwnProfileState(): Promise<{ user: UserProfile; mustChange: boolean } | null> {
  const res = await answered(fetch("/api/auth/me", { credentials: "same-origin", cache: "no-store" }));
  if (!res.ok) throw new Error("Could not load the profile.");
  return userOf(((await res.json()) as { profile: ProfileRow | null }).profile);
}

/** Forced first sign-in lands on Settings, matching what the middleware would do next. */
const landingFor = (role: Role, mustChange: boolean) =>
  mustChange ? `${ROLE_HOME_ROUTE[role]}/settings?forcePasswordChange=1` : ROLE_HOME_ROUTE[role];

async function reject(error: string): Promise<AuthResult> {
  await createSupabaseBrowserClient().auth.signOut(signOutScope(window.location.host));
  return { ok: false, error };
}

/** Same checks, same order, same error strings as the mock `authenticateSuperAdmin`/`authenticateSchoolUser`. */
export async function authenticateWithSupabase(params: {
  mode: "superadmin" | "school";
  rawEmail: string;
  rawPass: string;
  keepSignedIn: boolean;
  school?: School;
  campusSlug?: string;
  today?: string;
}): Promise<AuthResult> {
  const { mode, rawEmail, rawPass, keepSignedIn, school, campusSlug, today = getAppToday() } = params;
  const v = validateCredentialsFormat(rawEmail, rawPass);
  if (!v.ok) return v;

  if (mode === "school" && school) {
    if (isSchoolTrialExpired(school, today)) {
      return { ok: false, error: `The 15-Day Free Trial for ${school.name} has ended. Please activate a paid subscription to sign in.` };
    }
    if (school.status === "Locked" && school.lockoutMode === "force_signout") {
      return { ok: false, error: `${school.name} subscription is suspended. Sign-in is blocked until payment is restored.` };
    }
  }

  const sb = createSupabaseBrowserClient();
  const { error } = await sb.auth.signInWithPassword({ email: v.email, password: v.pass });
  const invalid = mode === "superadmin" ? "Invalid Super Admin email or password." : `Invalid email or password for ${school?.name ?? "this school"}.`;
  if (error) return { ok: false, error: invalid };

  // Checked with the in-memory session first; the cookie is only made for a sign-in that passes every check below.
  let state: ReturnType<typeof userOf>;
  try {
    const { data: auth } = await sb.auth.getUser();
    if (!auth.user) throw new Error("No user.");
    const { data, error: failed } = await answered(
      sb.from("profiles").select("id, full_name, email, phone, role, school_id, campus_id, title, avatar_url, is_active").eq("id", auth.user.id).single()
    );
    if (failed && failed.code !== "PGRST116") throw new Error(failed.message);
    state = userOf(data as ProfileRow | null);
  } catch {
    return { ok: false, error: "Could not reach the server. Try again." };
  }
  if (!state) return reject(invalid);
  const { user, mustChange } = state;

  /** Every check passed: the server keeps the session in a cookie that page scripts cannot read. */
  const keep = async () => {
    const { data } = await sb.auth.getSession();
    const res = await fetch("/api/auth/session", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ access_token: data.session?.access_token, refresh_token: data.session?.refresh_token }),
    }).catch(() => null);
    return Boolean(res?.ok);
  };
  const unreachable = { ok: false as const, error: "Could not reach the server. Try again." };

  if (mode === "superadmin") {
    if (user.role !== "superadmin") {
      const slug = school?.slug;
      return reject(`School accounts must sign in at ilmchain.com${slug ? `/${slug}/login` : "/[schoolSlug]/login"}.`);
    }
    if (!(await keep())) return unreachable;
    return {
      ok: true,
      redirectTo: landingFor("superadmin", mustChange),
      mustChangePassword: mustChange,
      session: { user: { ...user, school_id: null, campus_id: null }, loginOriginPath: "/login", keepSignedIn, signedInAt: new Date().toISOString(), mustChangePassword: mustChange },
    };
  }

  if (!school) return reject("School portal not found.");
  if (user.role === "superadmin") return reject("Platform owners must sign in at ilmchain.com/login.");
  if (user.school_id !== school.id) return reject(`Invalid email or password for ${school.name}.`);
  if (!isRoleEnabledForSchool(school, user.role)) {
    return reject(`The ${ROLE_LABELS[user.role]} portal is not enabled for ${school.name}.`);
  }
  if (campusSlug) {
    const campus = school.campuses.find((c) => c.slug.toLowerCase() === campusSlug.toLowerCase());
    if (!campus) return reject(`Campus "${campusSlug}" does not exist under ${school.name}.`);
    if (user.campus_id && user.campus_id !== campus.id) {
      return reject(`This account is not assigned to ${campus.name}. Please use your assigned campus login URL.`);
    }
  }
  const originPath = campusSlug ? `/${school.slug}/${campusSlug}/login` : `/${school.slug}/login`;
  const session: AuthSession = { user, loginOriginPath: originPath, keepSignedIn, signedInAt: new Date().toISOString(), mustChangePassword: mustChange };
  if (!(await keep())) return unreachable;
  return { ok: true, session, redirectTo: landingFor(user.role, mustChange), mustChangePassword: mustChange };
}

export async function supabaseSignOut(): Promise<void> {
  // The server signs out and removes the cookies (and records the end of a support session).
  try {
    await fetch("/api/auth/signout", { method: "POST", credentials: "same-origin", keepalive: true });
  } catch {
    /* offline: the sign-in stays until the next successful sign-out */
  }
}
