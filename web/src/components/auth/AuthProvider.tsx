"use client";

import { SESSION_ENDED, sessionEnded } from "@/lib/services/sessionEnded";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import type {
  BillingState,
  LockoutMode,
  School,
  UserProfile,
} from "@/lib/types/domain";
import { MOCK_SCHOOLS } from "@/lib/services/mockData";
import {
  applySchoolBillingOverride,
  getAppToday,
  isSchoolForceLockedOut,
  isSchoolTrialExpired,
  type AuthSession,
} from "@/lib/services/authService";
import { useToast, setDesignToastSink } from "@/components/ui/ToastProvider";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { fetchOwnProfileState, supabaseSignOut } from "@/lib/services/supabaseAuth";
import { isSupportHost } from "@/lib/support/host";
import { fetchPublicSchool } from "@/lib/services/publicSchool";

const SESSION_STORAGE_KEY = "ilmchain_auth_session_v1";
const SCHOOLS_STORAGE_KEY = "ilmchain_schools_state_v1";

interface AuthContextValue {
  hydrated: boolean;
  session: AuthSession | null;
  pendingRedirect: string | null;
  schools: School[];
  activeSchool: School | null;
  signInWithSession: (next: AuthSession, redirectTo: string) => void;
  signOut: (reasonToast?: string) => void;
  updateProfileSelf: (patch: {
    name: string;
    phone: string;
    avatarUrl?: string;
  }) => Promise<void>;
  updateSchoolState: (
    schoolId: string,
    patch: {
      name?: string;
      status?: BillingState;
      lockoutMode?: LockoutMode;
      trialEndsAt?: string;
      accentColor?: string;
      logoUrl?: string;
    }
  ) => void;
  resetSchoolsState: () => void;
  getSchoolBySlug: (slug: string) => School | undefined;
  /** Supabase mode: load one school (public login-safe fields) from the DB and merge it into `schools`. */
  loadSchoolBySlug: (slug: string) => Promise<School | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { toast } = useToast();
  const [hydrated, setHydrated] = useState(false);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [pendingRedirect, setPendingRedirect] = useState<string | null>(null);
  const [schools, setSchools] = useState<School[]>(MOCK_SCHOOLS);

