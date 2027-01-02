import { NextResponse, type NextRequest } from "next/server";
import { withBilling } from "@/lib/config/billing";
import { isSupportHost, signOutScope } from "@/lib/support/host";
import { createServerClient } from "@supabase/ssr";
import { AUTH_COOKIES } from "@/lib/supabase/authCookies";
import { contentSecurityPolicy } from "@/lib/config/csp";
import type { Role } from "@/lib/types/domain";
import { ROLE_HOME_ROUTE } from "@/lib/services/authService";
import { getSupabasePublicEnv, isSupabaseConfigured } from "@/lib/supabase/env";
import { getAppToday } from "@/lib/config/demoDate";

const PORTAL_PREFIX_ROLE: Array<{ prefix: string; role: Role }> = [
  { prefix: "/super-admin", role: "superadmin" },
  { prefix: "/owner", role: "group" },
  { prefix: "/admin", role: "admin" },
  { prefix: "/accountant", role: "accountant" },
  { prefix: "/teacher", role: "teacher" },
  { prefix: "/parent", role: "parent" },
];

/** Short-lived HMAC-signed cookie so rapid in-portal navigations skip redundant Supabase round-trips. */
const MW_CACHE_COOKIE = "ilm_mw_v";
const MW_CACHE_TTL_MS = 300_000;
/** Slug of the school last used in this browser. Not a credential: it only picks which branded login page to show. */
const SCHOOL_COOKIE = "ilm_school";

interface MwCachePayload {
  uid: string;
  role: Role;
  mcp: boolean;
  exp: number;
}

function mwSecret(): string | null {
  const secret =
    process.env.MW_CACHE_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  return secret.length >= 16 ? secret : null;
}

function toBase64Url(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]!);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(str: string): Uint8Array {
  const b64 = str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function hmacSign(data: string, secret: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(data));
  return toBase64Url(new Uint8Array(sig));
}

async function encodeMwCache(payload: MwCachePayload): Promise<string | null> {
  const secret = mwSecret();
  if (!secret) return null;
  const body = toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const sig = await hmacSign(body, secret);
  return `${body}.${sig}`;
}

