"use client";

/* Exact DOM port of design-preview/super-admin-locked.html → P['sa-billing'] + overridesCard(). */

import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import type { LockoutMode, School } from "@/lib/types/domain";
import { useSuperAdmin, type BillingRuleConfig } from "@/lib/services/superAdminStore";
import { useToast } from "@/components/ui/ToastProvider";
import { Icon } from "@/components/design/Icon";
import { DesignModal, Field, FormError, PageHead, useDiscardGuard } from "@/components/design/kit";
import { avatarTone } from "@/lib/design/markup";

type TplKey = "before" | "due" | "grace" | "lock";
interface Tpl {
  label: string;
  subject: string;
  body: string;
}

const DEFAULT_TEMPLATES: Record<TplKey, Tpl> = {
  before: {
    label: "2 Days Before Due",
    subject: "Reminder: Your Ilmchain subscription renews in 2 days",
    body: "Dear {{school_name}} Admin,\n\nYour monthly Ilmchain subscription ({{amount_pkr}}) is due on {{due_date}}. Please complete payment on time to keep uninterrupted access.\n\nRegards,\nIlmchain Billing Team",
  },
  due: {
    label: "On Due Date",
    subject: "Action Required: Ilmchain subscription due today",
    body: "Dear {{school_name}} Admin,\n\nYour Ilmchain subscription invoice ({{amount_pkr}}) is due today ({{due_date}}). Please submit payment to avoid entering the grace period.\n\nRegards,\nIlmchain Billing Team",
  },
  grace: {
    label: "During Grace Period",
    subject: "Grace Period Active: Complete payment to prevent lockout",
    body: "Dear {{school_name}} Admin,\n\nYour school is currently in its {{grace_days}}-day grace period. Please clear your pending balance ({{amount_pkr}}) before Read-Only Lockout activates.\n\nRegards,\nIlmchain Billing Team",
  },
  lock: {
    label: "On Read-Only Lockout",
    subject: "Account Notice: Read-Only Lockout activated for {{school_name}}",
    body: "Dear {{school_name}} Admin,\n\nYour grace window has ended and Read-Only Lockout is now active. Existing records remain viewable; full access will restore immediately upon payment.\n\nRegards,\nIlmchain Billing Team",
  },
};