  const persistSession = useCallback((next: AuthSession | null) => {
    setSession(next);
    try {
      if (next) {
        window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(next));
      } else {
        window.localStorage.removeItem(SESSION_STORAGE_KEY);
      }
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  useEffect(() => {
    try {
      const rawSchools = window.localStorage.getItem(SCHOOLS_STORAGE_KEY);
      if (rawSchools) {
        const parsed = JSON.parse(rawSchools) as School[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setSchools(parsed);
        }
      }
      const rawSession = window.localStorage.getItem(SESSION_STORAGE_KEY);
      if (rawSession) {
        setSession(JSON.parse(rawSession) as AuthSession);
      }
    } catch {
      // Ignore malformed local storage
    }
    if (!isSupabaseConfigured()) {
      setHydrated(true);
      return;
    }
    // Supabase mode: the cookie session is the truth; drop a stale localStorage session and refresh the user from the DB profile.
    let cancelled = false;
    // The support address has no stored session of its own: build it from the signed-in account.
    const supportSlug = isSupportHost(window.location.host)
      ? fetch("/api/support/context")
          .then((r) => r.json())
          .then((j: { support?: { slug?: string } | null }) => j.support?.slug ?? null)
          .catch(() => null)
      : Promise.resolve(null);
    void Promise.all([fetchOwnProfileState(), supportSlug])
      .then(([state, slug]) => {
        if (cancelled) return;
        if (!state) {
          setSession(null);
          try {
            window.localStorage.removeItem(SESSION_STORAGE_KEY);
          } catch {
            // ignore
          }
        } else if (slug) {
          persistSession({ user: state.user, loginOriginPath: `/${slug}/login`, keepSignedIn: false, signedInAt: new Date().toISOString(), mustChangePassword: false });
        } else {
          setSession((prev) => (prev ? { ...prev, user: state.user, mustChangePassword: state.mustChange } : prev));
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setHydrated(true);
      });
    return () => {
      cancelled = true;
    };
  }, [persistSession]);

  const activeSchool = useMemo(() => {
    if (!session?.user.school_id) return null;
    const school = schools.find((s) => s.id === session.user.school_id) ?? null;
    // A module switched off for this user's campus is off for them, the same as a school-wide switch.
    const campus = school?.campuses.find((c) => c.id === session.user.campus_id);
    const off = Object.entries(campus?.features ?? {}).filter(([, on]) => on === false);
    return school && off.length ? { ...school, features: { ...school.features, ...Object.fromEntries(off) } } : school;
  }, [schools, session]);

  useEffect(() => {
    if (pendingRedirect && pathname === pendingRedirect) {
      setPendingRedirect(null);
    }
  }, [pathname, pendingRedirect]);

  const signOut = useCallback(
    (reasonToast?: string) => {
      const returnPath = session?.loginOriginPath ?? "/login";
      if (isSupabaseConfigured()) void supabaseSignOut();
      setPendingRedirect(returnPath);
      persistSession(null);
      if (reasonToast) {
        setDesignToastSink(null); // the portal's own toasts unmount with it; this one must reach the login page
        toast(reasonToast, "warn");
      } else {
        toast("Signed out securely.", "info");
      }
      router.replace(returnPath);
    },
    [persistSession, router, session, toast]
  );

  // A 401 from the app's API: one message, then the user's own login page.
  const signingOut = useRef(false);
  useEffect(() => {
    signingOut.current = false;
    if (!session) return;
    const end = () => {
      if (signingOut.current) return;
      signingOut.current = true;
      signOut("Your session ended. Sign in again.");
    };
    window.addEventListener(SESSION_ENDED, end);
    // Panels that call fetch themselves: watch their 401s too. The password route's 401 means a wrong password.
    const plain = window.fetch;
    const watched: typeof window.fetch = async (...args) => {
      const res = await plain(...args);
      if (res.status === 401) {
        const url = new URL(res.url, window.location.href);
        if (url.origin === window.location.origin && url.pathname.startsWith("/api/") && url.pathname !== "/api/auth/password") end();
      }
      return res;
    };
    if (isSupabaseConfigured()) window.fetch = watched;
    return () => {
      window.removeEventListener(SESSION_ENDED, end);
      if (window.fetch === watched) window.fetch = plain;
    };
  }, [session, signOut]);

  // Automatic Force Sign-Out on Trial Expiry or Force-Signout Lockout
  useEffect(() => {
    if (!hydrated || !session || !activeSchool) return;
    if (session.user.role === "superadmin") return;
    const today = getAppToday();
    if (isSchoolTrialExpired(activeSchool, today)) {
      const origin = session.loginOriginPath;
      setPendingRedirect(origin);
      persistSession(null);
      toast(
        `15-Day Free Trial ended for ${activeSchool.name}. Signed out automatically.`,
        "error"
      );
      router.replace(origin);
      return;
    }
    if (isSchoolForceLockedOut(activeSchool, today)) {
      const origin = session.loginOriginPath;
      setPendingRedirect(origin);
      persistSession(null);
      toast(
        `${activeSchool.name} subscription is suspended. Signed out automatically.`,
        "error"
      );
      router.replace(origin);
    }
  }, [activeSchool, hydrated, persistSession, router, session, toast]);

  const signInWithSession = useCallback(
    (next: AuthSession, redirectTo: string) => {
      setPendingRedirect(null);
      persistSession(next);
      router.push(redirectTo);
    },
    [persistSession, router]
  );

  // Self-service Profile update: strictly keeps role, school_id, campus_id immutable
  const updateProfileSelf = useCallback(
    async (patch: { name: string; phone: string; avatarUrl?: string }) => {
      if (!session) return;
      const cleanName = patch.name.trim() || session.user.name;
      const cleanPhone = patch.phone.trim();
      if (isSupabaseConfigured()) {
        try {
          const res = await fetch("/api/auth/me", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              name: cleanName,
              phone: cleanPhone,
              ...("avatarUrl" in patch ? { avatarUrl: patch.avatarUrl ?? null } : {}),
            }),
          });
          const json = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
          if (res.status === 401) return void sessionEnded();
          if (!res.ok || json?.ok !== true) {
            toast(json?.error ?? "Could not save your profile.", "error");
            return;
          }
        } catch {
          toast("Could not save your profile.", "error");
          return;
        }
      }
      const safeUser: UserProfile = {
        ...session.user,
        name: cleanName,
        phone: cleanPhone,
        avatarUrl: "avatarUrl" in patch ? patch.avatarUrl : session.user.avatarUrl,
        role: session.user.role,
        school_id: session.user.school_id,
        campus_id: session.user.campus_id,
      };
      persistSession({ ...session, user: safeUser });
      toast("Profile updated.", "ok", "Your name, phone and picture are saved.");
    },
    [persistSession, session, toast]
  );