async function decodeMwCache(raw: string | undefined): Promise<MwCachePayload | null> {
  const secret = mwSecret();
  if (!raw || !secret) return null;
  const dot = raw.indexOf(".");
  if (dot <= 0) return null;
  const body = raw.slice(0, dot);
  const sig = raw.slice(dot + 1);
  try {
    const expected = await hmacSign(body, secret);
    if (sig !== expected) return null;
    const parsed = JSON.parse(new TextDecoder().decode(fromBase64Url(body))) as MwCachePayload;
    if (!parsed?.uid || !parsed?.role || typeof parsed.exp !== "number") return null;
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

async function guardRoute(request: NextRequest) {
  // Pass through cleanly when Supabase env keys are not yet configured (local preview mode)
  if (!isSupabaseConfigured()) {
    return NextResponse.next({ request });
  }

  let response = NextResponse.next({ request });

  const publicEnv = getSupabasePublicEnv();
  const supabase = createServerClient(
    publicEnv.url,
    publicEnv.anonKey,
    {
      cookieOptions: AUTH_COOKIES,
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => {
            request.cookies.set(name, value);
          });
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => {
            response.cookies.set(name, value, options);
          });
        },
      },
    }
  );

  const pathname = request.nextUrl.pathname;
  const matchedPortal = PORTAL_PREFIX_ROLE.find(
    (p) => pathname === p.prefix || pathname.startsWith(`${p.prefix}/`)
  );

  // Fast path for in-portal navigation & prefetches: verify HMAC-signed short-lived cookie
  // against the local session cookie (0 remote Supabase round-trips).
  // Hard document loads (typing a URL, reload, a replayed cookie) always re-verify with the server.
  const isDocumentRequest = request.headers.get("sec-fetch-dest") === "document";
  const host = request.headers.get("host");
  // Support sessions are checked on every request: they end by time or by Exit.
  if (matchedPortal && !isDocumentRequest && !isSupportHost(host)) {
    const cached = await decodeMwCache(request.cookies.get(MW_CACHE_COOKIE)?.value);
    if (cached) {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (session?.user?.id === cached.uid) {
        const homeRoute = ROLE_HOME_ROUTE[cached.role];
        if (cached.role !== matchedPortal.role) {
          const homeUrl = request.nextUrl.clone();
          homeUrl.pathname = homeRoute;
          return NextResponse.redirect(homeUrl);
        }
        return response;
      }
    }
  }

  // Local JWT check for asymmetric-key projects (no Auth server round trip); getUser fallback otherwise.
  const { data: claimsData } = await supabase.auth.getClaims();
  let user = claimsData?.claims?.sub ? { id: claimsData.claims.sub } : null;
  if (user && isSupportHost(host) && (await supabase.rpc("sg_session_alive")).data === false) {
    await supabase.auth.signOut({ scope: "local" });
    user = null;
  }

  // Handle /login route: redirect already-authenticated active users to their role dashboard (SA-LOG-04)
  if (!matchedPortal) {
    if (pathname === "/login" && user) {
      const { data: loginProfile } = await supabase
        .from("profiles")
        .select("role, school_id, is_active, must_change_password")
        .eq("id", user.id)
        .single();

      if (loginProfile?.is_active) {
        const homeRoute = ROLE_HOME_ROUTE[loginProfile.role as Role];
        const destUrl = request.nextUrl.clone();
        destUrl.pathname = homeRoute;
        return NextResponse.redirect(destUrl);
      }
    }
    return response;
  }

  if (!user) {
    const loginUrl = request.nextUrl.clone();
    // School users cannot sign in on the platform page, so send them to their own school's login when it is known.
    const slug = matchedPortal.role === "superadmin" ? "" : (request.cookies.get(SCHOOL_COOKIE)?.value ?? "");
    loginUrl.pathname = /^[a-z0-9][a-z0-9-]{1,47}$/.test(slug) ? `/${slug}/login` : "/login";
    // Remember the deep link; the login card only honours it for the signed-in role's own portal.
    loginUrl.search = "";
    loginUrl.searchParams.set("next", `${pathname}${request.nextUrl.search}`);
    const redir = NextResponse.redirect(loginUrl);
    response.cookies.getAll().forEach((c) => redir.cookies.set(c));
    redir.cookies.delete(MW_CACHE_COOKIE);
    return redir;
  }

  // Fetch verified profile + school billing state (protected by RLS)
  const { data: profile } = await supabase
    .from("profiles")
    .select("role, school_id, is_active, must_change_password")
    .eq("id", user.id)
    .single();

  if (!profile || !profile.is_active) {
    await supabase.auth.signOut(signOutScope(host));
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    const redir = NextResponse.redirect(loginUrl);
    redir.cookies.delete(MW_CACHE_COOKIE);
    return redir;
  }

  const userRole = profile.role as Role;
  const homeRoute = ROLE_HOME_ROUTE[userRole];
  if (userRole !== matchedPortal.role) {
    const homeUrl = request.nextUrl.clone();
    homeUrl.pathname = homeRoute;
    return NextResponse.redirect(homeUrl);
  }

  // Enforce automatic Force Sign-Out on deleted / suspended / expired-trial schools (non-superadmin)
  if (userRole !== "superadmin" && profile.school_id) {
    const { data: stored } = await supabase
      .from("schools")
      .select("slug, status, lockout_mode, trial_ends_at, next_invoice_date, deleted_at, enabled_roles")
      .eq("id", profile.school_id)
      .single();
    const school = stored ? withBilling(stored, getAppToday()) : null;

    if (school) {
      if (school.slug && request.cookies.get(SCHOOL_COOKIE)?.value !== school.slug) {
        response.cookies.set(SCHOOL_COOKIE, school.slug, {
          httpOnly: true,
          secure: process.env.NODE_ENV === "production",
          sameSite: "lax",
          path: "/",
          maxAge: 180 * 24 * 60 * 60,
        });
      }
      const today = getAppToday();
      const isDeleted = Boolean(school.deleted_at);
      const trialExpired =
        school.status === "Trial" &&
        Boolean(school.trial_ends_at && school.trial_ends_at < today);
      const forceLocked =
        school.status === "Locked" && school.lockout_mode === "force_signout";

      const roleOff = (school.enabled_roles as Record<string, unknown> | null)?.[userRole] === false;

      if (isDeleted || trialExpired || forceLocked || roleOff) {
        await supabase.auth.signOut(signOutScope(host));
        const originUrl = request.nextUrl.clone();
        originUrl.pathname = `/${school.slug}/login`;
        originUrl.searchParams.set(
          "reason",
          isDeleted ? "deleted" : trialExpired ? "trial_expired" : roleOff ? "role_off" : "locked"
        );
        const redir = NextResponse.redirect(originUrl);
        redir.cookies.delete(MW_CACHE_COOKIE);
        return redir;
      }
    }
  }

  // Stamp short-lived verified cache cookie so subsequent sidebar clicks don't block on Supabase
  const token = await encodeMwCache({
    uid: user.id,
    role: userRole,
    mcp: Boolean(profile.must_change_password),
    exp: Date.now() + MW_CACHE_TTL_MS,
  });
  if (token) {
    response.cookies.set(MW_CACHE_COOKIE, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: Math.ceil(MW_CACHE_TTL_MS / 1000),
    });
  }

  return response;
}

/** Every page view gets its own script code; only portal pages and /login also run the sign-in checks. */
export async function middleware(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const csp = contentSecurityPolicy({
    nonce,
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    env: process.env.NODE_ENV === "development" ? "development" : (process.env.VERCEL_ENV ?? "production"),
  });
  // Next reads the code from this request header and puts it on its own scripts.
  request.headers.set("Content-Security-Policy", csp);
  const { pathname } = request.nextUrl;
  const guarded = pathname === "/login" || /^\/(super-admin|owner|admin|accountant|teacher|parent)(\/|$)/.test(pathname);
  const response = guarded ? await guardRoute(request) : NextResponse.next({ request });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: ["/((?!api/|_next/|assets/|favicon\\.ico|robots\\.txt).*)"],
};
