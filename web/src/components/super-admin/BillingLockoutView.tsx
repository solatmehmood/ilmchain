"use client";

/* The payment rule (owner, 2026-12-25) and the setup of its emails. Sign-out after 5 full days is fixed. */

import React, { useCallback, useEffect, useState } from "react";
import { Field, FormError, PageHead } from "@/components/design/kit";
import { Icon } from "@/components/design/Icon";
import { designToast } from "@/lib/design/toasts";
import { LOCK_AFTER_DAYS } from "@/lib/config/billing";
import {
  BILLING_EMAIL_KEYS,
  cleanBillingEmails,
  DEFAULT_BILLING_EMAILS,
  MAX_REMIND_DAYS,
  type BillingEmailKey,
  type BillingEmailSettings,
} from "@/lib/config/billingEmailSettings";
import { apiFetchBillingEmails, apiSaveBillingEmails } from "@/lib/services/superAdminApi";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export function BillingLockoutView() {
  const [saved, setSaved] = useState<BillingEmailSettings | null>(null);
  const [form, setForm] = useState<BillingEmailSettings>(DEFAULT_BILLING_EMAILS);
  const [days, setDays] = useState(String(DEFAULT_BILLING_EMAILS.remindDaysBefore));
  const [open, setOpen] = useState<BillingEmailKey | "sender" | null>(null);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoadError("");
    try {
      const s = isSupabaseConfigured() ? await apiFetchBillingEmails() : DEFAULT_BILLING_EMAILS;
      setSaved(s);
      setForm(s);
      setDays(String(s.remindDaysBefore));
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Could not load the email settings.");
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const current = { ...form, remindDaysBefore: Number(days) };
  const dirty = Boolean(saved) && JSON.stringify(current) !== JSON.stringify(saved);
  const setEmail = (k: BillingEmailKey, patch: Partial<BillingEmailSettings["emails"][BillingEmailKey]>) =>
    setForm({ ...form, emails: { ...form.emails, [k]: { ...form.emails[k], ...patch } } });
  const plural = days === "1" ? "" : "s";
  const info: Record<BillingEmailKey, { icon: string; title: string; when: string }> = {
    before: { icon: "bell", title: "Payment reminder", when: `${days || "?"} day${plural} before the due date` },
    due: { icon: "calendar", title: "Due today", when: "On the due date" },
    overdue: { icon: "clock", title: "Payment overdue", when: "1 day after the due date" },
    locked: { icon: "lock", title: "Signed out", when: `${LOCK_AFTER_DAYS + 1} days after the due date` },
  };
  const steps: [string, string, string][] = [
    [`${days || "?"} day${plural} before`, "Reminder email", "green"],
    ["Due date", "Payment expected", "brass"],
    [`Next ${LOCK_AFTER_DAYS} days`, "Full access, with a warning", "amber"],
    [`Day ${LOCK_AFTER_DAYS + 1}`, "Signed out until Mark Paid", "rose"],
  ];
  const row = (key: BillingEmailKey | "sender", icon: string, title: string, sub: string, control: React.ReactNode, body: React.ReactNode) => (
    <div className={`be-item${open === key ? " open" : ""}`} key={key}>
      <div className="be-head">
        <button type="button" className="be-toggle" data-tab={key} aria-expanded={open === key} onClick={() => setOpen(open === key ? null : key)}>
          <span className="be-ic">
            <Icon name={icon} size={17} />
          </span>
          <span className="be-txt">
            <b>{title}</b>
            <small>{sub}</small>
          </span>
          <Icon name="chevron" size={15} />
        </button>
        {control}
      </div>
      {open === key ? <div className="form-grid be-body">{body}</div> : null}
    </div>
  );

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = cleanBillingEmails(current);
    if (typeof clean === "string") return setError(clean);
    setError("");
    setBusy(true);
    try {
      if (isSupabaseConfigured()) await apiSaveBillingEmails(clean);
      setSaved(clean);
      setForm(clean);
      designToast("Email Settings Saved");
    } catch (x) {
      setError(x instanceof Error ? x.message : "Could not save the email settings.");
    }
    setBusy(false);
  };

  return (
    <>
      <PageHead title="Billing And Lockout Rules" sub="The same simple rule for every school, and the emails that go with it." />
      {loadError ? (
        <div className="card">
          <div className="card-body">
            {loadError}{" "}
            <button type="button" className="btn btn-sm" onClick={() => void load()}>
              Try Again
            </button>
          </div>
        </div>
      ) : (
        <div className="be-layout">
        <form className="card" noValidate onSubmit={save}>
          <div className="card-head">
            <h3>Emails to schools</h3>
          </div>
          <div className="card-body">
            {BILLING_EMAIL_KEYS.map((k) =>
              row(
                k,
                info[k].icon,
                info[k].title,
                info[k].when,
                <button
                  type="button"
                  className="switch"
                  role="switch"
                  aria-label={`Send: ${info[k].title}`}
                  aria-checked={form.emails[k].on}
                  onClick={() => setEmail(k, { on: !form.emails[k].on })}
                />,
                <>
                  {k === "before" ? (
                    <Field label="Days before the due date" req cls="span2">
                      <input type="number" name="days" min={1} max={MAX_REMIND_DAYS} step={1} value={days} onChange={(e) => setDays(e.target.value)} />
                    </Field>
                  ) : null}
                  <Field label="Subject" req cls="span2">
                    <input type="text" name="subject" maxLength={200} value={form.emails[k].subject} onChange={(e) => setEmail(k, { subject: e.target.value })} />
                  </Field>
                  <Field label="Message" req cls="span2" hint="You can use {{school_name}}, {{amount}}, {{due_date}} and {{logout_date}}.">
                    <textarea name="body" rows={7} maxLength={4000} value={form.emails[k].body} onChange={(e) => setEmail(k, { body: e.target.value })} />
                  </Field>
                </>
              )
            )}
            {row(
              "sender",
              "send",
              "Sender",
              [form.senderName || "Ilmchain", form.replyTo && `replies to ${form.replyTo}`].filter(Boolean).join(", "),
              null,
              <>
                <Field label="Sender name" hint="Empty uses Ilmchain.">
                  <input type="text" name="senderName" maxLength={60} value={form.senderName} onChange={(e) => setForm({ ...form, senderName: e.target.value })} />
                </Field>
                <Field label="Reply-to email">
                  <input type="email" name="replyTo" value={form.replyTo} onChange={(e) => setForm({ ...form, replyTo: e.target.value })} />
                </Field>
                <Field label="Sender email (From)" cls="span2" hint="Empty uses the platform address. A new address must be verified with the email provider first.">
                  <input type="email" name="sender" value={form.senderEmail} onChange={(e) => setForm({ ...form, senderEmail: e.target.value })} />
                </Field>
              </>
            )}
            <div className="form-grid">
              <FormError msg={error} />
            </div>
            {dirty ? (
            <div className="row" style={{ justifyContent: "flex-end", gap: 8, marginTop: 12 }}>
              <button type="button" className="btn" disabled={busy} onClick={() => saved && (setForm(saved), setDays(String(saved.remindDaysBefore)), setError(""))}>
                Discard
              </button>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                <Icon name="save" size={15} />
                Save Email Settings
              </button>
            </div>
            ) : null}
          </div>
        </form>
        <aside className="card">
          <div className="card-head">
            <h3>What happens</h3>
          </div>
          <div className="card-body">
            <ol className="be-line">
              {steps.map(([when, what, tone]) => (
                <li key={what} className={tone}>
                  <small>{when}</small>
                  <b>{what}</b>
                </li>
              ))}
            </ol>
          </div>
        </aside>
        </div>
      )}
    </>
  );
}