  const updateSchoolState = useCallback(
    (
      schoolId: string,
      patch: {
        name?: string;
        status?: BillingState;
        lockoutMode?: LockoutMode;
        trialEndsAt?: string;
        accentColor?: string;
        logoUrl?: string;
      }
    ) => {
      setSchools((prev) => {
        const next = applySchoolBillingOverride(prev, schoolId, patch);
        try {
          window.localStorage.setItem(SCHOOLS_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // Ignore quota errors
        }
        return next;
      });
      if (
        isSupabaseConfigured() &&
        (patch.name !== undefined || patch.logoUrl !== undefined || patch.accentColor !== undefined)
      ) {
        const body: Record<string, unknown> = {};
        if (patch.name !== undefined) body.name = patch.name;
        if (patch.logoUrl !== undefined) body.logo_url = patch.logoUrl || null;
        if (patch.accentColor !== undefined) body.accent_color = patch.accentColor;
        void fetch("/api/admin/branding", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify(body),
        })
          .then(async (res) => {
            if (!res.ok) {
              const j = (await res.json().catch(() => null)) as { error?: string } | null;
              toast(j?.error ?? "Could not save school branding to server.", "error");
            }
          })
          .catch(() => {
            toast("Could not save school branding to server.", "error");
          });
      }
    },
    [toast]
  );

  const resetSchoolsState = useCallback(() => {
    setSchools(MOCK_SCHOOLS);
    try {
      window.localStorage.removeItem(SCHOOLS_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    toast("Tenant billing and branding defaults restored.", "info");
  }, [toast]);

  const mergeSchool = useCallback((fresh: School) => {
    setSchools((prev) => [fresh, ...prev.filter((x) => x.id !== fresh.id && x.slug !== fresh.slug)]);
  }, []);

  const loadSchoolBySlug = useCallback(
    async (slug: string): Promise<School | null> => {
      if (!isSupabaseConfigured()) return getSchoolBySlugRef.current(slug) ?? null;
      const fresh = await fetchPublicSchool({ slug });
      if (fresh) mergeSchool(fresh);
      return fresh;
    },
    [mergeSchool]
  );

  // Supabase mode: keep the signed-in user's own school fresh from the DB (DB-created schools are not in the mock list).
  useEffect(() => {
    if (!hydrated || !session?.user.school_id || !isSupabaseConfigured()) return;
    let cancelled = false;
    void fetchPublicSchool({ id: session.user.school_id })
      .then((fresh) => {
        if (!cancelled && fresh) mergeSchool(fresh);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [hydrated, mergeSchool, session?.user.school_id]);

  const getSchoolBySlug = useCallback(
    (slug: string) =>
      schools.find((s) => s.slug.toLowerCase() === slug.toLowerCase()),
    [schools]
  );
  const getSchoolBySlugRef = useRef(getSchoolBySlug);
  getSchoolBySlugRef.current = getSchoolBySlug;

  const value = useMemo<AuthContextValue>(
    () => ({
      hydrated,
      session,
      pendingRedirect,
      schools,
      activeSchool,
      signInWithSession,
      signOut,
      updateProfileSelf,
      updateSchoolState,
      resetSchoolsState,
      getSchoolBySlug,
      loadSchoolBySlug,
    }),
    [
      activeSchool,
      getSchoolBySlug,
      loadSchoolBySlug,
      hydrated,
      pendingRedirect,
      resetSchoolsState,
      schools,
      session,
      signInWithSession,
      signOut,
      updateProfileSelf,
      updateSchoolState,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside <AuthProvider />");
  }
  return ctx;
}

/** Login pages: resolve the school by slug. Mock mode is synchronous; Supabase mode asks the DB (public endpoint). */
export function useLoginSchool(slug: string): { school: School | undefined; loading: boolean } {
  const { getSchoolBySlug, loadSchoolBySlug } = useAuth();
  const backend = isSupabaseConfigured();
  const [state, setState] = useState<{ loading: boolean; school: School | undefined }>({ loading: backend, school: undefined });
  useEffect(() => {
    if (!backend) return;
    let cancelled = false;
    setState({ loading: true, school: undefined });
    loadSchoolBySlug(slug)
      .then((s) => !cancelled && setState({ loading: false, school: s ?? undefined }))
      .catch(() => !cancelled && setState({ loading: false, school: undefined }));
    return () => {
      cancelled = true;
    };
  }, [backend, loadSchoolBySlug, slug]);
  return backend ? state : { loading: false, school: getSchoolBySlug(slug) };
}
