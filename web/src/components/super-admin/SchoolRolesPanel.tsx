"use client";

import React, { useEffect, useState } from "react";
import { Icon } from "@/components/design/Icon";
import { useToast } from "@/components/ui/ToastProvider";
import { ROLE_LABELS } from "@/lib/services/authService";
import { isSupportHost, supportUrl } from "@/lib/support/host";
import type { Role } from "@/lib/types/domain";
import type { SupportEntry } from "@/lib/support/history";

type Person = { id: string; name: string; email: string; role: Role; campus: string | null };

/** Roles tab of the school drawer: every account by portal; its icon signs in as that person in a new tab. */
export function SchoolRolesPanel({ schoolId }: { schoolId: string }) {
  const { toast } = useToast();
  const [data, setData] = useState<{ roles: Role[]; users: Person[]; history?: SupportEntry[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [q, setQ] = useState("");

  useEffect(() => {
    setData(null);
    setFailed(false);
    setQ("");
    let cancelled = false;
    fetch(`/api/super-admin/schools/${schoolId}/users`)
      .then(async (r) => {
        if (!r.ok) throw new Error(String(r.status));
        const j = (await r.json()) as { roles: Role[]; users: Person[]; history?: SupportEntry[] };
        if (!cancelled) setData(j);
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [schoolId]);

  const logIn = (person: Person) => {
    const base = supportUrl();
    if (!base) return;
    if (isSupportHost(window.location.host)) {
      toast("Open Super Admin on its main address first.", "warn", "This address is used for support logins.");
      return;
    }
    const target = new URL(base).origin;
    // Opened inside the click, so the browser does not treat it as a popup. The same tab is reused next time.
    const tab = window.open(`${base}/support/enter`, "ilm-support");
    if (!tab) {
      toast("The new tab was blocked.", "warn", "Allow pop-ups for this site and try again.");
      return;
    }
    const onReady = async (e: MessageEvent) => {
      if (e.origin !== target || e.source !== tab || e.data !== "ready") return;
      stop();
      try {
        const res = await fetch("/api/super-admin/support/ticket", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId: person.id }),
        });
        const json = (await res.json()) as { ticket?: string; error?: string };
        if (!res.ok || !json.ticket) throw new Error(json.error ?? "Could not open this account.");
        tab.postMessage({ ticket: json.ticket }, target);
      } catch (err) {
        tab.close();
        toast(err instanceof Error ? err.message : "Could not open this account.", "error");
      }
    };
    const timer = window.setTimeout(() => stop(), 60_000);
    const stop = () => {
      window.removeEventListener("message", onReady);
      window.clearTimeout(timer);
    };
    window.addEventListener("message", onReady);
  };

  if (failed) return <p className="sm muted mt-s">Could not load the accounts. Close the drawer and open it again.</p>;
  if (!data) return <p className="sm muted mt-s">Loading accounts…</p>;

  const ready = Boolean(supportUrl());
  const needle = q.trim().toLowerCase();
  const matches = data.users.filter((u) => `${u.name} ${u.email} ${u.campus ?? ""}`.toLowerCase().includes(needle));
  return (
    <section className="dsec">
      {!ready ? <p className="sm muted">Support login is not set up: the second address is missing.</p> : null}
      <div className="search">
        <Icon name="search" size={15} />
        <input type="search" placeholder="Search name, email or campus…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search accounts" />
      </div>
      {data.roles.map((role) => {
        const people = matches.filter((u) => u.role === role);
        if (needle && people.length === 0) return null;
        return (
          <div key={role} className="mt-s">
            <span className="lbl-i">
              <Icon name="users" size={13} />
              {ROLE_LABELS[role]} · {people.length}
            </span>
            {/* minmax(0,1fr): a long email must not widen the cards past a phone screen. */}
            <div className="cp-list mt-s" style={{ gridTemplateColumns: "minmax(0,1fr)" }}>
              {people.map((u) => (
                <div key={u.id} className="cp-item">
                  <div className="cp-i-t" style={{ flex: 1, minWidth: 0 }}>
                    <b>{u.name}</b>
                    <span style={{ overflowWrap: "anywhere" }}>
                      {u.email}
                      {u.campus ? ` · ${u.campus}` : ""}
                    </span>
                  </div>
                  <button type="button" className="icon-btn" disabled={!ready} onClick={() => logIn(u)} aria-label={`Log in as ${u.name}`} title={`Log in as ${u.name}`}>
                    <Icon name="arrow" size={16} />
                  </button>
                </div>
              ))}
              {people.length === 0 ? <p className="sm muted">No active account</p> : null}
            </div>
          </div>
        );
      })}
      {needle && matches.length === 0 ? <p className="sm muted mt-s">No account matches.</p> : null}
      <div className="mt-s">
        <span className="lbl-i">
          <Icon name="clock" size={13} />
          Recent support logins
        </span>
        <div className="cp-list mt-s" style={{ gridTemplateColumns: "minmax(0,1fr)" }}>
          {(data.history ?? []).map((h, i) => (
            <div key={i} className="cp-item">
              <div className="cp-i-t" style={{ flex: 1, minWidth: 0 }}>
                <b>{h.name}</b>
                <span>
                  {ROLE_LABELS[h.role as Role] ? `${ROLE_LABELS[h.role as Role]} · ` : ""}
                  {new Date(h.startedAt).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Karachi" })}
                </span>
              </div>
              <span className="sm muted">{h.state}</span>
            </div>
          ))}
          {data.history?.length ? null : <p className="sm muted">No support logins yet</p>}
        </div>
      </div>
    </section>
  );
}
