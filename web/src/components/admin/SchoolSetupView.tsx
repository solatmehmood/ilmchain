"use client";

/** School Admin · School Setup — exact port of design P['ad-setup'] (school-admin-locked.html). */

import { ClassSubjectsCard } from "@/components/admin/ClassSubjectsCard";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import React, { useState } from "react";
import { Icon } from "@/components/design/Icon";
import { ConfirmPopup } from "@/components/design/ConfirmPopup";
import { crestSVG } from "@/lib/design/markup";
import { fdate, usd } from "@/lib/design/charts";
import { AdBadge, AdExportBtn, AdHead, AdRoleBadge, Person, Segx, dlCSV, fshort } from "@/components/admin/adKit";
import { useAdminUi, useAdminView } from "@/components/admin/adminUi";
import { CLASS_CODE, GRADE_KEYS, UpcomingList } from "@/components/admin/AdminOverview";
import { designToast } from "@/lib/design/toasts";

const gradeNum = (g: string) => GRADE_KEYS.indexOf(g);
const DISC_BOX: React.CSSProperties = { padding: "10px 12px", borderRadius: 10, border: "1px solid var(--border)", background: "var(--fill-2)", textAlign: "center" };
const DISC_LBL: React.CSSProperties = { fontSize: 11, fontWeight: 600, textTransform: "uppercase", letterSpacing: ".03em", color: "var(--muted)" };
const DISC_CSS =
  ".sg-disc-grid{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:10px}@media(max-width:960px){.sg-disc-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}@media(max-width:520px){.sg-disc-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}";

