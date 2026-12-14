"use client";

import React, { Suspense, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { BRAND_MARK_SVG, BRAND_NAME } from "@/lib/design/markup";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { useToast } from "@/components/ui/ToastProvider";

function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();

  const backHref = (() => {
    const f = searchParams.get("from") || "/login";
    return f.startsWith("/") && !f.startsWith("//") ? f : "/login";
  })();

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  // The emailed token works once, so remember it was accepted if the password update then fails.
  const verified = useRef(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8) {
      toast("Password must be at least 8 characters.", "error");
      return;
    }
    if (password !== confirm) {
      toast("Passwords do not match.", "error");
      return;
    }
    setSaving(true);
    try {
      if (isSupabaseConfigured()) {
        const supabase = createSupabaseBrowserClient();
        // Verified on submit, not on load, so email link scanners cannot use the token up.
        // Without a token we stop: updateUser would change whoever is already signed in here.
        if (!verified.current) {
          const token_hash = searchParams.get("token_hash");
          const link = token_hash ? await supabase.auth.verifyOtp({ type: "recovery", token_hash }) : null;
          if (!link || link.error) {
            toast("Reset link is invalid or expired.", "error", "Request a new link from the sign-in page.");
            return;
          }
          verified.current = true;
        }
        const { error } = await supabase.auth.updateUser({ password });
        if (error) {
          toast(error.message || "Reset link is invalid or expired.", "error");
          return;
        }
        await supabase.auth.signOut().catch(() => {});
      }
      setDone(true);
      toast("Password updated successfully.", "ok", "Sign in with your new password.");
      setTimeout(() => router.push(backHref), 1400);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not reset password.", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      aria-label="Reset Ilmchain Password"
      className="flex min-h-screen w-full flex-col items-center justify-center overflow-y-auto bg-canvas bg-cover bg-center bg-no-repeat p-3.5 sm:p-6"
      style={{ backgroundImage: "url('/assets/login-bg-ilmchain.svg')" }}
    >
      <div className="w-full max-w-[420px] overflow-hidden rounded-[var(--card-radius)] border border-line bg-surface shadow-sg-lg">
        <div
          className="flex items-center justify-between gap-3 px-5 py-5 text-white sm:px-7 sm:pt-[26px] sm:pb-6"
          style={{ backgroundColor: "var(--navy)" }}
        >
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
            Reset Password
          </span>
        </div>

        <div className="bg-surface p-5 text-ink sm:p-7">
          {done ? (
            <div className="text-center">
              <h1 className="font-display text-[20px] font-bold tracking-tight text-ink">
                Password Updated
              </h1>
              <p className="mt-2 mb-5 text-[13.5px] text-ink-muted">
                Your password has been changed. Redirecting you to sign in…
              </p>
              <Link
                href={backHref}
                className="inline-flex h-[42px] w-full items-center justify-center rounded-lg text-[14px] font-semibold text-white shadow-sg-xs"
                style={{ backgroundColor: "var(--blue)" }}
              >
                Back To Sign In
              </Link>
            </div>
          ) : (
            <form noValidate onSubmit={handleSubmit}>
              <h1 className="font-display text-[20px] font-bold tracking-tight text-ink">
                Set A New Password
              </h1>
              <p className="mt-1 mb-[22px] text-[13px] text-ink-muted">
                Choose a strong password of at least 8 characters.
              </p>

              <div className="mb-4">
                <label
                  htmlFor="sg-reset-pass"
                  className="mb-1.5 block text-[13px] font-medium text-[var(--btn-text)]"
                >
                  New Password
                </label>
                <div className="relative w-full">
                  <input
                    id="sg-reset-pass"
                    type={showPw ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    autoComplete="new-password"
                    required
                    className="block h-[42px] w-full rounded-[9px] border border-line-2 bg-surface pl-[13px] pr-16 text-[14px] text-ink transition-all duration-150 focus:border-brand focus:outline-none focus:ring-2 focus:ring-[var(--focus-ring-soft)]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((prev) => !prev)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 h-7 rounded-md px-2.5 text-[12.5px] font-semibold text-brand transition-colors duration-150 hover:bg-brand-soft"
                  >
                    {showPw ? "Hide" : "Show"}
                  </button>
                </div>
              </div>

              <div className="mb-5">
                <label
                  htmlFor="sg-reset-confirm"
                  className="mb-1.5 block text-[13px] font-medium text-[var(--btn-text)]"
                >
                  Confirm New Password
                </label>
                <input
                  id="sg-reset-confirm"
                  type={showPw ? "text" : "password"}
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  placeholder="Re-enter your new password"
                  autoComplete="new-password"
                  required
                  className="block h-[42px] w-full rounded-[9px] border border-line-2 bg-surface px-[13px] text-[14px] text-ink transition-all duration-150 focus:border-brand focus:outline-none focus:ring-2 focus:ring-[var(--focus-ring-soft)]"
                />
              </div>

              <button
                type="submit"
                disabled={saving}
                className="h-[42px] w-full rounded-lg text-[14px] font-semibold text-white shadow-sg-xs transition-all duration-150 hover:brightness-110 disabled:opacity-60"
                style={{ backgroundColor: "var(--blue)" }}
              >
                {saving ? "Updating Password…" : "Update Password"}
              </button>

              <div className="mt-4 text-center">
                <Link
                  href={backHref}
                  className="text-[13px] font-medium text-brand hover:underline"
                >
                  Back to Sign In
                </Link>
              </div>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ResetPasswordForm />
    </Suspense>
  );
}
