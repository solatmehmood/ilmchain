"use client";

/**
 * Design renderTicker(): the school calendar strip (#ticker) shared by every school role
 * (School Owner, School Admin, ...), and design banner() (Grace / Locked tenant status).
 * Same DOM for all roles.
 */

import { LOCK_AFTER_DAYS } from "@/lib/config/billing";
import { appDate } from "@/lib/config/demoDate";
import React from "react";
import { SCHOOL_TICKER_EVENTS } from "@/lib/config/navigation";
import { Icon } from "@/components/design/Icon";
import { DEMO_TODAY } from "@/lib/services/authService";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { addDays, fdate } from "@/lib/design/charts";
import { designToast } from "@/lib/design/toasts";
import type { School } from "@/lib/types/domain";

export function schoolTicker(
  paused: boolean,
  onToggle: () => void,
  school?: School | null,
  /** The role's own calendar entries; without them the demo school's events are shown. */
  own?: Array<{ icon: string; date: string; title: string; who: string }>
): React.ReactNode {
  // Never leak hardcoded Beaconwood demo calendar events to other tenants in live Supabase mode.
  if (!own && isSupabaseConfigured() && school?.slug !== "beacons") return undefined;
  const items = own ?? SCHOOL_TICKER_EVENTS;
  if (!items.length) return undefined;
  const one = (hidden: boolean) => (
    <span className="tk-items" aria-hidden={hidden ? "true" : undefined}>
      {items.map((e, k) => (
        <React.Fragment key={k}>
          <span className="tk-it ">
            <span className="tk-ic">
              <Icon name={e.icon} size={13} />
            </span>
            <span className="tk-date">{e.date}</span>
            <b>{e.title}</b>
            {e.who ? <span className="tk-who">{e.who}</span> : null}
          </span>
          <span className="tk-sep" aria-hidden="true">
            ✦
          </span>
        </React.Fragment>
      ))}
    </span>
  );
  return (
    <div className={`ticker${paused ? " paused" : ""}`} id="ticker">
      <div className="tk-label">
        <Icon name="calendar" size={14} />
        <span>Upcoming</span>
        <span className="tk-dot" />
      </div>
      <div className="tk-view" aria-label="Upcoming school events">
        <div className="tk-track" style={{ ["--dur" as string]: `${Math.max(28, items.length * 9)}s` }}>
          {one(false)}
          {one(true)}
        </div>
      </div>
      <button
        className="tk-btn"
        title={`${paused ? "Play" : "Pause"} ticker`}
        aria-label={`${paused ? "Play" : "Pause"} ticker`}
        onClick={onToggle}
      >
        <Icon name={paused ? "chevR" : "pause"} size={14} />
      </button>
    </div>
  );
}

/**
 * Design banner(). "Open billing" switches to the Super Admin panel in the design preview; school
 * roles cannot open platform billing in the app, so it explains who to contact instead.
 */
export function schoolBanner(school: School | null | undefined, opts: { billing?: boolean } = {}): React.ReactNode {
  const st = school?.status;
  const openBilling = () =>
    designToast("Billing is managed by Ilmchain", "info", "Contact your Ilmchain account manager to restore the subscription.");
  if (st === "Locked")
    return (
      <div className="banner locked">
        <Icon name="lock" size={18} />
        <div className="b-txt">
          <b>Read-only lockout.</b> {school!.name}&apos;s subscription is suspended. You can view records, but creating or editing data is disabled until billing is restored.
        </div>
        {opts.billing === false ? null : (
          <button className="btn btn-sm" onClick={openBilling}>
            <Icon name="card" size={14} />
            Open billing
          </button>
        )}
      </div>
    );
  if (st === "Grace") {
    const live = isSupabaseConfigured();
    const until = live ? school!.graceUntil : addDays(DEMO_TODAY, school?.graceOverride?.days ?? LOCK_AFTER_DAYS);
    return (
      <div className="banner grace">
        <Icon name="clock" size={18} />
        <div className="b-txt">
          <b>Payment overdue.</b> {until ? <>Everyone at the school will be signed out on {fdate(until)} unless it is paid.</> : <>Please pay to keep access.</>}
        </div>
        <button className="btn btn-sm" onClick={openBilling}>
          <Icon name="card" size={14} />
          Open billing
        </button>
      </div>
    );
  }
  return undefined;
}
