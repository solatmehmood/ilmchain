"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { schoolLoginPath } from "@/lib/config/schoolLogin";
import { AlertCircle } from "lucide-react";
import type { Campus, School } from "@/lib/types/domain";
import { DEFAULT_SESSION } from "@/lib/services/mockData";
import {
  authenticateSchoolUser,
  authenticateSuperAdmin,
  getAppToday,
  isSchoolForceLockedOut,
  isSchoolTrialExpired,
  ROLE_LABELS,
} from "@/lib/services/authService";
import { getInitials } from "@/lib/utils/format";
import { BRAND_MARK_SVG, BRAND_NAME } from "@/lib/design/markup";
import { useAuth } from "@/components/auth/AuthProvider";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { authenticateWithSupabase } from "@/lib/services/supabaseAuth";
import { useToast } from "@/components/ui/ToastProvider";

export interface LoginCardProps {
  mode: "superadmin" | "school";
  school?: School;
  campus?: Campus;
  defaultEmail?: string;
}

/**
 * Open-redirect guard: only a same-origin path inside the signed-in role's own portal is accepted
 * (single leading "/", no "//" or backslash, no control characters, prefix = the role home route).
 */
function safeNextPath(next: string | null, home: string): string | null {
  if (!next || !next.startsWith("/") || next.startsWith("//") || /[\\\u0000-\u001f]/.test(next)) return null;
  const path = next.split(/[?#]/)[0];
  return path === home || path.startsWith(`${home}/`) ? next : null;
}

export function LoginCard({
  mode,
  school,
  campus,
  defaultEmail = "",
}: LoginCardProps) {
  const { signInWithSession } = useAuth();
  const { toast } = useToast();

  // Remembered so that an ended session returns to this school's page, also before the first sign-in.
  useEffect(() => {
    if (mode !== "superadmin" && school?.slug) document.cookie = `ilm_school=${school.slug}; path=/; max-age=31536000; samesite=lax`;
  }, [mode, school?.slug]);

  const liveBackend = isSupabaseConfigured();
  const initialEmail = liveBackend ? "" : defaultEmail;
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState(
    process.env.NEXT_PUBLIC_BACKEND === "supabase" ? "" : mode === "superadmin" ? "Ilmchain@2026" : "Beacons@2026"
  );
  const [showPassword, setShowPassword] = useState(false);
  const [keepSignedIn, setKeepSignedIn] = useState(true);
  const [signInError, setSignInError] = useState("");
  const [forgotMode, setForgotMode] = useState(false);
  const [resetEmail, setResetEmail] = useState(initialEmail);
  const [resetSending, setResetSending] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  // Reset masked password whenever the login route mounts (BUG-008 lock)
  useEffect(() => {
    setShowPassword(false);
    setForgotMode(false);
    setResetSent(false);
  }, [mode, school?.slug, campus?.slug]);

  useEffect(() => {
    if (!liveBackend && defaultEmail) {
      setEmail(defaultEmail);
      setResetEmail(defaultEmail);
    }
  }, [defaultEmail, liveBackend]);

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = resetEmail.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(target)) {
      toast("Please enter a valid email address.", "error");
      return;
    }
    setResetSending(true);
    try {
      const returnTo =
        mode === "superadmin"
          ? "/login"
          : campus && school
            ? `/${school.slug}/${campus.slug}/login`
            : school
              ? `/${school.slug}/login`
              : "/login";
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: target,
          returnTo,
        }),
      });
      const json = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!res.ok || !json?.ok) {
        toast(json?.error || "Could not send password reset email.", "error");
        return;
      }
      setResetSent(true);
      toast("Password reset link sent.", "ok", `Check ${target} for instructions.`);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not send password reset email.", "error");
    } finally {
      setResetSending(false);
    }
  };

  const headerBg =
    mode === "superadmin" ? "var(--navy)" : school?.accentColor || "var(--navy)";

  const today = getAppToday();
  const trialExpired = school ? isSchoolTrialExpired(school, today) : false;
  const forceLocked =
    school ? isSchoolForceLockedOut(school, today) && !trialExpired : false;

  const handleSignIn = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSignInError("");

    const res = isSupabaseConfigured()
      ? await authenticateWithSupabase({
          mode: mode === "superadmin" ? "superadmin" : "school",
          rawEmail: email,
          rawPass: password,
          keepSignedIn,
          school,
          campusSlug: campus?.slug,
          today,
        })
      : mode === "superadmin"
        ? authenticateSuperAdmin(email, password, keepSignedIn)
        : school
        ? authenticateSchoolUser({
            rawEmail: email,
            rawPass: password,
            keepSignedIn,
            school,
            campusSlug: campus?.slug,
            today,
          })
        : { ok: false as const, error: "School portal not found." };

    if (!res.ok) {
      // Live sign-in keeps the reason on screen; a toast is gone before it can be read.
      if (isSupabaseConfigured()) setSignInError(res.error);
      else toast(res.error, "error");
      return;
    }

    const roleLabel = ROLE_LABELS[res.session.user.role];
    toast(
      `Welcome back, ${res.session.user.name}.`,
      "ok",
      res.mustChangePassword ? "Set a new password to continue." : `Signed in to ${roleLabel} Overview Dashboard.`
    );
    // Deep link remembered by the middleware (LOGIN-004); forced password change always wins.
    const deepLink = res.mustChangePassword ? null : safeNextPath(new URLSearchParams(window.location.search).get("next"), res.redirectTo);
    signInWithSession(res.session, deepLink ?? res.redirectTo);
  };

  return (
    <section
      aria-label={
        mode === "superadmin"
          ? "Ilmchain Super Admin Sign In"
          : `${school?.name ?? "School"} Sign In`
      }
      className="flex min-h-screen w-full flex-col items-center justify-center overflow-y-auto bg-canvas bg-cover bg-center bg-no-repeat p-3.5 sm:p-6"
      style={{ backgroundImage: "url('/assets/login-bg-ilmchain.svg')" }}
    >
      <div className="w-full max-w-[420px] overflow-hidden rounded-[var(--card-radius)] border border-line bg-surface shadow-sg-lg">
        {/* Card Header — Forest for Super Admin, Synced Accent Color for Branded School */}
        <div
          className="flex items-center justify-between gap-3 px-5 py-5 text-white transition-colors sm:px-7 sm:pt-[26px] sm:pb-6"
          style={{ backgroundColor: headerBg }}
        >
          {mode === "superadmin" ? (
            <>
              <div className="flex items-center gap-3">
                <div
                  aria-hidden="true"
                  className="grid h-[42px] w-[42px] shrink-0 place-items-center rounded-[10px] border border-white/[0.18] bg-white/[0.12]"
                  dangerouslySetInnerHTML={{ __html: BRAND_MARK_SVG }}
                />
                <div className="font-display text-[18px] font-extrabold tracking-[-0.02em] text-white">
                  {BRAND_NAME}
                </div>
              </div>
              <span className="inline-flex items-center rounded-full border border-white/[0.16] bg-white/[0.11] px-2.5 py-1 text-[11.5px] font-semibold text-white/95 whitespace-nowrap">
                Super Admin
              </span>
            </>
          ) : (
            <>
              <div className="flex min-w-0 items-center gap-3">
                <div
                  aria-hidden="true"
                  className="grid h-[42px] w-[42px] shrink-0 place-items-center overflow-hidden rounded-[10px] font-display text-[15px] font-extrabold"
                  style={
                    school?.logoUrl
                      ? undefined
                      : { backgroundColor: "var(--gold)", color: "var(--navy)" }
                  }
                >
                  {school?.logoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={school.logoUrl}
                      alt={`${school.name} logo`}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    getInitials(school?.name ?? "SG")
                  )}
                </div>
                <div className="min-w-0">
                  <div className="truncate font-display text-[17px] font-extrabold tracking-[-0.02em] text-white">
                    {school?.name}
                  </div>
                  <div className="text-[12px] text-white/75">
                    Session {DEFAULT_SESSION.name}
                  </div>
                </div>
              </div>
              {campus ? (
                <span className="inline-flex max-w-[135px] truncate rounded-full border border-white/[0.16] bg-white/[0.11] px-2.5 py-1 text-[11px] font-semibold text-white/95">
                  {campus.name.split("—")[0]?.trim() || campus.name}
                </span>
              ) : null}
            </>
          )}
        </div>

        {/* Form Body — Strictly White Surface & Locked High-Contrast Typography */}
        {forgotMode ? (
          <form
            noValidate
            onSubmit={handleForgotSubmit}
            className="bg-surface p-5 text-ink sm:p-7"
          >
            <h1 className="font-display text-[20px] font-bold tracking-tight text-ink">
              Reset Your Password
            </h1>
            <p className="mt-1 mb-[22px] text-[13px] text-ink-muted">
              Enter your account email and we will send you a password reset link.
            </p>

            {resetSent ? (
              <div className="mb-5 rounded-xl border border-line bg-fill-2 px-4 py-3.5 text-[13px] text-ink">
                <strong className="font-semibold">Reset link sent.</strong> If an account exists for{" "}
                <strong>{resetEmail.trim()}</strong>, a password reset email has been sent. Please check your inbox and spam folder.
              </div>
            ) : (
              <div className="mb-5">
                <label
                  htmlFor="sg-forgot-email"
                  className="mb-1.5 block text-[13px] font-medium text-[var(--btn-text)]"
                >
                  Email Address
                </label>
                <input
                  id="sg-forgot-email"
                  type="email"
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  placeholder={
                    mode === "superadmin"
                      ? "owner@ilmchain.com"
                      : `principal@${school?.slug ?? "school"}.edu`
                  }
                  autoComplete="email"
                  required
                  className="block h-[42px] w-full rounded-[9px] border border-line-2 bg-surface px-[13px] text-[14px] text-ink transition-all duration-150 focus:border-brand focus:outline-none focus:ring-2 focus:ring-[var(--focus-ring-soft)]"
                />
              </div>
            )}

            {!resetSent ? (
              <button
                type="submit"
                disabled={resetSending}
                className="h-[42px] w-full rounded-lg text-[14px] font-semibold text-white shadow-sg-xs transition-all duration-150 hover:brightness-110 active:scale-[0.99] disabled:opacity-60"
                style={{
                  backgroundColor:
                    mode === "superadmin" ? "var(--blue)" : headerBg,
                }}
              >
                {resetSending ? "Sending Reset Link…" : "Send Reset Link"}
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => {
                setForgotMode(false);
                setResetSent(false);
              }}
              className="mt-3 h-[38px] w-full rounded-lg border border-line bg-surface text-[13px] font-medium text-ink transition-colors hover:bg-fill-2"
            >
              Back To Sign In
            </button>

            <div className="mt-4 text-center text-[12px] text-ink-muted">
              {mode === "superadmin" ? "Ilmchain Platform" : "Powered by Ilmchain"}
            </div>
          </form>
        ) : (
        <form
          noValidate
          onSubmit={handleSignIn}
          className="bg-surface p-5 text-ink sm:p-7"
        >
          <h1 className="font-display text-[20px] font-bold tracking-tight text-ink">
            {mode === "superadmin"
              ? "Sign In To Super Admin"
              : `Sign In To ${school?.name ?? "School"}`}
          </h1>
          <p className="mt-1 mb-[22px] text-[13px] text-ink-muted">
            {mode === "superadmin"
              ? "Enter your credentials to access the platform dashboard."
              : "Enter your school credentials to open your dashboard."}
          </p>

          {signInError ? (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2.5 rounded-xl border border-[var(--red-bd)] bg-[var(--red-bg)] px-3.5 py-2.5 text-[12.5px] text-[var(--red-tx)]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--rose)]" />
              <div>{signInError}</div>
            </div>
          ) : null}

          {trialExpired || forceLocked ? (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2.5 rounded-xl border border-[var(--red-bd)] bg-[var(--red-bg)] px-3.5 py-2.5 text-[12.5px] text-[var(--red-tx)]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--rose)]" />
              <div>
                <strong className="font-semibold">
                  {trialExpired ? "Trial Period Ended." : "Subscription Suspended."}
                </strong>{" "}
                {trialExpired
                  ? "Activate a paid Ilmchain plan to restore portal sign-in."
                  : "Sign-in is blocked until school billing is renewed."}
              </div>
            </div>
          ) : null}

          <div className="mb-4">
            <label
              htmlFor="sg-login-email"
              className="mb-1.5 block text-[13px] font-medium text-[var(--btn-text)]"
            >
              Email Address
            </label>
            <input
              id="sg-login-email"
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setSignInError("");
              }}
              placeholder={
                mode === "superadmin"
                  ? "owner@ilmchain.com"
                  : `principal@${school?.slug ?? "school"}.edu`
              }
              autoComplete="username"
              required
              className="block h-[42px] w-full rounded-[9px] border border-line-2 bg-surface px-[13px] text-[14px] text-ink transition-all duration-150 focus:border-brand focus:outline-none focus:ring-2 focus:ring-[var(--focus-ring-soft)]"
            />
          </div>

          <div className="mb-4">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label
                htmlFor="sg-login-pass"
                className="block text-[13px] font-medium text-[var(--btn-text)]"
              >
                Password
              </label>
              <button
                type="button"
                onClick={() => {
                  setResetEmail(email || defaultEmail);
                  setResetSent(false);
                  setForgotMode(true);
                }}
                className="text-[12.5px] font-semibold text-brand hover:underline"
              >
                Forgot password?
              </button>
            </div>
            <div className="relative w-full">
              <input
                id="sg-login-pass"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setSignInError("");
                }}
                placeholder="Enter your password"
                autoComplete="current-password"
                required
                className="block h-[42px] w-full rounded-[9px] border border-line-2 bg-surface pl-[13px] pr-16 text-[14px] text-ink transition-all duration-150 focus:border-brand focus:outline-none focus:ring-2 focus:ring-[var(--focus-ring-soft)]"
              />
              <button
                type="button"
                id="sg-pass-toggle-btn"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-2 top-1/2 -translate-y-1/2 h-7 rounded-md px-2.5 text-[12.5px] font-semibold text-brand transition-colors duration-150 hover:bg-brand-soft"
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
          </div>

          <label className="mt-1 mb-5 flex cursor-pointer items-center gap-2 text-[13px] text-ink-2">
            <input
              type="checkbox"
              checked={keepSignedIn}
              onChange={(e) => setKeepSignedIn(e.target.checked)}
              className="h-4 w-4 rounded accent-[var(--blue)]"
            />
            <span>Keep me signed in on this device</span>
          </label>

          <button
            type="submit"
            className="h-[42px] w-full rounded-lg text-[14px] font-semibold text-white shadow-sg-xs transition-all duration-150 hover:brightness-110 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:ring-offset-1"
            style={{
              backgroundColor:
                mode === "superadmin" ? "var(--blue)" : headerBg,
            }}
          >
            Sign In
          </button>

          <div className="mt-4 text-center text-[12px] text-ink-muted">
            {mode === "superadmin" ? "Ilmchain Platform" : "Powered by Ilmchain"}
          </div>
        </form>
        )}
        {mode === "superadmin" && !forgotMode ? <FindSchool /> : null}
      </div>
    </section>
  );
}

