"use client";

/* Exact DOM port of design-preview/super-admin-locked.html → P['account-settings'] (Super Admin). */

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth/AuthProvider";
import { useToast } from "@/components/ui/ToastProvider";
import { compressImageFile } from "@/lib/utils/imageCompression";
import { Icon } from "@/components/design/Icon";
import { uploadKeys, FormError, PageHead } from "@/components/design/kit";
import { PHONE_ERROR, isValidPhone } from "@/lib/utils/phone";
import { initials } from "@/lib/design/markup";
import { ChangePasswordCard } from "@/components/design/ChangePasswordCard";

export function SuperAdminAccountView() {
  const router = useRouter();
  const { session, updateProfileSelf } = useAuth();
  const { toast } = useToast();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [phoneErr, setPhoneErr] = useState("");
  const [email, setEmail] = useState("");
  const [avatar, setAvatar] = useState<string | undefined>();
  const [forcePw, setForcePw] = useState(false);

  useEffect(() => {
    if (!session) return;
    setName(session.user.name);
    setPhone(session.user.phone);
    setEmail(session.user.email);
    setAvatar(session.user.avatarUrl);
  }, [session]);
  useEffect(() => {
    setForcePw(new URLSearchParams(window.location.search).get("forcePasswordChange") === "1");
  }, []);

  if (!session) return null;
  const back = () => router.push("/super-admin");

  const onAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const r = await compressImageFile(file, "avatar");
      if (r.dataUrl.length > 200_000) throw new Error("That picture is too large. Choose a smaller image.");
      setAvatar(r.dataUrl);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not read that image.", "error");
    }
  };

  const save = () => {
    if (!name.trim()) {
      toast("Enter your full name.", "error");
      return;
    }
    if (!isValidPhone(phone.trim())) {
      setPhoneErr(PHONE_ERROR);
      return;
    }
    setPhoneErr("");
    updateProfileSelf({ name: name.trim(), phone: phone.trim(), avatarUrl: avatar });
  };

  return (
    <div className="sg-account-col">
      <PageHead
        title="Account Settings"
        sub={forcePw ? "Set a new password to continue." : "Update your personal profile details, contact information, and profile picture."}
        actions={
          forcePw ? undefined : (
            <button type="button" className="btn" onClick={back}>
              Back To Overview
            </button>
          )
        }
      />
      <div className="card">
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
            <span className="avatar lg" id="sg-prof-preview" style={{ width: 64, height: 64, fontSize: 20 }}>
              {avatar ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img className="sg-avatar-img" src={avatar} alt={session.user.name} onError={() => setAvatar(undefined)} />
              ) : (
                initials(session.user.name)
              )}
            </span>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div className="strong" style={{ fontSize: 15 }}>
                {session.user.name}
              </div>
              <div className="sm muted">Super Admin · {session.user.email}</div>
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
            <input
              className="sg-input"
              id="sg-prof-name"
              type="text"
              value={name}
              maxLength={120}
              placeholder="Enter full name"
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="sg-grid-2" style={{ marginBottom: 18 }}>
            <div className="sg-field" style={{ margin: 0 }}>
              <label htmlFor="sg-prof-phone">Phone Number</label>
              <input
                className="sg-input"
                id="sg-prof-phone"
                type="tel"
                value={phone}
                maxLength={20}
                placeholder="+92 300 000 0000"
                aria-invalid={phoneErr ? true : undefined}
                onChange={(e) => {
                  setPhone(e.target.value);
                  setPhoneErr("");
                }}
              />
              {phoneErr ? <FormError msg={phoneErr} cls="" /> : null}
            </div>
            <div className="sg-field" style={{ margin: 0 }}>
              <label htmlFor="sg-prof-email">Email Address</label>
              <input
                className="sg-input"
                id="sg-prof-email"
                type="email"
                value={email}
                placeholder="name@ilmchain.com"
                readOnly
              />
            </div>
          </div>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
            {forcePw ? null : (
              <button type="button" className="btn" onClick={back}>
                <Icon name="x" size={15} />
                Cancel
              </button>
            )}
            <button type="button" className="btn btn-primary" onClick={save}>
              Save Changes
            </button>
          </div>
        </div>
      </div>
      <ChangePasswordCard forced={forcePw} homeHref="/super-admin" standalone />
    </div>
  );
}
