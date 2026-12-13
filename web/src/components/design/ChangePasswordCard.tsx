"use client";

/** App-only Change Password card (not in the locked design): SA always; other roles on forced first sign-in. */

import React, { useState } from "react";
import { Icon } from "@/components/design/Icon";
import { designToast } from "@/lib/design/toasts";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export function ChangePasswordCard({ forced, homeHref, standalone }: { forced: boolean; homeHref: string; standalone?: boolean }) {
  const [cur, setCur] = useState("");
  const [next, setNext] = useState("");
  const [conf, setConf] = useState("");
  const [busy, setBusy] = useState(false);

  const savePw = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!cur.trim() || !next.trim()) return designToast("Please fill in your current and new password.", "error");
    if (next.trim().length < 8) return designToast("New password must be at least 8 characters.", "error");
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
    <div className={standalone ? "card mt" : "card"} style={standalone ? { maxWidth: 640 } : undefined}>
      <div className="card-head">
        <div>
          <h3>
            <span className="h-ic t-amber">
              <Icon name="lock" size={15} />
            </span>
            Change Password
          </h3>
          <p>{forced ? "Set a new password to continue using Ilmchain" : "Use at least 8 characters"}</p>
        </div>
      </div>
      <form className="card-body" onSubmit={savePw} noValidate>
        <div className="sg-field">
          <label htmlFor="sg-pw-cur">Current Password</label>
          <input className="sg-input" id="sg-pw-cur" type="password" value={cur} onChange={(e) => setCur(e.target.value)} />
        </div>
        <div className="sg-grid-2" style={{ marginBottom: 18 }}>
          <div className="sg-field" style={{ margin: 0 }}>
            <label htmlFor="sg-pw-new">New Password</label>
            <input className="sg-input" id="sg-pw-new" type="password" value={next} onChange={(e) => setNext(e.target.value)} />
          </div>
          <div className="sg-field" style={{ margin: 0 }}>
            <label htmlFor="sg-pw-conf">Confirm New Password</label>
            <input className="sg-input" id="sg-pw-conf" type="password" value={conf} onChange={(e) => setConf(e.target.value)} />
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