/** A new browser cannot know which school a person belongs to, so they say it here. */
function FindSchool() {
  const [value, setValue] = useState("");
  const [bad, setBad] = useState(false);
  const go = (e: React.FormEvent) => {
    e.preventDefault();
    const path = schoolLoginPath(value, window.location.search);
    if (path) window.location.assign(path);
    else setBad(true);
  };
  return (
    <form noValidate onSubmit={go} className="border-t border-line bg-surface px-5 pb-5 pt-4 text-ink sm:px-7">
      <label htmlFor="sg-school-address" className="mb-1.5 block text-[13px] font-medium text-[var(--btn-text)]">
        School account? Enter your school address
      </label>
      <div className="flex gap-2">
        <input
          id="sg-school-address"
          type="text"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setBad(false);
          }}
          placeholder="your-school"
          autoCapitalize="none"
          className="block h-[42px] w-full rounded-[9px] border border-line-2 bg-surface px-[13px] text-[14px] text-ink focus:border-brand focus:outline-none"
        />
        <button type="submit" className="h-[42px] shrink-0 rounded-lg border border-line-2 px-4 text-[14px] font-semibold text-brand hover:bg-brand-soft">
          Continue
        </button>
      </div>
      {bad ? (
        <p role="alert" className="mt-1.5 text-[12.5px] text-[var(--red-tx)]">
          Use the name in your school&apos;s sign-in link, for example green-valley.
        </p>
      ) : null}
    </form>
  );
}