const initials = (n: string) =>
  n
    .replace(/^(Mr\.|Ms\.|Mrs\.|Dr\.|Prof\.)\s*/, "")
    .split(" ")
    .map((x) => x[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const validEmail = (v: string) => v.length <= 254 && EMAIL_RE.test(v);

/** The editable form, derived from the saved rules (also the "saved" baseline the savebar compares against). */
function formOf(r: BillingRuleConfig) {
  return {
    grace: String(r.graceDays),
    lockMode: r.defaultLockoutMode,
    autoLock: r.autoLock,
    parentView: r.parentViewOnly,
    fromEmail: r.senderEmail,
    ccEmail: r.replyTo,
    remind: { ...r.triggers },
    templates: {
      ...DEFAULT_TEMPLATES,
      before: { ...DEFAULT_TEMPLATES.before, ...r.templates.reminder },
      due: { ...DEFAULT_TEMPLATES.due, ...r.templates.due },
      grace: { ...DEFAULT_TEMPLATES.grace, ...r.templates.grace },
      lock: { ...DEFAULT_TEMPLATES.lock, ...r.templates.lockout },
    } as Record<TplKey, Tpl>,
  };
}

export function BillingLockoutView() {
  const { billingRules, updateBillingRules, schools, editSchool } = useSuperAdmin();
  const { toast } = useToast();

  const [form, setForm] = useState(() => formOf(billingRules));
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));
  const { lockMode, autoLock, parentView, fromEmail, ccEmail, remind, templates } = form;
  const [tab, setTab] = useState<TplKey>("before");
  const activeTpl = templates[tab];

  // The rules hydrate from the API asynchronously after mount, so mirror the persisted values into the form.
  // Only the store changes trigger this, never the user's keystrokes.
  useEffect(() => {
    setForm(formOf(billingRules));
  }, [billingRules]);

  // Grace days: the typed text is kept as typed; anything that is not a whole number of days 1 to 30 is reported, never coerced.
  const graceOk = /^\d+$/.test(form.grace.trim()) && +form.grace >= 1 && +form.grace <= 30;
  const grace = graceOk ? +form.grace : billingRules.graceDays;
  const graceErr = graceOk ? "" : "Grace period must be a whole number of days from 1 to 30.";
  const fromErr = validEmail(fromEmail.trim()) ? "" : "Enter a valid sender email address, for example billing@yourdomain.com.";
  const ccErr = !ccEmail.trim() || validEmail(ccEmail.trim()) ? "" : "Enter a valid reply-to email address, or leave it empty.";
  const tplErr = (Object.keys(templates) as TplKey[]).reduce(
    (m, k) => (m || (templates[k].subject.trim() && templates[k].body.trim() ? "" : `The "${templates[k].label}" email needs a subject and a message.`)),
    ""
  );
  const problem = graceErr || fromErr || ccErr || tplErr;

  // School exceptions (overridesCard + overrideForm)
  const [ovOpen, setOvOpen] = useState(false);
  const [ovEdit, setOvEdit] = useState<School | null>(null);
  const [ovSid, setOvSid] = useState("");
  const [ovDays, setOvDays] = useState("14");
  const [ovReason, setOvReason] = useState("");
  const [ovErr, setOvErr] = useState("");
  const [ovBase, setOvBase] = useState("");
  const ovGuard = useDiscardGuard(
    ovOpen && JSON.stringify([ovSid, ovDays, ovReason]) !== ovBase,
    () => setOvOpen(false),
    "You started a school exception. If you leave now, it won’t be saved.",
    "Nothing was saved. The exception was not changed."
  );
  const L = schools.filter((x) => x.graceOverride != null);
  const free = schools.filter((x) => x.graceOverride == null);

  const save = async () => {
    if (problem) {
      document.querySelector<HTMLElement>(graceErr ? "#sg-grace-custom" : fromErr ? "#sg-from-email" : ccErr ? "#sg-cc-email" : "#sg-tpl-sub")?.focus();
      return;
    }
    const ok = await updateBillingRules({
      graceDays: grace,
      defaultLockoutMode: lockMode,
      autoLock,
      parentViewOnly: parentView,
      senderEmail: fromEmail.trim(),
      replyTo: ccEmail.trim(),
      triggers: remind,
      templates: {
        reminder: { subject: templates.before.subject, body: templates.before.body },
        due: { subject: templates.due.subject, body: templates.due.body },
        grace: { subject: templates.grace.subject, body: templates.grace.body },
        lockout: { subject: templates.lock.subject, body: templates.lock.body },
      },
    });
    if (ok)
      toast(
        "Billing And Email rules saved.",
        "ok",
        `Anniversary billing from first payment · ${grace}-day grace · From ${fromEmail.trim()}.`
      );
  };

  const openOverride = (x: School | null) => {
    if (!x && !free.length) {
      toast("Every school already has an exception", "info");
      return;
    }
    setOvEdit(x);
    const sid = x ? x.id : free[0].id;
    const days = String(x?.graceOverride?.days ?? 14);
    const reason = x?.graceOverride?.reason ?? "";
    setOvSid(sid);
    setOvDays(days);
    setOvReason(reason);
    setOvBase(JSON.stringify([sid, days, reason]));
    setOvErr("");
    setOvOpen(true);
  };
  const saveOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    const x = schools.find((s) => s.id === ovSid);
    if (!x) return;
    const days = Number(ovDays);
    const reason = ovReason.trim();
    if (!Number.isInteger(days) || days < 1 || days > 30) return setOvErr("Grace window must be a whole number of days from 1 to 30.");
    if (!reason) return setOvErr("Enter the reason for this exception.");
    if (ovEdit && ovEdit.graceOverride?.days === days && ovEdit.graceOverride.reason === reason) {
      setOvOpen(false);
      return;
    }
    setOvOpen(false);
    if (await editSchool(x.id, { graceOverride: { days, reason } }))
      toast("Exception saved", "ok", `${x.name} · ${days}-day grace window instead of ${grace} days.`);
  };
  const delOverride = (x: School) => {
    const prev = x.graceOverride;
    editSchool(x.id, { graceOverride: undefined });
    toast("Exception removed", "ok", `${x.name} now follows the default ${grace}-day grace window.`, {
      label: "Undo",
      onClick: () => {
        editSchool(x.id, { graceOverride: prev });
        toast("Exception restored", "info");
      },
    });
  };

  // Design updateSavebar(): floating bar while the rules differ from what is saved (the saved baseline is the store, not the first render).
  const dirty = useMemo(() => JSON.stringify(form) !== JSON.stringify(formOf(billingRules)), [form, billingRules]);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    document.body.classList.toggle("has-savebar", dirty);
    return () => document.body.classList.remove("has-savebar");
  }, [dirty]);
  const discard = () => {
    setForm(formOf(billingRules));
    toast("Changes discarded", "info");
  };

  const pick = (k: TplKey, field: "subject" | "body", v: string) =>
    setForm((f) => ({ ...f, templates: { ...f.templates, [k]: { ...f.templates[k], [field]: v } } }));

  return (
    <>
      <PageHead
        title="Billing And Lockout Rules"
        sub="Per-school billing cycles start on first payment date, with automated reminder emails and grace/lockout rules."
        actions={
          <button type="button" className="btn btn-primary" onClick={save}>
            Save Billing Rules
          </button>
        }
      />
      <div className="sg-life-grid">
        <div className="sg-life-step" style={{ borderTop: "3px solid var(--blue)" }}>
          <div className="sg-life-num" style={{ color: "var(--blue)" }}>
            Step 1 · Subscription Start
          </div>
          <h4>Starts On First Payment Date</h4>
          <p>
            When a school registers and completes its <strong>first payment</strong>, its monthly cycle starts from that
            exact day (auto-renews monthly on that anniversary date).
          </p>
        </div>
        <div className="sg-life-step" style={{ borderTop: "3px solid var(--amber)" }}>
          <div className="sg-life-num" style={{ color: "var(--amber-tx)" }}>
            Step 2 · Grace Period
          </div>
          <h4>{grace} Days Full Access</h4>
          <p>
            If unpaid on the school&apos;s renewal date, an amber warning banner is shown while full read/write access
            continues for {grace} days.
          </p>
        </div>
        <div className="sg-life-step" style={{ borderTop: "3px solid var(--rose)" }}>
          <div className="sg-life-num" style={{ color: "var(--red-tx)" }}>
            Step 3 · Post-Grace Lockout
          </div>
          <h4>{lockMode === "force_signout" ? "Force Sign-Out And Block Sign-In" : "Blur Mode Lockout"}</h4>
          <p>
            {autoLock
              ? `Activates automatically after the ${grace}-day grace window ends.`
              : "Manual lockout only — Super Admin locks overdue schools."}{" "}
            {lockMode === "force_signout"
              ? "Signs out active users and blocks sign-in."
              : "Blurs the app behind a lockout screen until paid."}
          </p>
        </div>
      </div>

      <div className="grid-2 mb">
        <div className="card">
          <div className="card-head">
            <div>
              <h3>
                <span className="h-ic t-navy">
                  <Icon name="calendar" size={15} />
                </span>
                Subscription Cycle And Grace Window
              </h3>
              <p>Anniversary billing from first payment + grace duration</p>
            </div>
          </div>
          <div className="card-body">
            <div className="sg-rule-item">
              <div
                style={{
                  padding: "12px 14px",
                  borderRadius: 10,
                  background: "var(--blue-soft)",
                  border: "1px solid var(--blue-line)",
                  fontSize: 13,
                  color: "var(--navy)",
                }}
              >
                <strong>First-Payment Anniversary Rule:</strong> Every school&apos;s 30-day billing clock begins on the
                exact date its first payment is received — no fixed calendar cutoff.
              </div>
            </div>
            <div className="sg-rule-item">
              <label className="sm strong" style={{ display: "block", color: "var(--text-2)", marginBottom: 8 }}>
                Grace Period Duration
              </label>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                {[3, 5, 7, 14].map((v) => (
                  <button
                    key={v}
                    type="button"
                    className={`btn btn-sm ${graceOk && grace === v ? "btn-primary" : ""}`}
                    onClick={() => set({ grace: String(v) })}
                  >
                    {v} Days
                  </button>
                ))}
                <input
                  className="sg-input"
                  id="sg-grace-custom"
                  style={{ width: 90, height: 32 }}
                  type="number"
                  min="1"
                  max="30"
                  step="1"
                  inputMode="numeric"
                  value={form.grace}
                  onChange={(e) => set({ grace: e.target.value })}
                  aria-label="Custom grace days"
                  aria-invalid={!graceOk}
                />
              </div>
              {graceErr ? (
                <div className="form-error show mt-s" role="alert">
                  {graceErr}
                </div>
              ) : null}
            </div>
            <div className="sg-rule-item">
              <div className="sg-rule-row">
                <div>
                  <div className="strong">Automatic Lockout</div>
                  <div className="sm muted">Move overdue schools to lockout when grace ends</div>
                </div>
                <button
                  type="button"
                  className="switch"
                  role="switch"
                  aria-label="Automatic Lockout"
                  aria-checked={autoLock}
                  onClick={() => set({ autoLock: !autoLock })}
                />
              </div>
            </div>
            <div className="sg-rule-item">
              <label className="sm strong" style={{ display: "block", color: "var(--text-2)", marginBottom: 8 }}>
                Post-Grace Lockout Behavior
              </label>
              <div className="sg-grid-2">
                <button
                  type="button"
                  className={`btn ${lockMode !== "force_signout" ? "btn-primary" : ""}`}
                  style={{ height: "auto", padding: "11px 12px", textAlign: "left", display: "block", whiteSpace: "normal" }}
                  onClick={() => set({ lockMode: "blur" })}
                >
                  <div className="strong sm">Blur Mode Lockout</div>
                  <div style={{ fontSize: "11.5px", opacity: 0.85, marginTop: 2 }}>
                    App stays visible in blur mode behind lockout overlay
                  </div>
                </button>
                <button
                  type="button"
                  className={`btn ${lockMode === "force_signout" ? "btn-primary" : ""}`}
                  style={{ height: "auto", padding: "11px 12px", textAlign: "left", display: "block", whiteSpace: "normal" }}
                  onClick={() => set({ lockMode: "force_signout" })}
                >
                  <div className="strong sm">Force Sign-Out And Block</div>
                  <div style={{ fontSize: "11.5px", opacity: 0.85, marginTop: 2 }}>
                    Signs out active users And blocks sign-in until paid
                  </div>
                </button>
              </div>
            </div>
            <div className="sg-rule-item">
              <div className="sg-rule-row">
                <div>
                  <div className="strong">Parent View-Only Access</div>
                  <div className="sm muted">Allow parents to view fees &amp; diary during lockout</div>
                </div>
                <button
                  type="button"
                  className="switch"
                  role="switch"
                  aria-label="Parent View-Only Access"
                  aria-checked={parentView}
                  onClick={() => set({ parentView: !parentView })}
                />
              </div>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-head">
            <div>
              <h3>
                <span className="h-ic t-green">
                  <Icon name="mail" size={15} />
                </span>
                Automated Billing Email Setup
              </h3>
              <p>Configure sender address, triggers, and email templates</p>
            </div>
          </div>
          <div className="card-body">
            <div className="sg-rule-item">
              <div className="sg-grid-2">
                <div className="sg-field" style={{ margin: 0 }}>
                  <label htmlFor="sg-from-email">Sender Email (From)</label>
                  <input
                    className="sg-input"
                    id="sg-from-email"
                    type="email"
                    value={fromEmail}
                    maxLength={254}
                    onChange={(e) => set({ fromEmail: e.target.value })}
                    aria-invalid={Boolean(fromErr)}
                  />
                  {fromErr ? (
                    <div className="form-error show mt-s" role="alert">
                      {fromErr}
                    </div>
                  ) : null}
                </div>
                <div className="sg-field" style={{ margin: 0 }}>
                  <label htmlFor="sg-cc-email">Copy / Reply-To Email</label>
                  <input
                    className="sg-input"
                    id="sg-cc-email"
                    type="email"
                    value={ccEmail}
                    maxLength={254}
                    onChange={(e) => set({ ccEmail: e.target.value })}
                    aria-invalid={Boolean(ccErr)}
                  />
                  {ccErr ? (
                    <div className="form-error show mt-s" role="alert">
                      {ccErr}
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
            <div className="sg-rule-item">
              <label className="sm strong" style={{ display: "block", color: "var(--text-2)", marginBottom: 8 }}>
                Auto-Send Triggers
              </label>
              <div className="sg-grid-2" style={{ gap: 8, fontSize: "12.5px" }}>
                {(
                  [
                    ["before", "2 days before due date"],
                    ["due", "On due date"],
                    ["grace", "During grace period (daily)"],
                    ["lock", "On Read-Only Lockout"],
                  ] as Array<[keyof typeof remind, string]>
                ).map(([k, l]) => (
                  <label key={k} style={{ display: "flex", alignItems: "center", gap: 7, cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={remind[k]}
                      onChange={(e) => set({ remind: { ...remind, [k]: e.target.checked } })}
                      style={{ accentColor: "var(--blue)" }}
                    />
                    {l}
                  </label>
                ))}
              </div>
            </div>
            <div className="sg-rule-item">
              <label className="sm strong" style={{ display: "block", color: "var(--text-2)", marginBottom: 8 }}>
                Edit Email Template
              </label>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
                {(Object.keys(templates) as TplKey[]).map((k) => (
                  <button
                    key={k}
                    type="button"
                    className={`btn btn-sm ${k === tab ? "btn-primary" : ""}`}
                    onClick={() => setTab(k)}
                  >
                    {templates[k].label}
                  </button>
                ))}
              </div>
              <div className="sg-field" style={{ marginBottom: 10 }}>
                <label htmlFor="sg-tpl-sub">Subject Line</label>
                <input
                  className="sg-input"
                  id="sg-tpl-sub"
                  type="text"
                  value={activeTpl.subject}
                  maxLength={200}
                  onChange={(e) => pick(tab, "subject", e.target.value)}
                />
              </div>
              <div className="sg-field" style={{ margin: 0 }}>
                <label htmlFor="sg-tpl-body">Email Message Body</label>
                <textarea
                  className="sg-input"
                  id="sg-tpl-body"
                  rows={4}
                  style={{ height: "auto", padding: "10px 12px", lineHeight: 1.5, resize: "vertical" }}
                  value={activeTpl.body}
                  maxLength={4000}
                  onChange={(e) => pick(tab, "body", e.target.value)}
                />
                {tplErr ? (
                  <div className="form-error show mt-s" role="alert">
                    {tplErr}
                  </div>
                ) : null}
                <div className="sm muted" style={{ marginTop: 5 }}>
                  Variables: <code>{"{{school_name}}"}</code> · <code>{"{{due_date}}"}</code> ·{" "}
                  <code>{"{{amount_pkr}}"}</code> · <code>{"{{grace_days}}"}</code>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <div>
            <h3>
              <span className="h-ic t-amber">
                <Icon name="sliders" size={15} />
              </span>
              School Exceptions
            </h3>
            <p>Custom grace windows that override the default of {grace} days</p>
          </div>
          <button className="btn btn-sm" onClick={() => openOverride(null)}>
            <Icon name="plus" size={13} />
            Add Exception
          </button>
        </div>
        <div className="ov-list">
          {L.length ? (
            L.map((x) => {
              const ini = initials(x.name);
              return (
                <div key={x.id} className="ov-it">
                  <span className="crest" data-tone={avatarTone(ini)}>
                    {ini}
                  </span>
                  <div className="ov-t">
                    <b>{x.name}</b>
                    <span>{x.graceOverride?.reason || "Custom payment terms"}</span>
                  </div>
                  <span className="chip">{x.graceOverride?.days} days grace</span>
                  <button
                    className="icon-btn"
                    onClick={() => openOverride(x)}
                    title="Edit exception"
                    aria-label={`Edit exception for ${x.name}`}
                  >
                    <Icon name="edit" size={15} />
                  </button>
                  <button
                    className="icon-btn danger"
                    onClick={() => delOverride(x)}
                    title="Remove exception"
                    aria-label={`Remove exception for ${x.name}`}
                  >
                    <Icon name="trash" size={15} />
                  </button>
                </div>
              );
            })
          ) : (
            <div className="empty-row">Every school follows the default rules.</div>
          )}
        </div>
      </div>

      {mounted
        ? createPortal(
<div className={`savebar${dirty ? " show" : ""}`} id="savebar">
        {dirty ? (
          <div className="sb">
            <span className="dot" />
            <span>Unsaved changes to billing rules</span>
            <button className="btn btn-sm btn-inv" onClick={discard}>
              <Icon name="undo" size={14} />
              Discard
            </button>
            <button className="btn btn-sm btn-primary" onClick={save}>
              <Icon name="save" size={14} />
              Save rules
            </button>
          </div>
        ) : null}
      </div>,
            document.body
          )
        : null}

      <DesignModal
        open={ovOpen}
        onClose={ovGuard.requestClose}
        title={ovEdit ? "Edit Exception" : "Add School Exception"}
        sub="Give one school a different grace window"
        width={500}
        foot={
          <>
            <button className="btn" onClick={ovGuard.requestClose}>
              <Icon name="x" size={15} />
              Cancel
            </button>
            <button className="btn btn-primary" type="submit" form="ov-form">
              <Icon name="save" size={15} />
              Save Exception
            </button>
          </>
        }
      >
        <form id="ov-form" onSubmit={saveOverride} noValidate>
          <div className="form-grid">
            {ovEdit ? (
              <Field label="School" div>
                <div className="ro-val">{ovEdit.name}</div>
              </Field>
            ) : (
              <Field label="School">
                <select name="sid" value={ovSid} onChange={(e) => setOvSid(e.target.value)}>
                  {free.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            <Field label="Grace window">
              <select name="days" value={ovDays} onChange={(e) => setOvDays(e.target.value)}>
                {[...new Set([3, 7, 10, 14, 21, 30, Number(ovDays)])].filter((v) => v >= 1 && v <= 30).sort((a, b) => a - b).map((v) => (
                  <option key={v} value={String(v)}>
                    {v} days
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Reason" cls="span2">
              <input
                type="text"
                name="reason"
                value={ovReason}
                maxLength={240}
                onChange={(e) => setOvReason(e.target.value)}
                placeholder="e.g. Enterprise contract — extended terms"
              />
            </Field>
            <FormError msg={ovErr} />
          </div>
        </form>
      </DesignModal>
      {ovGuard.dialog}
    </>
  );
}
