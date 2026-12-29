"use client";

import { uploadKeys } from "@/components/design/kit";
import React, { useEffect, useState } from "react";
import {
  Camera,
  KeyRound,
  LogOut,
  Palette,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import { BACKGROUND_PRESETS } from "@/lib/types/domain";
import { ROLE_LABELS } from "@/lib/services/authService";
import { getInitials } from "@/lib/utils/format";
import { compressImageFile, formatBytes } from "@/lib/utils/imageCompression";
import { useAuth } from "@/components/auth/AuthProvider";
import { ScopeBreadcrumbs } from "@/components/layout/ScopeBreadcrumbs";
import { useShell } from "@/lib/services/shellStore";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/ToastProvider";

export function AccountSettingsView() {
  const { session, activeSchool, updateProfileSelf, signOut } = useAuth();
  const { bgColor, setBgColor, resetBgColor } = useShell();
  const { toast } = useToast();

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [avatarUrl, setAvatarUrl] = useState<string | undefined>(undefined);

  const [currentPass, setCurrentPass] = useState("");
  const [newPass, setNewPass] = useState("");
  const [confirmPass, setConfirmPass] = useState("");

  useEffect(() => {
    if (session) {
      setName(session.user.name);
      setPhone(session.user.phone);
      setAvatarUrl(session.user.avatarUrl);
    }
  }, [session]);

  if (!session) return null;

  const isSuperAdmin = session.user.role === "superadmin";
  const accentColor = isSuperAdmin
    ? "var(--navy)"
    : activeSchool?.accentColor || "var(--navy)";
  const assignedCampus = isSuperAdmin
    ? "Platform-Wide"
    : !session.user.campus_id
    ? "All Campuses"
    : activeSchool?.campuses.find((c) => c.id === session.user.campus_id)
        ?.name ?? session.user.campus_id;

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const result = await compressImageFile(file, "avatar");
      setAvatarUrl(result.dataUrl);
      toast(
        `Profile picture compressed (${formatBytes(result.originalBytes)} → ${formatBytes(result.compressedBytes)}).`,
        "ok"
      );
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Could not compress image.",
        "error"
      );
    }
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast("Full Name is required.", "error");
      return;
    }
    updateProfileSelf({ name, phone, avatarUrl });
  };

  const handleUpdatePassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPass.trim() || !newPass.trim()) {
      toast("Please fill in your current and new password.", "error");
      return;
    }
    if (newPass.trim().length < 8) {
      toast("New password must be at least 8 characters.", "error");
      return;
    }
    if (newPass !== confirmPass) {
      toast("New password and confirmation do not match.", "error");
      return;
    }
    setCurrentPass("");
    setNewPass("");
    setConfirmPass("");
    toast("Password updated for this preview session.", "ok");
  };

  return (
    <div className="space-y-[18px]">
      {/* Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 pb-[4px]">
        <div>
          <ScopeBreadcrumbs />
          <h1 className="font-display text-[26px] font-bold leading-[1.2] tracking-[-0.02em] text-ink">
            Account Settings
          </h1>
          <p className="mt-[6px] max-w-[760px] text-[14px] leading-[21px] text-[var(--text-2)]">
            Manage your profile details, canvas background theme, and session
            security.
          </p>
        </div>
        <Button
          variant="danger"
          id="sg-settings-signout-btn"
          onClick={() => signOut()}
        >
          <LogOut className="h-4 w-4" />
          Sign Out
        </Button>
      </div>

      {/* Profile & Identity Section */}
      <form
        onSubmit={handleSaveProfile}
        className="rounded-[var(--card-radius)] border border-line bg-surface px-[20px] py-[18px] shadow-sg-xs"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-[15px] font-semibold tracking-[-0.15px] text-[var(--heading)]">
              Personal Profile
            </h2>
            <p className="text-[12.5px] text-ink-2">
              Your role, school, and campus boundaries remain locked by system
              policy.
            </p>
          </div>
          <Button variant="primary" type="submit" id="sg-settings-save-profile-btn">
            Save Changes
          </Button>
        </div>

        <div className="mb-5 flex flex-wrap items-center gap-4 rounded-xl border border-line bg-fill-2 p-4">
          {avatarUrl ? (
            <img
              src={avatarUrl}
              alt={name || session.user.name}
              className="h-16 w-16 rounded-xl object-cover shadow-sg-xs"
            />
          ) : (
            <div
              className="grid h-16 w-16 shrink-0 place-items-center rounded-xl font-display text-[18px] font-extrabold text-white shadow-sg-xs"
              style={{ backgroundColor: accentColor }}
            >
              {getInitials(name || session.user.name)}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="font-display text-[15.5px] font-bold text-ink">
              {name || session.user.name}
            </div>
            <div className="font-mono text-[12px] text-ink-muted">
              {session.user.email}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <label {...uploadKeys} className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-line-2 bg-surface px-3 py-1 text-[12px] font-semibold text-ink transition hover:border-brand hover:text-brand">
                <Camera className="h-3.5 w-3.5" />
                <span>Upload Avatar</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
              </label>
              {avatarUrl ? (
                <button
                  type="button"
                  onClick={() => setAvatarUrl(undefined)}
                  className="text-[12px] font-semibold text-ink-muted hover:text-rose-700"
                >
                  Remove Photo
                </button>
              ) : null}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="sg-settings-name"
              className="mb-1.5 block text-[13px] font-medium text-[var(--btn-text)]"
            >
              Full Name
            </label>
            <input
              id="sg-settings-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="sg-modal-input"
              placeholder="Enter your full name"
            />
          </div>
          <div>
            <label
              htmlFor="sg-settings-phone"
              className="mb-1.5 block text-[13px] font-medium text-[var(--btn-text)]"
            >
              Contact Phone
            </label>
            <input
              id="sg-settings-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="sg-modal-input"
              placeholder="+92 300 000 0000"
            />
          </div>
        </div>

        <div className="mt-4 rounded-xl border border-line bg-fill-2 p-3.5">
          <div className="mb-2 flex items-center gap-1.5 text-[11.5px] font-bold uppercase tracking-wider text-ink-muted">
            <ShieldCheck className="h-3.5 w-3.5 text-navy" />
            Read-Only Access Scope
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge tone="navy">Role: {ROLE_LABELS[session.user.role]}</Badge>
            <Badge tone="blue">
              School: {activeSchool?.name ?? "Ilmchain Platform"}
            </Badge>
            <Badge tone="gray">Campus: {assignedCampus}</Badge>
            <Badge tone="gray">Return Route: {session.loginOriginPath}</Badge>
          </div>
        </div>
      </form>

      {/* Background-Only Theme Picker */}
      <section className="rounded-[var(--card-radius)] border border-line bg-surface px-[20px] py-[18px] shadow-sg-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 font-display text-[15px] font-semibold tracking-[-0.15px] text-[var(--heading)]">
              <Palette className="h-4 w-4 text-brand" />
              Background Theme (Canvas Only)
            </h2>
            <p className="text-[12.5px] text-ink-2">
              Choose a soft workspace background. Typography, cards, and
              contrast remain strictly locked.
            </p>
          </div>
          <Button variant="secondary" size="sm" onClick={resetBgColor}>
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Default
          </Button>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {BACKGROUND_PRESETS.map((preset) => {
            const active = bgColor.toLowerCase() === preset.hex.toLowerCase();
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setBgColor(preset.hex);
                  toast(`Background set to ${preset.name}.`, "info");
                }}
                className={`flex items-center gap-2.5 rounded-xl border p-3 text-left transition ${
                  active
                    ? "border-brand bg-brand-soft/40 ring-2 ring-brand/20"
                    : "border-line bg-surface hover:border-line-2"
                }`}
              >
                <span
                  className="h-7 w-7 shrink-0 rounded-lg border border-line-2 shadow-inner"
                  style={{ backgroundColor: preset.hex }}
                />
                <div className="min-w-0">
                  <div className="truncate text-[13px] font-medium text-[var(--btn-text)]">
                    {preset.name}
                  </div>
                  <div className="font-mono text-[11px] text-ink-muted">
                    {preset.hex}
                  </div>
                </div>
              </button>
            );
          })}

          <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-dashed border-line-2 bg-fill-2 p-3 transition hover:border-brand">
            <input
              type="color"
              value={bgColor}
              onChange={(e) => setBgColor(e.target.value)}
              aria-label="Pick custom canvas background color"
              className="h-7 w-7 shrink-0 cursor-pointer rounded border-0 bg-transparent p-0"
            />
            <div className="min-w-0">
              <div className="truncate text-[13px] font-medium text-[var(--btn-text)]">
                Custom Color
              </div>
              <div className="font-mono text-[11px] text-ink-muted">
                {bgColor.toUpperCase()}
              </div>
            </div>
          </label>
        </div>
      </section>

      {/* Password & Security */}
      <form
        onSubmit={handleUpdatePassword}
        className="rounded-[var(--card-radius)] border border-line bg-surface px-[20px] py-[18px] shadow-sg-xs"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 font-display text-[15px] font-semibold tracking-[-0.15px] text-[var(--heading)]">
              <KeyRound className="h-4 w-4 text-navy" />
              Password &amp; Session Security
            </h2>
            <p className="text-[12.5px] text-ink-2">
              Use at least 8 characters with a mix of letters and numbers.
            </p>
          </div>
          <Button type="submit" variant="secondary">
            Update Password
          </Button>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label
              htmlFor="sg-pass-current"
              className="mb-1.5 block text-[13px] font-medium text-[var(--btn-text)]"
            >
              Current Password
            </label>
            <input
              id="sg-pass-current"
              type="password"
              value={currentPass}
              onChange={(e) => setCurrentPass(e.target.value)}
              className="sg-modal-input"
              placeholder="••••••••"
            />
          </div>
          <div>
            <label
              htmlFor="sg-pass-new"
              className="mb-1.5 block text-[13px] font-medium text-[var(--btn-text)]"
            >
              New Password
            </label>
            <input
              id="sg-pass-new"
              type="password"
              value={newPass}
              onChange={(e) => setNewPass(e.target.value)}
              className="sg-modal-input"
              placeholder="Minimum 8 characters"
            />
          </div>
          <div>
            <label
              htmlFor="sg-pass-confirm"
              className="mb-1.5 block text-[13px] font-medium text-[var(--btn-text)]"
            >
              Confirm New Password
            </label>
            <input
              id="sg-pass-confirm"
              type="password"
              value={confirmPass}
              onChange={(e) => setConfirmPass(e.target.value)}
              className="sg-modal-input"
              placeholder="Re-enter new password"
            />
          </div>
        </div>
      </form>
    </div>
  );
}
