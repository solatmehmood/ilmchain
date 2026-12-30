"use client";

/**
 * School Admin overlays — DOM ports of school-admin-locked.html openStudent / studentForm / staffForm /
 * classForm / A['edit-policy'|'edit-profile'|'edit-session'|'add-event'|'del-staff'] /
 * expenseForm / openExpense / sgOpenAdminIssue / openTest / openOnline / openPtm / openFamilyForm /
 * openExport('students'). Every overlay renders as the right-side drawer (DesignModal → DesignDrawer).
 * Writes use the admin store where an action exists; otherwise session-only `ext` (never persisted).
 */

import { EVENT_TYPES, isOffType, type EventType } from "@/lib/calendar/offDays";
import { DateField } from "@/components/design/CalendarFilter";
import { sameTime } from "@/lib/utils/paperSlot";
import { Select } from "@/components/design/Select";
import { formatTeachingAssignment, parseTeachingFromAssignment } from "@/lib/services/teaching";
import { TopicPicker } from "@/components/schedule/TopicPicker";
import { shortRef } from "@/lib/utils/shortRef";
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { DesignDrawer, DesignModal, Field, FormError, ModalAsDrawerContext } from "@/components/design/kit";
import { ConfirmPopup } from "@/components/design/ConfirmPopup";
import { Icon } from "@/components/design/Icon";
import { SearchSelect } from "@/components/design/SearchSelect";
import { designToast } from "@/lib/design/toasts";
import { compressImageFile } from "@/lib/utils/imageCompression";
import { addDays, fdate, minTodayIso, monthLabel } from "@/lib/design/charts";
import { crestSVG } from "@/lib/design/markup";
import { useAuth } from "@/components/auth/AuthProvider";
import { useAdminUi, useAdminView, type AdOverlay, type AdPtm } from "@/components/admin/adminUi";
import { AdRoleBadge, Person, WEEKDAY, amp, dlCSV, money } from "@/components/admin/adKit";
import { cTotal } from "@/components/admin/AdminOverview";
import { cBal, cStatus } from "@/components/admin/StudentsAdmissionsView";
import { ImportStudentsModal } from "@/components/admin/ImportStudentsModal";
import { ParentLoginButton } from "@/components/admin/ParentLogins";
import { CAT_IC, CAPEX_CATS } from "@/components/admin/ExpensesAssetsView";
import { OTHER_KIND, TEST_KINDS, useTests } from "@/components/admin/TestScheduleView";
import { OcBadge, PlatIc } from "@/components/admin/OnlineClassesView";
import { Av } from "@/components/admin/SiblingLinksView";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { Badge } from "@/components/design/kit";
import { apiFetchOneStudentAttendance } from "@/lib/services/adminApi";
import { PHONE_ERROR, isValidPhone } from "@/lib/utils/phone";
import { DEMO_NOW, OC_DUR, ocDur, ocHost, ocSum, t12, to24, toMin } from "@/components/admin/adDerive";
import type { CampusExpense, CampusStaffMember } from "@/lib/services/adminStore";
import type { FeeDiscountType } from "@/lib/types/domain";

type V = ReturnType<typeof useAdminView>;

/** Wraps an async submit handler so a second click while the first is still waiting does nothing. */
function useOnce(fn: () => Promise<unknown>) {
  const busy = useRef(false);
  return async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      await fn();
    } finally {
      busy.current = false;
    }
  };
}
const OPEX_CATS = ["Electricity", "Internet", "Kitchen & Supplies", "Water", "Stationery", "Maintenance & Repairs", "Transport Fuel"];
const SUBJECTS = ["English", "Mathematics", "Science", "Urdu", "Social Studies", "Computer Science"];
const TEST_SUBJ: Record<string, string[]> = { "Nursery-A": ["English", "Mathematics", "Urdu"], "Prep-A": ["English", "Mathematics", "Urdu", "Science"], "Class One-A": SUBJECTS };
/** Design FIELD_IC: icon shown inside .inp-wrap for <input name=…>. */
export const FIELD_IC: Record<string, string> = {
  lab: "wallet", name: "user", guardian: "user", email: "mail", admin: "mail", phone: "phone", dob: "calendar", admitted: "calendar", date: "calendar", due: "calendar", start: "calendar", end: "calendar", next: "calendar",
  amount: "wallet", room: "door", city: "pin", address: "pin", location: "pin", vendor: "building", invoice: "file", ref: "file", title: "edit", desc: "edit", subject: "edit", assign: "briefcase",
  students: "users", cap: "users", qty: "layers", life: "clock", method: "card", who: "info", tuition: "wallet", activity: "wallet", computer: "wallet", lateFine: "wallet", sibling: "award", merit: "award", staff: "award", confirm: "shield",
};
const pad = (n: number, w = 2) => String(n).padStart(w, "0");
const dow = (iso: string) => new Date(`${iso}T00:00:00`).getDay();
const fromMin = (m: number) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;

/* ---------- form primitives (design field / fieldDiv / sel / fseg) — exported for the other school roles' overlays ---------- */
type InpProps = React.InputHTMLAttributes<HTMLInputElement> & { name: string };
/** Design field(label, `<input …>`): input wrapped with its FIELD_IC icon (lock when readonly). */
export function FI({ label, req, cls, hint, ...p }: InpProps & { label: React.ReactNode; req?: boolean; cls?: string; hint?: React.ReactNode }) {
  const ic = FIELD_IC[p.name] && !["hidden", "checkbox", "radio"].includes(String(p.type)) ? (p.readOnly ? "lock" : FIELD_IC[p.name]) : undefined;
  if (p.type === "date")
    return (
      <Field label={label} req={req} cls={cls} hint={hint} div>
        <DateField
          name={p.name}
          req={req}
          min={p.min as string | undefined}
          max={p.max as string | undefined}
          value={String(p.value ?? "")}
          onChange={(value) => p.onChange?.({ target: { value, name: p.name } } as React.ChangeEvent<HTMLInputElement>)}
        />
      </Field>
    );
  return (
    <Field label={label} req={req} cls={cls} hint={hint} ic={ic}>
      <input {...p} />
    </Field>
  );
}
export function Sel({
  name,
  id,
  opts,
  value,
  onChange,
  disabled,
  className,
  style,
  "aria-label": ariaLabel,
}: {
  name?: string;
  id?: string;
  opts: Array<string | [string, string]>;
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
  className?: string;
  style?: React.CSSProperties;
  "aria-label"?: string;
}) {
  return (
    <SearchSelect
      name={name}
      id={id}
      opts={opts}
      value={value}
      onChange={onChange}
      disabled={disabled}
      className={className}
      style={style}
      aria-label={ariaLabel}
      formatLabel={amp}
    />
  );
}
export function FSeg({ name, opts, cur, onPick, labels }: { name: string; opts: string[]; cur: string; onPick: (v: string) => void; labels?: Record<string, string> }) {
  return (
    <>
      <input type="hidden" name={name} value={cur} />
      <div className="seg" data-fseg={name}>
        {opts.map((v) => (
          <button type="button" key={v} className={v === cur ? "on" : ""} onClick={() => onPick(v)}>
            {labels?.[v] ?? v}
          </button>
        ))}
      </div>
    </>
  );
}
export const CancelBtn = ({ onClick, label = "Cancel" }: { onClick: () => void; label?: string }) => (
  <button className="btn" onClick={onClick}>
    <Icon name="x" size={15} />
    {label}
  </button>
);
/** Design formError() — shared kit `FormError` (message, `.show` replay, scroll, `.invalid` marks). */
export const FormErr = FormError;
const DirtyNote = ({ id, show }: { id: string; show: boolean }) => (
  <span className="left dirty-note" id={id} hidden={!show}>
    <Icon name="clock" size={14} />
    Unsaved changes
  </span>
);
/** Design data-track: Save stays disabled until a value differs from the opening snapshot. */
function useTracked<T>(init: T): [T, React.Dispatch<React.SetStateAction<T>>, boolean] {
  const [v, setV] = useState(init);
  const first = useRef(JSON.stringify(init));
  return [v, setV, JSON.stringify(v) !== first.current];
}

/* ======================================================================== */

function AdminOverlaySwitch() {
  const { overlay, close } = useAdminUi();
  const [last, setLast] = useState<AdOverlay>(null);
  useEffect(() => {
    if (overlay) setLast(overlay);
  }, [overlay]);
  const o = overlay ?? last;
  if (!o) return null;
  const p = { open: !!overlay, onClose: close };
  const k = JSON.stringify(o) + (overlay ? "" : "-x");
  switch (o.kind) {
    case "student":
      return <StudentDrawer key={JSON.stringify(o)} id={o.id} {...p} />;
    case "edit-student":
      return <StudentForm key={k} id={o.id} {...p} />;
    case "add-student":
      return <StudentForm key={k} {...p} />;
    case "import-students":
      return <ImportStudentsModal key={k} {...p} />;
    case "add-staff":
      return <StaffForm key={k} {...p} />;
    case "edit-staff":
      return <StaffForm key={k} id={o.id} {...p} />;
    case "del-staff":
      return <DelStaff key={k} id={o.id} {...p} />;
    case "add-class":
      return <ClassForm key={k} {...p} />;
    case "edit-class":
      return <ClassForm key={k} id={o.id} {...p} />;
    case "del-class":
      return <DelClass key={k} id={o.id} {...p} />;
    case "rules":
      return <PolicyForm key={k} {...p} />;
    case "edit-profile":
      return <ProfileForm key={k} {...p} />;
    case "edit-session":
      return <SessionForm key={k} {...p} />;
    case "add-event":
      return <EventForm date={o.date} key={k} {...p} />;
    case "add-expense":
    case "add-asset":
      return <ExpenseForm key={k} capex={o.kind === "add-asset"} {...p} />;
    case "expense":
      return <ExpenseDrawer key={k} id={o.id} {...p} />;
    case "complaint":
      return <IssueDrawer key={k} id={o.id} {...p} />;
    case "add-test":
      return <TestForm key={k} {...p} />;
    case "test":
      return <TestOpen key={k} id={o.id} {...p} />;
    case "online":
      return <OnlineDrawer key={k} id={o.id} {...p} />;
    case "add-ptm":
      return <PtmForm key={k} {...p} />;
    case "edit-ptm":
      return <PtmForm key={k} id={o.id} {...p} />;
    case "add-family":
      return <FamilyForm key={k} pre={o.ids ?? []} {...p} />;
    case "edit-family":
      return <FamilyForm key={k} fid={o.id} pre={[]} {...p} />;
    case "export-students":
      return <ExportStudents key={k} {...p} />;
    default:
      return null;
  }
}
type OP = { open: boolean; onClose: () => void };