export function SchoolSetupView() {
  const { open, ui, setUi, setExt, guard } = useAdminUi();
  const v = useAdminView();
  const { classes, staff, students, sess, profile, discountRules: pol, lateFinePKR, feat, subjects } = v;
  const [newSub, setNewSub] = useState("");
  const [delSubAsk, setDelSubAsk] = useState<string | null>(null);
  const handleAddSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!guard()) return;
    const res = await v.addSubject(newSub);
    if (!res.ok) {
      if (res.error) designToast(res.error, "error");
      return;
    }
    designToast("Subject added", "ok", `${newSub.trim()} is now available across classes, teachers, and tests.`);
    setNewSub("");
  };
  const confirmDeleteSubject = async () => {
    if (!delSubAsk || !guard()) return;
    const name = delSubAsk;
    const res = await v.deleteSubject(name);
    setDelSubAsk(null);
    if (!res.ok) {
      if (res.error) designToast(res.error, "error");
      return;
    }
    designToast("Subject deleted", "ok", `${name} removed from ${v.campusName}.`);
  };
  const cls = v.classLabels;
  const unassigned = classes.filter((c) => !c.teacher || c.teacher === "Unassigned").length;
  const hasAccountant = staff.some((x) => x.role === "Accountant" && x.status === "Active");
  const staffRole = ui.staffRole || "all";
  const activeAdmins = staff.filter((x) => x.role === "School Admin" && x.status === "Active").length;
  const isSelf = (email: string) => email.toLowerCase() === v.email.toLowerCase();
  const teachOf = (name: string) => classes.filter((c) => c.teacher === name).map((c) => ({ cls: v.classLabel(c), ct: true }));

  const exportStaff = () =>
    dlCSV("staff.csv", [["ID", "Name", "Role", "Assignment", "Email", "Status"], ...staff.map((s) => [s.id, s.name, s.role, s.assignment, s.email, s.status])]);

  const list = staff.filter((s) => staffRole === "all" || s.role === staffRole);
  const sorted = classes.slice().sort((a, b) => gradeNum(a.grade) - gradeNum(b.grade) || a.section.localeCompare(b.section));

  return (
    <>
      <AdHead
        school={v.school}
        campus={v.campusName}
        title="School Setup"
        sub={`Manage ${v.campusName} profile, academic session, calendar, classes, discount rules, and staff.`}
        actions={<AdExportBtn onClick={exportStaff} />}
      />
      <div className="grid-2 mb">
        <div className="card">
          <div className="card-head">
            <div>
              <h3>
                <span className="h-ic t-navy">
                  <Icon name="building" size={15} />
                </span>
                Campus profile
              </h3>
              <p>{v.campusName} · contact And branding details</p>
            </div>
            <button type="button" className="btn btn-sm" onClick={() => open({ kind: "edit-profile" })}>
              <Icon name="edit" size={14} />
              Edit profile
            </button>
          </div>
          <div className="card-body">
            <div style={{ display: "flex", alignItems: "center", gap: 14, paddingBottom: 14, borderBottom: "1px solid var(--border)", marginBottom: 14 }}>
              {profile.logo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={profile.logo}
                  alt={v.school}
                  width={52}
                  height={52}
                  style={{ flex: "none", width: 52, height: 52, borderRadius: 12, objectFit: "cover", border: "1px solid var(--border)" }}
                />
              ) : (
                <div style={{ flex: "none" }} dangerouslySetInnerHTML={{ __html: crestSVG(52) }} />
              )}
              <div style={{ minWidth: 0 }}>
                <div className="strong" style={{ fontSize: "15.5px", color: "var(--text)" }}>
                  {v.school}
                </div>
                {profile.motto ? <div className="sm muted">“{profile.motto}”</div> : null}
              </div>
            </div>
            <div style={{ display: "grid", gap: 9, fontSize: 13, color: "var(--text-2)" }}>
              {profile.address ? (
                <div style={{ display: "flex", alignItems: "flex-start", gap: 9 }}>
                  <Icon name="pin" size={14} />
                  <span>{profile.address}</span>
                </div>
              ) : null}
              {profile.phone ? (
                <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
                  <Icon name="phone" size={14} />
                  <span>{profile.phone}</span>
                </div>
              ) : null}
              {profile.email ? (
                <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
                  <Icon name="mail" size={14} />
                  <span>{profile.email}</span>
                </div>
              ) : null}
              {profile.website ? (
                <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
                  <Icon name="globe" size={14} />
                  <span>{profile.website}</span>
                </div>
              ) : null}
            </div>
            <div style={{ marginTop: 14, paddingTop: 12, borderTop: "1px solid var(--border)", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
              <div>
                <div className="strong" style={{ fontSize: 13, color: "var(--text)" }}>
                  Academic session {sess.name}
                </div>
                <div className="sm muted">
                  {fshort(sess.startDate)} – {fshort(sess.endDate)} · {sess.term} · {sess.days}
                </div>
              </div>
              <button type="button" className="btn btn-sm" onClick={() => open({ kind: "edit-session" })}>
                <Icon name="edit" size={14} />
                Edit session
              </button>
            </div>
          </div>
        </div>
        <div className="card" id="su-cal">
          <div className="card-head">
            <div>
              <h3>
                <span className="h-ic t-red">
                  <Icon name="calendar" size={15} />
                </span>
                School calendar
              </h3>
              <p>Upcoming exams, PTMs, events And holidays</p>
            </div>
            <button type="button" className="btn btn-sm" onClick={() => open({ kind: "add-event" })}>
              <Icon name="plus" size={14} />
              Add event
            </button>
          </div>
          <div id="ev-list" className="su-ev">
            <UpcomingList
              events={v.events}
              today={v.today}
              onDel={(e) => {
                if (!guard()) return;
                setExt((x) => ({ ...x, delEvents: [...x.delEvents, e.id] }));
                designToast("Removed from calendar", "warn", `${e.title} · ${fdate(e.date)}`, {
                  label: "Undo",
                  onClick: () => {
                    setExt((x) => ({ ...x, delEvents: x.delEvents.filter((i) => i !== e.id) }));
                    designToast("Event restored", "info", `${e.title} is back on the calendar.`);
                  },
                });
              }}
            />
          </div>
        </div>
      </div>

      <div className="card mb" id="su-cls">
        <div className="card-head">
          <div>
            <h3>
              <span className="h-ic t-blue">
                <Icon name="grid" size={15} />
              </span>
              Classes And sections
            </h3>
            <p>
              {cls.length} sections · {students.length} students enrolled{unassigned ? ` · ${unassigned} without class teacher` : ""} ·{" "}
              {hasAccountant ? "monthly fees managed by Accountant" : "no active Accountant — School Admin can edit class fees"}
            </p>
          </div>
          <button type="button" className="btn btn-sm btn-primary" onClick={() => open({ kind: "add-class" })}>
            <Icon name="plus" size={14} />
            Add section
          </button>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Class</th>
                <th>Class teacher</th>
                <th>Room</th>
                {feat("fees") ? (
                  <th className="r" title={hasAccountant ? "Managed by Accountant under Class Fees" : "No active Accountant — click Edit Fee to update"}>
                    Monthly fee (PKR)
                  </th>
                ) : null}
                <th className="r">Enrolment</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((c) => {
                const k = v.classLabel(c), n = students.filter((s) => s.className === k).length, cap = c.capacity || 28, pct = Math.min(100, (n / cap) * 100);
                return (
                  <tr className="clickable" key={c.id} onClick={() => open({ kind: "edit-class", id: c.id })}>
                    <td>
                      <div className="person">
                        <span className="cls-ic">
                          {CLASS_CODE[c.grade] || ""}
                          {c.section}
                        </span>
                        <div>
                          <div className="cell-title">{k}</div>
                          <div className="cell-sub">
                            {c.grade} · Section {c.section}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td>
                      {c.teacher && c.teacher !== "Unassigned" ? (
                        <Person name={c.teacher} />
                      ) : (
                        <span className="muted row" style={{ gap: 6 }}>
                          <Icon name="user" size={14} />
                          Unassigned
                        </span>
                      )}
                    </td>
                    <td>
                      <span className="row sec" style={{ gap: 6, flexWrap: "nowrap" }}>
                        <Icon name="door" size={14} />
                        {c.room}
                      </span>
                    </td>
                    {feat("fees") ? (
                      <td className="r nw" title={`Tuition ${usd(c.monthlyFeePKR)}`}>
                        <span className="strong num">{usd(c.monthlyFeePKR)}</span>
                        <div className="sm muted">
                          {hasAccountant ? (
                            "Set by Accountant"
                          ) : (
                            <button
                              type="button"
                              className="btn btn-sm"
                              style={{ height: 22, padding: "0 8px", fontSize: 11, marginTop: 3 }}
                              onClick={(e) => {
                                e.stopPropagation();
                                open({ kind: "edit-fee", id: c.id });
                              }}
                            >
                              <Icon name="edit" size={14} />
                              Edit Fee
                            </button>
                          )}
                        </div>
                      </td>
                    ) : null}
                    <td className="r">
                      <div className="cap">
                        <span className="nw">
                          <strong>{n}</strong>
                          <span className="muted"> / {cap}</span>
                        </span>
                        <span className={`bar ${pct >= 90 ? "warn" : ""}`}>
                          <span style={{ width: `${pct}%` }} />
                        </span>
                      </div>
                    </td>
                    <td className="r nw">
                      <div className="row-acts">
                        <button
                          type="button"
                          className="icon-btn"
                          title="Edit section"
                          aria-label={`Edit ${k}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            open({ kind: "edit-class", id: c.id });
                          }}
                        >
                          <Icon name="edit" size={16} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn danger"
                          title={`Delete ${k}`}
                          aria-label={`Delete ${k}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            open({ kind: "del-class", id: c.id });
                          }}
                        >
                          <Icon name="trash" size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card mb" id="su-subjects">
        <div className="card-head" style={{ flexWrap: "wrap", gap: 10 }}>
          <div>
            <h3>
              <span className="h-ic t-green">
                <Icon name="book" size={15} />
              </span>
              Subjects
            </h3>
            <p>{subjects.length} subjects · available in staff assignments, tests, diary, and exam marks</p>
          </div>
          <form onSubmit={handleAddSubject} style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <input
              type="text"
              className="input"
              style={{ width: 220, height: 34 }}
              placeholder="Add subject (e.g. Islamiat)"
              value={newSub}
              onChange={(e) => setNewSub(e.target.value)}
              aria-label="New subject name"
            />
            <button type="submit" className="btn btn-sm btn-primary">
              <Icon name="plus" size={14} />
              Add Subject
            </button>
          </form>
        </div>
        <div className="card-body" style={{ padding: "14px 18px" }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {subjects.map((sub) => (
              <span
                key={sub}
                className="chip"
                style={{ height: 30, padding: "0 8px 0 12px", gap: 6, fontSize: 12.5 }}
              >
                <Icon name="book" size={12} />
                <span>{sub}</span>
                {subjects.length > 1 ? (
                  <button
                    type="button"
                    className="icon-btn danger"
                    style={{ width: 20, height: 20 }}
                    title={`Delete ${sub}`}
                    aria-label={`Delete ${sub}`}
                    onClick={() => setDelSubAsk(sub)}
                  >
                    <Icon name="x" size={12} />
                  </button>
                ) : null}
              </span>
            ))}
          </div>
        </div>
      </div>

      <ConfirmPopup
        open={Boolean(delSubAsk)}
        onClose={() => setDelSubAsk(null)}
        onConfirm={confirmDeleteSubject}
        title="Delete subject?"
        sub={delSubAsk ?? undefined}
        heading={delSubAsk ? `Are you sure you want to delete ${delSubAsk}?` : ""}
        description="Existing tests and marks for this subject are kept, and it will be removed from new subject pickers."
      />

      <div className="card mb" id="su-discounts">
        <style dangerouslySetInnerHTML={{ __html: DISC_CSS }} />
        <div className="card-head">
          <div>
            <h3>
              <span className="h-ic t-amber">
                <Icon name="award" size={15} />
              </span>
              Discount And Concession Rules
            </h3>
            <p>Campus-wide % policy auto-applied at student admission and monthly billing</p>
          </div>
          <button type="button" className="btn btn-sm" onClick={() => open({ kind: "rules" })}>
            <Icon name="edit" size={14} />
            Edit Rules
          </button>
        </div>
        <div className="card-body" style={{ padding: "14px 18px" }}>
          <div className="sg-disc-grid">
            {(
              [
                ["Sibling", `${pol.siblingSecondChildPct}%`, "var(--text)"],
                ["Teacher Child", `${pol.teacherChildPct}%`, isSupabaseConfigured() ? "var(--green-tx)" : "var(--emerald)"],
                ["Merit", `${pol.meritDefaultPct}%`, "var(--text)"],
                ["Reference", `${pol.referenceDefaultPct ?? 10}%`, "var(--text)"],
                ["Custom Cap", `${pol.customMaxPct ?? 30}%`, "var(--text)"],
                ["Late Fine", usd(lateFinePKR), "var(--text)"],
              ] as Array<[string, string, string]>
            ).map(([l, val, color]) => (
              <div style={DISC_BOX} key={l}>
                <div style={DISC_LBL}>{l}</div>
                <div className="strong num" style={{ fontSize: 16, marginTop: 3, color }}>
                  {val}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="card" id="su-staff">
        <div className="card-head" style={{ flexWrap: "wrap", gap: 10 }}>
          <div>
            <h3>
              <span className="h-ic t-amber">
                <Icon name="users" size={15} />
              </span>
              Staff And role assignments
            </h3>
            <p>{staff.length} staff members · role controls portal access</p>
          </div>
          <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
            <Segx
              cur={staffRole}
              onPick={(x) => setUi({ staffRole: x })}
              opts={[
                ["all", <><Icon name="layers" size={13} />All</>, staff.length],
                ["School Admin", <><Icon name="shield" size={13} />School Admin</>],
                ["Accountant", <><Icon name="wallet" size={13} />Accounts</>],
                ["Teacher", <><Icon name="book" size={13} />Teachers</>],
              ]}
            />
            <button type="button" className="btn btn-sm btn-primary" onClick={() => open({ kind: "add-staff" })}>
              <Icon name="user-plus" size={14} />
              Add staff
            </button>
          </div>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Role</th>
                <th>Assignment</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody id="staff-body">
              {list.length ? (
                list.map((s) => {
                  const ta = s.role === "Teacher" ? teachOf(s.name) : [];
                  const deletable = !isSelf(s.email) && !(s.role === "School Admin" && s.status === "Active" && activeAdmins <= 1);
                  return (
                    <tr className="clickable" key={s.id} onClick={() => open({ kind: "edit-staff", id: s.id })}>
                      <td>
                        <Person name={s.name} sub={s.email} />
                      </td>
                      <td>
                        <AdRoleBadge role={s.role} />
                      </td>
                      <td className="sec">
                        {ta.length
                          ? ta.map((x) => (
                              <div className="ta-line" key={x.cls}>
                                <b>{x.cls}</b>
                                {x.ct ? <span className="chip accent">Class teacher</span> : null}
                                <span>—</span>
                              </div>
                            ))
                          : s.assignment}
                      </td>
                      <td>
                        <AdBadge t={s.status} kind={s.status === "Active" ? "green" : "gray"} />
                      </td>
                      <td className="r nw">
                        <div className="row-acts">
                          <button
                            className="icon-btn"
                            title="Edit staff member"
                            aria-label={`Edit ${s.name}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              open({ kind: "edit-staff", id: s.id });
                            }}
                          >
                            <Icon name="edit" size={16} />
                          </button>
                          {deletable ? (
                            <button
                              className="icon-btn danger"
                              title="Delete staff member"
                              aria-label={`Delete ${s.name}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                open({ kind: "del-staff", id: s.id });
                              }}
                            >
                              <Icon name="trash" size={16} />
                            </button>
                          ) : (
                            <span className="icon-btn ghost-lock" title="You can’t delete your own account" onClick={(e) => e.stopPropagation()}>
                              <Icon name="lock" size={15} />
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={5}>
                    <div className="empty-row">No staff in this role.</div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      <ClassSubjectsCard />
    </>
  );
}
