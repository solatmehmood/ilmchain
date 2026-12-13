"use client";

/* Design 'add-school' drawer (super-admin-locked.html) plus shared school form pieces. Opens in place on any page. */

import React, { useEffect, useState } from "react";
import type { Campus, EnabledRoles, FeatureKey, PlanTier, School } from "@/lib/types/domain";
import { useSuperAdmin } from "@/lib/services/superAdminStore";
import { DEMO_TODAY } from "@/lib/services/authService";
import { useToast } from "@/components/ui/ToastProvider";
import { Icon } from "@/components/design/Icon";
import { DesignDrawer, Field, FormError } from "@/components/design/kit";
import { addDays, fdate, usd } from "@/lib/design/charts";

const TODAY = DEMO_TODAY;
export const PLAN_LOCK: Record<PlanTier, FeatureKey[]> = {
  Starter: ["expenses", "online", "testreports"],
  Growth: [],
  Enterprise: [],
};
export const COUNTRIES = ["Pakistan", "UAE", "Saudi Arabia", "Sri Lanka", "Bangladesh", "United Kingdom", "Other"];
const SLUG_STOP = ["school", "schools", "academy", "the", "of", "and", "system", "public", "grammar", "international", "college", "montessori", "high"];
export function slugify(n: string) {
  const w = String(n || "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9\s-]/g, " ").trim().split(/\s+/).filter(Boolean);
  const keep = w.filter((x) => !SLUG_STOP.includes(x));
  return (keep.length ? keep.slice(0, 2).join("") : w.join("-")).slice(0, 30);
}

/** Design slugCheck(v, id). */
export function useSlugCheck() {
  const { schools: S, deletedSchools } = useSuperAdmin();
  return (v: string, id: string | null) => {
    v = String(v || "").trim();
    if (!v) return "Choose a subdomain for the school portal.";
    if (!/^[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])$/.test(v))
      return "Subdomains use 3–30 lowercase letters, numbers or hyphens, and can’t start or end with a hyphen.";
    if (["admin", "www", "app", "api", "mail", "help", "status", "login"].includes(v))
      return `“${v}” is reserved by Ilmchain — choose another subdomain.`;
    if (S.some((s) => s.id !== id && s.slug === v) || deletedSchools.some((d) => d.school.slug === v))
      return `ilmchain.com/${v} is already taken.`;
    return "";
  };
}

/** segx(action, opts, cur, attrs, cls) */
export function Segx({
  opts,
  cur,
  onPick,
  cls = "",
  attrs,
}: {
  opts: Array<[string, React.ReactNode, number?]>;
  cur: string;
  onPick: (v: string) => void;
  cls?: string;
  attrs?: Record<string, string>;
}) {
  const i = Math.max(0, opts.findIndex((o) => String(o[0]) === String(cur)));
  return (
    <div className={`segx ${cls}`} style={{ "--n": opts.length, "--i": i } as React.CSSProperties} {...attrs}>
      <span className="segx-thumb" />
      {opts.map((o, j) => (
        <button key={o[0]} type="button" className={j === i ? "on" : ""} aria-pressed={j === i} onClick={() => onPick(o[0])}>
          {o[1]}
          {o[2] != null ? <span className="segx-c">{o[2]}</span> : null}
        </button>
      ))}
    </div>
  );
}

