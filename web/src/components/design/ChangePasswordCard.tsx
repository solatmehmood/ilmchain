"use client";

/** App-only Change Password card (not in the locked design): every role's Account Settings; changing is optional. */

import React, { useState } from "react";
import { Icon } from "@/components/design/Icon";
import { designToast } from "@/lib/design/toasts";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export function ChangePasswordCard({ forced, homeHref, standalone, maxWidth = 480 }: { forced: boolean; homeHref: string; standalone?: boolean; maxWidth?: number }) {
  const [cur, setCur] = useState("");
  const [next, setNext] = useState("");
  const [conf, setConf] = useState("");
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState<Record<string, boolean>>({});

  const pwInput = (id: string, label: string, value: string, set: (v: string) => void) => (
    <div style={{ position: "relative" }}>
      <input className="sg-input" id={id} type={shown[id] ? "text" : "password"} value={value} onChange={(e) => set(e.target.value)} style={{ paddingRight: 40 }} />
      <button
        type="button"
        aria-label={`${shown[id] ? "Hide" : "Show"} ${label}`}
        aria-pressed={!!shown[id]}
        onClick={() => setShown((s) => ({ ...s, [id]: !s[id] }))}
        style={{ position: "absolute", right: 8, top: "50%", transform: "translateY(-50%)", display: "grid", placeItems: "center", background: "none", border: 0, padding: 4, cursor: "pointer", color: shown[id] ? "var(--blue)" : "inherit", opacity: shown[id] ? 1 : 0.55 }}
      >
        <Icon name="eye" size={16} />
      </button>
    </div>
  );

  const savePw = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!cur.trim() || !next.trim()) return designToast("Please fill in your current and new password.", "error");
    if (next.trim().length < 8 || !/[A-Za-z]/.test(next) || !/\d/.test(next))
      return designToast("New password must be at least 8 characters with a letter and a number.", "error");
    if (next !== conf) return designToast("New password and confirmation do not match.", "error");
    const backend = isSupabaseConfigured();
    if (backend) {
      setBusy(true);
      try {
        const res = await fetch("/api/auth/password", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ currentPassword: cur, newPassword: next }),
          credentials: "same-origin",
        });
        const json = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
        if (!res.ok || !json?.ok) return designToast(json?.error ?? "Could not update the password.", "error");
      } catch {
        return designToast("Could not reach the server. Password not changed.", "error");
      } finally {
        setBusy(false);
      }
    }
    setCur("");
    setNext("");
    setConf("");
    designToast("Password updated.", "ok");
    // Full reload so the session and every store pick up the cleared must-change flag.
    if (backend && forced) setTimeout(() => window.location.assign(homeHref), 900);
  };

  return (
    <div className={standalone ? "card mt" : "card"} style={{ maxWidth }}>
      <div className="card-head">
        <div>
          <h3>
            <span className="h-ic t-amber">
              <Icon name="lock" size={15} />
            </span>
            Change Password
          </h3>
          <p>{forced ? "Set a new password to continue using Ilmchain" : "Use at least 8 characters with a letter and a number"}</p>
        </div>
      </div>
      <form className="card-body" onSubmit={savePw} noValidate>
        <div className="sg-field">
          <label htmlFor="sg-pw-cur">Current Password</label>
          {pwInput("sg-pw-cur", "current password", cur, setCur)}
        </div>
        <div className="sg-grid-2" style={{ marginBottom: 18 }}>
          <div className="sg-field" style={{ margin: 0 }}>
            <label htmlFor="sg-pw-new">New Password</label>
            {pwInput("sg-pw-new", "new password", next, setNext)}
          </div>
          <div className="sg-field" style={{ margin: 0 }}>
            <label htmlFor="sg-pw-conf">Confirm New Password</label>
            {pwInput("sg-pw-conf", "confirm password", conf, setConf)}
          </div>
        </div>
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            Update Password
          </button>
        </div>
      </form>
    </div>
  );
}
