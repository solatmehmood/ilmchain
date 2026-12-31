"use client";

/**
 * School Owner overlays — exact DOM ports of the design's
 * sgOpenAddNotice, sgOpenAddExpense, sgEditCampusInfo, gsForm (add/edit staff),
 * A['gs-del'] (delete staff + Undo) and openExport('campuses')
 * (design-preview/executive-principal-locked.html). Shared by gp-overview, gp-campus
 * and (later) the staff directory / finance pages.
 */

import { DateField } from "@/components/design/CalendarFilter";
import { Select } from "@/components/design/Select";
import { TeachingPicker } from "@/components/executive/TeachingPicker";
import { emailPlaceholder } from "@/lib/config/emailPlaceholder";
import React, { useEffect, useState, useRef } from "react";
import { DesignDrawer, DesignModal, Field, FormError, ModalAsDrawerContext } from "@/components/design/kit";
import { Icon } from "@/components/design/Icon";
import { SearchSelect } from "@/components/design/SearchSelect";
import { designToast } from "@/lib/design/toasts";
import { apiFetchCampusBank, apiSaveCampusBank } from "@/lib/services/executiveApi";
import { fdate, usd } from "@/lib/design/charts";
import { getAppToday } from "@/lib/services/authService";
import { curMonth, thisMonth } from "@/lib/config/months";
import { MOCK_PROFILES } from "@/lib/services/mockData";
import { useAuth } from "@/components/auth/AuthProvider";
import { useExecutive, useGpCampuses, type ExecutiveStaffMember, type StaffRoleLabel } from "@/lib/services/executiveStore";
import { CAPEX_CATS, OPEX_CATS, cvOpen, cvRate, cvToday, type GpCampus } from "@/lib/services/executiveCampus";
import { downloadCSV } from "@/lib/utils/format";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { PHONE_ERROR, isValidPhone } from "@/lib/utils/phone";
import { issueRef } from "@/lib/utils/issueRef";

const amp = (s: string) => s.replace(/ & /g, " And ");

/** Design guard(): blocks writes during read-only lockout. */
export function useGuard() {
  const { activeSchool } = useAuth();
  return () => {
    if (activeSchool?.status === "Locked") {
      designToast(
        "Action blocked — read-only lockout",
        "locked",
        `${activeSchool.name} can view records but can’t create or edit anything until its subscription is paid.`
      );
      return false;
    }
    return true;
  };
}

/* ---------- New Announcement (sgOpenAddNotice / sgSaveExecNotice) ---------- */
const AUDIENCE_MAP = {
  "All Roles (Staff & Parents)": "Parents & Staff",
  "Staff Only": "All Staff",
  "Parents Only": "Parents Only",
} as const;

export function NewAnnouncementModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { C } = useGpCampuses();
  const { addNotice } = useExecutive();
  const [title, setTitle] = useState("");
  const [scopeId, setScopeId] = useState("all");
  const [busy, setBusy] = useState(false);
  const [aud, setAud] = useState<keyof typeof AUDIENCE_MAP>("All Roles (Staff & Parents)");
  const [body, setBody] = useState("");
  const [email, setEmail] = useState(true);
  useEffect(() => {
    if (!open) return;
    setTitle("");
    setScopeId("all");
    setAud("All Roles (Staff & Parents)");
    setBody("");
    setEmail(true);
  }, [open]);
  const save = async () => {
    const t = title.trim();
    if (!t) {
      designToast("Announcement title is required.", "error");
      return;
    }
    if (!body.trim()) {
      designToast("Announcement details are required.", "error");
      return;
    }
    if (busy) return;
    const target = scopeId === "all" ? null : C.find((c) => c.id === scopeId);
    if (target === undefined) {
      designToast("Choose the campus again.", "error", "The selected campus is no longer in the list.");
      return;
    }
    const scope = target ? target.name : "All Campuses";
    setBusy(true);
    const { ok, delivery } = await addNotice(
      { campusScope: scope, kind: "Notice", title: t, date: getAppToday(), audience: AUDIENCE_MAP[aud], summary: body.trim() },
      target ? target.id : null,
      email
    );
    setBusy(false);
    if (!ok) return;
    onClose();
    const detail = !delivery
      ? "Shown to " + scope + (email ? " (in-app)." : " (in-app only).")
      : delivery.sent > 0
        ? `Shown to ${scope} · emailed to ${delivery.sent} recipient${delivery.sent === 1 ? "" : "s"}.`
        : delivery.failed > 0
          ? `Shown to ${scope} · email failed for ${delivery.failed} recipient${delivery.failed === 1 ? "" : "s"}.`
          : delivery.attempted > 0
            ? `Shown to ${scope} · ${delivery.attempted} email(s) queued — no provider connected yet.`
            : `Shown to ${scope} (in-app only).`;
    designToast("Announcement published.", "ok", detail);
  };
  return (
    <DesignModal
      open={open}
      onClose={onClose}
      title="Broadcast New Announcement"
      sub="Publish across all campuses or a specific campus with automatic email notification"
      width={540}
      foot={
        <>
          <button type="button" className="btn" onClick={onClose}>
            <Icon name="x" size={15} />
            Cancel
          </button>
          <button type="button" className="btn btn-primary" onClick={save} disabled={busy}>
            {busy ? "Publishing…" : "Publish Announcement"}
          </button>
        </>
      }
    >
      <div className="sg-field">
        <label htmlFor="sg-nt-title">Announcement Title</label>
        <input className="sg-input" id="sg-nt-title" type="text" placeholder="e.g. Winter Break Schedule — Session 2026–27" value={title} onChange={(e) => setTitle(e.target.value)} />
      </div>
      <div className="sg-grid-2" style={{ marginBottom: 14 }}>
        <div className="sg-field" style={{ margin: 0 }}>
          <label htmlFor="sg-nt-scope">Target Campuses</label>
          <Select className="sg-input" id="sg-nt-scope" value={scopeId} onChange={(e) => setScopeId(e.target.value)}>
            <option value="all">All Campuses ({C.length})</option>
            {C.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="sg-field" style={{ margin: 0 }}>
          <label htmlFor="sg-nt-aud">Audience</label>
          <Select className="sg-input" id="sg-nt-aud" value={aud} onChange={(e) => setAud(e.target.value as keyof typeof AUDIENCE_MAP)}>
            <option value="All Roles (Staff & Parents)">All Roles (Staff And Parents)</option>
            <option value="Staff Only">Staff Only</option>
            <option value="Parents Only">Parents Only</option>
          </Select>
        </div>
      </div>
      <div className="sg-field">
        <label htmlFor="sg-nt-body">Announcement Details</label>
        <textarea
          className="sg-input"
          id="sg-nt-body"
          rows={3}
          style={{ height: "auto", padding: "10px 12px", resize: "vertical" }}
          placeholder="Write the full announcement message…"
          value={body}
          onChange={(e) => setBody(e.target.value)}
        />
      </div>
      <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "var(--text-2)", cursor: "pointer" }}>
        <input type="checkbox" id="sg-nt-email" checked={email} onChange={(e) => setEmail(e.target.checked)} style={{ accentColor: "var(--blue)" }} />
        <span>Also email this announcement</span>
      </label>
    </DesignModal>
  );
}