export function RolesSection({ roles, onChange }: { roles: EnabledRoles; onChange: (r: EnabledRoles) => void }) {
  const item = (name: keyof EnabledRoles, label: string, desc: string, locked: boolean) => (
    <label
      key={name}
      style={{
        display: "flex",
        alignItems: "flex-start",
        gap: 10,
        padding: "10px 12px",
        border: "1px solid var(--border)",
        borderRadius: 10,
        background: locked ? "var(--fill-2)" : "var(--surface)",
        cursor: locked ? "default" : "pointer",
      }}
    >
      <input
        type="checkbox"
        name={`role_${name}`}
        checked={locked ? true : roles[name]}
        disabled={locked}
        onChange={(e) => onChange({ ...roles, [name]: e.target.checked })}
        style={{ marginTop: 3 }}
      />
      <span style={{ minWidth: 0, flex: 1 }}>
        <span style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          <strong style={{ fontSize: 13, color: "var(--text)" }}>{label}</strong>
          {locked ? (
            <span className="chip" style={{ fontSize: "10.5px", height: 19, padding: "0 6px" }}>
              Required
            </span>
          ) : null}
        </span>
        <span className="sm muted" style={{ display: "block", marginTop: 2, lineHeight: 1.35 }}>
          {desc}
        </span>
      </span>
    </label>
  );
  return (
    <>
      <div className="form-section">Enabled Roles For This School</div>
      <div className="field span2">
        <div style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 8 }}>
          {item("admin", "School Admin", "Campus operations, setup, students & staff.", true)}
          {item("teacher", "Teacher", "Daily attendance, diary, marks & PTMs.", true)}
          {item("group", "Executive Principal", "Cross-campus oversight, reports & approvals.", false)}
          {item("accountant", "Accountant", "Dedicated class fees, challans & collections.", false)}
          {item("parent", "Parent / Student", "Family portal for diary, results, fees & issues.", false)}
        </div>
        <span className="hint sg-role-hint" style={{ marginTop: 8, display: "block" }}>
          {roles.accountant ? (
            <>
              Accountant is <strong>ON</strong> — dedicated Accountant panel owns Class Fees, Challans &amp; Collections
              (read-only in School Admin).
            </>
          ) : (
            <>
              Accountant is <strong>OFF</strong> — Class Fee Setup &amp; fee controls will automatically unlock inside
              the <strong>School Admin</strong> panel.
            </>
          )}
        </span>
      </div>
    </>
  );
}

export function SlugField({
  value,
  onChange,
  err,
  live = true,
}: {
  value: string;
  onChange: (v: string) => void;
  err: string;
  /** Design slugLive() only marks the hint good/bad after the field is edited. */
  live?: boolean;
}) {
  const v = value.trim();
  return (
    <div className="field span2">
      <span className="lbl">
        Subdomain<i>*</i>
      </span>
      <div className="slug-in">
        <span className="slug-sfx slug-pre">ilmchain.com/</span>
        <input
          type="text"
          name="slug"
          value={value}
          placeholder="e.g. greenfield"
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
      <span className={`hint slug-hint${live && v && err ? " bad" : ""}${live && v && !err ? " good" : ""}`} id="slug-hint">
        <Icon name="globe" size={12} />
        <span>
          {live && v && err ? (
            err
          ) : (
            <>
              Portal address: ilmchain.com/<b className="mono" id="slug-live">{v || "your-school"}</b>
              {live && v ? " · available" : ""}
            </>
          )}
        </span>
      </span>
    </div>
  );
}


