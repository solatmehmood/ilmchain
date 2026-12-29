"use client";

/* Design 'add-school' drawer (super-admin-locked.html) plus shared school form pieces. Opens in place on any page. */

import { Select } from "@/components/design/Select";
import { isValidPhone } from "@/lib/utils/phone";
import { RESERVED_SLUG_LIST } from "@/lib/config/reservedSlugs";
import React, { useEffect, useState } from "react";
import type { Campus, EnabledRoles, FeatureKey, School } from "@/lib/types/domain";
import { useSuperAdmin } from "@/lib/services/superAdminStore";
import { getAppToday } from "@/lib/services/authService";
import { useToast } from "@/components/ui/ToastProvider";
import { Icon } from "@/components/design/Icon";
import { uploadKeys, DesignDrawer, DesignModal, Field, FormError } from "@/components/design/kit";
import { addDays, fdate, usd } from "@/lib/design/charts";
import { FEATURE_CATALOG } from "@/lib/services/superAdminStore";
import { compressImageFile } from "@/lib/utils/imageCompression";
import { initials } from "@/lib/design/markup";

const TODAY = getAppToday();
export const PAYMENT_METHODS = ["Card", "Bank transfer", "Invoice (manual)"];
export const COUNTRIES = ["Pakistan", "UAE", "Saudi Arabia", "Sri Lanka", "Bangladesh", "United Kingdom", "Other"];
export function slugify(n: string) {
  return String(n || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9\s-]/g, " ")
    .trim()
    .replace(/[\s-]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48)
    .replace(/-$/g, "");
}

/** Design slugCheck(v, id). */
export function useSlugCheck() {
  const { schools: S, deletedSchools } = useSuperAdmin();
  return (v: string, id: string | null) => {
    v = String(v || "").trim();
    if (!v) return "Choose a subdomain for the school portal.";
    if (!/^[a-z0-9](?:[a-z0-9-]{1,46}[a-z0-9])$/.test(v))
      return "Subdomains use 3–48 lowercase letters, numbers or hyphens, and can’t start or end with a hyphen.";
    if (RESERVED_SLUG_LIST.includes(v))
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
          {item("group", "School Owner", "Cross-campus oversight, reports & approvals.", false)}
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
  note,
}: {
  value: string;
  onChange: (v: string) => void;
  err: string;
  /** Extra warning line (Edit: the portal address is changing). */
  note?: string;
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
          maxLength={48}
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
      {note ? (
        <span className="hint" id="slug-change-note">
          <Icon name="info" size={12} />
          <span>{note}</span>
        </span>
      ) : null}
    </div>
  );
}


