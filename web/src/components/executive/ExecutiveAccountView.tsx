"use client";

/**
 * Exact port of design P['account-settings'] for role group (executive-principal-locked.html):
 * Personal Profile card + School Logo And Portal Accent Color card (canBrand) with logout box.
 * Profile saves via AuthProvider.updateProfileSelf; logo + accent save to the school via
 * updateSchoolState (they drive the branded /<slug>/login page). Accent hex values live in
 * lib/design/markup.ts (no raw hex in src/components).
 */

import { uploadKeys } from "@/components/design/kit";
import { emailPlaceholder } from "@/lib/config/emailPlaceholder";
import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth/AuthProvider";
import { ChangePasswordCard } from "@/components/design/ChangePasswordCard";
import { Icon } from "@/components/design/Icon";
import { designToast } from "@/lib/design/toasts";
import { ACCENT_PRESETS, DEFAULT_ACCENT, avatarTone, crestSVG, initials } from "@/lib/design/markup";
import { compressImageFile } from "@/lib/utils/imageCompression";
import { GpHead } from "@/components/executive/gpKit";
import { PHONE_ERROR, isValidPhone } from "@/lib/utils/phone";
import { isSupabaseConfigured } from "@/lib/supabase/env";

/**
 * Shared by every school role (design: group + admin canBrand; accountant without). `homeHref` = role overview;
 * `head` renders the role page head (default: group GpHead). `canBrand=false` renders the design's
 * profile-only layout (`<div class="">` + one card, max-width 640px, no logo / accent / logout card).
 */