export function AddSchoolDrawer({
  open,
  onClose,
  onCreated,
  onView,
}: {
  open: boolean;
  onClose: () => void;
  onCreated?: (id: string) => void;
  onView?: (id: string) => void;
}) {
  const { plans, addSchool, lastOnboarding, clearOnboarding } = useSuperAdmin();
  const { toast } = useToast();
  // Only the instance that created the school shows the one-time credentials drawer.
  const [showCreds, setShowCreds] = useState(false);
  const closeCreds = () => {
    setShowCreds(false);
    clearOnboarding();
  };
  const [copied, setCopied] = useState("");
  const copyCred = (label: string, value: string) => {
    navigator.clipboard
      ?.writeText(value)
      .then(() => {
        setCopied(label);
        toast(`${label} copied`, "ok");
        setTimeout(() => setCopied(""), 1600);
      })
      .catch(() => toast("Copy the value below", "warn", value));
  };
  const slugCheck = useSlugCheck();
  const priceOf = (tier: PlanTier) => plans.find((p) => p.tier === tier)?.monthlyFeePKR ?? 0;
  const capOf = (tier: PlanTier) => plans.find((p) => p.tier === tier)?.studentLimit ?? null;
  const [af, setAf] = useState({
    name: "",
    slug: "",
    slugTouched: false,
    city: "",
    country: "Pakistan",
    admin: "",
    plan: "Growth" as PlanTier,
    students: 800,
    method: "Card",
    status: "Trial" as "Trial" | "Active" | "Grace",
    campMode: "single",
    campCount: 5,
    roles: { group: true, admin: true, accountant: true, teacher: true, parent: true } as EnabledRoles,
    allmods: true,
  });
  const [addErr, setAddErr] = useState("");
  useEffect(() => {
    if (open) openAdd();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  function openAdd() {
    setAf({
      name: "",
      slug: "",
      slugTouched: false,
      city: "",
      country: "Pakistan",
      admin: "",
      plan: "Growth",
      students: capOf("Growth") ?? 800,
      method: "Card",
      status: "Trial",
      campMode: "single",
      campCount: 5,
      roles: { group: true, admin: true, accountant: true, teacher: true, parent: true },
      allmods: true,
    });
    setAddErr("");
  }
  const submitAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!af.name.trim() || !af.city.trim() || !/^\S+@\S+\.\S+$/.test(af.admin))
      return setAddErr("Enter a school name, city and a valid principal email.");
    const slugErr = slugCheck(af.slug, null);
    if (slugErr) return setAddErr(slugErr);
    const stuVal = Math.max(1, +af.students || 1);
    const planCap = capOf(af.plan);
    if (planCap && stuVal > planCap)
      return setAddErr(
        `Students (${stuVal.toLocaleString("en-US")}) cannot exceed the ${planCap.toLocaleString("en-US")} student limit set for the ${af.plan} plan.`
      );
    const nC = af.campMode === "multi" ? Math.round(+af.campCount) : 1;
    if (!(nC >= 1 && nC <= 30)) return setAddErr("A school can have 1 to 30 campuses.");
    const isTrial = af.status === "Trial";
    const trialEnd = isTrial ? addDays(TODAY, 15) : null;
    const roleNames = [
      af.roles.group && "Executive Principal",
      "School Admin",
      af.roles.accountant && "Accountant",
      "Teacher",
      af.roles.parent && "Parent / Student",
    ]
      .filter(Boolean)
      .join(", ");
    const tempId = `sch-${Date.now()}`;
    const campuses: Campus[] = Array.from({ length: nC }, (_, i) => ({
      id: `${tempId}-C${i + 1}`,
      school_id: tempId,
      slug: nC === 1 ? "main" : `campus-${i + 1}`,
      name: nC === 1 ? "Main Campus" : `Campus ${i + 1}`,
      city: af.city.trim(),
      headName: "To be assigned",
      studentsCount: 0,
      staffCount: 0,
      features: {},
    }));
    const base = {
      fees: true, attendance: true, diary: true, exams: af.allmods, expenses: af.allmods, complaints: true,
      siblings: true, online: true, testsched: true, testreports: true, ptm: true, guides: true,
      campuses: nC > 1, students: af.roles.parent,
    } as School["features"];
    PLAN_LOCK[af.plan].forEach((k) => (base[k] = false));
    const created = addSchool({
      name: af.name,
      slug: af.slug.trim(),
      city: af.city,
      principalEmail: af.admin,
      plan: af.plan,
      monthlyFeePKR: priceOf(af.plan),
      startTrial: isTrial,
      enabledRoles: { ...af.roles, admin: true, teacher: true },
      extra: {
        country: af.country,
        studentsCount: stuVal,
        paymentMethod: af.method,
        status: af.status,
        features: base,
        campuses,
        invoices: [],
        activityLog: [
          {
            date: TODAY,
            text:
              (isTrial
                ? `15-Day Free Trial started (ends ${fdate(trialEnd)}; auto-logout & login blocked after 15 days until plan purchased)`
                : `School registered on ${af.plan} plan`) +
              ` · Enabled roles: ${roleNames} · Principal login credentials generated (shown to the Super Admin)`,
            by: "Super Admin",
          },
        ],
      },
    });
    setShowCreds(true);
    onClose();
    onCreated?.(created.id);
    toast(
      `${af.name.trim()} created (${isTrial ? "15-Day Free Trial" : af.plan + " Plan"}).`,
      "ok",
      `Principal credentials for ${af.admin.trim()} are ready — copy them from the next screen.`,
      { label: "View", icon: "arrow", onClick: () => onView?.(created.id) }
    );
  };

  return (
    <>
      {/* Add school drawer */}
      <DesignDrawer
        open={open}
        onClose={onClose}
        title="Add school"
        sub="Create a new tenant on a monthly subscription."
        foot={
          <>
            <button className="btn" onClick={onClose}>
              <Icon name="x" size={15} />
              Cancel
            </button>
            <button className="btn btn-primary" type="submit" form="school-form">
              <Icon name="building" size={15} />
              Create school
            </button>
          </>
        }
      >
        <form id="school-form" onSubmit={submitAdd} noValidate>
          <div className="form-grid">
            <Field label="School name" req cls="span2" ic="user">
              <input
                type="text"
                name="name"
                placeholder="e.g. Greenfield Grammar School"
                value={af.name}
                onChange={(e) =>
                  setAf({ ...af, name: e.target.value, slug: af.slugTouched ? af.slug : slugify(e.target.value) })
                }
              />
            </Field>
            <SlugField
              value={af.slug}
              onChange={(v) => setAf({ ...af, slug: v, slugTouched: true })}
              err={slugCheck(af.slug, null)}
            />
            <Field label="City" req ic="pin">
              <input type="text" name="city" placeholder="e.g. Karachi" value={af.city} onChange={(e) => setAf({ ...af, city: e.target.value })} />
            </Field>
            <Field label="Country">
              <select name="country" value={af.country} onChange={(e) => setAf({ ...af, country: e.target.value })}>
                {COUNTRIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </Field>
            <Field
              label="Principal Email"
              req
              cls="span2"
              ic="mail"
              hint="Login credentials (ilmchain.com/[slug]/login, email & temporary password) are generated here and shown to you once, so you can hand them to the principal securely."
            >
              <input
                type="email"
                name="admin"
                placeholder="principal@school.edu"
                value={af.admin}
                onChange={(e) => setAf({ ...af, admin: e.target.value })}
              />
            </Field>
            <Field label="Plan">
              <select
                name="plan"
                value={af.plan}
                onChange={(e) => {
                  const p = e.target.value as PlanTier;
                  const cap = capOf(p);
                  setAf({ ...af, plan: p, students: cap ? Math.min(af.students, cap) : af.students });
                }}
              >
                {plans.map((p) => (
                  <option key={p.tier} value={p.tier}>
                    {p.tier} — {usd(p.monthlyFeePKR)}/mo
                  </option>
                ))}
              </select>
            </Field>
            <Field
              label="Students (approx.)"
              ic="users"
              hint={
                <span id="sg-stu-cap-hint">
                  {capOf(af.plan)
                    ? `Max ${capOf(af.plan)!.toLocaleString("en-US")} students allowed on ${af.plan} plan.`
                    : "Unlimited students on this plan."}
                </span>
              }
            >
              <input
                type="number"
                name="students"
                id="sg-add-students"
                min="1"
                max={capOf(af.plan) ?? undefined}
                value={af.students}
                onChange={(e) => {
                  const cap = capOf(af.plan);
                  const v = Number(e.target.value);
                  setAf({ ...af, students: cap ? Math.min(v, cap) : v });
                }}
              />
            </Field>
            <Field label="Payment method">
              <select name="method" value={af.method} onChange={(e) => setAf({ ...af, method: e.target.value })}>
                {["Card", "Bank transfer", "Invoice (manual)"].map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </Field>
            <Field
              label="Initial billing status"
              hint="15-Day Trial expires after 15 days — users are auto-logged out and login is blocked until a plan is purchased."
            >
              <select
                name="status"
                value={af.status}
                onChange={(e) => setAf({ ...af, status: e.target.value as "Trial" | "Active" | "Grace" })}
              >
                <option value="Trial">15-Day Free Trial</option>
                <option value="Active">Active (Paid)</option>
                <option value="Grace">Grace Period</option>
              </select>
            </Field>
            <div className="form-section">Campus Setup</div>
            <div className="field span2">
              <span className="lbl">Campuses</span>
              <Segx
                opts={[
                  ["single", <><Icon name="building" size={13} />Single Campus</>],
                  ["multi", <><Icon name="layers" size={13} />Multi-Campus Network</>],
                ]}
                cur={af.campMode}
                onPick={(v) => setAf({ ...af, campMode: v })}
              />
              <input type="hidden" name="campMode" value={af.campMode} />
            </div>
            <div className="span2 camp-multi" hidden={af.campMode !== "multi"}>
              <Field label="Number of campuses" hint="Campuses are created as Campus 1, Campus 2 … and can be renamed any time.">
                <input
                  type="number"
                  name="campCount"
                  min="2"
                  max="30"
                  value={af.campCount}
                  onChange={(e) => setAf({ ...af, campCount: Number(e.target.value) })}
                />
              </Field>
            </div>
            <RolesSection roles={af.roles} onChange={(r) => setAf({ ...af, roles: r })} />
            <label className="check span2">
              <input type="checkbox" name="allmods" checked={af.allmods} onChange={(e) => setAf({ ...af, allmods: e.target.checked })} />{" "}
              Enable all modules (can be changed under Feature Toggles)
            </label>
            <FormError msg={addErr} cls="span2" />
          </div>
        </form>
      </DesignDrawer>

      {/* App-only: the temporary password is generated server-side and no email provider is wired,
          so the Super Admin must receive it here before the account is handed over. */}
      <DesignDrawer
        open={showCreds && Boolean(lastOnboarding)}
        onClose={closeCreds}
        title="Principal login credentials"
        sub={lastOnboarding ? `${lastOnboarding.schoolName} · shown once` : undefined}
        foot={
          <button type="button" className="btn btn-primary" onClick={closeCreds}>
            <Icon name="check" size={15} />
            Done
          </button>
        }
      >
        {lastOnboarding ? (
          <div className="form-grid">
            <div className="form-section span2">Hand these to the school principal</div>
            <div className="field span2">
              <span className="lbl">Login URL</span>
              <div className="row" style={{ gap: 8 }}>
                <input className="sg-input" readOnly value={lastOnboarding.loginUrl} style={{ flex: 1 }} />
                <button type="button" className="btn btn-sm" onClick={() => copyCred("Login URL", lastOnboarding.loginUrl)}>
                  <Icon name="link" size={13} />
                  Copy
                </button>
              </div>
            </div>
            <div className="field span2">
              <span className="lbl">Email</span>
              <div className="row" style={{ gap: 8 }}>
                <input className="sg-input" readOnly value={lastOnboarding.principalEmail} style={{ flex: 1 }} />
                <button type="button" className="btn btn-sm" onClick={() => copyCred("Email", lastOnboarding.principalEmail)}>
                  <Icon name="mail" size={13} />
                  Copy
                </button>
              </div>
            </div>
            <div className="field span2">
              <span className="lbl">Temporary password</span>
              <div className="row" style={{ gap: 8 }}>
                <input className="sg-input" readOnly value={lastOnboarding.tempPassword} style={{ flex: 1 }} />
                <button type="button" className="btn btn-sm" onClick={() => copyCred("Password", lastOnboarding.tempPassword)}>
                  <Icon name="lock" size={13} />
                  Copy
                </button>
              </div>
              <span className="hint">
                The principal is asked to change this password at first sign-in. It is not stored anywhere and cannot be shown again.
              </span>
            </div>
            <div className="span2">
              <span
                style={{ textTransform: "none" }}
                className={`badge ${
                  lastOnboarding.emailStatus?.status === "sent"
                    ? "b-Active"
                    : lastOnboarding.emailStatus?.status === "failed"
                      ? "b-Locked"
                      : "b-Grace"
                }`}
              >
                {lastOnboarding.emailStatus?.status === "sent"
                  ? `Emailed to ${lastOnboarding.principalEmail}`
                  : lastOnboarding.emailStatus?.status === "failed"
                    ? `Email failed — share these manually${lastOnboarding.emailStatus.error ? ` (${lastOnboarding.emailStatus.error})` : ""}`
                    : "Email queued — no provider connected yet; share these manually."}
              </span>
            </div>
            {copied ? <span className="sm muted span2">{copied} copied to the clipboard.</span> : null}
          </div>
        ) : null}
      </DesignDrawer>
    </>
  );
}