const BLANK_ADD = {
  name: "",
  slug: "",
  slugTouched: false,
  city: "",
  country: "Pakistan",
  address: "",
  logoUrl: "",
  admin: "",
  ownerName: "",
  ownerPhone: "",
  amount: "" as number | "",
  cycle: "monthly" as "monthly" | "yearly",
  students: "" as number | "",
  method: "Card",
  status: "Trial" as "Trial" | "Active",
  campMode: "single",
  campCount: "" as number | "",
  roles: { group: true, admin: true, accountant: true, teacher: true, parent: true } as EnabledRoles,
  off: ["assistant"] as FeatureKey[],
};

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
  const { schools, schoolsLoaded, addSchool } = useSuperAdmin();
  const { toast } = useToast();
  const slugCheck = useSlugCheck();
  const [af, setAf] = useState(BLANK_ADD);
  const [addErr, setAddErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [discardAsk, setDiscardAsk] = useState(false);
  // Closing with typed data asks first (same as the Edit drawer); a pristine form closes silently.
  const requestClose = () => {
    if (JSON.stringify(af) !== JSON.stringify(BLANK_ADD)) setDiscardAsk(true);
    else onClose();
  };
  useEffect(() => {
    if (open) openAdd();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  function openAdd() {
    setAf(BLANK_ADD);
    setAddErr("");
  }
  const onLogoPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const r = await compressImageFile(file, "school-logo");
      setAf((cur) => ({ ...cur, logoUrl: r.dataUrl }));
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not read that logo image.", "error");
    }
  };
  const submitAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !schoolsLoaded) return;
    if (!af.name.trim() || !af.city.trim() || !/^\S+@\S+\.\S+$/.test(af.admin))
      return setAddErr("Enter a school name, city and a valid school owner email.");
    if (schools.some((s) => s.name.toLowerCase() === af.name.trim().toLowerCase()))
      return setAddErr("Another school already uses this name.");
    if (!af.ownerName.trim()) return setAddErr("Enter the school owner name.");
    if (!af.ownerPhone.trim() || !isValidPhone(af.ownerPhone.trim())) return setAddErr("Enter a valid school owner phone number.");
    const slugErr = slugCheck(af.slug, null);
    if (slugErr) return setAddErr(slugErr);
    // Approx. students is optional: empty means "not provided"; a typed value is used exactly as typed or reported.
    if (af.students !== "" && !(Number.isInteger(+af.students) && +af.students >= 0 && +af.students <= 1_000_000))
      return setAddErr("Students (approx.) must be a whole number from 0 to 1,000,000, or leave it empty.");
    const stuVal = af.students === "" ? undefined : +af.students;
    if (af.amount === "" || !(Number.isInteger(+af.amount) && +af.amount >= 1 && +af.amount <= 100_000_000))
      return setAddErr("Enter the amount the school pays, in whole rupees.");
    const nC = af.campMode === "multi" ? +af.campCount : 1;
    if (af.campMode === "multi" && af.campCount === "") return setAddErr("Enter the number of campuses, from 1 to 30.");
    if (!(Number.isInteger(nC) && nC >= 1 && nC <= 30)) return setAddErr("Number of campuses must be a whole number from 1 to 30.");
    const isTrial = af.status === "Trial";
    const trialEnd = isTrial ? addDays(TODAY, 15) : null;
    const roleNames = [
      af.roles.group && "School Owner",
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
    const base = Object.fromEntries(FEATURE_CATALOG.map((m) => [m.key, !af.off.includes(m.key)])) as School["features"];
    setBusy(true);
    setAddErr("");
    let created: School;
    try {
      created = await addSchool({
      name: af.name,
      slug: af.slug.trim(),
      city: af.city,
      principalEmail: af.admin,
      monthlyFeePKR: +af.amount,
      billingCycle: af.cycle,
      startTrial: isTrial,
      enabledRoles: { ...af.roles, admin: true, teacher: true },
      extra: {
        country: af.country,
        ownerName: af.ownerName.trim(),
        ownerPhone: af.ownerPhone.trim(),
        address: af.address.trim() || undefined,
        logoUrl: af.logoUrl || undefined,
        studentsCount: stuVal ?? 0,
        expectedStudents: stuVal,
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
                ? `15-Day Free Trial started (ends ${fdate(trialEnd)}; auto-logout & login blocked after 15 days until the school pays)`
                : `School registered · ${usd(+af.amount)} ${af.cycle}`) +
              ` · Enabled roles: ${roleNames} · Onboarding email with school owner credentials sent to ${af.admin.trim()}`,
            by: "Super Admin",
          },
        ],
      },
    });
    } catch (err) {
      setAddErr(err instanceof Error ? err.message : "Could not create the school.");
      return;
    } finally {
      setBusy(false);
    }
    onClose();
    onCreated?.(created.id);
    toast(
      `${af.name.trim()} created (${isTrial ? "15-Day Free Trial" : usd(+af.amount) + " " + af.cycle}).`,
      "ok",
      `Onboarding email with login credentials is being sent to ${af.admin.trim()}.`,
      { label: "View", icon: "arrow", onClick: () => onView?.(created.id) }
    );
  };

  return (
    <>
      {/* Add school drawer */}
      <DesignDrawer
        open={open}
        onClose={requestClose}
        title="Add school"
        sub="Add a school and set what it pays."
        foot={
          <>
            <button className="btn" onClick={requestClose}>
              <Icon name="x" size={15} />
              Cancel
            </button>
            <button className="btn btn-primary" type="submit" form="school-form" disabled={busy || !schoolsLoaded}>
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
                maxLength={120}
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
              <input type="text" name="city" placeholder="e.g. Karachi" maxLength={80} value={af.city} onChange={(e) => setAf({ ...af, city: e.target.value })} />
            </Field>
            <Field label="Country">
              <Select name="country" value={af.country} onChange={(e) => setAf({ ...af, country: e.target.value })}>
                {COUNTRIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="School Address" cls="span2" ic="pin">
              <input
                type="text"
                name="address"
                placeholder="e.g. Plot 14, DHA Phase 6, Karachi"
                maxLength={240}
                value={af.address}
                onChange={(e) => setAf({ ...af, address: e.target.value })}
              />
            </Field>
            <div className="field span2">
              <span className="lbl">School Logo</span>
              <div className="row" style={{ gap: 12, alignItems: "center" }}>
                <span
                  className="crest"
                  style={{
                    width: 44,
                    height: 44,
                    overflow: "hidden",
                    flexShrink: 0,
                    padding: af.logoUrl ? 3 : undefined,
                    background: af.logoUrl ? "var(--surface)" : undefined,
                    border: af.logoUrl ? "1px solid var(--border)" : undefined,
                  }}
                >
                  {af.logoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={af.logoUrl} alt="School logo preview" className="school-logo-img" />
                  ) : (
                    initials(af.name || "SC")
                  )}
                </span>
                <div className="row" style={{ gap: 8 }}>
                  <label {...uploadKeys} className="btn btn-sm" style={{ cursor: "pointer" }}>
                    <Icon name="upload" size={13} />
                    {af.logoUrl ? "Change Logo" : "Upload Logo"}
                    <input type="file" name="logo" accept="image/*" hidden onChange={onLogoPick} />
                  </label>
                  {af.logoUrl ? (
                    <button type="button" className="btn btn-sm" onClick={() => setAf({ ...af, logoUrl: "" })}>
                      <Icon name="x" size={13} />
                      Remove
                    </button>
                  ) : null}
                </div>
              </div>
              <span className="hint">Optional. PNG, JPG or WebP — compressed automatically for login &amp; portal headers.</span>
            </div>
            <Field label="School Owner Name" req>
              <input type="text" name="ownerName" maxLength={120} placeholder="Full name" value={af.ownerName} onChange={(e) => setAf({ ...af, ownerName: e.target.value })} />
            </Field>
            <Field label="School Owner Phone" req>
              <input type="tel" name="ownerPhone" maxLength={20} placeholder="+92 300 0000000" value={af.ownerPhone} onChange={(e) => setAf({ ...af, ownerPhone: e.target.value })} />
            </Field>
            <Field
              label="School Owner Email"
              req
              cls="span2"
              ic="mail"
              hint="An onboarding email with a thank-you note and login credentials (portal URL, email & temporary password) is sent automatically to this address."
            >
              <input
                type="email"
                name="admin"
                placeholder="owner@school.edu"
                maxLength={254}
                value={af.admin}
                onChange={(e) => setAf({ ...af, admin: e.target.value })}
              />
            </Field>
            <Field label="Amount the school pays (PKR)" req>
              <input type="number" name="amount" min="1" step="1" placeholder="e.g. 5000" value={af.amount}
                onChange={(e) => setAf({ ...af, amount: e.target.value === "" ? "" : Number(e.target.value) })} />
            </Field>
            <Field label="Billing">
              <Select name="cycle" value={af.cycle} onChange={(e) => setAf({ ...af, cycle: e.target.value as "monthly" | "yearly" })}>
                <option value="monthly">Monthly</option>
                <option value="yearly">Yearly</option>
              </Select>
            </Field>
            <Field label="Students (approx.)" ic="users">
              <input
                type="number"
                name="students"
                id="sg-add-students"
                min="0"
                step="1"
                max={1_000_000}
                placeholder="e.g. 800"
                value={af.students}
                onChange={(e) => setAf({ ...af, students: e.target.value === "" ? "" : Number(e.target.value) })}
              />
            </Field>
            <Field label="Payment method">
              <Select name="method" value={af.method} onChange={(e) => setAf({ ...af, method: e.target.value })}>
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </Select>
            </Field>
            <Field
              label="Initial billing status"
              hint="15-Day Trial expires after 15 days — users are auto-logged out and login is blocked until the school pays."
            >
              <Select
                name="status"
                value={af.status}
                onChange={(e) => setAf({ ...af, status: e.target.value as "Trial" | "Active" })}
              >
                <option value="Trial">15-Day Free Trial</option>
                <option value="Active">Active (Paid)</option>
              </Select>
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
                  placeholder="e.g. 5"
                  value={af.campCount}
                  onChange={(e) => setAf({ ...af, campCount: e.target.value === "" ? "" : Number(e.target.value) })}
                />
              </Field>
            </div>
            <RolesSection roles={af.roles} onChange={(r) => setAf({ ...af, roles: r })} />
            <div className="form-section">Features</div>
            <div className="field span2">
              <div style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 8 }}>
                {FEATURE_CATALOG.filter((m) => m.key !== "students" && m.key !== "campuses").map((m) => (
                  <label key={m.key} className="check">
                    <input type="checkbox" name={`mod_${m.key}`} checked={!af.off.includes(m.key)}
                      onChange={(e) => setAf({ ...af, off: e.target.checked ? af.off.filter((k) => k !== m.key) : [...af.off, m.key] })} />{" "}
                    {m.name}
                  </label>
                ))}
              </div>
              <span className="hint">Untick anything the school does not want. You can change this later under Feature Toggles.</span>
            </div>
            <FormError msg={addErr} cls="span2" />
          </div>
        </form>
      </DesignDrawer>

      {/* Discard add confirm */}
      <DesignModal
        open={discardAsk}
        onClose={() => setDiscardAsk(false)}
        title="Discard unsaved changes?"
        width={470}
        foot={
          <>
            <button className="btn" onClick={() => setDiscardAsk(false)}>
              <Icon name="edit" size={15} />
              Keep editing
            </button>
            <button
              className="btn btn-danger"
              onClick={() => {
                setDiscardAsk(false);
                onClose();
                toast("Changes discarded", "info", "Nothing was saved. No school was created.");
              }}
            >
              <Icon name="undo" size={15} />
              Discard changes
            </button>
          </>
        }
      >
        <p className="sec">You entered details for a new school. If you leave now, they won’t be saved.</p>
      </DesignModal>
    </>
  );
}
