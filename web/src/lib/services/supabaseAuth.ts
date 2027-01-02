import type { Role, School, UserProfile } from "@/lib/types/domain";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { isSupportHost, signOutScope } from "@/lib/support/host";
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

/** Fetch the signed-in user's profile (RLS: a user can read their own row). */
export async function fetchOwnProfile(): Promise<UserProfile | null> {
  return (await fetchOwnProfileState())?.user ?? null;
}

export async function fetchOwnProfileState(): Promise<{ user: UserProfile; mustChange: boolean } | null> {
  const sb = createSupabaseBrowserClient();
  // A request that fails or never answers throws: the caller keeps the signed-in user. Only a real answer signs out.
  const answered = <T,>(request: PromiseLike<T>) =>
    Promise.race([request, new Promise<never>((_, fail) => setTimeout(() => fail(new Error("Profile request timed out.")), 15_000))]);
  const { data: auth, error: authError } = await answered(sb.auth.getUser());
  if (authError?.name === "AuthRetryableFetchError") throw authError;
  if (!auth.user) return null;
  const { data, error } = await answered(
    sb
      .from("profiles")
      .select("id, full_name, email, phone, role, school_id, campus_id, title, avatar_url, is_active, must_change_password")
      .eq("id", auth.user.id)
      .single()
  );
  // PGRST116: no such profile. Anything else is a failed request.
  if (error && error.code !== "PGRST116") throw new Error(error.message);
  if (!data || !(data as ProfileRow).is_active) return null;
  return { user: profileRowToUser(data as ProfileRow), mustChange: false }; // Changing the password is optional (owner, 2026-12-25).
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

  let state: Awaited<ReturnType<typeof fetchOwnProfileState>>;
  try {
    state = await fetchOwnProfileState();
  } catch {
    return { ok: false, error: "Could not reach the server. Try again." };
  }
  if (!state) return reject(invalid);
  const { user, mustChange } = state;

  if (mode === "superadmin") {
    if (user.role !== "superadmin") {
      const slug = school?.slug;
      return reject(`School accounts must sign in at ilmchain.com${slug ? `/${slug}/login` : "/[schoolSlug]/login"}.`);
    }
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
  return { ok: true, session, redirectTo: landingFor(user.role, mustChange), mustChangePassword: mustChange };
}

export async function supabaseSignOut(): Promise<void> {
  // In a support session the server route signs out, so it can still read the session and record the end.
  if (!isSupportHost(window.location.host)) await createSupabaseBrowserClient().auth.signOut();
  // The server route also deletes the httpOnly middleware cache cookie (ilm_mw_v), which the browser cannot clear.
  try {
    await fetch("/api/auth/signout", { method: "POST", credentials: "same-origin", keepalive: true });
  } catch {
    /* offline: the cache cookie expires on its own (45 s) and document requests re-verify */
  }
}