/* ---------- Add Expense (sgOpenAddExpense / sgSavePrincipalExpense) ---------- */
export function AddExpenseModal({ open, onClose, defaultCid }: { open: boolean; onClose: () => void; defaultCid?: string }) {
  const { C } = useGpCampuses();
  const { addExpense } = useExecutive();
  const { session } = useAuth();
  const [cid, setCid] = useState("");
  const [type, setType] = useState<"OpEx" | "CapEx">("OpEx");
  const [cat, setCat] = useState(OPEX_CATS[0]!);
  const [amt, setAmt] = useState("");
  const [date, setDate] = useState(() => getAppToday());
  const [desc, setDesc] = useState("");
  useEffect(() => {
    if (!open) return;
    setCid(defaultCid || C[0]?.id || "");
    setType("OpEx");
    setCat(OPEX_CATS[0]!);
    setAmt("");
    setDate(getAppToday());
    setDesc("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const cats = type === "CapEx" ? CAPEX_CATS : OPEX_CATS;
  const save = () => {
    const amount = Number(amt);
    if (!Number.isInteger(amount) || amount <= 0 || amount > 100_000_000) {
      designToast("Enter a valid expense amount in PKR.", "error", "Whole rupees only, up to PKR 100,000,000.");
      return;
    }
    const c = C.find((x) => x.id === cid);
    addExpense({ campus_id: cid, date: date || getAppToday(), type, cat, desc: desc.trim() || cat + " expense", amount, by: session?.user.name ?? "" });
    onClose();
    designToast("Expense recorded.", "ok", `${usd(amount)} (${type === "CapEx" ? "One-time purchase" : "Running cost"} · ${cat}) added to ${c ? c.name : "campus"}.`);
  };
  return (
    <DesignModal
      open={open}
      onClose={onClose}
      title="Add Expense"
      sub="Record a running cost or a one-time purchase for a campus, in PKR"
      width={520}
      foot={
        <>
          <button type="button" className="btn" onClick={onClose}>
            <Icon name="x" size={15} />
            Cancel
          </button>
          <button type="button" className="btn btn-primary" onClick={save}>
            Save Expense
          </button>
        </>
      }
    >
      <div className="sg-grid-2" style={{ marginBottom: 14 }}>
        <div className="sg-field" style={{ margin: 0 }}>
          <label htmlFor="sg-exp-camp">Campus</label>
          <Select className="sg-input" id="sg-exp-camp" value={cid} onChange={(e) => setCid(e.target.value)}>
            {C.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="sg-field" style={{ margin: 0 }}>
          <label htmlFor="sg-exp-type">Expense Type</label>
          <Select
            className="sg-input"
            id="sg-exp-type"
            value={type}
            onChange={(e) => {
              const t = e.target.value as "OpEx" | "CapEx";
              setType(t);
              setCat((t === "CapEx" ? CAPEX_CATS : OPEX_CATS)[0]!);
            }}
          >
            <option value="OpEx">Running cost</option>
            <option value="CapEx">One-time purchase</option>
          </Select>
          <div className="sm muted" style={{ marginTop: 6 }}>
            {type === "CapEx" ? "Things you buy once and keep: furniture, computers, vehicles." : "Regular day-to-day spending: bills, stationery, repairs."}
          </div>
        </div>
      </div>
      <div className="sg-grid-2" style={{ marginBottom: 14 }}>
        <div className="sg-field" style={{ margin: 0 }}>
          <label htmlFor="sg-exp-cat">Category</label>
          <Select className="sg-input" id="sg-exp-cat" value={cat} onChange={(e) => setCat(e.target.value)}>
            {cats.map((x) => (
              <option key={x} value={x}>
                {amp(x)}
              </option>
            ))}
          </Select>
        </div>
        <div className="sg-field" style={{ margin: 0 }}>
          <label htmlFor="sg-exp-amt">Amount (PKR)</label>
          <input className="sg-input" id="sg-exp-amt" type="number" min={1} step={100} placeholder="e.g. 15000" value={amt} onChange={(e) => setAmt(e.target.value)} />
        </div>
      </div>
      <div className="sg-grid-2" style={{ marginBottom: 14 }}>
        <div className="sg-field" style={{ margin: 0 }}>
          <label htmlFor="sg-exp-date">Date</label>
          <DateField value={date} onChange={(value) => setDate(value)} id="sg-exp-date" />
        </div>
        <div className="sg-field" style={{ margin: 0 }}>
          <label htmlFor="sg-exp-desc">Description</label>
          <input className="sg-input" id="sg-exp-desc" type="text" placeholder="e.g. Generator fuel or lab chairs" value={desc} onChange={(e) => setDesc(e.target.value)} />
        </div>
      </div>
    </DesignModal>
  );
}

/* ---------- Edit Campus Information (sgEditCampusInfo / sgSaveCampusInfo) ---------- */
export function EditCampusModal({ open, onClose, campus }: { open: boolean; onClose: () => void; campus: GpCampus | null }) {
  const { staff, updateCampusInfo } = useExecutive();
  const [v, setV] = useState({ name: "", area: "", status: "Active", email: "", phone: "", head: "" });
  // Fee-collection account printed on this campus's vouchers (database mode). null = still loading.
  const [bank, setBank] = useState<{ name: string; title: string; accountNo: string } | null>(null);
  const campusId = campus?.id;
  useEffect(() => {
    if (!open || !campusId || !isSupabaseConfigured()) return;
    let live = true;
    setBank(null);
    apiFetchCampusBank(campusId)
      .then((b) => live && setBank(b))
      .catch((e: unknown) => live && designToast(e instanceof Error ? e.message : "Could not load the bank account.", "error"));
    return () => {
      live = false;
    };
  }, [open, campusId]);
  useEffect(() => {
    if (!open || !campus) return;
    setV({ name: campus.name, area: campus.area, status: campus.status, email: campus.email, phone: campus.phone, head: campus.head });
  }, [open, campus]);
  if (!campus) return null;
  const people = staff.filter((s) => s.campus_id === campus.id);
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setV((o) => ({ ...o, [k]: e.target.value }));
  const save = async () => {
    const name = v.name.trim();
    if (!name) {
      designToast("Campus name is required.", "error");
      return;
    }
    if (bank) {
      try {
        await apiSaveCampusBank(campus.id, bank);
      } catch (e) {
        designToast(e instanceof Error ? e.message : "Could not save the bank account.", "error");
        return;
      }
    }
    updateCampusInfo(campus.id, {
      name,
      area: v.area.trim(),
      status: v.status as GpCampus["status"],
      email: v.email.trim(),
      phone: v.phone.trim(),
      head: v.head.trim() || campus.head,
    });
    onClose();
    designToast("Campus information updated.", "ok", `${name} saved.`);
  };
  return (
    <DesignModal
      open={open}
      onClose={onClose}
      title="Edit Campus Information"
      sub={`${campus.name} · Update campus details and status`}
      width={540}
      foot={
        <>
          <button type="button" className="btn" onClick={onClose}>
            <Icon name="x" size={15} />
            Cancel
          </button>
          <button type="button" className="btn btn-primary" onClick={() => void save()}>
            Save Campus Info
          </button>
        </>
      }
    >
      <div className="sg-field" style={{ margin: "0 0 14px" }}>
        <label htmlFor="sg-ec-name">Campus Name</label>
        <input className="sg-input" id="sg-ec-name" type="text" value={v.name} onChange={set("name")} />
      </div>
      <div className="sg-grid-2" style={{ marginBottom: 14 }}>
        <div className="sg-field" style={{ margin: 0 }}>
          <label htmlFor="sg-ec-area">Area / Address</label>
          <input className="sg-input" id="sg-ec-area" type="text" value={v.area} onChange={set("area")} />
        </div>
        <div className="sg-field" style={{ margin: 0 }}>
          <label htmlFor="sg-ec-status">Campus Status</label>
          <Select className="sg-input" id="sg-ec-status" value={v.status} onChange={set("status")}>
            <option value="Active">Active</option>
            <option value="Setting Up">Setting Up</option>
          </Select>
        </div>
      </div>
      <div className="sg-grid-2" style={{ marginBottom: 14 }}>
        <div className="sg-field" style={{ margin: 0 }}>
          <label htmlFor="sg-ec-email">Campus Email</label>
          <input className="sg-input" id="sg-ec-email" type="email" value={v.email} onChange={set("email")} />
        </div>
        <div className="sg-field" style={{ margin: 0 }}>
          <label htmlFor="sg-ec-phone">Campus Phone</label>
          <input className="sg-input" id="sg-ec-phone" type="tel" value={v.phone} onChange={set("phone")} />
        </div>
      </div>
      {bank ? (
        <>
          <div className="sg-field" style={{ margin: "0 0 14px" }}>
            <label htmlFor="sg-ec-bank">Fee Voucher Bank And Branch</label>
            <input className="sg-input" id="sg-ec-bank" type="text" placeholder="e.g. HBL, Gulberg Branch" maxLength={120} value={bank.name} onChange={(e) => setBank({ ...bank, name: e.target.value })} />
          </div>
          <div className="sg-grid-2" style={{ marginBottom: 14 }}>
            <div className="sg-field" style={{ margin: 0 }}>
              <label htmlFor="sg-ec-bank-title">Account Title</label>
              <input className="sg-input" id="sg-ec-bank-title" type="text" placeholder="Name on the account" maxLength={120} value={bank.title} onChange={(e) => setBank({ ...bank, title: e.target.value })} />
            </div>
            <div className="sg-field" style={{ margin: 0 }}>
              <label htmlFor="sg-ec-bank-no">Account Number / IBAN</label>
              <input className="sg-input" id="sg-ec-bank-no" type="text" placeholder="Parents pay fees into this account" maxLength={120} value={bank.accountNo} onChange={(e) => setBank({ ...bank, accountNo: e.target.value })} />
            </div>
          </div>
        </>
      ) : null}
      <div className="sg-field" style={{ margin: 0 }}>
        <label htmlFor="sg-ec-head">School Admin / Campus Head</label>
        <Select className="sg-input" id="sg-ec-head" value={v.head} onChange={set("head")}>
          {people.length ? (
            people.map((s) => (
              <option key={s.id} value={s.name}>
                {s.name} ({s.role})
              </option>
            ))
          ) : (
            <option value={campus.head}>{campus.head || "Unassigned"}</option>
          )}
        </Select>
      </div>
    </DesignModal>
  );
}

/* ---------- Staff form (gsForm / gs-save) ---------- */
const ROLE_OPTS: Array<[StaffRoleLabel, string]> = [
  ["School Admin", "School Admin"],
  ["Accountant", "Accountant"],
  ["Teacher", "Teacher"],
];

/** Demo sign-in accounts (design isPersona): editable, never deletable. */
const PERSONA_EMAILS = new Set(Object.values(MOCK_PROFILES).map((p) => p.email.toLowerCase()));
export const isPersona = (s: ExecutiveStaffMember) => PERSONA_EMAILS.has(s.email.toLowerCase());

export function StaffFormDrawer({
  open,
  onClose,
  cid,
  id,
  presetRole,
  onReplace,
}: {
  open: boolean;
  onClose: () => void;
  cid: string;
  id?: string | null;
  presetRole?: StaffRoleLabel;
  /** Database mode: Replace lives in the Campus Admin's Edit drawer, not on the row (owner, 2026-12-29). */
  onReplace?: () => void;
}) {
  const { C } = useGpCampuses();
  const { staff, addStaffMember, updateStaffMember } = useExecutive();
  const guard = useGuard();
  const c = C.find((x) => x.id === cid) || C[0];
  const s = id ? staff.find((x) => x.id === id) ?? null : null;
  const [v, setV] = useState({ name: "", campus: "", role: "Teacher" as StaffRoleLabel, assign: "", email: "", phone: "", status: "Active" as ExecutiveStaffMember["status"] });
  const [err, setErr] = useState("");
  const saving = useRef(false);
  useEffect(() => {
    if (!open || !c) return;
    const hasAdmin = staff.some((x) => x.campus_id === c.id && x.role === "School Admin");
    setV(
      s
        ? { name: s.name, campus: s.campus_id, role: s.role, assign: s.assignment, email: s.email, phone: s.phone, status: s.status }
        : { name: "", campus: c.id, role: presetRole || (hasAdmin ? "Teacher" : "School Admin"), assign: "", email: "", phone: "", status: "Active" }
    );
    setErr("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, cid, id]);
  if (!c) return null;
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setV((o) => ({ ...o, [k]: e.target.value }));
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving.current || !guard()) return;
    const name = v.name.trim(), email = v.email.trim();
    const target = C.find((x) => x.id === v.campus) || c;
    const orig = s ? C.find((x) => x.id === s.campus_id) || c : c;
    if (!name || !email) return setErr("Add a full name and an email address.");
    if (!/^\S+@\S+\.\S+$/.test(email)) return setErr("Enter a valid email address.");
    if (staff.some((x) => x !== s && x.email.toLowerCase() === email.toLowerCase())) return setErr("Another staff member already uses this email.");
    if ((!s || v.phone.trim() !== s.phone) && !isValidPhone(v.phone.trim())) return setErr(PHONE_ERROR);
    if (staff.some((x) => x !== s && x.campus_id === target.id && x.name.toLowerCase() === name.toLowerCase()))
      return setErr(`${target.name} already has a staff member called ${name}.`);
    const assignment = v.assign.trim() || (v.role === "Accountant" ? "Accounts & cashier" : v.role === "School Admin" ? `School Admin · ${target.name}` : "Teacher");
    const rec = { name, role: v.role, assignment, email, phone: v.phone.trim(), status: v.status, campus_id: target.id, campusName: target.name };
    if (s) {
      // Only changed fields are written, so an untouched Status never re-enables a suspended account.
      const patch = Object.fromEntries(Object.entries(rec).filter(([k, x]) => s[k as keyof typeof rec] !== x));
      if (Object.keys(patch).length) updateStaffMember(s.id, patch);
    } else {
      saving.current = true;
      try {
        await addStaffMember(rec);
      } catch (x) {
        return setErr(x instanceof Error ? x.message : "Could not save to the server.");
      } finally {
        saving.current = false;
      }
    }
    onClose();
    designToast(
      s ? "Staff member updated" : "Staff member added",
      "ok",
      `${name} · ${v.role} · ${target.name}${s && target.id !== orig.id ? ` (moved from ${orig.name})` : ""}.`
    );
  };
  const emailLocked = Boolean(s) && isSupabaseConfigured();
  return (
    <DesignDrawer
      open={open}
      onClose={onClose}
      title={s ? "Edit Staff Member" : "Add Staff Member"}
      sub={s ? `${s.name} · ${c.name}` : "Add a School Admin, Accountant, or Teacher to any campus"}
      foot={
        <>
          <button className="btn" onClick={onClose}>
            <Icon name="x" size={15} />
            Cancel
          </button>
          <button className="btn btn-primary" type="submit" form="gs-form">
            <Icon name={s ? "save" : "user-plus"} size={15} />
            {s ? "Save Changes" : "Add Staff Member"}
          </button>
        </>
      }
    >
      <form id="gs-form" noValidate onSubmit={submit}>
        <input type="hidden" name="id" value={s ? s.id : ""} />
        <input type="hidden" name="orig" value={c.id} />
        <div className="form-grid">
          {onReplace && s?.role === "School Admin" ? (
            <div className="field span2">
              <span className="lbl">Someone else to lead this campus?</span>
              <button type="button" className="btn btn-sm" style={{ alignSelf: "flex-start" }} onClick={onReplace}>
                <Icon name="refresh" size={13} />
                Replace Campus Admin
              </button>
            </div>
          ) : null}
          <Field label="Full name" req cls="span2" ic="user">
            <input type="text" name="name" value={v.name} placeholder="e.g. Ms. Sana Riaz" onChange={set("name")} />
          </Field>
          <Field label="Campus" req>
            <Select name="campus" value={v.campus} onChange={set("campus")}>
              {C.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Role" req hint="Select staff role from dropdown.">
            <Select name="role" value={v.role} disabled={Boolean(s) && isSupabaseConfigured()} onChange={(e) => setV((o) => ({ ...o, role: e.target.value as StaffRoleLabel, assign: isSupabaseConfigured() ? "" : o.assign }))}>
              {ROLE_OPTS.map(([val, l]) => (
                <option key={val} value={val}>
                  {l}
                </option>
              ))}
            </Select>
          </Field>
          {!isSupabaseConfigured() ? (
            <Field label="Assignment" cls="span2" ic="briefcase" hint="Classes, subjects or duties shown in the directory.">
              <input type="text" name="assign" value={v.assign} placeholder="e.g. Class One-B · English, Mathematics" onChange={set("assign")} />
            </Field>
          ) : v.role === "Teacher" ? (
            <TeachingPicker campusId={v.campus} value={v.assign} onChange={(assign) => setV((o) => ({ ...o, assign }))} />
          ) : null}
          <Field label="Email" req ic="mail" hint={emailLocked ? "This is the sign-in email and cannot be changed here." : "Must be unique across the school (duplicate emails blocked)."}>
            <input type="email" name="email" readOnly={emailLocked} value={v.email} placeholder={emailPlaceholder()} onChange={set("email")} />
          </Field>
          <Field label="Phone" ic="phone">
            <input type="text" name="phone" value={v.phone} placeholder="+92 3xx xxx xxxx" onChange={set("phone")} />
          </Field>
          {s ? (
            <Field label="Status">
              <Select name="status" value={v.status} onChange={set("status")}>
                <option value="Active">Active</option>
                <option value="On Leave">On Leave</option>
              </Select>
            </Field>
          ) : null}
          {!s ? (
            <div className="info-box span2">
              <Icon name="mail" size={16} />
              <div>
                <b>Login credentials are sent automatically via email.</b>
                <p className="sm muted" style={{ margin: "2px 0 0" }}>
                  A portal sign-in link and temporary password will be emailed to this address as soon as the account is created.
                </p>
              </div>
            </div>
          ) : null}
          <FormError msg={err} cls="span2" />
        </div>
      </form>
    </DesignDrawer>
  );
}

/** App-only: the temporary password is generated server-side and shown once. Mounted once, in the shell, so Add Staff and Replace share it. */
export function StaffCredentialsDrawer() {
  const { lastStaffOnboarding, clearStaffOnboarding: closeCreds } = useExecutive();
  const { activeSchool } = useAuth();
  const loginPath = activeSchool ? `/${activeSchool.slug}/login` : "/login";
  const copy = (label: string, value: string) =>
    navigator.clipboard
      ?.writeText(value)
      .then(() => designToast(`${label} copied`, "ok"))
      .catch(() => designToast("Copy the value below", "warn", value));
  return (
    <DesignDrawer
      open={Boolean(lastStaffOnboarding)}
      onClose={closeCreds}
      title="Staff login credentials"
      sub={lastStaffOnboarding ? `${lastStaffOnboarding.staffName} · ${lastStaffOnboarding.campusName}` : undefined}
      foot={
        <button type="button" className="btn btn-primary" onClick={closeCreds}>
          <Icon name="check" size={15} />
          Done
        </button>
      }
    >
      {lastStaffOnboarding ? (
        <div className="form-grid">
          <div className="form-section span2">Hand these to the staff member</div>
          <div className="field span2">
            <span className="lbl">Login page</span>
            <div className="row" style={{ gap: 8 }}>
              <input className="sg-input" readOnly value={loginPath} style={{ flex: 1 }} />
              <button type="button" className="btn btn-sm" onClick={() => copy("Login page", loginPath)}>
                <Icon name="link" size={13} />
                Copy
              </button>
            </div>
          </div>
          <div className="field span2">
            <span className="lbl">Email</span>
            <div className="row" style={{ gap: 8 }}>
              <input className="sg-input" readOnly value={lastStaffOnboarding.email} style={{ flex: 1 }} />
              <button type="button" className="btn btn-sm" onClick={() => copy("Email", lastStaffOnboarding.email)}>
                <Icon name="mail" size={13} />
                Copy
              </button>
            </div>
          </div>
          <div className="field span2">
            <span className="lbl">Temporary password</span>
            <div className="row" style={{ gap: 8 }}>
              <input className="sg-input" readOnly value={lastStaffOnboarding.tempPassword} style={{ flex: 1 }} />
              <button type="button" className="btn btn-sm" onClick={() => copy("Password", lastStaffOnboarding.tempPassword)}>
                <Icon name="lock" size={13} />
                Copy
              </button>
            </div>
            <span className="hint">
              The staff member can change this password in Account Settings. It is not stored anywhere and cannot be shown again.
            </span>
          </div>
          <div className="span2">
            <span
              style={{ textTransform: "none" }}
              className={`badge ${
                lastStaffOnboarding.emailStatus?.status === "sent"
                  ? "b-Active"
                  : lastStaffOnboarding.emailStatus?.status === "failed"
                    ? "b-Locked"
                    : "b-Grace"
              }`}
            >
              {lastStaffOnboarding.emailStatus?.status === "sent"
                ? `Emailed to ${lastStaffOnboarding.email}`
                : lastStaffOnboarding.emailStatus?.status === "failed"
                  ? `Email failed — share these manually${lastStaffOnboarding.emailStatus.error ? ` (${lastStaffOnboarding.emailStatus.error})` : ""}`
                  : "Email queued — no provider connected yet; share these manually."}
            </span>
          </div>
        </div>
      ) : null}
    </DesignDrawer>
  );
}

/* ---------- Delete staff (A['gs-del'] / gs-delete / gs-undo) ---------- */
/** Runs the design's gs-del pre-checks; returns true when the delete modal may open. */
export function useStaffDeleteCheck() {
  const guard = useGuard();
  const { C } = useGpCampuses();
  return (s: ExecutiveStaffMember) => {
    if (!guard()) return false;
    const c = C.find((x) => x.id === s.campus_id);
    if (isPersona(s)) {
      designToast(`${s.name} is a demo sign-in account`, "info", "Demo logins can be edited but not deleted, so every panel keeps working.");
      return false;
    }
    if (s.role === "School Admin") {
      designToast(`Replace ${s.name} first`, "warn", `Every campus needs a Campus Admin. Open Edit on this admin, choose Replace Campus Admin, then delete if needed.`);
      return false;
    }
    return true;
  };
}

export function StaffDeleteModal({ open, onClose, staffId }: { open: boolean; onClose: () => void; staffId: string | null }) {
  const { staff, deleteStaffMember, restoreStaffMember } = useExecutive();
  const { C } = useGpCampuses();
  const guard = useGuard();
  const [reason, setReason] = useState("Resigned");
  useEffect(() => {
    if (open) setReason("Resigned");
  }, [open]);
  const s = staffId ? staff.find((x) => x.id === staffId) : null;
  if (!s) return null;
  const c = C.find((x) => x.id === s.campus_id);
  const cName = c?.name ?? s.campusName;
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!guard()) return;
    const res = deleteStaffMember(s.id);
    onClose();
    if (!res) return;
    designToast(`${s.name} deleted`, "ok", `${s.role} · ${cName} · ${reason}.`, {
      label: "Undo",
      onClick: () => {
        restoreStaffMember(res.member, res.index);
        designToast("Staff member restored", "info", `${res.member.name} is back at ${cName}.`);
      },
    });
  };
  return (
    <ModalAsDrawerContext.Provider value={false}>
      <DesignModal
        open={open}
        onClose={onClose}
        title="Delete Staff Member?"
        sub={`${s.name} · ${s.role} · ${cName}`}
        width={480}
        foot={
          <>
            <button type="button" className="btn" onClick={onClose}>
              <Icon name="x" size={15} />
              No
            </button>
            <button className="btn btn-danger" type="submit" form="gs-del-form">
              <Icon name="trash" size={15} />
              Yes, Delete
            </button>
          </>
        }
      >
        <form id="gs-del-form" noValidate onSubmit={submit}>
          <input type="hidden" name="c" value={s.campus_id} />
          <input type="hidden" name="id" value={s.id} />
          <div className="danger-box">
            <Icon name="alert" size={18} />
            <div>
              <b>{s.name} loses access to Ilmchain immediately.</b>
              {isSupabaseConfigured() ? <p className="sm" style={{ margin: "4px 0 0" }}>Their salary, payslips and staff attendance records are deleted too.</p> : null}
            </div>
          </div>
          <div className="mt">
            <Field label="Reason">
              <SearchSelect
                name="reason"
                opts={["Resigned", "Contract ended", "Transferred to another school", "Added by mistake"]}
                value={reason}
                onChange={setReason}
              />
            </Field>
          </div>
        </form>
      </DesignModal>
    </ModalAsDrawerContext.Provider>
  );
}

/* ---------- Export Campus Data (EXPORTS.campuses / openExport) ---------- */
export function ExportCampusesModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const schoolName = useAuth().activeSchool?.name ?? "";
  const { C, V } = useGpCampuses();
  const [pick, setPick] = useState(0);
  useEffect(() => {
    if (open) setPick(0);
  }, [open]);
  const opts: Array<{ l: string; h: string; rows: () => Array<Array<string | number>>; file: string }> = [
    {
      l: "Campus Summary",
      h: "One row per campus with every key metric",
      rows: () => [
        ["Campus", "Campus Principal", "Students", "Sections", "Staff", "Attendance Today %", "Term Attendance %", `${curMonth()} Billed`, `${curMonth()} Collected`, "Collection Rate %", "Overdue Students", "Open Complaints"],
        ...C.map((c, i) => {
          const v = V[i]!;
          return [c.name, c.head, v.students, v.sections, v.staff, cvToday(v) ?? "", v.att.term ?? "", v.fees.billed, v.fees.collected, v.fees.billed ? cvRate(v) : "", v.fees.overdue, cvOpen(v)];
        }),
      ],
      file: `campus-summary-${thisMonth()}.csv`,
    },
    {
      l: "Expenses By Campus",
      h: "Every running cost and one-time purchase, tagged with its campus",
      rows: () => [["Campus", "Date", "Type", "Category", "Item", "Amount (PKR)"], ...C.flatMap((c, i) => V[i]!.expenses.map((x) => [c.name, x.date, x.type, x.cat, x.desc, x.amount]))],
      file: "campus-expenses.csv",
    },
    {
      l: "Complaints By Campus",
      h: "Complaints and feedback with their status",
      rows: () => [["Campus", "Ref", "Subject", "From", "Type", "Status", "Date"], ...C.flatMap((c, i) => V[i]!.complaints.map((x) => [c.name, issueRef(x.id), x.subject, x.source, x.type, x.status, x.date]))],
      file: "campus-complaints.csv",
    },
  ];
  const go = () => {
    const o = opts[pick]!;
    const rows = o.rows();
    downloadCSV(o.file, rows);
    const n = rows.length - 1;
    designToast("Report exported", "ok", `${o.file} · ${n} row${n === 1 ? "" : "s"}`);
    onClose();
  };
  return (
    <DesignModal
      open={open}
      onClose={onClose}
      title="Export Campus Data"
      sub={`${schoolName} · all campuses`}
      width={520}
      foot={
        <>
          <button className="btn" onClick={onClose}>
            <Icon name="x" size={15} />
            Cancel
          </button>
          <button className="btn btn-primary" onClick={go}>
            <Icon name="download" size={15} />
            Export
          </button>
        </>
      }
    >
      <div className="ex-opts">
        {opts.map((o, i) => {
          const n = o.rows().length - 1;
          return (
            <label className="ex-opt" key={o.l}>
              <input type="radio" name="ex" value={i} checked={pick === i} onChange={() => setPick(i)} />
              <span className="ex-dot" />
              <span className="ex-t">
                <b>{o.l}</b>
                <small>
                  {o.h} · {n} row{n === 1 ? "" : "s"}
                </small>
              </span>
              <span className="ex-f">
                <Icon name="file" size={13} />
                CSV
              </span>
            </label>
          );
        })}
      </div>
      <p className="sm muted mt">Files open in Excel, Google Sheets or Numbers.</p>
    </DesignModal>
  );
}


/* ---------- Replace Campus Admin (gsReplaceForm / gs-replace-save) ---------- */
export function ReplaceAdminModal({ open, onClose, cid }: { open: boolean; onClose: () => void; cid: string | null }) {
  const { staff, replaceCampusAdmin } = useExecutive();
  const [busy, setBusy] = useState(false);
  const { C } = useGpCampuses();
  const guard = useGuard();
  const c = C.find((x) => x.id === cid) ?? null;
  const a = c ? staff.find((x) => x.campus_id === c.id && x.role === "School Admin") ?? null : null;
  const others = c && a ? staff.filter((x) => x.campus_id === c.id && x.id !== a.id) : [];
  const [mode, setMode] = useState<"promote" | "new">("promote");
  const [pid, setPid] = useState("");
  const [nname, setNname] = useState("");
  const [nemail, setNemail] = useState("");
  const [prev, setPrev] = useState("Teacher");
  const [err, setErr] = useState("");
  useEffect(() => {
    if (!open) return;
    setMode(others.length ? "promote" : "new");
    setPid(others[0]?.id ?? "");
    setNname("");
    setNemail("");
    setPrev("Teacher");
    setErr("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, cid]);
  if (!c || !a) return null;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !guard()) return;
    let nId: string | undefined;
    let create: Omit<ExecutiveStaffMember, "id" | "school_id"> | undefined;
    let nName = "";
    if (mode === "promote") {
      const n = others.find((x) => x.id === pid);
      if (!n) return setErr("Choose who becomes the Campus Admin.");
      if (isPersona(n)) return setErr(`${n.name} is a demo sign-in account and keeps their current role.`);
      nId = n.id;
      nName = n.name;
    } else {
      const nm = nname.trim(), em = nemail.trim();
      if (!nm || !/^\S+@\S+\.\S+$/.test(em)) return setErr("Add the new Campus Admin’s full name and a valid email.");
      if (staff.some((x) => x.email.toLowerCase() === em.toLowerCase())) return setErr("Another staff member already uses this email.");
      nName = nm;
      create = { name: nm, email: em, phone: "", status: "Active", role: "School Admin", assignment: `Campus Principal · ${c.name}`, campus_id: c.id, campusName: c.name };
    }
    setBusy(true);
    const ok = await replaceCampusAdmin({ previousId: a.id, promoteId: nId, create, assignment: `Campus Principal · ${c.name}`, previous: prev as "Teacher" | "Accountant" | "remove" });
    setBusy(false);
    onClose();
    if (!ok) return;
    designToast(
      "Campus Admin replaced",
      "ok",
      `${nName} now leads ${c.name}. ${a.name} ${prev === "remove" ? "was removed from staff" : `stays on as ${prev === "Accountant" ? "an Accountant" : "a Teacher"}`}.`
    );
  };
  return (
    <DesignModal
      open={open}
      onClose={onClose}
      title="Replace Campus Admin"
      sub={`${c.name} · currently ${a.name}`}
      width={560}
      foot={
        <>
          <button className="btn" onClick={onClose}>
            <Icon name="x" size={15} />
            Cancel
          </button>
          <button className="btn btn-primary" type="submit" form="gs-rep-form" disabled={busy}>
            <Icon name="refresh" size={15} />
            Replace Campus Admin
          </button>
        </>
      }
    >
      <form id="gs-rep-form" noValidate onSubmit={submit}>
        <input type="hidden" name="c" value={c.id} />
        <input type="hidden" name="mode" value={mode} />
        <div className="form-grid">
          <div className="field span2">
            <span className="lbl">New Campus Admin</span>
            <div className="segx " style={{ "--n": 2, "--i": mode === "promote" ? 0 : 1 } as React.CSSProperties}>
              <span className="segx-thumb" />
              <button type="button" className={mode === "promote" ? "on" : ""} aria-pressed={mode === "promote"} onClick={() => setMode("promote")}>
                <Icon name="users" size={13} />
                Promote Existing Staff
              </button>
              <button type="button" className={mode === "new" ? "on" : ""} aria-pressed={mode === "new"} onClick={() => setMode("new")}>
                <Icon name="user-plus" size={13} />
                Add A New Person
              </button>
            </div>
          </div>
          <div className="span2 gs-m-promote" hidden={mode !== "promote"}>
            {others.length ? (
              <Field label="Staff member">
                <Select name="pid" value={pid} onChange={(e) => setPid(e.target.value)}>
                  {others.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} · {s.role}
                    </option>
                  ))}
                </Select>
              </Field>
            ) : null}
          </div>
          <div className="span2 gs-m-new form-grid" hidden={mode !== "new"}>
            <Field label="Full name">
              <input type="text" name="nname" placeholder="e.g. Ms. Sana Riaz" value={nname} onChange={(e) => setNname(e.target.value)} />
            </Field>
            <Field label="Email">
              <input type="email" name="nemail" placeholder={emailPlaceholder()} value={nemail} onChange={(e) => setNemail(e.target.value)} />
            </Field>
          </div>
          <Field label={`What happens to ${a.name}`} cls="span2">
            <Select name="prev" value={prev} onChange={(e) => setPrev(e.target.value)}>
              <option value="Teacher">Stays on staff as a Teacher</option>
              <option value="Accountant">Stays on staff as an Accountant</option>
              <option value="remove">Leaves the school (removed)</option>
            </Select>
          </Field>
          <FormError msg={err} cls="span2" />
        </div>
      </form>
    </DesignModal>
  );
}

/** Design gs-replace pre-check: the demo School Admin login is never replaced. */
export function useReplaceCheck() {
  const guard = useGuard();
  const { staff } = useExecutive();
  return (cid: string) => {
    if (!guard()) return false;
    const a = staff.find((x) => x.campus_id === cid && x.role === "School Admin");
    if (!a) return false;
    if (isPersona(a)) {
      designToast(`${a.name} is the demo Campus Admin login`, "info", "Replacing her would sign the Campus Admin panel out — edit her details instead, or replace the admin of another campus.");
      return false;
    }
    return true;
  };
}

/* ---------- Issue detail + School Owner reply (sgOpenIssueDetail / sgSaveIssueReply) ---------- */
export function IssueDetailDrawer({ open, onClose, issueId, toExec }: { open: boolean; onClose: () => void; issueId: string | null; toExec?: boolean }) {
  const { issues, updateIssue } = useExecutive();
  const execName = useAuth().session?.user.name ?? "";
  const { C } = useGpCampuses();
  const k = issueId ? issues.find((x) => x.id === issueId) ?? null : null;
  const [st, setSt] = useState("Open");
  const [text, setText] = useState("");
  const [notify, setNotify] = useState(true);
  const [sending, setSending] = useState(false);
  useEffect(() => {
    if (!open || !k) return;
    setSt(k.status);
    setText(k.response || "");
    setNotify(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, issueId]);
  if (!k) return null;
  const c = C.find((x) => x.id === k.campus_id);
  const cat = k.type || "Complaint";
  const statusKind = k.status === "Resolved" ? "green" : k.status === "In Review" ? "blue" : "amber";
  const send = async () => {
    const reply = text.trim();
    if (!reply) {
      designToast("Enter a response before sending.", "error");
      return;
    }
    if (sending) return;
    setSending(true);
    const delivery = await updateIssue(k.id, { status: st as typeof k.status, response: reply, notify });
    setSending(false);
    onClose();
    const emailNote = !delivery
      ? ""
      : delivery.status === "sent"
        ? " · Email sent to the reporter."
        : delivery.status === "failed"
          ? " · Email to the reporter failed."
          : " · Email queued (no provider connected yet).";
    designToast("Response sent.", "ok", `Issue ${issueRef(k.id)} updated to ${st}.${emailNote}`);
  };
  return (
    <DesignDrawer
      open={open}
      onClose={onClose}
      title={`Issue Details · ${issueRef(k.id)}`}
      sub={`${c?.name ?? k.campusName} · ${cat}`}
      foot={
        <>
          <button type="button" className="btn" onClick={onClose}>
            <Icon name="x" size={15} />
            Close
          </button>
          <button type="button" className="btn btn-primary" onClick={send} disabled={sending}>
            {sending ? "Sending…" : "Send Response"}
          </button>
        </>
      }
    >
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 14 }}>
        <span className={`badge b-${statusKind}`}>{k.status}</span>
        <span className={`pill ${cat === "Complaint" ? "st-Locked" : cat === "Suggestion" ? "st-Grace" : "st-Active"}`} style={{ height: 22, fontSize: 11 }}>
          {cat}
        </span>
        {toExec ? (
          <span className="pill st-Locked" style={{ height: 22, fontSize: 11 }}>
            Reported To School Owner
          </span>
        ) : null}
      </div>
      <div className="sg-boundary-grid" style={{ marginTop: 0, marginBottom: 16 }}>
        <div className="sg-boundary-item">
          <span>Reported By</span>
          <b>{k.reporterName}</b>
        </div>
        <div className="sg-boundary-item">
          <span>Role</span>
          <b>{k.reporterRole}</b>
        </div>
        <div className="sg-boundary-item">
          <span>Category</span>
          <b>{cat}</b>
        </div>
        <div className="sg-boundary-item">
          <span>Campus</span>
          <b>
            {c?.name ?? k.campusName}
          </b>
        </div>
      </div>
      <div style={{ padding: "14px 16px", border: "1px solid var(--border)", borderRadius: 10, background: "var(--fill-2)", marginBottom: 16 }}>
        <div className="sm muted" style={{ textTransform: "uppercase", letterSpacing: ".04em", fontWeight: 700, marginBottom: 6 }}>
          Issue Detail
        </div>
        <p style={{ margin: 0, fontSize: "13.5px", color: "var(--text)", lineHeight: 1.6 }}>{k.detail || k.subject}</p>
      </div>
      {k.response ? (
        <div style={{ padding: "12px 14px", borderRadius: 10, background: "var(--blue-soft)", borderLeft: "3px solid var(--blue)", marginBottom: 16 }}>
          <div className="sm strong" style={{ color: "var(--navy)", marginBottom: 4 }}>
            {["Previous Response", ...(k.responseBy ? [k.responseBy, k.responseRole] : isSupabaseConfigured() ? [] : [execName, "School Owner"]), k.responseAt ? fdate(k.responseAt) : ""].filter(Boolean).join(" · ")}
          </div>
          <div style={{ fontSize: 13, color: "var(--text)" }}>{k.response}</div>
        </div>
      ) : null}
      <div className="sg-field">
        <label htmlFor="sg-ir-status">Update Issue Status</label>
        <Select className="sg-input" id="sg-ir-status" value={st} onChange={(e) => setSt(e.target.value)}>
          <option value="Open">Open</option>
          <option value="In Review">In Review</option>
          <option value="Resolved">Resolved</option>
        </Select>
      </div>
      <div className="sg-field">
        <label htmlFor="sg-ir-text">School Owner Response</label>
        <textarea
          className="sg-input"
          id="sg-ir-text"
          rows={4}
          style={{ height: "auto", padding: "10px 12px", resize: "vertical" }}
          placeholder="Write your response or instructions for the campus…"
          maxLength={2000}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <div className="sm muted" style={{ textAlign: "right", marginTop: 4 }}>{text.length}/2000</div>
      </div>
      <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "12.5px", color: "var(--text-2)", cursor: "pointer" }}>
        <input type="checkbox" id="sg-ir-email" checked={notify} onChange={(e) => setNotify(e.target.checked)} style={{ accentColor: "var(--blue)" }} />
        <span>Notify reporter via email</span>
      </label>
    </DesignDrawer>
  );
}