/* ---------- student profile drawer (openStudent / studentPanel) ---------- */
function StudentDrawer({ id, open, onClose }: OP & { id: string }) {
  const v = useAdminView();
  const { open: openO } = useAdminUi();
  const s = v.students.find((x) => x.id === id);
  const [tab, setTab] = useState("profile");
  const tabsRef = useRef<HTMLDivElement | null>(null);
  // Supabase mode keeps only recent challans in memory; the fee tab loads this student's whole history.
  const { ensureStudentChallans, challanEpoch } = v;
  useEffect(() => {
    if (open && tab === "fees") void ensureStudentChallans(id);
  }, [open, tab, id, ensureStudentChallans, challanEpoch]);
  useLayoutEffect(() => {
    const on = tabsRef.current?.querySelector<HTMLElement>(".dtab.on"), ink = tabsRef.current?.querySelector<HTMLElement>(".dtab-ink");
    if (!on || !ink) return;
    ink.style.left = `${on.offsetLeft}px`;
    ink.style.width = `${on.offsetWidth}px`;
  });
  // Supabase mode reads this student's own marks; the list is empty while loading or in mock mode.
  const [marks, setMarks] = useState<Array<{ date: string; status: string }> | null>(null);
  const dbId = s?.dbId;
  useEffect(() => {
    setMarks(null);
    if (!open || tab !== "attendance" || !dbId || !isSupabaseConfigured()) return;
    let live = true;
    apiFetchOneStudentAttendance(dbId).then((m) => live && setMarks(m)).catch(() => live && designToast("Attendance could not be loaded.", "warn"));
    return () => {
      live = false;
    };
  }, [open, tab, dbId]);
  if (!s) return null;
  const tabs = ([["profile", "user", "Profile"], v.feat("attendance") && ["attendance", "check", "Attendance"], v.feat("fees") && ["fees", "wallet", "Fees"]].filter(Boolean) as string[][]);
  const cls = v.classes.find((c) => v.classLabel(c) === s.className);
  const sibs = s.familyId ? v.students.filter((x) => x.familyId === s.familyId && x.id !== s.id) : [];
  let panel: React.ReactNode;
  if (tab === "attendance") {
    panel = (
      <>
        <div className="att-boxes">
          {[["P", "Present"], ["A", "Absent"], ["L", "Late"], ["Lv", "Leave"]].map(([k, l]) => (
            <div className={`box ${k}`} key={k}>
              <b>{isSupabaseConfigured() ? (marks ? marks.filter((m) => m.status === l).length : "—") : 0}</b>
              <span>{l}</span>
            </div>
          ))}
        </div>
        <div className="row-between mt">
          <span className="sm sec">Attendance rate since {marks?.length ? fdate(marks[marks.length - 1].date) : "01 Oct"}</span>
          <strong>{s.attendancePct != null ? `${s.attendancePct}%` : "—"}</strong>
        </div>
        <div className={`bar mt-s ${(s.attendancePct ?? 0) >= 90 ? "ok" : (s.attendancePct ?? 0) >= 80 ? "" : "warn"}`}>
          <span style={{ width: `${s.attendancePct || 0}%` }} />
        </div>
        <div className="dsec-h" style={{ marginTop: 22 }}>
          <span className="lbl-i">
            <Icon name="calendar" size={13} />
            Last 10 school days
          </span>
        </div>
        <table className="mini-tbl">
          <tbody>
            {marks?.slice(0, 10).map((m) => (
              <tr key={m.date}>
                <td className="nw">{fdate(m.date)}</td>
                <td className="sec">{WEEKDAY[dow(m.date)]}</td>
                <td className="r">
                  <Badge>{m.status}</Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </>
    );
  } else if (tab === "fees") {
    const chs = v.challans.filter((c) => c.student_id === s.id).sort((x, y) => y.month.localeCompare(x.month)), bal = chs.reduce((t, c) => t + cBal(c), 0);
    panel = (
      <>
        <div className="box row-between">
          <span className="row sec" style={{ gap: 8 }}>
            <Icon name="wallet" size={15} />
            Outstanding balance
          </span>
          <strong style={{ fontSize: 16, color: bal ? "var(--red-tx)" : "var(--green-tx)" }}>{money(bal)}</strong>
        </div>
        <table className="mini-tbl mt">
          <tbody>
            {chs.length ? (
              chs.map((c) => {
                const st = cStatus(c);
                return (
                  <tr key={c.id}>
                    <td>
                      <span className="row" style={{ gap: 7, flexWrap: "nowrap" }}>
                        <Icon name="receipt" size={13} />
                        <span>{monthLabel(c.month)}</span>
                      </span>
                      <span className="cell-sub mono">{shortRef(c.id)}</span>
                    </td>
                    <td className="r strong">{money(cTotal(c))}</td>
                    <td className="r sec nw">{cBal(c) ? `Bal ${money(cBal(c))}` : "Settled"}</td>
                    <td className="r">
                      <span className={`badge b-${st === "Paid" ? "green" : st === "Partial" ? "amber" : st === "Overdue" ? "red" : "blue"}`}>{st}</span>
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td className="muted">No challans yet.</td>
              </tr>
            )}
          </tbody>
        </table>
        <p className="sm muted mt-s">Discount: {s.discount}. Payments are recorded by the Accountant.</p>
      </>
    );
  } else {
    panel = (
      <>
        <div className="profile-head">
          <Av name={s.name} cls="lg" />
          <div>
            <h3>{s.name}</h3>
            <div className="sm muted">
              {s.id} · {s.className} · Roll {pad(s.roll)}
            </div>
            <div className="chips">
              <span className="chip">
                <Icon name="user" size={11} />
                {" "}{s.gender || "—"}
              </span>
              {s.dob ? <span className="chip">{Math.max(0, Math.floor((Date.parse(v.today) - Date.parse(s.dob)) / 31_557_600_000))} years</span> : null}
              {s.discount !== "None" ? (
                <span className="chip accent">
                  <Icon name="award" size={11} />
                  {" "}
                  {s.discount}
                </span>
              ) : null}
            </div>
          </div>
        </div>
        <section className="dsec">
          <div className="dsec-h">
            <span className="lbl-i">
              <Icon name="user" size={13} />
              Student
            </span>
          </div>
          <dl className="kv">
            <dt>
              <Icon name="calendar" size={13} />
              Date of birth
            </dt>
            <dd>{s.dob ? fdate(s.dob) : "—"}</dd>
            <dt>
              <Icon name="grid" size={13} />
              Class
            </dt>
            <dd>
              {s.className} · class teacher {cls?.teacher || "—"}
            </dd>
            <dt>
              <Icon name="flag" size={13} />
              Admitted
            </dt>
            <dd>{s.admittedOn ? fdate(s.admittedOn) : s.admittedMonth ? monthLabel(s.admittedMonth) : "—"}</dd>
            <dt>
              <Icon name="pin" size={13} />
              Address
            </dt>
            <dd>{s.address || "—"}</dd>
          </dl>
        </section>
        <section className="dsec">
          <div className="dsec-h">
            <span className="lbl-i">
              <Icon name="users" size={13} />
              Guardian
            </span>
          </div>
          <div className="contact-card">
            <Av name={s.guardianName} />
            <div>
              <div className="cell-title">{s.guardianName}</div>
              <div className="cell-sub">{s.relation || "Guardian"} · {s.guardianPhone}</div>
              <div className="cell-sub">{s.guardianEmail || "—"}</div>
            </div>
            <div className="acts">
              <a className="btn btn-sm" href={`tel:${s.guardianPhone.replace(/\s/g, "")}`}>
                <Icon name="phone" size={14} />
                Call
              </a>
              <ParentLoginButton studentId={s.id} />
              {s.guardianEmail ? (
                <a className="btn btn-sm" href={`mailto:${s.guardianEmail}`}>
                  <Icon name="mail" size={14} />
                  Email
                </a>
              ) : (
                <button type="button" className="btn btn-sm" disabled>
                  <Icon name="mail" size={14} />
                  Email
                </button>
              )}
            </div>
          </div>
        </section>
        {v.feat("siblings") ? (
          !s.familyId ? (
            <section className="dsec">
              <div className="dsec-h">
                <span className="lbl-i">
                  <Icon name="link" size={13} />
                  Family
                </span>
              </div>
              <div className="fam-none">
                <span>No linked siblings. Link brothers or sisters so their parent uses one login.</span>
                <button type="button" className="btn btn-sm" onClick={() => openO({ kind: "add-family", ids: [s.id] })}>
                  <Icon name="link" size={13} />
                  Link sibling
                </button>
              </div>
            </section>
          ) : (
            <section className="dsec">
              <div className="dsec-h">
                <span className="lbl-i">
                  <Icon name="link" size={13} />
                  Family · {s.familyId}
                </span>
                <button type="button" className="btn btn-sm" onClick={() => openO({ kind: "edit-family", id: s.familyId! })}>
                  <Icon name="edit" size={13} />
                  Manage
                </button>
              </div>
              <div className="fam-acct-box">
                <Av name={s.guardianName} />
                <div>
                  <b>{s.guardianName}</b>
                  <span>Guardian · one login for {sibs.length + 1} children</span>
                  <span className="mono sm">—</span>
                </div>
              </div>
              <div className="sib-list">
                {sibs.map((k) => (
                  <button className="sib" key={k.id} onClick={() => openO({ kind: "student", id: k.id })}>
                    <Av name={k.name} />
                    <span>
                      <b>{k.name}</b>
                      <small>
                        {k.className} · {k.id}
                      </small>
                    </span>
                    <Icon name="arrow" size={14} />
                  </button>
                ))}
              </div>
            </section>
          )
        ) : null}
      </>
    );
  }
  return (
    <DesignDrawer
      open={open}
      onClose={onClose}
      title="Student profile"
      icon="user"
      sub={`${s.id} · ${s.className} · admitted ${s.admittedOn ? fdate(s.admittedOn) : s.admittedMonth ? monthLabel(s.admittedMonth) : "—"}`}
      foot={
        <>
          <button className="btn" onClick={onClose}>
            <Icon name="x" size={15} />
            Close
          </button>
          <button type="button" className="btn btn-primary" disabled={!isSupabaseConfigured() || !s.dbId} onClick={() => openO({ kind: "edit-student", id: s.id })}>
            <Icon name="edit" size={15} />
            Edit details
          </button>
        </>
      }
    >
      <div className="dtabs" role="tablist" ref={tabsRef}>
        {tabs.map(([kk, ic, l]) => (
          <button className={`dtab ${tab === kk ? "on" : ""}`} key={kk} onClick={() => setTab(kk!)} role="tab">
            <Icon name={ic!} size={15} />
            {l}
          </button>
        ))}
        <span className="dtab-ink" />
      </div>
      <div id="sd-panel">{panel}</div>
    </DesignDrawer>
  );
}

/* ---------- add student (studentForm(null)) ---------- */
const sameName = (a: string, b: string) => a.trim().replace(/\s+/g, " ").toLowerCase() === b.trim().replace(/\s+/g, " ").toLowerCase();

function StudentForm({ id, open, onClose }: OP & { id?: string }) {
  const v = useAdminView();
  const { guard } = useAdminUi();
  const r = v.discountRules;
  const s = id ? v.students.find((x) => x.id === id) : undefined;
  const [f, setF] = useState(() =>
    s
      ? { name: s.name, gender: s.gender ?? "", dob: s.dob ?? "", cls: s.className, admitted: s.admittedOn ?? "", discount: (s.concessionType ?? "None") as string, discountValue: s.concessionValue ? String(s.concessionValue) : "", discountNote: s.concessionNote ?? "", guardian: s.guardianName, relation: s.relation ?? "Father", phone: s.guardianPhone || "+92 ", email: s.guardianEmail ?? "", address: s.address ?? "", genChallan: false }
      : { name: "", gender: "", dob: "", cls: v.classLabels.includes("Class One-A") ? "Class One-A" : v.classLabels[0] ?? "", admitted: v.today, discount: "None", discountValue: "", discountNote: "", guardian: "", relation: "Father", phone: "+92 ", email: "", address: "", genChallan: true }
  );
  const [err, setErr] = useState("");
  const up = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  const save = useOnce(async () => {
    setErr("");
    if (!guard()) return;
    if (!f.name.trim() || !f.guardian.trim() || f.phone.replace(/\D/g, "").length < 10) return setErr("Enter the student name, guardian name and a valid phone number.");
    if (f.dob && f.dob > v.today) return setErr("Date of birth cannot be in the future.");
    if (f.name.trim().length > 120 || f.guardian.trim().length > 120) return setErr("Names can be at most 120 characters.");
    if (f.address.trim().length > 300) return setErr("Address can be at most 300 characters.");
    if (!isValidPhone(f.phone.trim())) return setErr(PHONE_ERROR);
    if (f.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) return setErr("Enter a valid guardian email address, or leave it empty.");
    if ((f.discount === "Reference" || f.discount === "Custom") && !f.discountNote.trim()) {
      return setErr(`Enter a reference or reason note for ${f.discount} concession.`);
    }
    const customPct = f.discount === "Custom" ? Number(f.discountValue || 0) : undefined;
    const pkr = f.discount === "Custom" && s?.concessionUnit === "pkr";
    const untouched = Boolean(s) && f.discount === (s!.concessionType ?? "None") && (f.discount !== "Custom" || Number(f.discountValue || 0) === Number(s!.concessionValue ?? 0));
    if (pkr && !untouched && (!Number.isFinite(customPct) || (customPct ?? 0) < 0)) return setErr("Enter the discount amount in PKR.");
    if (!pkr && !untouched && f.discount === "Custom" && (!Number.isFinite(customPct) || (customPct ?? 0) < 0 || (customPct ?? 0) > (r.customMaxPct ?? 30))) {
      return setErr(`Custom discount must be between 0% and ${r.customMaxPct ?? 30}%.`);
    }
    if (s) {
      // An untouched concession keeps its stored value and unit (a fixed PKR amount stays PKR).
      const ok = await v.updateStudent(s.dbId!, {
        name: f.name.trim(),
        className: f.cls,
        gender: f.gender,
        dob: f.dob,
        relation: f.relation,
        address: f.address.trim(),
        guardianName: f.guardian.trim(),
        guardianPhone: f.phone.trim(),
        guardianEmail: f.email.trim(),
        concessionType: f.discount as FeeDiscountType,
        concessionValue: untouched ? s.concessionValue : f.discount === "Custom" ? customPct ?? 0 : undefined,
        concessionUnit: untouched ? s.concessionUnit : pkr ? "pkr" : "pct",
        concessionNote: f.discountNote.trim(),
        admittedOn: f.admitted || undefined,
      });
      if (!ok) return;
      onClose();
      designToast("Student updated", "ok", `${f.name.trim()} · ${f.cls}`);
      return;
    }
    const localRoll = v.students.filter((s) => s.className === f.cls).length + 1;
    const res = await v.addStudent({
      gender: f.gender,
      dob: f.dob,
      relation: f.relation,
      address: f.address.trim(),
      name: f.name.trim(),
      className: f.cls,
      guardianName: f.guardian.trim(),
      guardianPhone: f.phone.trim(),
      guardianEmail: f.email.trim() || undefined,
      genChallan: f.genChallan,
      discount: f.discount,
      concessionType: f.discount as FeeDiscountType,
      ...(f.discount === "Custom" ? { concessionValue: customPct ?? 0, concessionUnit: "pct" as const } : {}),
      concessionNote: f.discountNote.trim() || undefined,
      admittedMonth: f.admitted.slice(0, 7),
      admittedOn: f.admitted,
    });
    if (!res.ok) return;
    onClose();
    if (res.challanSkipped) designToast("Student admitted, no fee challan", "warn", `${res.challanSkipped} has no fee structure. Set it under Fees, then generate the challan.`);
    else designToast("Student admitted", "ok", `${f.name.trim()} joins ${f.cls} (roll ${pad(res.roll ?? localRoll)}).`);
  });
  return (
    <DesignDrawer
      open={open}
      onClose={onClose}
      title={s ? "Edit student" : "Add Student"}
      icon={s ? "edit" : "user-plus"}
      sub={s ? s.id : v.sess.name && v.sess.name !== "—" ? `New admission for session ${v.sess.name}` : "New admission"}
      foot={
        <>
          <CancelBtn onClick={onClose} />
          <button className="btn btn-primary" type="submit" form="stu-form">
            <Icon name={s ? "check" : "user-plus"} size={15} />
            {s ? "Save changes" : "Add Student"}
          </button>
        </>
      }
    >
      <form id="stu-form" noValidate onSubmit={(e) => (e.preventDefault(), save())}>
        <input type="hidden" name="id" value="" />
        <div className="form-grid">
          <div className="form-section">Student</div>
          <FI label="Full name" req cls="span2" type="text" name="name" value={f.name} placeholder="e.g. Hiba Naqvi" required onChange={(e) => up({ name: e.target.value })} />
          {isSupabaseConfigured() && v.students.some((x) => x.id !== s?.id && x.className === f.cls && sameName(x.name, f.name)) ? (
            <p className="sm span2" role="status" style={{ color: "var(--amber-tx)" }}>A student named {f.name.trim()} is already in {f.cls}. Save only if this is a different child.</p>
          ) : null}
          <Field label="Gender">
            <Sel name="gender" opts={[["", "Select gender"], "Female", "Male"]} value={f.gender} onChange={(x) => up({ gender: x })} />
          </Field>
          <FI label="Date of birth" type="date" name="dob" value={f.dob} max={v.today} onChange={(e) => up({ dob: e.target.value })} />
          <Field label="Class And section" req>
            <Sel name="cls" opts={v.classLabels} value={f.cls} onChange={(x) => up({ cls: x })} />
          </Field>
          <FI label="Admission date" type="date" name="admitted" value={f.admitted} onChange={(e) => up({ admitted: e.target.value })} />
          <div className="form-section">Fee Concession</div>
          <Field label="Concession Type" hint={`Sibling ${r.siblingSecondChildPct}% · Teacher ${r.teacherChildPct}% · Merit ${r.meritDefaultPct}% · Ref ${r.referenceDefaultPct ?? 10}%`}>
            <Sel name="discount" opts={["None", "Sibling", "Teacher Child", "Merit", "Reference", "Custom"]} value={f.discount} onChange={(x) => up({ discount: x })} />
          </Field>
          <FI
            label="Reference / Reason Note"
            req={f.discount === "Reference" || f.discount === "Custom"}
            type="text"
            name="discountNote"
            value={f.discountNote}
            placeholder="e.g. Ms. Sarah / Principal Ref"
            onChange={(e) => up({ discountNote: e.target.value })}
          />
          {f.discount === "Custom" ? (
            <FI
              label={s?.concessionUnit === "pkr" ? "Custom Concession (PKR)" : `Custom Concession % (max ${r.customMaxPct ?? 30}%)`}
              req
              cls="span2"
              type="number"
              name="discountValue"
              min={0}
              max={s?.concessionUnit === "pkr" ? undefined : r.customMaxPct ?? 30}
              value={f.discountValue}
              placeholder="e.g. 15"
              onChange={(e) => up({ discountValue: e.target.value })}
            />
          ) : null}
          <div className="form-section">Guardian</div>
          <FI label="Guardian name" req type="text" name="guardian" value={f.guardian} placeholder="e.g. Asim Naqvi" onChange={(e) => up({ guardian: e.target.value })} />
          <Field label="Relation">
            <Sel name="relation" opts={["Father", "Mother", "Guardian"]} value={f.relation} onChange={(x) => up({ relation: x })} />
          </Field>
          <FI label="Phone" req type="tel" name="phone" value={f.phone} onChange={(e) => up({ phone: e.target.value })} />
          <FI
            label="Email"
            type="email"
            name="email"
            value={f.email}
            placeholder="name@mail.com"
            hint={s ? "This is the parent's login. Changing it changes their sign-in email, for siblings too." : "Parent portal login credentials are emailed automatically when an email is provided."}
            onChange={(e) => up({ email: e.target.value })}
          />
          <FI label="Home address" cls="span2" type="text" name="address" value={f.address} placeholder="House, area, city" onChange={(e) => up({ address: e.target.value })} />
          {v.feat("fees") && !s ? (
            <label className="check span2">
              <input type="checkbox" name="genChallan" checked={f.genChallan} onChange={(e) => up({ genChallan: e.target.checked })} /> Generate {new Date(`${v.today}T00:00:00`).toLocaleString("en-US", { month: "long", year: "numeric" })} fee challan for this student
            </label>
          ) : null}
          <FormErr msg={err} />
        </div>
      </form>
    </DesignDrawer>
  );
}

/* ---------- staff add / edit (staffForm) ---------- */
const ROLE_CARDS: Array<[CampusStaffMember["role"], string, string]> = [
  ["Teacher", "book", "Attendance, diary, marks"],
  ["Accountant", "wallet", "Fees, receipts, defaulters"],
  ["School Admin", "shield", "Full campus access"],
];
function StaffForm({ id, open, onClose }: OP & { id?: string }) {
  const v = useAdminView();
  const { guard, open: openO } = useAdminUi();
  const { session } = useAuth();
  const s = id ? v.staff.find((x) => x.id === id) : undefined;
  const me = session?.user.email ?? "";
  const self = !!s && s.email === me;
  const lastAdmin = !!s && s.role === "School Admin" && v.staff.filter((x) => x.role === "School Admin" && x.status === "Active").length <= 1;
  const roleLocked = self || lastAdmin;
  const initTeaching = s ? parseTeachingFromAssignment(s.assignment, v.classLabels, v.subjects) : [];
  const firstPair = initTeaching[0]?.split("|");
  const [pickCls, setPickCls] = useState(firstPair?.[0] ?? "");
  const [pickSub, setPickSub] = useState(firstPair?.[1] ?? "");
  const [f, setF, dirty] = useTracked({
    name: s?.name ?? "",
    email: s?.email ?? "",
    role: s?.role ?? ("Teacher" as CampusStaffMember["role"]),
    assign: s && s.assignment !== "—" ? s.assignment : "",
    status: s?.status ?? "Active",
    invite: true,
    teaching: initTeaching,
  });
  const [err, setErr] = useState("");
  const up = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  // One class and one subject: picking both is enough. Untouched dropdowns keep what is saved.
  const pickTeaching = (cls: string, sub: string) => {
    setPickCls(cls);
    setPickSub(sub);
    if (!cls || !sub) return;
    const key = `${cls}|${sub}`;
    setF((x) => ({ ...x, teaching: [key], assign: formatTeachingAssignment([key]) }));
  };
  const save = useOnce(async () => {
    if (s && !dirty) return;
    if (!guard()) return;
    setErr("");
    if (!f.name.trim() || !/^\S+@\S+\.\S+$/.test(f.email)) return setErr("Enter a name and a valid login email.");
    if (v.staff.some((x) => x.id !== s?.id && x.email.toLowerCase() === f.email.trim().toLowerCase())) return setErr("Another staff member already uses this login email.");
    const effectiveTeaching = f.role === "Teacher" ? f.teaching : [];
    // Only teachers have an assignment field; other roles keep theirs unless the role changes.
    const computedAssign =
      f.role !== "Teacher"
        ? s && s.role === f.role
          ? s.assignment
          : ""
        : effectiveTeaching.length > 0
          ? formatTeachingAssignment(effectiveTeaching)
          : f.assign.trim();
    if (!s) {
      const added = await v.addStaffMember(
        { name: f.name.trim(), email: f.email.trim(), phone: "", role: f.role, assignment: computedAssign || "—", status: "Active" },
        true
      );
      if (!added) return;
      onClose();
      designToast("Staff member added", "ok", `${f.name.trim()} joins as ${f.role}. Login credentials are being emailed and shown next.`);
      return;
    }
    const ch: string[] = [];
    const detailPatch: Partial<Pick<CampusStaffMember, "name" | "assignment">> = {};
    if (f.name.trim() !== s.name) {
      detailPatch.name = f.name.trim();
      ch.push("name");
    }
    const nextAssign = computedAssign || "—";
    if (nextAssign !== s.assignment) {
      detailPatch.assignment = nextAssign;
      ch.push("assignment");
    }
    if (Object.keys(detailPatch).length > 0 && !self) {
      if (!(await v.updateStaffMember(s.id, detailPatch))) return;
    }
    if (f.role !== s.role) {
      const r = await v.updateStaffRole(s.id, f.role, me);
      if (!r.ok) return r.error ? setErr(r.error) : undefined;
      ch.push(`role ${f.role}`);
    }
    if (f.status !== s.status) {
      const r = await v.toggleStaffStatus(s.id, me);
      if (!r.ok) return r.error ? setErr(r.error) : undefined;
      ch.push(`status ${f.status}`);
    }
    onClose();
    designToast("Staff details saved", "ok", `${f.name.trim()} · ${ch.join(" · ") || "details updated"}`);
  });
  const lockMsg = self ? "Your own role and active status are locked so you cannot accidentally lock yourself out." : "This is the only active School Admin account — add another School Admin before changing this role or status.";
  return (
    <>
    <DesignDrawer
      open={open}
      onClose={onClose}
      title={s ? "Edit staff member" : "Add staff member"}
      icon={s ? "edit" : "user-plus"}
      sub={s ? `${s.name} · changes are applied only when you save` : "Creates a Ilmchain login with the selected role."}
      foot={
        s ? (
          <>
            {!roleLocked ? (
              <button className="btn btn-danger-ghost left" onClick={() => openO({ kind: "del-staff", id: s.id })}>
                <Icon name="trash" size={15} />
                Delete
              </button>
            ) : null}
            <DirtyNote id="staff-form-dirty" show={dirty} />
            <CancelBtn onClick={onClose} />
            <button className={`btn btn-primary${dirty ? "" : " is-disabled"}`} type="submit" form="staff-form" aria-disabled={!dirty}>
              <Icon name="save" size={15} />
              Save changes
            </button>
          </>
        ) : (
          <>
            <CancelBtn onClick={onClose} />
            <button className="btn btn-primary" type="submit" form="staff-form">
              <Icon name="user-plus" size={15} />
              Add staff
            </button>
          </>
        )
      }
    >
      <form id="staff-form" noValidate onSubmit={(e) => (e.preventDefault(), save())}>
        <input type="hidden" name="id" value={s?.id ?? ""} />
        <input type="hidden" name="role" value={f.role} />
        {roleLocked ? <input type="hidden" name="status" value={f.status} /> : null}
        <div className="form-grid">
          <FI label="Full name" req cls="span2" type="text" name="name" value={f.name} placeholder="e.g. Ms. Hira Saeed" onChange={(e) => up({ name: e.target.value })} />
          <FI label="Login email" req cls="span2" type="email" name="email" readOnly={Boolean(s) && isSupabaseConfigured()} value={f.email} placeholder={isSupabaseConfigured() ? "name@school.edu" : "name@beaconwood.edu.pk"} onChange={(e) => up({ email: e.target.value })} />
          <div className="field span2">
            <span className="lbl">
              Role{" "}
              {roleLocked ? (
                <span className="chip" style={{ marginLeft: 6, fontSize: 11 }}>
                  <Icon name="lock" size={11} /> Locked
                </span>
              ) : null}
            </span>
            <div className="plan-pick">
              {ROLE_CARDS.map(([r, ic, d]) => (
                <button type="button" key={r} className={`rcard ${f.role === r ? "on" : ""}`} disabled={roleLocked} style={roleLocked ? { opacity: 0.6, cursor: "not-allowed" } : undefined} onClick={() => up({ role: r })}>
                  <span className="rdot" />
                  <span>
                    <b className="row" style={{ gap: 6 }}>
                      <Icon name={ic} size={13} />
                      {r}
                    </b>
                    <span className="rc-d">{d}</span>
                  </span>
                </button>
              ))}
            </div>
            {roleLocked ? (
              <p className="sm muted mt-s">
                <Icon name="lock" size={12} /> {lockMsg}
              </p>
            ) : null}
          </div>
          {s ? (
            <>
              {f.role === "Teacher" ? (
                <FI label="Assignment" type="text" name="assign" value={f.assign} placeholder="e.g. Prep-A · Phonics" onChange={(e) => up({ assign: e.target.value })} />
              ) : null}
              <Field label="Status" cls={f.role === "Teacher" ? undefined : "span2"}>
                {roleLocked ? (
                  <Select className="input" disabled value={f.status}>
                    <option>{f.status}</option>
                  </Select>
                ) : (
                  <Sel name="status" opts={["Active", "Inactive"]} value={f.status} onChange={(x) => up({ status: x as CampusStaffMember["status"] })} />
                )}
              </Field>
            </>
          ) : (
            <div className="info-box span2">
              <Icon name="mail" size={16} />
              <div>
                <b>Login credentials are sent automatically via email.</b>
                <p className="sm muted" style={{ margin: "2px 0 0" }}>
                  A portal sign-in link and temporary password will be emailed to this address as soon as the account is created.
                </p>
              </div>
            </div>
          )}
          <div className="span2 te-wrap" id="te-wrap" hidden={f.role !== "Teacher"}>
            <div className="dsec-h">
              <span className="lbl-i">
                <Icon name="book" size={13} />
                Class And Subject
              </span>
              <span className="sm muted">Select class and subject taught by this teacher</span>
            </div>
            <div className="form-grid" style={{ marginTop: 8 }}>
              <Field label="Class">
                <Sel
                  name="teachClass"
                  opts={v.classLabels}
                  value={pickCls}
                  onChange={(x) => pickTeaching(x, pickSub)}
                />
              </Field>
              <Field label="Subject">
                <Sel
                  name="teachSubject"
                  opts={v.subjects}
                  value={pickSub}
                  onChange={(x) => pickTeaching(pickCls, x)}
                />
              </Field>
            </div>
            <p className="sm muted mt-s">
              <Icon name="info" size={13} /> {f.teaching.length > 1
                ? `Teaches ${f.teaching.length} class subjects. Selecting here replaces them; manage several under School Setup > Subjects > Subject Teachers.`
                : "Class teachers are set in Classes & sections."}
            </p>
          </div>
          <FormErr msg={err} />
        </div>
      </form>
    </DesignDrawer>

    </>
  );
}

/* ---------- delete staff (A['del-staff'] + delete-staff submit, Undo) ---------- */
function DelStaff({ id, open, onClose }: OP & { id: string }) {
  const v = useAdminView();
  const { guard, setExt } = useAdminUi();
  const found = v.staff.find((s) => s.id === id);
  // Keep the member while the popup closes, so the hook below always runs.
  const kept = useRef(found);
  if (found) kept.current = found;
  const x = kept.current!;
  const [reason, setReason] = useState("Resigned");
  const cls = v.classes.filter((c) => (c.teacherId ? c.teacherId === x?.id : c.teacher === x?.name)).map(v.classLabel);
  const del = useOnce(async () => {
    if (!guard()) return;
    const res = await v.deleteStaffMember(x.id, v.email);
    if (!res.ok) {
      if (res.error) designToast(res.error, "error");
      return;
    }
    const live = isSupabaseConfigured();
    if (!live) setExt((e) => ({ ...e, delStaff: [...e.delStaff, x.id] }));
    onClose();
    designToast(`${x.name} deleted`, "ok", `${x.role} · ${reason}${cls.length ? ` · ${cls.join(", ")} now has no class teacher` : ""}.`, {
      label: "Undo",
      icon: "undo",
      onClick: async () => {
        if (live) {
          if (!(await v.restoreStaffMember(x))) return;
        } else {
          setExt((e) => ({ ...e, delStaff: e.delStaff.filter((s) => s !== x.id) }));
          v.addStaffMember({ name: x.name, email: x.email, phone: x.phone, role: x.role, assignment: x.assignment, status: x.status });
        }
        designToast(`${x.name} restored`, "info");
      },
    });
  });
  if (!found) return null;
  return (
    <ModalAsDrawerContext.Provider value={false}>
      <DesignModal
        open={open}
        onClose={onClose}
        title="Delete staff member?"
        sub={`${x.name} · ${x.role}`}
        width={480}
        foot={
          <>
            <button type="button" className="btn" onClick={onClose}>
              <Icon name="x" size={15} />
              No
            </button>
            <button className="btn btn-danger" type="submit" form="del-staff-form">
              <Icon name="trash" size={15} />
              Yes, Delete
            </button>
          </>
        }
      >
      <form id="del-staff-form" noValidate onSubmit={(e) => (e.preventDefault(), del())}>
        <input type="hidden" name="sid" value={x.id} />
        <div className="del-person">
          <Person name={x.name} sub={x.email} />
          <AdRoleBadge role={x.role} />
        </div>
        <div className="danger-box mt">
          <Icon name="alert" size={18} />
          <div>
            <b>
              This removes {x.name.replace(/^(Mr|Ms|Mrs|Dr)\.\s+/, "").split(" ")[0]} from {v.school}.
            </b>
            <ul className="danger-list">
              <li>Their Ilmchain login stops working immediately</li>
              {cls.length ? (
                <li>
                  {cls.join(", ")} will have <b>no class teacher</b> until you assign one
                </li>
              ) : null}
              <li>Attendance, diary entries and marks they recorded are kept</li>
            </ul>
          </div>
        </div>
        <div className="field mt">
          <span className="lbl">Reason</span>
          <Sel name="reason" opts={["Resigned", "Contract ended", "Transferred to another branch", "Duplicate account", "Other"]} value={reason} onChange={setReason} />
        </div>
        <p className="sm muted mt-s">
          Only away for a while? Set their status to <b>On leave</b> or <b>Inactive</b> instead.
        </p>
        <div className="form-error mt-s" />
      </form>
      </DesignModal>
    </ModalAsDrawerContext.Provider>
  );
}

/* ---------- class section add / edit (classForm) ---------- */
function ClassForm({ id, open, onClose }: OP & { id?: string }) {
  const v = useAdminView();
  const { guard, open: openO } = useAdminUi();
  const c = id ? v.classes.find((x) => x.id === id) : undefined;
  const staffT = v.staff.filter((s) => s.role === "Teacher");
  const teachers = staffT.map((s) => s.name);
  // Teachers who share a name are told apart by e-mail.
  const shared = new Set(teachers.filter((n, i) => teachers.indexOf(n) !== i));
  const teacherOpts: Array<string | [string, string]> = staffT.map((s) => (shared.has(s.name) ? [s.id, `${s.name} · ${s.email}`] : s.name));
  const [f, setF, dirty] = useTracked({ grade: "Class One", section: "B", teacher: c?.teacher ?? "Unassigned", teacherId: c?.teacherId ?? "", room: c?.room ?? "", cap: String(c?.capacity ?? 28), tuition: null as string | null, activity: null as string | null, lab: null as string | null });
  const up = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  const g = c ? c.grade : f.grade;
  // Fees belong to the grade. A field left untouched (null) shows what the grade has now.
  const feeOf = c ?? v.classes.find((x) => x.grade === g && x.monthlyFeePKR > 0);
  const now = (feeOf ? v.feeParts[feeOf.id] : undefined) ?? { tuition: feeOf?.monthlyFeePKR ?? 0, activity: 0, computer: 0 };
  const fee = { tuition: f.tuition ?? String(now.tuition || ""), activity: f.activity ?? String(now.activity || ""), lab: f.lab ?? String(now.computer || "") };
  const [err, setErr] = useState("");
  const save = useOnce(async () => {
    setErr("");
    if (c && !dirty) return;
    if (!guard()) return;
    const cap = Math.round(+f.cap);
    if (!(cap >= 1)) return setErr("Capacity must be at least 1 seat.");
    const parts = { tuition: Math.round(+fee.tuition || 0), activity: Math.round(+fee.activity || 0), computer: Math.round(+fee.lab || 0) };
    const feeChanged = v.feat("fees") && (parts.tuition !== now.tuition || parts.activity !== now.activity || parts.computer !== now.computer);
    const feeOk = !v.feat("fees") || (Object.values(parts).every((n) => n >= 0) && (!!feeOf || parts.tuition > 0));
    if (c) {
      const key = v.classLabel(c), n = v.students.filter((s) => s.className === key).length;
      if (cap < n) return setErr(`${key} already has ${n} students — capacity can’t be lower than that.`);
      if (!feeOk) return setErr("Enter the monthly tuition fee. Other amounts must be 0 or more.");
    } else {
      if (v.classes.some((x) => x.grade === f.grade && x.section === f.section)) return setErr(`${f.grade}-${f.section} already exists.`);
      if (!feeOk) return setErr("Enter the monthly tuition fee. Other amounts must be 0 or more.");
    }
    const selectedTeacher = staffT.find((s) => s.id === f.teacherId && s.name === f.teacher) ?? staffT.find((s) => s.name === f.teacher);
    if (shared.has(f.teacher) && selectedTeacher?.id !== f.teacherId) return setErr("Two teachers have this name. Choose the teacher again.");
    const teacherId = f.teacher === "Unassigned" ? null : selectedTeacher?.id ?? null;
    if (c) {
      const patch: { room?: string; capacity?: number; teacher?: string; teacherId?: string | null } = {};
      if (f.room !== c.room) patch.room = f.room;
      if (cap !== c.capacity) patch.capacity = cap;
      if (f.teacher !== c.teacher || (shared.has(f.teacher) && teacherId !== c.teacherId)) {
        patch.teacher = f.teacher;
        patch.teacherId = teacherId;
      }
      if (Object.keys(patch).length > 0 && !(await v.updateClass(c.id, patch))) return;
      if (feeChanged && !(await v.updateClassFeeParts(c.id, parts))) return;
    } else {
      const added = await v.addClass({
        grade: f.grade,
        section: f.section,
        room: f.room,
        capacity: cap,
        teacher: f.teacher,
        teacherId,
        ...(v.feat("fees") && (!feeOf || feeChanged) ? { feeParts: parts } : {}),
      });
      if (!added) return;
    }
    onClose();
    if (c) designToast("Section updated", "ok", `${v.classLabel(c)} · ${f.teacher} · Room ${f.room} · ${f.cap} seats.`);
    else designToast("Section added", "ok", `${f.grade}-${f.section} · ${f.teacher} · ${f.cap} seats.`);
  });
  return (
    <DesignModal
      open={open}
      onClose={onClose}
      title={c ? `Edit ${v.classLabel(c)}` : "Add class section"}
      sub={c ? "Changes are applied only when you save" : "Creates a new section for this session"}
      width={520}
      foot={
        <>
          {c ? (
            <button
              type="button"
              className="btn btn-danger-ghost left"
              onClick={() => openO({ kind: "del-class", id: c.id })}
            >
              <Icon name="trash" size={15} />
              Delete
            </button>
          ) : null}
          <CancelBtn onClick={onClose} />
          {c ? (
            <button className={`btn btn-primary${dirty ? "" : " is-disabled"}`} type="submit" form="class-form" aria-disabled={!dirty}>
              <Icon name="save" size={15} />
              Save changes
            </button>
          ) : (
            <button className="btn btn-primary" type="submit" form="class-form">
              <Icon name="plus" size={15} />
              Add section
            </button>
          )}
        </>
      }
    >
      <form id="class-form" noValidate onSubmit={(e) => (e.preventDefault(), save())}>
        <input type="hidden" name="key" value={c ? v.classLabel(c) : ""} />
        <div className="form-grid">
          {c ? null : (
            <>
              <Field label="Grade">
                <Sel
                  name="grade"
                  opts={["Playgroup", "Nursery", "Prep", "KG", "Class One", "Class Two", "Class Three", "Class Four", "Class Five", "Class Six", "Class Seven", "Class Eight", "Class Nine", "Class Ten"]}
                  value={f.grade}
                  onChange={(x) => up({ grade: x })}
                />
              </Field>
              <Field label="Section">
                <Sel name="section" opts={["A", "B", "C", "D", "E"]} value={f.section} onChange={(x) => up({ section: x })} />
              </Field>
            </>
          )}
          <Field label="Class teacher" cls="span2">
            <Sel name="teacher" opts={["Unassigned", ...teacherOpts]} value={shared.has(f.teacher) ? f.teacherId || f.teacher : f.teacher} onChange={(x) => { const t = staffT.find((s) => s.id === x); up(t ? { teacher: t.name, teacherId: t.id } : { teacher: x, teacherId: "" }); }} />
          </Field>
          <FI label="Room" type="text" name="room" value={f.room} placeholder="e.g. B-09" onChange={(e) => up({ room: e.target.value })} />
          <FI label="Capacity (seats)" type="number" name="cap" min={1} max={60} value={f.cap} onChange={(e) => up({ cap: e.target.value })} />
          {v.feat("fees") ? (
            <>
              <div className="form-section">Monthly Fee (PKR)</div>
              <FI label="Tuition (PKR)" type="number" name="tuition" min={0} value={fee.tuition} onChange={(e) => up({ tuition: e.target.value })} />
              <FI label="Activity (PKR)" type="number" name="activity" min={0} value={fee.activity} onChange={(e) => up({ activity: e.target.value })} />
              <FI label="Computer lab (PKR)" type="number" name="lab" min={0} value={fee.lab} onChange={(e) => up({ lab: e.target.value })} />
              <p className="span2 sm muted">The fee applies to every section of {g}, on challans generated from now on.</p>
            </>
          ) : null}
          <FormErr msg={err} />
        </div>
      </form>
    </DesignModal>
  );
}

/* ---------- delete class section confirmation ---------- */
function DelClass({ id, open, onClose }: OP & { id: string }) {
  const v = useAdminView();
  const { guard } = useAdminUi();
  const c = v.classes.find((x) => x.id === id);
  if (!c) return null;
  const label = v.classLabel(c);
  const enrolled = v.students.filter((s) => s.className === label).length;
  const del = async () => {
    if (!guard()) return;
    if (enrolled > 0 && isSupabaseConfigured()) {
      designToast(`Move its ${enrolled} student${enrolled === 1 ? "" : "s"} to another section before deleting it.`, "error");
      return;
    }
    const res = await v.deleteClass(c.id);
    if (!res.ok) {
      if (res.error) designToast(res.error, "error");
      return;
    }
    onClose();
    designToast(
      "Section deleted",
      "ok",
      enrolled > 0
        ? `${label} removed (${enrolled} student${enrolled === 1 ? "" : "s"} kept in Students & Admissions).`
        : `${label} removed from this campus.`
    );
  };
  return (
    <ConfirmPopup
      open={open}
      onClose={onClose}
      onConfirm={del}
      title="Delete class section?"
      sub={`${label}${c.room ? ` · Room ${c.room}` : ""}`}
      heading={`Are you sure you want to delete ${label}?`}
      description={
        enrolled > 0 && isSupabaseConfigured()
          ? `${label} still has ${enrolled} student${enrolled === 1 ? "" : "s"}. Edit each student and choose another section, then delete this one.`
          : enrolled > 0
          ? `This section will be removed from ${v.campusName}. Its ${enrolled} enrolled student${enrolled === 1 ? "" : "s"} will remain in Students & Admissions.`
          : `This section will be removed from ${v.campusName}.`
      }
    />
  );
}

/* ---------- discount & concession rules (A['edit-policy']) ---------- */
function PolicyForm({ open, onClose }: OP) {
  const v = useAdminView();
  const { guard } = useAdminUi();
  const r = v.discountRules;
  const [f, setF] = useState({ sibling: String(r.siblingSecondChildPct), staff: String(r.teacherChildPct), merit: String(r.meritDefaultPct), reference: String(r.referenceDefaultPct ?? 10), customMax: String(r.customMaxPct ?? 30), lateFine: String(v.lateFinePKR) });
  const up = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  const [err, setErr] = useState("");
  const save = async () => {
    setErr("");
    if (!guard()) return;
    const pv = { sibling: +f.sibling, merit: +f.merit, staff: +f.staff, reference: +f.reference, customMax: +f.customMax, lateFine: +f.lateFine };
    if ((["sibling", "merit", "staff", "reference", "customMax"] as const).some((k) => !(pv[k] >= 0 && pv[k] <= 100)) || !(pv.lateFine >= 0)) return setErr("Percentages must be 0–100 and the fine 0 or more.");
    const n = (s: string) => Math.max(0, Math.min(100, +s || 0));
    const saved = await v.updateDiscountRules({ siblingSecondChildPct: n(f.sibling), teacherChildPct: n(f.staff), meritDefaultPct: n(f.merit), referenceDefaultPct: n(f.reference), customMaxPct: n(f.customMax) }, Math.max(0, +f.lateFine || 0));
    if (!saved) return;
    onClose();
    designToast("Discount & concession rules updated.", "ok");
  };
  const num = (label: string, name: keyof typeof f, max = 100) => <FI label={label} type="number" name={name} min={0} max={max} value={f[name]} onChange={(e) => up({ [name]: e.target.value })} />;
  return (
    <DesignModal
      open={open}
      onClose={onClose}
      title="Discount And Concession Rules"
      sub="Set school-wide % rules for Sibling, Teacher Child, Merit, Reference, and Custom discounts."
      foot={
        <>
          <CancelBtn onClick={onClose} />
          <button className="btn btn-primary" type="submit" form="policy-form">
            <Icon name="save" size={15} />
            Save rules
          </button>
        </>
      }
    >
      <form id="policy-form" noValidate onSubmit={(e) => (e.preventDefault(), save())}>
        <div className="form-grid">
          {num("Sibling discount (%)", "sibling")}
          {num("Teacher / Staff child (%)", "staff")}
          {num("Merit scholarship (%)", "merit")}
          {num("Reference-based discount (%)", "reference")}
          {num("Custom discount max cap (%)", "customMax")}
          <FI label="Late fine (PKR, flat)" type="number" name="lateFine" min={0} value={f.lateFine} onChange={(e) => up({ lateFine: e.target.value })} />
          <FormErr msg={err} />
        </div>
      </form>
    </DesignModal>
  );
}

/* ---------- school profile (A['edit-profile']) ---------- */
function ProfileForm({ open, onClose }: OP) {
  const v = useAdminView();
  const { guard, setExt } = useAdminUi();
  const { activeSchool, updateSchoolState } = useAuth();
  const p = v.profile;
  const [f, setF, dirty] = useTracked({ logo: p.logo ?? "", name: p.name ?? v.school, motto: p.motto, address: p.address, phone: p.phone, email: p.email, website: p.website });
  const up = (x: Partial<typeof f>) => setF((y) => ({ ...y, ...x }));
  const onFile = (file?: File) => {
    if (!file) return;
    if (file.size > 1024 * 1024) return designToast("Logo is larger than 1 MB.", "error");
    // stored compressed (WebP, max 512px) like every other image upload; the design's 1 MB check above stays first
    compressImageFile(file, "school-logo")
      .then((r) => up({ logo: r.dataUrl }))
      .catch((err) => designToast(err instanceof Error ? err.message : "Could not read that image.", "error"));
  };
  const [err, setErr] = useState("");
  const save = async () => {
    setErr("");
    if (!dirty) return;
    if (!guard()) return;
    setErr("");
    const nextName = f.name.trim();
    if (!nextName) return setErr("Enter the school name.");
    if (!isValidPhone(f.phone.trim())) return setErr(PHONE_ERROR);
    if (f.email.trim() && !/^\S+@\S+\.\S+$/.test(f.email.trim())) return setErr("Enter a valid school email address.");
    const meta = {
      motto: f.motto.trim(),
      address: f.address.trim(),
      phone: f.phone.trim(),
      email: f.email.trim(),
      website: f.website.trim(),
    };
    if (!(await v.saveCampusProfile(meta))) return;
    setExt((e) => ({ ...e, profile: { ...e.profile, ...meta } }));
    if (activeSchool) {
      const schoolPatch: { name?: string; logoUrl?: string } = {};
      // With a database the school name belongs to the School Owner.
      if (nextName !== activeSchool.name && !isSupabaseConfigured()) schoolPatch.name = nextName;
      if (f.logo !== (activeSchool.logoUrl ?? "")) schoolPatch.logoUrl = f.logo;
      if (Object.keys(schoolPatch).length > 0) {
        updateSchoolState(activeSchool.id, schoolPatch);
      }
    }
    onClose();
    designToast("School profile saved", "ok", `${nextName} · ${f.logo ? "custom logo" : "default crest"} now shows across the app.`);
  };
  return (
    <DesignModal
      open={open}
      onClose={onClose}
      title="Edit school profile"
      sub="Shown in the header, sidebar, receipts and the parent portal"
      width={620}
      foot={
        <>
          <CancelBtn onClick={onClose} />
          <button className={`btn btn-primary${dirty ? "" : " is-disabled"}`} type="submit" form="profile-form" aria-disabled={!dirty}>
            <Icon name="save" size={15} />
            Save changes
          </button>
        </>
      }
    >
      <form id="profile-form" noValidate onSubmit={(e) => (e.preventDefault(), save())}>
        <input type="hidden" name="logo" value={f.logo} />
        <div className="form-grid">
          <div className="field span2">
            <span className="lbl">School logo</span>
            <div className="logo-up">
              <div className="logo-prev" id="logo-prev" dangerouslySetInnerHTML={{ __html: f.logo ? `<img src="${f.logo.replace(/"/g, "&quot;")}" alt="" width="60" height="60">` : crestSVG(60) }} />
              <div>
                <div className="row">
                  <label className="btn btn-sm" htmlFor="logo-file">
                    <Icon name="image" size={14} />
                    Upload logo
                  </label>
                  <button type="button" className="btn btn-sm btn-ghost" onClick={() => up({ logo: "" })}>
                    <Icon name="undo" size={14} />
                    Use default crest
                  </button>
                </div>
                <input type="file" id="logo-file" accept="image/png,image/jpeg,image/svg+xml,image/webp" hidden onChange={(e) => onFile(e.target.files?.[0])} />
                <div className="hint mt-s">PNG, JPG, SVG or WebP · square images work best · up to 1 MB</div>
              </div>
            </div>
          </div>
          <FI label="School name" req cls="span2" type="text" name="name" value={f.name} readOnly={isSupabaseConfigured()} title={isSupabaseConfigured() ? "Only the School Owner can change the school name." : undefined} onChange={(e) => up({ name: e.target.value })} />
          <FI label="Motto" cls="span2" type="text" name="motto" value={f.motto} onChange={(e) => up({ motto: e.target.value })} />
          <FI label="Address" cls="span2" type="text" name="address" value={f.address} onChange={(e) => up({ address: e.target.value })} />
          <FI label="Phone" type="tel" name="phone" value={f.phone} onChange={(e) => up({ phone: e.target.value })} />
          <FI label="Email" type="email" name="email" value={f.email} onChange={(e) => up({ email: e.target.value })} />
          <FI label="Website" cls="span2" type="text" name="website" value={f.website} onChange={(e) => up({ website: e.target.value })} />
          <FormErr msg={err} />
        </div>
      </form>
    </DesignModal>
  );
}

/* ---------- academic session (A['edit-session']) ---------- */
function SessionForm({ open, onClose }: OP) {
  const v = useAdminView();
  const { guard, setExt } = useAdminUi();
  const ss = v.sess;
  const [f, setF, dirty] = useTracked({ term: ss.term, startDate: ss.startDate, endDate: ss.endDate, days: ss.days });
  const up = (x: Partial<typeof f>) => setF((y) => ({ ...y, ...x }));
  const terms = [...new Set(["Term 1", "Term 2", "Term 3", ss.term])];
  const [err, setErr] = useState("");
  const save = useOnce(async () => {
    setErr("");
    if (!dirty) return;
    if (!guard()) return;
    if (f.endDate <= f.startDate) return setErr("End date must be after the start date.");
    const ch = [f.term !== ss.term && "term", f.startDate !== ss.startDate && "start date", f.endDate !== ss.endDate && "end date", f.days !== ss.days && "working days"].filter(Boolean);
    if (isSupabaseConfigured()) {
      const rowChanged = f.term !== ss.term || f.startDate !== ss.startDate || f.endDate !== ss.endDate;
      if (rowChanged && !(await v.saveSession({ term: f.term, startDate: f.startDate, endDate: f.endDate }))) return;
      setExt((e) => ({ ...e, session: { ...e.session, days: f.days } }));
    } else setExt((e) => ({ ...e, session: { ...e.session, ...f } }));
    onClose();
    designToast("Academic session updated", "ok", `Session ${ss.name} · changed ${ch.join(", ")}.`);
  });
  return (
    <DesignModal
      open={open}
      onClose={onClose}
      title="Edit academic session"
      sub="Changes are applied only when you save"
      width={540}
      foot={
        <>
          <CancelBtn onClick={onClose} />
          <button className={`btn btn-primary${dirty ? "" : " is-disabled"}`} type="submit" form="session-form" aria-disabled={!dirty}>
            <Icon name="save" size={15} />
            Save changes
          </button>
        </>
      }
    >
      <form id="session-form" noValidate onSubmit={(e) => (e.preventDefault(), save())}>
        <div className="form-grid">
          <FI label="Session" type="text" name="name" value={ss.name} readOnly hint="New sessions are created at year end." />
          <Field label="Current term">
            <Sel name="term" opts={terms} value={f.term} onChange={(x) => up({ term: x })} />
          </Field>
          <FI label="Start date" type="date" name="start" value={f.startDate} onChange={(e) => up({ startDate: e.target.value })} />
          <FI label="End date" type="date" name="end" value={f.endDate} onChange={(e) => up({ endDate: e.target.value })} />
          <Field label="Working days" cls="span2">
            <Sel name="days" opts={["Monday – Friday", "Monday – Saturday"]} value={f.days} onChange={(x) => up({ days: x })} />
          </Field>
          <FormErr msg={err} />
        </div>
      </form>
    </DesignModal>
  );
}

/* ---------- calendar event (A['add-event']) ---------- */
function EventForm({ open, onClose, date }: OP & { date?: string }) {
  const v = useAdminView();
  const { guard, setExt } = useAdminUi();
  const minDate = minTodayIso(v.today);
  // Off days of the current month can still be entered after the date has passed.
  const monthStart = `${v.today.slice(0, 7)}-01`;
  const [f, setF] = useState({ title: "", date: date ?? addDays(minDate, 7), to: "", type: date ? "Holiday" : "Event", who: "" });
  const [only, setOnly] = useState(false);
  const [classes, setClasses] = useState<string[]>([]);
  const [err, setErr] = useState("");
  const up = (x: Partial<typeof f>) => setF((y) => ({ ...y, ...x }));
  const earliest = isOffType(f.type) ? monthStart : minDate;
  const ref = useRef<HTMLFormElement | null>(null);
  useEffect(() => {
    const t = setTimeout(() => ref.current?.querySelector<HTMLInputElement>("input[name=title]")?.focus(), 200);
    return () => clearTimeout(t);
  }, []);
  const save = () => {
    setErr("");
    if (!guard()) return;
    if (!f.title.trim() || !f.date) return setErr("Add a title and a date.");
    if (f.date < earliest) return setErr(isOffType(f.type) ? "Holidays can be added from the start of this month." : "Events can only be scheduled from today onwards.");
    const last = f.to || f.date;
    if (last < f.date) return setErr("The last date cannot be before the first date.");
    if (last > addDays(f.date, 30)) return setErr("One entry can cover at most 31 days.");
    if (only && !classes.length) return setErr("Pick at least one class, or choose All classes.");
    const days: string[] = [];
    for (let d = f.date; d <= last; d = addDays(d, 1)) days.push(d);
    const stamp = Date.now();
    setExt((e) => ({ ...e, events: [...e.events, ...days.map((d, i) => ({ id: `ev-${stamp}-${i}`, date: d, title: f.title.trim(), who: f.who.trim(), type: f.type as EventType, classes: only ? classes : [] }))] }));
    onClose();
    designToast("Added to calendar", "ok", days.length > 1 ? `${f.title.trim()} · ${fdate(f.date)} to ${fdate(last)}` : `${f.title.trim()} · ${WEEKDAY[dow(f.date)]}, ${fdate(f.date)}`);
  };
  return (
    <DesignModal
      open={open}
      onClose={onClose}
      title="Add to school calendar"
      sub="Shown on the overview, to staff and to parents"
      width={520}
      foot={
        <>
          <CancelBtn onClick={onClose} />
          <button className="btn btn-primary" type="submit" form="event-form">
            <Icon name="calendar" size={15} />
            Add to calendar
          </button>
        </>
      }
    >
      <form id="event-form" ref={ref} noValidate onSubmit={(e) => (e.preventDefault(), save())}>
        <div className="form-grid">
          <FI label="Title" req cls="span2" type="text" name="title" value={f.title} placeholder="e.g. Sports Day" onChange={(e) => up({ title: e.target.value })} />
          <Field label="Type">
            <Sel name="type" opts={[...EVENT_TYPES]} value={f.type} onChange={(x) => up({ type: x })} />
          </Field>
          <Field label="Applies to">
            <Sel name="applies" opts={["All classes", "Selected classes"]} value={only ? "Selected classes" : "All classes"} onChange={(x) => setOnly(x === "Selected classes")} />
          </Field>
          <FI label="Date" req type="date" name="date" value={f.date} min={earliest} onChange={(e) => up({ date: e.target.value })} />
          <FI label="Last date (optional)" type="date" name="to" value={f.to} min={f.date} onChange={(e) => up({ to: e.target.value })} />
          {only ? (
            <div className="span2 cal-classes" role="group" aria-label="Classes">
              {v.classLabels.map((c) => (
                <label key={c} className="check">
                  <input type="checkbox" checked={classes.includes(c)} onChange={(e) => setClasses((x) => (e.target.checked ? [...x, c] : x.filter((y) => y !== c)))} /> {c}
                </label>
              ))}
            </div>
          ) : null}
          <FI label="Details" cls="span2" type="text" name="who" value={f.who} placeholder="e.g. All grades · main ground" onChange={(e) => up({ who: e.target.value })} />
          <FormErr msg={err} />
        </div>
      </form>
    </DesignModal>
  );
}

/* ---------- record expense / asset (expenseForm(null)) ---------- */
const APP_CAT: Record<string, CampusExpense["category"]> = {
  Electricity: "Utilities", Internet: "Utilities", Water: "Utilities", "Kitchen & Supplies": "Supplies", Stationery: "Supplies", "Maintenance & Repairs": "Maintenance", "Transport Fuel": "Supplies",
};
const ASSET_CAT: Record<string, "IT & Labs" | "Furniture" | "Sports" | "Facility"> = {
  Furniture: "Furniture", "Computers & IT": "IT & Labs", "Lab Equipment": "IT & Labs", "Sports Equipment": "Sports", Vehicles: "Facility", "Building Improvements": "Facility",
};
function ExpenseForm({ capex, open, onClose }: OP & { capex?: boolean }) {
  const v = useAdminView();
  const { guard } = useAdminUi();
  const [f, setF] = useState({ type: capex ? "CapEx" : "OpEx", cat: capex ? CAPEX_CATS[0]! : OPEX_CATS[0]!, date: v.today, desc: "", vendor: "", amount: "", method: "Bank Transfer", invoice: "", qty: "1", life: "5", location: "" });
  const [err, setErr] = useState("");
  const up = (x: Partial<typeof f>) => setF((y) => ({ ...y, ...x }));
  const cats = f.type === "CapEx" ? CAPEX_CATS : OPEX_CATS;
  const pickType = (t: string) => up({ type: t, cat: (t === "CapEx" ? CAPEX_CATS : OPEX_CATS).includes(f.cat) ? f.cat : (t === "CapEx" ? CAPEX_CATS : OPEX_CATS)[0]! });
  const save = useOnce(async () => {
    setErr("");
    if (!guard()) return;
    const amt = Math.round(+f.amount);
    if (!f.desc.trim() || !(+f.amount > 0)) return setErr("Enter a description and an amount greater than zero.");
    const live = isSupabaseConfigured();
    if (live && !Number.isInteger(+f.amount)) return setErr("Enter the amount in whole rupees, without decimals.");
    if (live && f.type === "CapEx" && !Number.isInteger(+f.qty || 1)) return setErr("Enter the quantity as a whole number.");
    const life = +f.life || undefined;
    if (live && f.type === "CapEx" && life !== undefined && !(Number.isInteger(life) && life >= 1 && life <= 200)) return setErr("Enter the useful life in whole years, 1 to 200.");
    const extra = live ? { vendor: f.vendor.trim() || undefined, paymentMethod: f.method, invoiceNo: f.invoice.trim() || undefined } : {};
    const date = f.date || v.today;
    if (date > v.today) return setErr("The date cannot be in the future.");
    if (f.type === "CapEx") {
      if (!(await v.addAsset({ name: f.desc.trim(), category: ASSET_CAT[f.cat] ?? "Facility", qty: Math.max(1, +f.qty || 1), valuePKR: amt, condition: "Good", date, ...extra, ...(live ? { location: f.location.trim() || undefined, usefulLifeYears: life } : {}) }))) return;
      onClose();
      const qtyN = Math.max(1, +f.qty || 1);
      designToast("Asset recorded", "ok", `${f.desc.trim()} · ${qtyN > 1 ? `${qtyN} × ${money(amt)} = ${money(qtyN * amt)}` : money(amt)} added to the asset register.`);
    } else {
      if (!(await v.addExpense({ month: date.slice(0, 7), date, category: APP_CAT[f.cat] ?? "Supplies", title: f.desc.trim(), amountPKR: amt, status: "Paid", ...extra }))) return;
      onClose();
      designToast("Expense recorded", "ok", `${f.desc.trim()} · ${money(amt)}`);
    }
  });
  return (
    <DesignDrawer
      open={open}
      onClose={onClose}
      title="Record expense or asset"
      icon="receipt"
      sub="Running costs are counted in the month. One-time purchases are also added to the asset register."
      foot={
        <>
          <CancelBtn onClick={onClose} />
          <button className="btn btn-primary" type="submit" form="exp-form">
            <Icon name="save" size={15} />
            Save record
          </button>
        </>
      }
    >
      <form id="exp-form" noValidate onSubmit={(e) => (e.preventDefault(), save())}>
        <input type="hidden" name="id" value="" />
        <input type="hidden" name="type" value={f.type} />
        <div className="form-grid">
          <div className="field span2">
            <span className="lbl">Record type</span>
            <div className="plan-pick two">
              {[
                ["OpEx", "bolt", "Running cost", "Bills, internet, stationery, repairs"],
                ["CapEx", "box", "One-time purchase", "Furniture, computers, vehicles"],
              ].map(([k, ic, t, d]) => (
                <button type="button" key={k} className={`rcard ${f.type === k ? "on" : ""}`} onClick={() => pickType(k!)}>
                  <span className="rdot" />
                  <span>
                    <b className="row" style={{ gap: 6 }}>
                      <Icon name={ic!} size={14} />
                      {t}
                    </b>
                    <span className="rc-d">{d}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>
          <Field label="Category" req>
            <Sel name="cat" id="exp-cat" opts={cats} value={f.cat} onChange={(x) => up({ cat: x })} />
          </Field>
          <FI label="Date" req type="date" name="date" value={f.date} max={v.today} onChange={(e) => up({ date: e.target.value })} />
          <FI label="Description" req cls="span2" type="text" name="desc" value={f.desc} placeholder="e.g. K-Electric bill — November" onChange={(e) => up({ desc: e.target.value })} />
          <FI label="Vendor / payee" type="text" name="vendor" value={f.vendor} placeholder="e.g. K-Electric" onChange={(e) => up({ vendor: e.target.value })} />
          <FI label={f.type === "CapEx" ? "Value per unit (PKR)" : "Amount (PKR)"} req type="number" name="amount" min={1} step={1} value={f.amount} placeholder="0" onChange={(e) => up({ amount: e.target.value })} />
          <Field label="Payment method">
            <Sel name="method" opts={["Bank Transfer", "Cash", "Cheque", "Card"]} value={f.method} onChange={(x) => up({ method: x })} />
          </Field>
          <FI label="Invoice / bill no." type="text" name="invoice" value={f.invoice} placeholder="Optional" onChange={(e) => up({ invoice: e.target.value })} />
          <div className="span2" id="exp-capex" hidden={f.type !== "CapEx"}>
            <div className="form-grid">
              <div className="form-section">Asset register</div>
              <FI label="Quantity" type="number" name="qty" min={1} value={f.qty} onChange={(e) => up({ qty: e.target.value })} />
              <FI label="Useful life (years)" type="number" name="life" min={1} value={f.life} onChange={(e) => up({ life: e.target.value })} />
              <FI label="Location / room" cls="span2" type="text" name="location" value={f.location} placeholder="e.g. Computer Lab C-06" onChange={(e) => up({ location: e.target.value })} />
              {isSupabaseConfigured() ? null : (
                <p className="span2 sm muted">
                  Asset tag <span className="mono">AST-{pad(v.assets.length + 1, 4)}</span> will be assigned automatically.
                </p>
              )}
            </div>
          </div>
          <FormErr msg={err} />
        </div>
      </form>
    </DesignDrawer>
  );
}

/* ---------- expense / asset detail (openExpense) ---------- */
function ExpenseDrawer({ id, open, onClose }: OP & { id: string }) {
  const v = useAdminView();
  const { guard } = useAdminUi();
  const x = v.expenses.find((e) => e.id === id);
  const a = !x ? v.assets.find((ast) => ast.id === id) : undefined;
  if (!x && !a) return null;
  const isAsset = Boolean(a);
  const title = a ? a.name : x!.title;
  const amount = a ? a.qty * a.valuePKR : x!.amountPKR;
  const category = a ? a.category : x!.category;
  const handleDelete = async () => {
    if (!guard()) return;
    if (a) {
      if (!(await v.deleteAsset(a.id))) return;
      onClose();
      designToast("Asset removed", "ok", `${a.name} removed from the asset register.`);
    } else if (x) {
      if (!(await v.deleteExpense(x.id))) return;
      onClose();
      designToast("Expense deleted", "ok", `${x.title} · ${money(x.amountPKR)}`);
    }
  };
  return (
    <DesignDrawer
      open={open}
      onClose={onClose}
      title={title}
      titleNode={
        <span className="row" style={{ gap: 12, flexWrap: "nowrap" }}>
          <span className={`h-ic ${isAsset ? "t-blue" : "t-amber"}`} style={{ margin: 0 }}>
            <Icon name={CAT_IC[category] || (isAsset ? "box" : "receipt")} size={16} />
          </span>
          {title}
        </span>
      }
      sub={`${shortRef(id)} · ${isAsset ? "One-time purchase" : "Running cost"}`}
      foot={
        <>
          <button type="button" className="btn btn-ghost left" style={{ color: "var(--rose)" }} onClick={handleDelete}>
            <Icon name="trash" size={15} />
            Delete
          </button>
          <button className="btn" onClick={onClose}>
            <Icon name="x" size={15} />
            Close
          </button>
        </>
      }
    >
      <div className="box row-between mb">
        <span className="sec">{a ? (a.qty > 1 ? `Total value (${a.qty} × ${money(a.valuePKR)})` : "Asset value") : "Amount"}</span>
        <strong style={{ fontFamily: "var(--display)", fontSize: 22 }}>{money(amount)}</strong>
      </div>
      <section className="dsec">
        <div className="dsec-h">
          <span className="lbl-i">
            <Icon name={isAsset ? "box" : "receipt"} size={13} />
            {isAsset ? "Asset details" : "Payment"}
          </span>
        </div>
        <dl className="kv">
          {x ? (
            <>
              <dt>
                <Icon name="calendar" size={13} />
                Date
              </dt>
              <dd>{fdate(x.date)}</dd>
            </>
          ) : null}
          <dt>
            <Icon name={CAT_IC[category] || "layers"} size={13} />
            Category
          </dt>
          <dd>{category}</dd>
          {a ? (
            <>
              <dt>
                <Icon name="layers" size={13} />
                Quantity
              </dt>
              <dd>{a.qty}</dd>
              <dt>
                <Icon name="shield" size={13} />
                Condition
              </dt>
              <dd>{a.condition}</dd>
            </>
          ) : (
            <>
              <dt>
                <Icon name="card" size={13} />
                Status
              </dt>
              <dd>{x!.status}</dd>
            </>
          )}
          {(
            [
              ["users", "Vendor / payee", (a ?? x!).vendor],
              ["card", "Payment method", (a ?? x!).paymentMethod],
              ["receipt", "Invoice / bill no.", (a ?? x!).invoiceNo],
              ["box", "Location / room", a?.location],
              ["clock", "Useful life", a?.usefulLifeYears ? `${a.usefulLifeYears} year${a.usefulLifeYears === 1 ? "" : "s"}` : undefined],
            ] as const
          ).map(([ic, label, value]) =>
            value ? (
              <React.Fragment key={label}>
                <dt>
                  <Icon name={ic} size={13} />
                  {label}
                </dt>
                <dd>{value}</dd>
              </React.Fragment>
            ) : null
          )}
        </dl>
      </section>
    </DesignDrawer>
  );
}

/* ---------- complaint detail + reply (sgOpenAdminIssue / sgSaveAdminIssue) ---------- */
function IssueDrawer({ id, open, onClose }: OP & { id: string }) {
  const v = useAdminView();
  const { guard } = useAdminUi();
  const c = v.issues.find((x) => x.id === id);
  const [st, setSt] = useState(c?.status ?? "Open");
  const [txt, setTxt] = useState("");
  const [notify, setNotify] = useState(false);
  if (!c) return null;
  // A resolved issue is closed: its replies can be read, not changed.
  const closed = c.status === "Resolved";
  const stTone = c.status === "Resolved" ? "st-Active" : c.status === "In Review" ? "st-Grace" : "st-Locked";
  const catTone = c.type === "Complaint" ? "st-Locked" : c.type === "Suggestion" ? "st-Grace" : "st-Active";
  const save = async () => {
    if (!guard()) return;
    const t = txt.trim();
    // Design sgSaveIssueReply(): an empty reply is an error, never a status-only save.
    if (!t) {
      designToast("Enter a response before sending.", "error");
      return;
    }
    const delivery = await v.updateIssue(c.id, { status: st, response: t, notify });
    if (delivery === false) return;
    onClose();
    const emailNote =
      delivery?.status === "sent"
        ? " · Email notification sent."
        : delivery?.status === "failed"
          ? " · Email notification failed."
          : delivery?.status === "queued"
            ? " · Email queued (no provider connected yet)."
            : "";
    designToast("Response sent.", "ok", `Issue ${shortRef(c.id)} updated to ${st}${emailNote}`);
  };
  const cell = (l: string, val: React.ReactNode, pill?: boolean) => (
    <div>
      <div className="sm muted">{l}</div>
      {pill ? <div style={{ marginTop: 4 }}>{val}</div> : <div className="strong" style={{ marginTop: 2 }}>{val}</div>}
    </div>
  );
  return (
    <DesignDrawer
      open={open}
      onClose={onClose}
      title={`Issue Details · ${shortRef(c.id)}`}
      sub={c.subject}
      foot={
        <>
          <button type="button" className="btn" onClick={onClose}>
            <Icon name="x" size={15} />
            Close
          </button>
          {closed ? null : (
            <button type="button" className="btn btn-primary" onClick={save}>
              <Icon name="send" size={14} />
              Save And Update
            </button>
          )}
        </>
      }
    >
      <div className="dsec">
        <div style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 12 }}>
          {cell("Reported By", c.reporterName)}
          {cell("Role", c.reporterRole)}
          {cell("Category", <span className={`pill ${catTone}`} style={{ height: 23, fontSize: "11.5px" }}>{c.type || "Feedback"}</span>, true)}
          {cell("Campus", v.campusName)}
          {cell("Date Reported", fdate(c.date))}
          {cell("Current Status", <span className={`pill ${stTone}`} style={{ height: 23, fontSize: "11.5px" }}>{c.status}</span>, true)}
        </div>
      </div>
      <div className="dsec">
        <div className="lbl" style={{ marginBottom: 8 }}>
          Issue Detail
        </div>
        <div style={{ padding: "12px 14px", border: "1px solid var(--border)", borderRadius: 10, background: "var(--fill-2)", fontSize: "13.5px", lineHeight: 1.55, color: "var(--text)", whiteSpace: "pre-line" }}>{c.detail}</div>
        {c.response ? (
          <div style={{ marginTop: 14 }}>
            <div className="lbl" style={{ marginBottom: 8 }}>
              Previous Replies (1)
            </div>
            <div style={{ padding: "10px 12px", border: "1px solid var(--border)", borderRadius: 10, background: "var(--fill-2)", marginBottom: 8 }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 4 }}>
                <strong>{c.responseBy ? `${c.responseBy} · ${c.responseRole}` : isSupabaseConfigured() ? "School reply" : `${v.person} · School Admin`}</strong>
                <span className="muted">{c.responseAt ? fdate(c.responseAt) : ""}</span>
              </div>
              <div style={{ fontSize: 13, color: "var(--text-2)", whiteSpace: "pre-line" }}>{c.response}</div>
            </div>
          </div>
        ) : null}
      </div>
      {closed ? (
        <div className="dsec">
          <div className="sm muted">{c.response ? "This issue is resolved. The response can no longer be changed." : "This issue is resolved. No reply was written."}</div>
        </div>
      ) : (
      <div className="dsec">
        <div className="form-grid">
          <div className="field span2">
            <span className="lbl">Update Issue Status</span>
            <Sel
              id="sg-adm-iss-status"
              opts={["Open", "In Review", "Resolved"]}
              value={st}
              onChange={(v) => setSt(v as typeof st)}
            />
          </div>
          <div className="field span2">
            <span className="lbl">School Admin Response</span>
            <textarea id="sg-adm-iss-reply" rows={4} placeholder={`Write your reply to ${c.reporterName}…`} value={txt} onChange={(e) => setTxt(e.target.value)} />
          </div>
          <label className="check span2" style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <input type="checkbox" id="sg-ir-email" checked={notify} onChange={(e) => setNotify(e.target.checked)} />{" "}
            Notify reporter &amp; Campus Admin via email
          </label>
        </div>
      </div>
      )}
    </DesignDrawer>
  );
}

/* ---------- tests (openTest) ---------- */
function TestOpen({ id, open, onClose }: OP & { id: string }) {
  const T = useTests();
  const v = useAdminView();
  const t = T.find((x) => x.id === id);
  const router = typeof window !== "undefined" ? window : null;
  const [edit, setEdit] = useState(false);
  // Each student's mark for a completed paper (database mode; demo tests have none).
  const [marks, setMarks] = useState<{ id: string; roll: number | null; name: string; obtained: number | null }[] | null>(null);
  const [passMark, setPassMark] = useState(40);
  const completed = !!t?.done;
  useEffect(() => {
    if (!completed || !isSupabaseConfigured()) return;
    let live = true;
    fetch(`/api/teacher/test-marks?testId=${encodeURIComponent(id)}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!live || !d) return;
        setMarks(d.students);
        setPassMark(d.passMark);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [id, completed]);
  if (!t) return null;
  if (edit) return <TestForm id={id} open={open} onClose={onClose} />;
  // Upcoming paper: details first, the form only after Edit.
  if (!t.done)
    return (
      <DesignDrawer
        open={open}
        onClose={onClose}
        title={`${t.subject} ${t.kind.toLowerCase()}`}
        sub={`${t.className} · ${fdate(t.date)} · upcoming`}
        foot={
          <>
            <button type="button" className="btn" onClick={onClose}>
              <Icon name="x" size={15} />
              Close
            </button>
            <button type="button" className="btn btn-primary" onClick={() => setEdit(true)}>
              <Icon name="edit" size={15} />
              Edit
            </button>
          </>
        }
      >
        <section className="dsec">
          <dl className="kv">
            <dt>
              <Icon name="calendar" size={13} />
              When
            </dt>
            <dd>
              {WEEKDAY[dow(t.date)]}, {fdate(t.date)} at {t12(t.time)} · {t.dur} min
            </dd>
            <dt>
              <Icon name="book" size={13} />
              Title
            </dt>
            <dd>{t.title}</dd>
            {t.topics ? (
              <>
                <dt>
                  <Icon name="book" size={13} />
                  Topics
                </dt>
                <dd>{t.topics}</dd>
              </>
            ) : null}
            <dt>
              <Icon name="user" size={13} />
              Teacher
            </dt>
            <dd>{t.teacher}</dd>
            <dt>
              <Icon name="award" size={13} />
              Marks
            </dt>
            <dd>Out of {t.totalMarks}</dd>
          </dl>
        </section>
      </DesignDrawer>
    );
  const passed = t.passPct != null ? Math.round((t.passPct / 100) * v.students.filter((s) => s.className === t.className).length) : 0;
  const n = v.students.filter((s) => s.className === t.className).length;
  const got = (marks ?? []).filter((m) => m.obtained !== null).sort((a, b) => b.obtained! - a.obtained!);
  const passes = got.filter((m) => (m.obtained! / t.totalMarks) * 100 >= passMark).length;
  return (
    <DesignDrawer
      open={open}
      onClose={onClose}
      title={`${t.subject} ${t.kind.toLowerCase()}`}
      sub={`${t.id} · ${t.className} · ${fdate(t.date)} · completed`}
      foot={
        <>
          <button className="btn" onClick={onClose}>
            <Icon name="x" size={15} />
            Close
          </button>
          <button type="button" className="btn" onClick={() => setEdit(true)}>
            <Icon name="edit" size={15} />
            Edit
          </button>
          {v.feat("testreports") ? (
            <button
              className="btn btn-primary"
              onClick={() => {
                onClose();
                router?.location.assign(`/admin/exams?tab=tests&test=${encodeURIComponent(t.id)}`);
              }}
            >
              <Icon name="chart" size={15} />
              Open test report
            </button>
          ) : null}
        </>
      }
    >
      <section className="dsec">
        <dl className="kv">
          <dt>
            <Icon name="book" size={13} />
            Topics
          </dt>
          <dd>{t.title}</dd>
          <dt>
            <Icon name="user" size={13} />
            Teacher
          </dt>
          <dd>{t.teacher}</dd>
          <dt>
            <Icon name="award" size={13} />
            Marks
          </dt>
          <dd>Out of {t.totalMarks}</dd>
        </dl>
      </section>
      <section className="dsec">
        <div className="oc-kpis">
          <div>
            <b>{Math.round(t.avg)}%</b>
            <span>Class average</span>
          </div>
          <div>
            <b>{got[0]?.obtained ?? "—"}/{t.totalMarks}</b>
            <span>Highest</span>
          </div>
          <div>
            <b>{got[got.length - 1]?.obtained ?? "—"}/{t.totalMarks}</b>
            <span>Lowest</span>
          </div>
          <div>
            <b>
              {got.length ? `${passes}/${got.length}` : `${passed}/${n}`}
            </b>
            <span>Passed</span>
          </div>
        </div>
      </section>
      {got.length ? (
        <section className="dsec">
          <table className="table ts-marks">
            <thead>
              <tr>
                <th>Roll</th>
                <th>Student</th>
                <th>Marks</th>
                <th>Result</th>
              </tr>
            </thead>
            <tbody>
              {got.map((m) => (
                <tr key={m.id}>
                  <td className="num">{m.roll ?? "—"}</td>
                  <td>{m.name}</td>
                  <td className="num">{m.obtained}</td>
                  <td>
                    {(m.obtained! / t.totalMarks) * 100 >= passMark ? <span className="badge b-green">Pass</span> : <span className="badge b-red">Fail</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : null}
    </DesignDrawer>
  );
}
function TestForm({ id, open, onClose }: OP & { id?: string }) {
  const v = useAdminView();
  const { guard, setExt } = useAdminUi();
  const T = useTests();
  const t = id ? T.find((x) => x.id === id) : undefined;
  const remove = async () => {
    if (!guard() || !t) return;
    if (!(await v.deleteTest(t.id))) return;
    if (!isSupabaseConfigured()) setExt((e) => ({ ...e, delTests: [...e.delTests, t.id] }));
    onClose();
    designToast("Test deleted", "ok", `${t.subject} ${t.kind.toLowerCase()} · ${t.className} · ${fdate(t.date)}`, {
      label: "Undo",
      icon: "undo",
      onClick: async () => {
        setExt((e) => ({ ...e, delTests: e.delTests.filter((x) => x !== t.id) }));
        // The DB row was deleted: Undo re-creates it.
        if (!(await v.addTest({ date: t.date, className: t.className, subject: t.subject, title: t.title, totalMarks: t.totalMarks, testType: t.testType, startTime: t.startTime, durationMin: t.durationMin, topics: t.topics }))) return;
        designToast("Test restored", "info");
      },
    });
  };
  const teachers = v.staff.filter((s) => s.role === "Teacher").map((s) => s.name);
  const minDate = minTodayIso(v.today);
  const [f, setF] = useState({
    cls: t?.className ?? (v.classLabels.includes("Class One-A") ? "Class One-A" : v.classLabels[0] ?? ""),
    subject: t?.subject ?? "English",
    kind: t?.kind ?? "Quiz",
    marks: String(t?.totalMarks ?? 20),
    date: t?.date ?? addDays(minDate, 5),
    time: t?.time ?? "09:00",
    dur: String(t?.dur ?? 20),
    teacher: t?.teacher && t.teacher !== "—" ? t.teacher : teachers[0] ?? "",
    title: t?.title ?? "",
    topics: t?.topics ?? "",
  });
  const [err, setErr] = useState("");
  const [other, setOther] = useState(!TEST_KINDS.includes(f.kind));
  const up = (x: Partial<typeof f>) => setF((y) => ({ ...y, ...x }));
  const save = useOnce(async () => {
    setErr("");
    if (!guard()) return;
    if (!f.kind.trim()) return setErr("Enter the test or exam type.");
    const missing = [!f.title.trim() && "title", !f.date && "date", !f.time && "time", !(+f.marks > 0) && "total marks", !t && !f.topics.trim() && "syllabus topics"].filter(Boolean);
    if (missing.length) return setErr(`Add the ${missing.join(", ")}.`);
    if (f.date < minDate && f.date !== t?.date) return setErr("Tests can only be scheduled from today onwards.");
    const moved = !t || f.cls !== t.className || f.date !== t.date || f.time !== t.time || +f.dur !== t.dur;
    const other = moved ? T.find((x) => x.id !== t?.id && x.className === f.cls && x.date === f.date && sameTime({ time: f.time, dur: +f.dur }, x)) : undefined;
    if (other) return setErr(`${f.cls} already has a paper at that time on ${fdate(f.date)} (${other.subject} ${other.kind.toLowerCase()}). Choose another time.`);
    const roomOf = (label: string) => v.classes.find((c) => v.classLabel(c) === label)?.room.trim().toLowerCase();
    const room = roomOf(f.cls);
    const inRoom = moved && room ? T.find((x) => x.id !== t?.id && x.className !== f.cls && x.date === f.date && roomOf(x.className) === room && sameTime({ time: f.time, dur: +f.dur }, x)) : undefined;
    if (inRoom) return setErr(`Room ${room!.toUpperCase()} is taken at that time on ${fdate(f.date)} by ${inRoom.className} (${inRoom.subject} ${inRoom.kind.toLowerCase()}). Choose another time.`);
    if (t) {
      const patch: { className?: string; subject?: string; title?: string; date?: string; totalMarks?: number; testType?: string; startTime?: string; durationMin?: number; topics?: string } = {};
      if (f.kind !== t.kind) patch.testType = f.kind;
      if (f.time !== t.time) patch.startTime = f.time;
      if (+f.dur > 0 && +f.dur !== t.dur) patch.durationMin = Math.round(+f.dur);
      if (f.topics.trim() !== (t.topics ?? "")) patch.topics = f.topics.trim();
      if (f.cls !== t.className) patch.className = f.cls;
      if (f.subject !== t.subject) patch.subject = f.subject;
      if (f.title.trim() !== t.title) patch.title = f.title.trim();
      if (f.date !== t.date) patch.date = f.date;
      if (+f.marks !== t.totalMarks) patch.totalMarks = +f.marks;
      if (Object.keys(patch).length > 0 && !(await v.updateTest(t.id, patch))) return;
      onClose();
      designToast("Test updated", "ok", `${f.subject} ${f.kind.toLowerCase()} · ${f.cls} · ${WEEKDAY[dow(f.date)]}, ${fdate(f.date)} at ${t12(f.time)}.`);
      return;
    }
    if (!(await v.addTest({ date: f.date, className: f.cls, subject: f.subject, title: f.title.trim(), totalMarks: +f.marks, testType: f.kind, startTime: f.time, durationMin: +f.dur > 0 ? Math.round(+f.dur) : undefined, topics: f.topics.trim() }))) return;
    onClose();
    designToast("Test scheduled", "ok", `${f.subject} ${f.kind.toLowerCase()} · ${f.cls} · ${WEEKDAY[dow(f.date)]}, ${fdate(f.date)} at ${t12(f.time)}.`);
  });
  return (
    <DesignDrawer
      open={open}
      onClose={onClose}
      title={t ? "Edit test / exam" : "Schedule test / exam"}
      sub={t ? `${t.id} · ${t.className} · ${fdate(t.date)}` : "Add a quiz, test or exam to the master schedule"}
      foot={
        <>
          {t && !t.done ? (
            <button className="btn btn-danger-ghost" onClick={remove}>
              <Icon name="trash" size={15} />
              Delete
            </button>
          ) : null}
          <CancelBtn onClick={onClose} />
          <button className="btn btn-primary" type="submit" form="ts-form">
            <Icon name="save" size={15} />
            {t ? "Save changes" : "Add to schedule"}
          </button>
        </>
      }
    >
      <form id="ts-form" noValidate onSubmit={(e) => (e.preventDefault(), save())}>
        <input type="hidden" name="id" value={t?.id ?? ""} />
        <div className="grid-2 g-tight">
          <Field label="Class">
            <Sel name="cls" opts={v.classLabels} value={f.cls} onChange={(x) => up({ cls: x })} />
          </Field>
          <Field label="Subject">
            <Sel name="subject" opts={v.subjects} value={f.subject} onChange={(x) => up({ subject: x })} />
          </Field>
          <Field label="Type">
            <Sel name="kind" opts={[...TEST_KINDS, OTHER_KIND]} value={other ? OTHER_KIND : f.kind} onChange={(x) => (setOther(x === OTHER_KIND), up({ kind: x === OTHER_KIND ? "" : x }))} />
          </Field>
          {other ? <FI label="Type name" req type="text" name="kindName" maxLength={40} value={f.kind} placeholder="e.g. Pre-Board Exam" onChange={(e) => up({ kind: e.target.value })} /> : null}
          <FI label="Total marks" req type="number" name="marks" min={5} max={100} value={f.marks} onChange={(e) => up({ marks: e.target.value })} />
          <FI label="Date" req type="date" name="date" value={f.date} min={minDate} onChange={(e) => up({ date: e.target.value })} />
          <FI label="Start time" req type="time" name="time" value={f.time} onChange={(e) => up({ time: e.target.value })} />
          <FI label="Duration (minutes)" type="number" name="dur" min={10} max={180} value={f.dur} onChange={(e) => up({ dur: e.target.value })} />
          <Field label="Teacher">
            <Sel name="teacher" opts={teachers} value={f.teacher} onChange={(x) => up({ teacher: x })} />
          </Field>
        </div>
        <FI label="Title" req type="text" name="title" value={f.title} placeholder="e.g. Place value and money" onChange={(e) => up({ title: e.target.value })} />
        <Field label="Syllabus topics" req>
          <textarea name="topics" rows={3} placeholder="Chapters, pages or skills covered" value={f.topics} onChange={(e) => up({ topics: e.target.value })} />
        </Field>
        <TopicPicker className={f.cls} subject={f.subject} value={f.topics} onChange={(x) => up({ topics: x })} />
        <FormError msg={err} cls="mt-s" />
      </form>
    </DesignDrawer>
  );
}

/* ---------- online class monitor (openOnline) ---------- */
function OnlineDrawer({ id, open, onClose }: OP & { id: string }) {
  const v = useAdminView();
  const o = v.onlineClasses.find((x) => x.id === id);
  const [logF, setLogF] = useState("all");
  if (!o) return null;
  const kids = v.students.filter((s) => s.className === o.className);
  const S = ocSum(o, v.today, kids.length), h = ocHost(o, v.today), start = to24(o.time);
  const n = S.st === "Ended" ? S.marked : S.joined;
  const rows = kids.map((s, i) => ({ s, st: S.st === "Live" ? (i < n ? "In class" : "Not joined") : i < n ? "Present" : "Absent", mins: i < n ? (S.st === "Live" ? Math.max(1, toMin(DEMO_NOW) - toMin(start)) : OC_DUR) : 0, join: i < n ? start : "" }));
  const shown = rows.filter((x) => logF === "all" || (logF === "present" ? x.mins >= OC_DUR * 0.5 || /In class/.test(x.st) : !/^(Present|In class)$/.test(x.st)));
  const K: Record<string, string> = { Present: "green", "In class": "green", Absent: "red", "Not joined": "gray" };
  const exportLog = () =>
    dlCSV(`online-${o.id}-attendance.csv`, [["Student", "Status", "Joined", "Minutes", "Marked"], ...rows.map((x) => [x.s.name, x.st, x.join ? t12(x.join) : "", x.mins, S.st === "Ended" ? (x.mins >= OC_DUR * 0.5 ? "Present" : "Absent") : ""])]);
  return (
    <DesignDrawer
      open={open}
      onClose={onClose}
      title={`${o.subject} · ${o.className}`}
      sub={`Online class · ${shortRef(o.id)}`}
      foot={
        <>
          {S.st !== "Scheduled" && !isSupabaseConfigured() ? (
            <button className="btn" onClick={exportLog}>
              <Icon name="download" size={15} />
              Export log
            </button>
          ) : null}
          <button className="btn btn-primary" onClick={onClose}>
            <Icon name="check" size={15} />
            Done
          </button>
        </>
      }
    >
      <div className="on-dhead">
        <OcBadge st={S.st} />
        <PlatIc p={o.platform} />
      </div>
      <div className="on-info">
        <div>
          <span>Teacher</span>
          <b>{o.teacher}</b>
          {S.st === "Live" ? <em className={`hs ${h.k}`}>{h.t}</em> : null}
        </div>
        <div>
          <span>Date</span>
          <b>{WEEKDAY[dow(o.date)]}, {fdate(o.date)}</b>
        </div>
        <div>
          <span>Time</span>
          <b className="num">{t12(start)} – {t12(fromMin(toMin(start) + ocDur(o)))}</b>
        </div>
        <div>
          <span>Duration</span>
          <b>{ocDur(o)} minutes</b>
        </div>
      </div>
      {S.st === "Scheduled" ? (
        <div className="on-att">
          <p>This class starts at {t12(start)}. Attendance appears once it starts.</p>
        </div>
      ) : (
        <div className="on-att">
          <div>
            <span>{S.st === "Live" ? "Joined so far" : "Attended"}</span>
            <b className="num">{n} of {S.total} students</b>
            <strong className="num">{S.pct}%</strong>
          </div>
          <span className="on-bar" aria-hidden="true"><i style={{ width: `${S.pct}%` }} /></span>
          {isSupabaseConfigured() ? <p>Per-student join times are not recorded.</p> : null}
        </div>
      )}
      {S.st !== "Scheduled" && !isSupabaseConfigured() ? (
        <>
          <div className="on-listhead">
            <h4>Students</h4>
            <div className="segx " style={{ ["--n" as string]: 3, ["--i" as string]: ["all", "present", "issues"].indexOf(logF) }}>
              <span className="segx-thumb" />
              {[["all", "All"], ["present", "Present"], ["issues", "Absent"]].map(([k, l]) => (
                <button type="button" key={k} className={logF === k ? "on" : ""} aria-pressed={logF === k} onClick={() => setLogF(k!)}>
                  {l}
                </button>
              ))}
            </div>
          </div>
          <ul className="on-list" id="oc-log" data-id={o.id}>
            {shown.length ? (
              shown.map((x) => (
                <li key={x.s.id}>
                  <Av name={x.s.name} />
                  <b>{x.s.name}</b>
                  <small className="num">{x.mins ? `${x.mins} min` : ""}</small>
                  <span className={`badge b-${K[x.st] || "gray"}`}>{x.st}</span>
                </li>
              ))
            ) : (
              <li className="empty-row">No students in this view.</li>
            )}
          </ul>
        </>
      ) : null}
    </DesignDrawer>
  );
}

/* ---------- PTM schedule / edit (openPtm + save-ptm) ---------- */
/** Meetings are stored with an end time: keep the old length, 20 minutes for a new one. */
function endAfter(start: string, old: { start: string; end: string }) {
  if (!start) return "";
  const len = toMin(old.end) - toMin(old.start);
  const m = Math.min(toMin(start) + (len > 0 ? len : 20), 23 * 60 + 59);
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

function PtmForm({ id, open, onClose }: OP & { id?: string }) {
  const v = useAdminView();
  const { guard } = useAdminUi();
  const p = id ? v.ptms.find((x) => x.id === id) : undefined;
  const staffT = v.staff.filter((s) => s.role === "Teacher");
  const teachers = staffT.map((s) => s.name);
  // Teachers who share a name are told apart by e-mail.
  const shared = new Set(teachers.filter((n, i) => teachers.indexOf(n) !== i));
  const teacherOpts: Array<string | [string, string]> = staffT.map((s) => (shared.has(s.name) ? [s.id, `${s.name} · ${s.email}`] : s.name));
  const minDate = minTodayIso(v.today);
  const [f, setF] = useState<Omit<AdPtm, "id">>(
    p ?? { date: addDays(minDate, 4), start: "14:30", end: "14:50", cls: v.classLabels.includes("Class One-A") ? "Class One-A" : v.classLabels[0] ?? "", teacher: teachers[0] ?? "", teacherId: staffT[0]?.id, sids: [], mode: "In person", venue: "", link: "", agenda: "", status: "Upcoming", notes: "" }
  );
  const [sibs, setSibs] = useState(true);
  const [q, setQ] = useState("");
  const [err, setErr] = useState("");
  const up = (x: Partial<typeof f>) => setF((y) => ({ ...y, ...x }));
  const pool = v.students.filter((s) => f.cls === "All classes" || s.className === f.cls).sort((a, b) => a.className.localeCompare(b.className) || a.roll - b.roll);
  const save = useOnce(async () => {
    setErr("");
    if (!guard()) return;
    if (!f.cls) return setErr("Choose the class for this meeting.");
    if (shared.has(f.teacher) && !staffT.some((s) => s.id === f.teacherId)) return setErr("Two teachers have this name. Choose the teacher again.");
    if (!f.date || !f.start || !f.agenda.trim()) return setErr("Add a date, start time and the agenda.");
    if (f.status === "Upcoming" && f.date < minDate) return setErr("Upcoming meetings need today’s date or later. Mark past meetings Completed or Cancelled.");
    if (f.status === "Completed" && f.date > minDate) return setErr("A meeting can’t be completed before its date.");
    if (f.mode === "Online" && !/^https?:\/\/\S+/.test(f.link.trim())) return setErr("Online meetings need a meeting link (https://…).");
    let kids = f.sids;
    if (sibs && v.feat("siblings"))
      kids = [...new Set(kids.flatMap((sid) => {
        const fam = v.students.find((s) => s.id === sid)?.familyId;
        return fam ? v.students.filter((s) => s.familyId === fam).map((s) => s.id) : [sid];
      }))];
    const vals = { ...f, sids: kids, venue: f.venue.trim() || (f.mode === "Online" ? "" : "School"), link: f.link.trim(), agenda: f.agenda.trim(), notes: f.notes.trim() };
    const nid = p ? p.id : `PTM-${301 + v.ptms.length}`;
    if (!(await v.savePtm({ ...vals, id: nid }))) return;
    onClose();
    const who = kids.length ? kids.map((sid) => v.students.find((s) => s.id === sid)?.name.split(" ")[0]).join(", ") : f.cls === "All classes" ? "all families" : `every family in ${f.cls}`;
    designToast(p ? "Meeting saved" : "PTM scheduled", "ok", `${nid} · ${fdate(f.date)} ${t12(f.start)} · ${who}${p ? "" : ". Families see it in the parent portal."}`);
  });
  return (
    <DesignDrawer
      open={open}
      onClose={onClose}
      title={p ? "Edit meeting" : "Schedule PTM"}
      sub={p ? `${p.id} · ${p.cls} · ${fdate(p.date)}` : "Parent-teacher meeting for a class, a student or siblings"}
      foot={
        <>
          <CancelBtn onClick={onClose} />
          <button className="btn btn-primary" type="submit" form="ptm-form">
            <Icon name="save" size={15} />
            {p ? "Save meeting" : "Schedule PTM"}
          </button>
        </>
      }
    >
      <form id="ptm-form" noValidate onSubmit={(e) => (e.preventDefault(), save())}>
        <input type="hidden" name="id" value={p?.id ?? ""} />
        <div className="grid-2 g-tight">
          <FI label="Date" req type="date" name="date" value={f.date} min={f.status === "Upcoming" ? minDate : undefined} onChange={(e) => up({ date: e.target.value })} />
          <FI label="Start time" req type="time" name="start" value={f.start} onChange={(e) => up({ start: e.target.value, end: endAfter(e.target.value, f) })} />
          <Field label="Class / section">
            <Sel name="cls" opts={["All classes", ...v.classLabels]} value={f.cls} onChange={(x) => up({ cls: x, sids: [] })} />
          </Field>
          <Field label="Teacher">
            <Sel name="teacher" opts={["All class teachers", ...teacherOpts]} value={shared.has(f.teacher) ? f.teacherId ?? f.teacher : f.teacher} onChange={(x) => { const t = staffT.find((s) => s.id === x); up(t ? { teacher: t.name, teacherId: t.id } : { teacher: x, teacherId: undefined }); }} />
          </Field>
          <Field label="Format">
            <Sel name="mode" opts={["In person", "Online"]} value={f.mode} onChange={(x) => up({ mode: x as AdPtm["mode"] })} />
          </Field>
          {f.mode === "Online" ? (
            <FI label="Meeting link" req type="url" name="link" value={f.link} placeholder="https://meet.google.com/…" onChange={(e) => up({ link: e.target.value })} />
          ) : (
            <FI label="Venue" type="text" name="venue" value={f.venue} placeholder="e.g. Room B-02" onChange={(e) => up({ venue: e.target.value })} />
          )}
          {/* Status and outcome belong to a meeting that already exists. */}
          {p ? (
            <Field label="Status">
              <Sel name="status" opts={["Upcoming", "Completed", "Cancelled"]} value={f.status} onChange={(x) => up({ status: x as AdPtm["status"] })} />
            </Field>
          ) : null}
        </div>
        <Field label="Agenda" req>
          <textarea name="agenda" rows={3} placeholder="What will be discussed?" value={f.agenda} onChange={(e) => up({ agenda: e.target.value })} />
        </Field>
        <div className="dsec-h" style={{ marginTop: 14 }}>
          <span className="lbl-i">
            <Icon name="users" size={13} />
            Students{" "}
            <span className="sm muted" style={{ textTransform: "none", letterSpacing: 0, fontWeight: 500 }}>
              optional · leave empty to invite every family in the class
            </span>
          </span>
        </div>
        <div className="search fp-search">
          <Icon name="search" size={15} />
          <input type="search" placeholder="Filter students" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Filter students" />
        </div>
        <div className="fam-pick" id="fam-pick">
          {pool.length ? (
            pool.map((s) => {
              const fam = v.feat("siblings") && s.familyId ? v.students.filter((x) => x.familyId === s.familyId) : [];
              return (
                <label className="fp-row" key={s.id} hidden={!!q && !`${s.name} ${s.className}`.toLowerCase().includes(q.toLowerCase())}>
                  <input type="checkbox" name="kid" value={s.id} checked={f.sids.includes(s.id)} onChange={(e) => up({ sids: e.target.checked ? [...f.sids, s.id] : f.sids.filter((x) => x !== s.id) })} />
                  <span className="fp-box">
                    <Icon name="tick" size={12} />
                  </span>
                  <Av name={s.name} />
                  <span className="fp-t">
                    <b>{s.name}</b>
                    <small>
                      {s.className} · {s.guardianName}
                    </small>
                  </span>
                  {fam.length ? (
                    <span className="chip" title={`Linked family ${s.familyId}`}>
                      <Icon name="link" size={10} />
                      {" "}
                      {fam.length - 1} sibling{fam.length > 2 ? "s" : ""}
                    </span>
                  ) : null}
                </label>
              );
            })
          ) : (
            <div className="empty-row">No students in this class.</div>
          )}
        </div>
        {v.feat("siblings") ? (
          <label className="cp-check mt-s">
            <input type="checkbox" name="sibs" checked={sibs} onChange={(e) => setSibs(e.target.checked)} />
            <span className="cp-sw" />
            Include linked siblings of selected students
          </label>
        ) : null}
        {p ? (
          <Field label="Outcome notes" cls="mt">
            <textarea name="notes" rows={2} placeholder="Filled in after the meeting" value={f.notes} onChange={(e) => up({ notes: e.target.value })} />
          </Field>
        ) : null}
        <FormError msg={err} cls="mt-s" />
      </form>
    </DesignDrawer>
  );
}

/* ---------- link siblings / manage family (openFamilyForm + save-family) ---------- */
function FamilyForm({ fid, pre, open, onClose }: OP & { fid?: string; pre: string[] }) {
  const v = useAdminView();
  const { guard, setExt } = useAdminUi();
  const kidsOf = (id: string) => v.students.filter((s) => s.familyId === id);
  const famKids = fid ? kidsOf(fid) : [];
  const [picked, setPicked] = useState<string[]>(fid ? famKids.map((s) => s.id) : pre);
  const first = v.students.find((s) => s.id === picked[0]);
  const [f, setF] = useState({ parent: first?.guardianName ?? "", relation: "Guardian", phone: first?.guardianPhone ?? "+92 ", email: "", portal: true, disc: !fid });
  const [q, setQ] = useState("");
  const [err, setErr] = useState("");
  const up = (x: Partial<typeof f>) => setF((y) => ({ ...y, ...x }));
  const sur = first ? first.name.split(" ").slice(-1)[0] : "", gq = first?.guardianName ?? "";
  const order = (s: (typeof v.students)[number]) => (picked.includes(s.id) ? 0 : s.guardianName === gq ? 1 : s.name.endsWith(` ${sur}`) ? 2 : 3);
  const all = v.students.slice().sort((a, b) => order(a) - order(b) || a.className.localeCompare(b.className) || a.name.localeCompare(b.name));
  const dbIdsOf = (ids: string[]) => v.students.filter((s) => ids.includes(s.id) && s.dbId).map((s) => s.dbId!);
  const save = useOnce(async () => {
    setErr("");
    if (!guard()) return;
    if (!f.parent.trim() || !f.phone.replace(/^\+92\s*/, "").trim() || !/^\S+@\S+\.\S+$/.test(f.email.trim())) return setErr("Add the parent’s name, phone and a valid email for the shared login.");
    if (picked.length < 2) return setErr("Pick at least two students to link as siblings.");
    if (isSupabaseConfigured()) {
      if (!(await v.linkFamily({ studentIds: dbIdsOf(picked), familyId: fid, portal: f.portal, siblingDiscount: f.disc, parent: { name: f.parent.trim(), phone: f.phone.trim(), email: f.email.trim() } }))) return;
      onClose();
      const names = picked.map((sid) => v.students.find((s) => s.id === sid)?.name.split(" ")[0]).join(", ");
      designToast(fid ? "Family saved" : "Siblings linked", "ok", `${f.parent.trim()} · ${names}${f.portal ? ` · one parent login (${f.email.trim()})` : ""}`);
      return;
    }
    const id = fid ?? `FAM-${String(Date.now()).slice(-4)}`;
    const snap = Object.fromEntries(v.students.map((s) => [s.id, s.familyId ?? null]));
    setExt((e) => {
      const fam = { ...e.fam };
      famKids.filter((s) => !picked.includes(s.id)).forEach((s) => (fam[s.id] = null));
      picked.forEach((sid) => (fam[sid] = id));
      return { ...e, fam };
    });
    onClose();
    designToast(fid ? "Family saved" : "Siblings linked", "ok", `${id} · ${f.parent.trim()} · ${picked.map((sid) => v.students.find((s) => s.id === sid)?.name.split(" ")[0]).join(", ")} under one login`, {
      label: "Undo",
      icon: "undo",
      onClick: () => {
        setExt((e) => ({ ...e, fam: { ...e.fam, ...Object.fromEntries(picked.concat(famKids.map((s) => s.id)).map((sid) => [sid, snap[sid] ?? null])) } }));
        designToast("Family links restored", "info");
      },
    });
  });
  const dissolve = async () => {
    if (!guard() || !fid) return;
    if (isSupabaseConfigured()) {
      const ids = dbIdsOf(famKids.map((s) => s.id));
      const set = (to: string | null) => v.assignFamilies(Object.fromEntries(ids.map((i) => [i, to])));
      const revoked = await set(null);
      if (!revoked) return;
      onClose();
      designToast("Family unlinked", "ok", `${famKids.length} children are no longer linked and no longer appear in the family's parent login.`, {
        label: "Undo",
        icon: "undo",
        onClick: () => void v.assignFamilies(Object.fromEntries(ids.map((i) => [i, fid])), { restore: revoked }),
      });
      return;
    }
    setExt((e) => ({ ...e, fam: { ...e.fam, ...Object.fromEntries(famKids.map((s) => [s.id, null])) } }));
    onClose();
    designToast("Family unlinked", "ok", `${f.parent} · ${famKids.length} children now have separate parent records.`, {
      label: "Undo",
      icon: "undo",
      onClick: () => {
        setExt((e) => ({ ...e, fam: { ...e.fam, ...Object.fromEntries(famKids.map((s) => [s.id, fid])) } }));
        designToast("Family links restored", "info");
      },
    });
  };
  return (
    <DesignDrawer
      open={open}
      onClose={onClose}
      title={fid ? "Manage family" : "Link siblings"}
      sub={fid ? `${fid} · ${famKids.length} children under one parent account` : "Choose the children and the shared parent account"}
      foot={
        <>
          {fid ? (
            <button className="btn btn-danger-ghost" onClick={dissolve}>
              <Icon name="slash" size={15} />
              Unlink family
            </button>
          ) : null}
          <CancelBtn onClick={onClose} />
          <button className="btn btn-primary" type="submit" form="fam-form">
            <Icon name="link" size={15} />
            {fid ? "Save family" : "Link siblings"}
          </button>
        </>
      }
    >
      <form id="fam-form" noValidate onSubmit={(e) => (e.preventDefault(), save())}>
        <input type="hidden" name="fid" value={fid ?? ""} />
        <div className="dsec-h">
          <span className="lbl-i">
            <Icon name="shield" size={13} />
            Shared parent account
          </span>
        </div>
        <div className="grid-2 g-tight">
          <FI label="Parent / guardian name" req type="text" name="parent" value={f.parent} placeholder="e.g. Waqar Mirza" onChange={(e) => up({ parent: e.target.value })} />
          <Field label="Relation">
            <Sel name="relation" opts={["Father", "Mother", "Guardian"]} value={f.relation} onChange={(x) => up({ relation: x })} />
          </Field>
          <FI label="Phone" req type="tel" name="phone" value={f.phone} onChange={(e) => up({ phone: e.target.value })} />
          <FI label="Login email" req type="email" name="email" value={f.email} placeholder="name@mail.com" onChange={(e) => up({ email: e.target.value })} />
        </div>
        <label className="cp-check mt-s">
          <input type="checkbox" name="portal" checked={f.portal} onChange={(e) => up({ portal: e.target.checked })} />
          <span className="cp-sw" />
          One parent-portal login for all linked children
        </label>
        <div className="dsec-h" style={{ marginTop: 20 }}>
          <span className="lbl-i">
            <Icon name="users" size={13} />
            Children{" "}
            <span className="chip" id="fam-n">
              {picked.length} selected
            </span>
          </span>
        </div>
        <div className="search fp-search">
          <Icon name="search" size={15} />
          <input type="search" placeholder="Search student…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Filter students" />
        </div>
        <div className="fam-pick" id="fam-pick">
          {all.map((s) => {
            const other = s.familyId && s.familyId !== fid;
            return (
              <label className="fp-row" key={s.id} hidden={!!q && !`${s.name} ${s.className} ${s.id} ${s.guardianName}`.toLowerCase().includes(q.toLowerCase())}>
                <input type="checkbox" name="kid" value={s.id} checked={picked.includes(s.id)} onChange={(e) => setPicked((x) => (e.target.checked ? [...x, s.id] : x.filter((y) => y !== s.id)))} />
                <span className="fp-box">
                  <Icon name="tick" size={12} />
                </span>
                <Av name={s.name} />
                <span className="fp-t">
                  <b>{s.name}</b>
                  <small>
                    {s.className} · guardian {s.guardianName}
                  </small>
                </span>
                {other ? (
                  <span className="chip warn" title={`Will move from ${s.familyId}`}>
                    In {s.familyId}
                  </span>
                ) : null}
              </label>
            );
          })}
        </div>
        <label className="cp-check mt">
          <input type="checkbox" name="disc" checked={f.disc} onChange={(e) => up({ disc: e.target.checked })} />
          <span className="cp-sw" />
          Apply the {v.discountRules.siblingSecondChildPct}% sibling discount to younger children (from the next challan)
        </label>
        <FormError msg={err} cls="mt-s" />
      </form>
    </DesignDrawer>
  );
}

/* ---------- export students (openExport('students')) ---------- */
function ExportStudents({ open, onClose }: OP) {
  const v = useAdminView();
  const { ui } = useAdminUi();
  const [i, setI] = useState(0);
  const q = (ui.stuQ || "").trim().toLowerCase(), cls = ui.stuCls || "all";
  const filtered = v.students.filter((s) => (cls === "all" || s.className === cls || s.className.replace("-A", "") === cls) && (!q || `${s.name} ${s.id} ${s.guardianName}`.toLowerCase().includes(q)));
  const opts = [
    { l: "Students matching your filters", h: `${filtered.length} students`, file: "students-filtered.csv", rows: () => [["Admission no.", "Name", "Class", "Roll", "Gender", "Date of birth", "Guardian", "Relation", "Phone", "Email", "Admitted", "Discount"], ...filtered.map((s) => [s.id, s.name, s.className, s.roll, "", "", s.guardianName, "", s.guardianPhone, "", s.admittedOn ? fdate(s.admittedOn) : s.admittedMonth, s.discount])] },
    { l: "All students", h: `${v.students.length} students`, file: "students-all.csv", rows: () => [["Admission no.", "Name", "Class", "Roll", "Gender", "Guardian", "Phone", "Admitted", "Discount"], ...v.students.map((s) => [s.id, s.name, s.className, s.roll, "", s.guardianName, s.guardianPhone, s.admittedOn ? fdate(s.admittedOn) : s.admittedMonth, s.discount])] },
  ];
  const go = () => {
    const o = opts[i]!;
    onClose();
    dlCSV(o.file, o.rows());
  };
  return (
    <DesignModal
      open={open}
      onClose={onClose}
      title="Export students"
      sub="Choose what to download"
      width={520}
      foot={
        <>
          <CancelBtn onClick={onClose} />
          <button className="btn btn-primary" onClick={go}>
            <Icon name="download" size={15} />
            Export
          </button>
        </>
      }
    >
      <div className="ex-opts">
        {opts.map((o, k) => {
          const n = o.rows().length - 1;
          return (
            <label className="ex-opt" key={o.file}>
              <input type="radio" name="ex" value={k} checked={i === k} onChange={() => setI(k)} />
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

/** Always-mounted credentials panel: survives the form closing/remounting. */
function StaffCreds() {
  const v = useAdminView();
  const o = v.lastStaffOnboarding;
  if (!o) return null;
  const copy = (label: string, value: string) =>
    navigator.clipboard
      ?.writeText(value)
      .then(() => designToast(`${label} copied`, "ok"))
      .catch(() => designToast("Copy the value below", "warn", value));
  const badge =
    o.emailStatus?.status === "sent"
      ? `Emailed to ${o.email}`
      : o.emailStatus?.status === "failed"
        ? `Email failed — share these manually${o.emailStatus.error ? ` (${o.emailStatus.error})` : ""}`
        : o.emailStatus?.status === "queued"
          ? "Email queued — no provider connected yet; share these manually."
          : "No email was sent — share these manually.";
  return (
    <DesignDrawer
      open
      onClose={v.clearStaffOnboarding}
      title={o.parent ? "Parent login credentials" : "Staff login credentials"}
      sub={o.staffName}
      foot={
        <button type="button" className="btn btn-primary" onClick={v.clearStaffOnboarding}>
          <Icon name="check" size={15} />
          Done
        </button>
      }
    >
      <div className="form-grid">
        <div className="form-section span2">Hand these to the {o.parent ? "parent" : "staff member"}</div>
        <div className="field span2">
          <span className="lbl">Login page</span>
          <div className="row" style={{ gap: 8 }}>
            <input className="input" readOnly value={`/${v.slug}/login`} style={{ flex: 1 }} />
            <button type="button" className="btn btn-sm" onClick={() => copy("Login page", `/${v.slug}/login`)}>
              <Icon name="link" size={13} /> Copy
            </button>
          </div>
        </div>
        <div className="field span2">
          <span className="lbl">Email</span>
          <div className="row" style={{ gap: 8 }}>
            <input className="input" readOnly value={o.email} style={{ flex: 1 }} />
            <button type="button" className="btn btn-sm" onClick={() => copy("Email", o.email)}>
              <Icon name="mail" size={13} /> Copy
            </button>
          </div>
        </div>
        <div className="field span2">
          <span className="lbl">Temporary password</span>
          <div className="row" style={{ gap: 8 }}>
            <input className="input" readOnly value={o.tempPassword} style={{ flex: 1 }} />
            <button type="button" className="btn btn-sm" onClick={() => copy("Password", o.tempPassword)}>
              <Icon name="lock" size={13} /> Copy
            </button>
          </div>
          <span className="hint">It can be changed in Account Settings; it cannot be shown again.</span>
        </div>
        <div className="span2">
          <span
            className={`badge ${o.emailStatus?.status === "sent" ? "b-Active" : o.emailStatus?.status === "failed" ? "b-Locked" : "b-Grace"}`}
            style={{ textTransform: "none" }}
          >
            {badge}
          </span>
        </div>
      </div>
    </DesignDrawer>
  );
}

export function AdminOverlayHost() {
  return (
    <>
      <AdminOverlaySwitch />
      <StaffCreds />
    </>
  );
}
