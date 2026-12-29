"use client";

/** School Admin · School Setup. App-only layout (owner, 2026-12-26): one settings screen, one topic per tab. */

import type { AdEvent } from "@/components/admin/adminUi";
import { MonthCalendar } from "@/components/admin/MonthCalendar";
import { ClassSubjectsCard } from "@/components/admin/ClassSubjectsCard";
import React, { useEffect, useState } from "react";
import { Icon } from "@/components/design/Icon";
import { ConfirmPopup } from "@/components/design/ConfirmPopup";
import { useSchedule } from "@/lib/services/scheduleStore";
import { crestSVG } from "@/lib/design/markup";
import { fdate, usd } from "@/lib/design/charts";
import { AdHead, Person, Segx, fshort } from "@/components/admin/adKit";
import { useAdminUi, useAdminView } from "@/components/admin/adminUi";
import { CLASS_CODE, GRADE_KEYS, UpcomingList } from "@/components/admin/AdminOverview";
import { designToast } from "@/lib/design/toasts";

const gradeNum = (g: string) => GRADE_KEYS.indexOf(g);
export function SchoolSetupView() {
  const { open, setExt, guard } = useAdminUi();
  const v = useAdminView();
  const { classes, students, sess, profile, discountRules: pol, lateFinePKR, feat, subjects } = v;
  // One topic per tab (owner, 2026-12-26). `?tab=classes` opens that tab from a link.
  const [tab, setTab] = useState("campus");
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("tab");
    if (t) setTab(t);
  }, []);
  const [subView, setSubView] = useState("list");
  const S = useSchedule();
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
  const sorted = classes.slice().sort((a, b) => gradeNum(a.grade) - gradeNum(b.grade) || a.section.localeCompare(b.section));

  const remove = (e: AdEvent) => {
    if (!guard()) return;
    setExt((x) => ({ ...x, delEvents: [...x.delEvents, e.id] }));
    designToast("Removed from calendar", "warn", `${e.title} · ${fdate(e.date)}`, {
      label: "Undo",
      onClick: () => {
        setExt((x) => ({ ...x, delEvents: x.delEvents.filter((i) => i !== e.id) }));
        designToast("Event restored", "info", `${e.title} is back on the calendar.`);
      },
    });
  };
  return (
    <>
      <AdHead
        school={v.school}
        campus={v.campusName}
        title="School Setup"
        sub={`Manage ${v.campusName} profile, academic session, calendar, classes, subjects and discount rules.`}
      />
      <div className="mb">
        <Segx
          cur={tab}
          onPick={setTab}
          opts={[
            ["campus", <><Icon name="building" size={13} />Campus And Calendar</>],
            ["classes", <><Icon name="grid" size={13} />Classes</>, classes.length],
            ["subjects", <><Icon name="book" size={13} />Subjects</>],
            ["discounts", <><Icon name="award" size={13} />Discounts</>],
          ]}
        />
      </div>

      {tab === "campus" ? (
      <div className="grid-2">
        <div className="card">
          <div className="card-head">
            <div>
              <h3>
                <span className="h-ic t-navy">
                  <Icon name="building" size={15} />
                </span>
                Campus profile
              </h3>
              <p>{v.campusName} · contact and branding details</p>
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
              {(
                [
                  ["pin", profile.address],
                  ["phone", profile.phone],
                  ["mail", profile.email],
                  ["globe", profile.website],
                ] as Array<[string, string | undefined]>
              ).map(([icon, value]) =>
                value ? (
                  <div key={icon} style={{ display: "flex", alignItems: "center", gap: 9 }}>
                    <Icon name={icon} size={14} />
                    <span>{value}</span>
                  </div>
                ) : null
              )}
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
              <p>Upcoming exams, PTMs, events and holidays</p>
            </div>
            <button type="button" className="btn btn-sm" onClick={() => open({ kind: "add-event" })}>
              <Icon name="plus" size={14} />
              Add event
            </button>
          </div>
          <div id="ev-list" className="su-ev">
            <UpcomingList events={v.events} today={v.today} onDel={remove} />
          </div>
          <MonthCalendar onDel={remove} />
        </div>
      </div>

      ) : null}

      {tab === "classes" ? (
      <div className="card" id="su-cls">
        <div className="card-head">
          <div>
            <h3>
              <span className="h-ic t-blue">
                <Icon name="grid" size={15} />
              </span>
              Classes And sections
            </h3>
            <p>
              {cls.length} section{cls.length === 1 ? "" : "s"} · {students.length} students enrolled{unassigned ? ` · ${unassigned} without class teacher` : ""}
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
                  <th className="r">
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

      ) : null}

      {tab === "subjects" ? (
      <>
      <div className="mb">
        <Segx
          cur={subView}
          onPick={setSubView}
          opts={[
            ["list", <><Icon name="book" size={13} />Subjects</>, subjects.length],
            ["teachers", <><Icon name="users" size={13} />Subject Teachers</>],
          ]}
        />
      </div>
      {subView === "teachers" ? (
        <ClassSubjectsCard campusSubjects={subjects} />
      ) : (
        <div className="card" id="su-subjects">
          <div className="card-head" style={{ flexWrap: "wrap", gap: 10 }}>
            <div>
              <h3>
                <span className="h-ic t-green">
                  <Icon name="book" size={15} />
                </span>
                Subjects
              </h3>
              <p>All subjects taught at {v.campusName}</p>
            </div>
            <form onSubmit={handleAddSubject} className="su-subj-add">
              <input type="text" className="input" placeholder="New subject" maxLength={60} value={newSub} onChange={(e) => setNewSub(e.target.value)} aria-label="New subject name" />
              <button type="submit" className="btn btn-primary">
                <Icon name="plus" size={14} />
                Add Subject
              </button>
            </form>
          </div>
          <div className="table-wrap">
            <table className="table su-subj-table">
              <thead>
                <tr>
                  <th>Subject</th>
                  <th>Taught in</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {subjects.map((sub) => {
                  const used = S.classes.filter((c) => S.subjectsOfClass(c.id).some((r) => r.subject.toLowerCase() === sub.toLowerCase()));
                  return (
                    <tr key={sub}>
                      <td className="cell-title">{sub}</td>
                      <td className={used.length ? "sec" : "muted"} title={used.map((c) => c.label).join(", ")}>
                        {!used.length ? "Not assigned to a class" : used.length === S.classes.length ? "All classes" : used.length > 3 ? `${used.length} classes` : used.map((c) => c.label).join(", ")}
                      </td>
                      <td className="r nw">
                        <div className="row-acts">
                          {subjects.length > 1 ? (
                            <button type="button" className="icon-btn danger" title={`Delete ${sub}`} aria-label={`Delete ${sub}`} onClick={() => setDelSubAsk(sub)}>
                              <Icon name="trash" size={16} />
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
      </>
      ) : null}

      <ConfirmPopup
        open={Boolean(delSubAsk)}
        onClose={() => setDelSubAsk(null)}
        onConfirm={confirmDeleteSubject}
        title="Delete subject?"
        sub={delSubAsk ?? undefined}
        heading={delSubAsk ? `Are you sure you want to delete ${delSubAsk}?` : ""}
        description="Existing tests and marks for this subject are kept, and it will be removed from new subject pickers."
      />

      {tab === "discounts" ? (
      <div className="card" id="su-discounts">
        <div className="card-head">
          <div>
            <h3>
              <span className="h-ic t-amber">
                <Icon name="award" size={15} />
              </span>
              Discount and concession rules
            </h3>
            <p>Applied automatically at admission and in monthly billing</p>
          </div>
          <button type="button" className="btn btn-sm" onClick={() => open({ kind: "rules" })}>
            <Icon name="edit" size={14} />
            Edit Rules
          </button>
        </div>
        <ul className="su-rules">
          {(
            [
              ["users", "Sibling discount", "For younger brothers and sisters", `${pol.siblingSecondChildPct}%`],
              ["book", "Teacher child", "For children of teaching staff", `${pol.teacherChildPct}%`],
              ["award", "Merit", "Usual merit scholarship", `${pol.meritDefaultPct}%`],
              ["link", "Reference", "Usual referral discount", `${pol.referenceDefaultPct ?? 10}%`],
              ["shield", "Custom discount limit", "Highest custom discount allowed", `${pol.customMaxPct ?? 30}%`],
              ["clock", "Late fine", "Added when a fee is paid late", usd(lateFinePKR)],
            ] as Array<[string, string, string, string]>
          ).map(([icon, label, note, val]) => (
            <li key={label}>
              <span className="h-ic t-amber">
                <Icon name={icon} size={15} />
              </span>
              <div>
                <b>{label}</b>
                <span>{note}</span>
              </div>
              <strong className="num">{val}</strong>
            </li>
          ))}
        </ul>
      </div>
      ) : null}
    </>
  );
}