export function ExecutiveAccountView({
  homeHref = "/owner",
  roleLabel = "School Owner",
  head,
  canBrand = true,
}: { homeHref?: string; roleLabel?: string; canBrand?: boolean; head?: (p: { title: string; sub: string; actions: React.ReactNode }) => React.ReactNode } = {}) {
  const router = useRouter();
  const { session, activeSchool, updateProfileSelf, updateSchoolState, signOut } = useAuth();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [avatar, setAvatar] = useState<string | undefined>();
  const [forcePw, setForcePw] = useState(false);
  const [schoolName, setSchoolName] = useState("");
  const [savingSchool, setSavingSchool] = useState(false);
  const savedSchoolName = activeSchool?.name ?? "";
  useEffect(() => setSchoolName(savedSchoolName), [savedSchoolName]);
  useEffect(() => {
    setForcePw(new URLSearchParams(window.location.search).get("forcePasswordChange") === "1");
  }, []);

  useEffect(() => {
    if (!session) return;
    setName(session.user.name);
    setPhone(session.user.phone);
    setEmail(session.user.email);
    setAvatar(session.user.avatarUrl);
  }, [session]);

  const accent = activeSchool?.accentColor || DEFAULT_ACCENT;
  const logoUrl = activeSchool?.logoUrl || "";
  useEffect(() => {
    document.documentElement.style.setProperty("--school-accent", accent);
  }, [accent]);

  if (!session) return null;
  const home = () => router.push(homeHref);
  const person = session.user.name;
  const shownInitials = initials(avatar ? person : name || person);
  const logoutUrl = `ilmchain.com/${activeSchool?.slug ?? ""}/login`;
  const setAccent = (hex: string) => activeSchool && updateSchoolState(activeSchool.id, { accentColor: hex });

  const onAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      setAvatar((await compressImageFile(file, "avatar")).dataUrl);
    } catch (err) {
      designToast(err instanceof Error ? err.message : "Could not read that image.", "error");
    }
  };
  const onLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !activeSchool) return;
    try {
      const r = await compressImageFile(file, "school-logo");
      updateSchoolState(activeSchool.id, { logoUrl: r.dataUrl });
      designToast("School logo updated.", "ok", "Synced automatically to your branded school & campus login pages.");
    } catch (err) {
      designToast(err instanceof Error ? err.message : "Could not read that image.", "error");
    }
  };
  const clearLogo = () => {
    if (!activeSchool) return;
    updateSchoolState(activeSchool.id, { logoUrl: "" });
    designToast("School logo reset.", "info", `Using clean monogram crest fallback (${initials(activeSchool.name)}).`);
  };
  const saveSchoolName = async () => {
    const next = schoolName.trim();
    if (!activeSchool || savingSchool || next === activeSchool.name) return;
    if (!next) return designToast("Enter the school name.", "error");
    setSavingSchool(true);
    try {
      const res = await fetch("/api/admin/branding", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ name: next }),
      });
      if (!res.ok) {
        const j = (await res.json().catch(() => null)) as { error?: string } | null;
        return designToast(j?.error ?? "Could not save the school name.", "error");
      }
      updateSchoolState(activeSchool.id, { name: next });
      designToast("School name saved.", "ok", next);
    } catch {
      designToast("Could not reach the server. Check your connection and try again.", "error");
    } finally {
      setSavingSchool(false);
    }
  };
  const save = () => {
    if (!name.trim()) return designToast("Full Name is required.", "error");
    if (!email.trim() || email.indexOf("@") < 1) return designToast("Enter a valid email address.", "error");
    if ((session.user.role === "group" || ((session.user.role === "admin" || session.user.role === "accountant" || session.user.role === "teacher" || session.user.role === "parent") && isSupabaseConfigured())) && phone.trim() && !isValidPhone(phone.trim())) return designToast(PHONE_ERROR, "error");
    // updateProfileSelf shows the one success (or error) toast, after the server answers.
    void updateProfileSelf({ name: name.trim(), phone: phone.trim(), avatarUrl: avatar });
  };

  return (
    <>
      {(head ?? ((p) => <GpHead {...p} />))({
        title: "Account Settings",
        sub: canBrand || !isSupabaseConfigured() ? "Update your personal profile details, school branding, and portal accent color." : "Update your personal profile details and password.",
        actions: session?.mustChangePassword ? null : (
          <button type="button" className="btn" onClick={home}>
            Back To Overview
          </button>
        ),
      })}
      <div className={canBrand || !forcePw ? "grid-2" : ""} style={!canBrand && !forcePw ? { alignItems: "start" } : undefined}>
        {/* First sign-in: the password form comes first, it is the one thing the user must do. */}
        {forcePw ? <ChangePasswordCard forced homeHref={homeHref} /> : null}
        <div className="card" style={canBrand || !forcePw ? {} : { maxWidth: 640 }}>
          <div className="card-head">
            <div>
              <h3>
                <span className="h-ic t-navy">
                  <Icon name="users" size={15} />
                </span>
                Personal Profile
              </h3>
              <p>Changes update your signed-in profile immediately</p>
            </div>
          </div>
          <div className="card-body">
            <div className="sg-profile-hero">
              <span className="avatar lg" id="sg-prof-preview" style={{ width: 64, height: 64, fontSize: 20 }} data-tone={avatarTone(avatar ? "" : shownInitials)}>
                {avatar ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img className="sg-avatar-img" src={avatar} alt={person} />
                ) : (
                  shownInitials
                )}
              </span>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div className="strong" style={{ fontSize: 15 }}>
                  {person}
                </div>
                <div className="sm muted">{roleLabel} · {session.user.email}</div>
                <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
                  <label {...uploadKeys} className="btn btn-sm" style={{ cursor: "pointer" }}>
                    <Icon name="upload" size={13} />
                    Upload Picture
                    <input type="file" accept="image/*" hidden onChange={onAvatar} />
                  </label>
                  <button type="button" className="btn btn-sm" onClick={() => setAvatar(undefined)}>
                    Remove Picture
                  </button>
                </div>
              </div>
            </div>
            <div className="sg-field">
              <label htmlFor="sg-prof-name">Full Name</label>
              <input className="sg-input" id="sg-prof-name" type="text" value={name} placeholder="Enter full name" onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="sg-grid-2" style={{ marginBottom: 18, gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1.5fr)" }}>
              <div className="sg-field" style={{ margin: 0 }}>
                <label htmlFor="sg-prof-phone">Phone Number</label>
                <input className="sg-input" id="sg-prof-phone" type="tel" value={phone} placeholder="+92 300 000 0000" onChange={(e) => setPhone(e.target.value)} />
              </div>
              <div className="sg-field" style={{ margin: 0 }}>
                <label htmlFor="sg-prof-email">Email Address</label>
                {/* Sign-in email is the account identity in the app, so it stays read-only (same as SA). */}
                <input className="sg-input" id="sg-prof-email" type="email" value={email} title={email} placeholder={emailPlaceholder()} readOnly />
              </div>
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button type="button" className="btn" onClick={home}>
                <Icon name="x" size={15} />
                Cancel
              </button>
              <button type="button" className="btn btn-primary" onClick={save}>
                Save Changes
              </button>
            </div>
          </div>
        </div>
        {canBrand ? (
        <div className="card">
          <div className="card-head">
            <div>
              <h3>
                <span className="h-ic t-blue">
                  <Icon name="building" size={15} />
                </span>
                School Logo And Portal Accent Color
              </h3>
              <p>Syncs directly to your login header And Sign In button (page background stays Ilmchain)</p>
            </div>
          </div>
          <div className="card-body">
            <div className="sg-profile-hero">
              <span
                className="avatar lg"
                id="sg-school-logo-preview"
                style={{ width: 56, height: 56, borderRadius: 12, background: "transparent", overflow: "hidden" }}
                data-tone={avatarTone("")}
                dangerouslySetInnerHTML={{ __html: logoUrl ? `<img class="sg-login-logo-img" src="${logoUrl.replace(/"/g, "&quot;")}" alt="School Logo">` : crestSVG(56) }}
              />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div className="strong" style={{ fontSize: "14.5px" }}>
                  {activeSchool?.name}
                </div>
                <div className="sm muted">Default school crest shown if no custom logo is uploaded</div>
                <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
                  <label {...uploadKeys} className="btn btn-sm" style={{ cursor: "pointer" }}>
                    <Icon name="upload" size={13} />
                    Upload School Logo
                    <input type="file" accept="image/*" hidden onChange={onLogo} />
                  </label>
                  <button type="button" className="btn btn-sm" onClick={clearLogo}>
                    Reset To Crest
                  </button>
                </div>
              </div>
            </div>
            {session.user.role === "group" && isSupabaseConfigured() ? (
              <div className="sg-field" style={{ marginBottom: 14 }}>
                <label htmlFor="sg-school-name">School Name</label>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <input className="sg-input" id="sg-school-name" type="text" maxLength={120} value={schoolName} style={{ flex: 1, minWidth: 180 }} onChange={(e) => setSchoolName(e.target.value)} />
                  <button type="button" className="btn btn-primary" disabled={savingSchool} onClick={saveSchoolName}>
                    Save School Name
                  </button>
                </div>
              </div>
            ) : null}
            <div className="sg-field" style={{ marginBottom: 14 }}>
              <label>Header &amp; Sign-In Button Color (4 Presets + Custom Picker)</label>
              <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginTop: 6 }}>
                {ACCENT_PRESETS.map(([hex, lbl]) => (
                  <button key={hex} type="button" className={`btn btn-sm ${accent.toLowerCase() === hex.toLowerCase() ? "btn-primary" : ""}`} onClick={() => setAccent(hex)} style={{ gap: 7 }}>
                    <span style={{ width: 14, height: 14, borderRadius: "50%", background: hex, border: "1px solid var(--border-2)", display: "inline-block" }} />
                    {lbl}
                  </button>
                ))}
                <label className="btn btn-sm" style={{ cursor: "pointer", gap: 7, display: "inline-flex", flexDirection: "row", flexWrap: "nowrap", whiteSpace: "nowrap", alignItems: "center", lineHeight: 1 }}>
                  <input
                    type="color"
                    value={accent}
                    onChange={(e) => setAccent(e.target.value)}
                    style={{ width: 18, height: 18, flex: "none", border: 0, padding: 0, background: "none", cursor: "pointer" }}
                  />
                  Custom Color
                </label>
              </div>
              <div className="sm muted" style={{ marginTop: 8 }}>
                Updates only the login header and Sign In button color — Ilmchain backdrop and typography remain strictly locked.
              </div>
            </div>
            <div className="sg-logout-box">
              <div>
                <div className="strong sm">Sign Out Of School Portal</div>
                <div className="sm muted">
                  Returns to <span className="mono">{logoutUrl}</span>
                </div>
              </div>
              <button type="button" className="btn btn-danger-soft" onClick={() => signOut()}>
                Logout
              </button>
            </div>
          </div>
        </div>
        ) : null}
        {/* Without a brand card the password card sits beside the profile card, so the page fills its width. */}
        {!canBrand && !forcePw ? <ChangePasswordCard forced={false} homeHref={homeHref} maxWidth={9999} /> : null}
      </div>
      {canBrand && !forcePw ? (
        <div className="grid-2" style={{ marginTop: 16 }}>
          <ChangePasswordCard forced={false} homeHref={homeHref} />
        </div>
      ) : null}
    </>
  );
}