export function TenantNotFoundCard({
  slug,
  campusSlug,
}: {
  slug: string;
  campusSlug?: string;
}) {
  return (
    <section
      className="flex min-h-screen w-full flex-col items-center justify-center bg-canvas bg-cover bg-center bg-no-repeat p-4"
      style={{ backgroundImage: "url('/assets/login-bg-ilmchain.svg')" }}
    >
      <div className="w-full max-w-[420px] rounded-[var(--card-radius)] border border-line bg-surface p-7 text-center shadow-sg-lg">
        <h1 className="font-display text-[20px] font-bold text-ink">
          Portal Not Found
        </h1>
        <p className="mt-2 text-[13.5px] text-ink-2">
          No registered Ilmchain portal matches{" "}
          <code className="rounded bg-fill px-1.5 py-0.5 font-mono text-[12.5px]">
            ilmchain.com/{slug}
            {campusSlug ? `/${campusSlug}` : ""}/login
          </code>
          .
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2.5">
          {!isSupabaseConfigured() && (
            <Link
              href="/beacons/login"
              className="inline-flex h-9 items-center rounded-lg bg-brand px-4 text-[13px] font-semibold text-white hover:bg-brand-hover"
            >
              Open Beaconwood Login
            </Link>
          )}
          <Link
            href="/login"
            className={
              isSupabaseConfigured()
                ? "inline-flex h-9 items-center rounded-lg bg-brand px-4 text-[13px] font-semibold text-white hover:bg-brand-hover"
                : "inline-flex h-9 items-center rounded-lg border border-line bg-surface px-4 text-[13px] font-medium text-ink hover:bg-fill-2"
            }
          >
            Platform Login
          </Link>
        </div>
      </div>
    </section>
  );
}
