import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import type { Role } from "@/lib/types/domain";
import { ROLE_HOME_ROUTE } from "@/lib/services/authService";
import { getSupabasePublicEnv, isSupabaseConfigured } from "@/lib/supabase/env";
import { DEMO_TODAY } from "@/lib/config/demoDate";

const PORTAL_PREFIX_ROLE: Array<{ prefix: string; role: Role }> = [
  { prefix: "/super-admin", role: "superadmin" },
  { prefix: "/executive", role: "group" },
  { prefix: "/admin", role: "admin" },
  { prefix: "/accountant", role: "accountant" },
  { prefix: "/teacher", role: "teacher" },
  { prefix: "/parent", role: "parent" },
];

export async function middleware(request: NextRequest) {
  // Pass through cleanly when Supabase env keys are not yet configured (local preview mode)
  if (!isSupabaseConfigured()) {
    return NextResponse.next();
  }

  let response = NextResponse.next({ request });

  const publicEnv = getSupabasePublicEnv();
  const supabase = createServerClient(
    publicEnv.url,
    publicEnv.anonKey,
    {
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

  const {
    data: { user },
  } = await supabase.auth.getUser();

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
        if (loginProfile.must_change_password) {
          destUrl.pathname = `${homeRoute}/settings`;
          destUrl.searchParams.set("forcePasswordChange", "1");
        } else {
          destUrl.pathname = homeRoute;
        }
        return NextResponse.redirect(destUrl);
      }
    }
    return response;
  }

  if (!user) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    return NextResponse.redirect(loginUrl);
  }

  // Fetch verified profile + school billing state (protected by RLS)
  const { data: profile } = await supabase
    .from("profiles")
    .select("role, school_id, is_active, must_change_password")
    .eq("id", user.id)
    .single();

  if (!profile || !profile.is_active) {
    await supabase.auth.signOut();
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    return NextResponse.redirect(loginUrl);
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
    const { data: school } = await supabase
      .from("schools")
      .select("slug, status, lockout_mode, trial_ends_at, deleted_at")
      .eq("id", profile.school_id)
      .single();

    if (school) {
      const today = DEMO_TODAY;
      const isDeleted = Boolean(school.deleted_at);
      const trialExpired =
        school.status === "Trial" &&
        Boolean(school.trial_ends_at && school.trial_ends_at < today);
      const forceLocked =
        school.status === "Locked" && school.lockout_mode === "force_signout";

      if (isDeleted || trialExpired || forceLocked) {
        await supabase.auth.signOut();
        const originUrl = request.nextUrl.clone();
        originUrl.pathname = `/${school.slug}/login`;
        originUrl.searchParams.set(
          "reason",
          isDeleted ? "deleted" : trialExpired ? "trial_expired" : "locked"
        );
        return NextResponse.redirect(originUrl);
      }
    }
  }

  // Enforce mandatory password rotation before accessing other portal routes
  const settingsRoute = `${homeRoute}/settings`;
  if (profile.must_change_password && pathname !== settingsRoute) {
    const pwdUrl = request.nextUrl.clone();
    pwdUrl.pathname = settingsRoute;
    pwdUrl.searchParams.set("forcePasswordChange", "1");
    return NextResponse.redirect(pwdUrl);
  }

  return response;
}

export const config = {
  matcher: [
    "/super-admin/:path*",
    "/executive/:path*",
    "/admin/:path*",
    "/accountant/:path*",
    "/teacher/:path*",
    "/parent/:path*",
    "/login",
  ],
};
