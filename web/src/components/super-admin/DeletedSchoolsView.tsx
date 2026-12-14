"use client";

/* Exact DOM port of design-preview/super-admin-locked.html → P['sa-deleted']. */

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { PlanTier } from "@/lib/types/domain";
import { useSuperAdmin, type DeletedSchoolRecord } from "@/lib/services/superAdminStore";
import { useToast } from "@/components/ui/ToastProvider";
import { downloadCSV } from "@/lib/utils/format";
import { Icon } from "@/components/design/Icon";
import { DesignModal, EmptyState, ModalAsDrawerContext, PageHead, PlanBadge, Stat, Tween } from "@/components/design/kit";
import { avatarTone } from "@/lib/design/markup";
import { addDays, fdate, usd } from "@/lib/design/charts";

const RETENTION = 30;
const STATUS_LABEL: Record<string, string> = {
  Trial: "15-Day Trial",
  Active: "Active",
  Grace: "Grace Period",
  Locked: "Read-Only Lockout",
};
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const fshort = (iso: string) => {
  const [, m, d] = iso.split("-");
  return `${d} ${MON[+m - 1]}`;
};
const initials = (n: string) =>
  n
    .replace(/^(Mr\.|Ms\.|Mrs\.|Dr\.|Prof\.)\s*/, "")
    .split(" ")
    .map((x) => x[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

export function DeletedSchoolsView() {
  const router = useRouter();
  const { deletedSchools, restoreSchool, permanentlyDeleteSchool, plans } = useSuperAdmin();
  const { toast } = useToast();
  const [delPlan, setDelPlan] = useState<"all" | PlanTier>("all");
  const [q, setQ] = useState("");
  const [purge, setPurge] = useState<DeletedSchoolRecord | null>(null);
  const [restoring, setRestoring] = useState<string | null>(null);

  const priceOf = (rec: DeletedSchoolRecord) =>
    plans.find((p) => p.tier === rec.school.plan)?.monthlyFeePKR ?? rec.school.monthlyFeePKR;
  const purgeOn = (rec: DeletedSchoolRecord) => addDays(rec.deletedAt.slice(0, 10), RETENTION);

  const D = useMemo(
    () => deletedSchools.slice().sort((a, b) => b.deletedAt.localeCompare(a.deletedAt)),
    [deletedSchools]
  );
  const filtered = D.filter((d) => delPlan === "all" || d.school.plan === delPlan);
  const visible = filtered.filter(
    (d) => !q.trim() || `${d.school.name} ${d.school.city}`.toLowerCase().includes(q.trim().toLowerCase())
  );
  const soon = D.filter((d) => d.daysLeftToRestore <= 7).length;
  const mrr = D.reduce((a, d) => a + priceOf(d), 0);

  const exportCsv = () => {
    downloadCSV("deleted-schools.csv", [
      ["School", "City", "Plan", "Deleted on", "Reason", "Deleted by"],
      ...D.map((d) => [d.school.name, d.school.city, d.school.plan, d.deletedAt.slice(0, 10), d.reason, d.deletedBy ?? "Super Admin"]),
    ]);
    toast("Report exported", "ok", `deleted-schools.csv · ${D.length} row${D.length === 1 ? "" : "s"}`);
  };

  const archive = (d: DeletedSchoolRecord) => {
    const x = d.school;
    downloadCSV(`${x.slug || "school"}-archive.csv`, [
      ["Field", "Value"],
      ["School", x.name],
      ["Portal", `ilmchain.com/${x.slug}`],
      ["City", `${x.city}, ${x.country}`],
      ["Plan", x.plan],
      ["Students", x.studentsCount ?? 0],
      ["Admin", x.principalEmail],
      ["Deleted on", d.deletedAt.slice(0, 10)],
      ["Reason", d.reason],
      ["Purge date", purgeOn(d)],
    ]);
    toast("Archive downloaded", "ok", `${x.name} · settings, invoices and activity history.`);
  };

  const restore = (d: DeletedSchoolRecord) => {
    setRestoring(d.school.id);
    setTimeout(() => {
      restoreSchool(d.school.id);
      setRestoring(null);
      toast(`${d.school.name} restored as ${STATUS_LABEL[d.school.status]}`, "ok", undefined, {
        label: "View",
        icon: "arrow",
        onClick: () => router.push(`/super-admin/schools?open=${d.school.id}`),
      });
    }, 380);
  };

  const openPurge = (d: DeletedSchoolRecord) => {
    setPurge(d);
  };
  const closePurge = () => setPurge(null);
  const submitPurge = (e: React.FormEvent) => {
    e.preventDefault();
    if (!purge) return;
    permanentlyDeleteSchool(purge.school.id);
    toast(`${purge.school.name} was permanently deleted.`, "info");
    setPurge(null);
  };

  return (
    <>
      <PageHead
        title="Deleted Schools"
        sub={`Deleted schools stay here for ${RETENTION} days so you can restore them anytime. After ${RETENTION} days, they are permanently deleted.`}
        actions={
          <button className="btn" onClick={exportCsv}>
            <Icon name="download" size={15} />
            Export
          </button>
        }
      />
      <div className="stats">
        <Stat
          label="Deleted schools"
          icon="trash"
          tone="red"
          value={<Tween k="sa-del" val={D.length} />}
          sub="Can be restored anytime within 30 days"
        />
        <Stat
          label="Deleting forever soon"
          icon="info"
          tone="blue"
          value={<Tween k="sa-del-soon" val={soon} />}
          sub={soon ? "Less than 7 days left — restore if needed" : "None expiring this week"}
        />
        <Stat
          label="Monthly value (PKR)"
          icon="info"
          tone="blue"
          value={<Tween k="sa-del-mrr" val={mrr} fmt="usd" />}
          sub="If all deleted schools are restored"
        />
      </div>
      <div className="info-box">
        <Icon name="info" />
        <div>
          Clicking <strong>Restore</strong> brings back the school with all its students, staff logins, invoices, and
          settings exactly as they were.
        </div>
      </div>
      {D.length ? (
        <div className="card">
          <div className="card-head" style={{ flexWrap: "wrap", gap: 10 }}>
            <div>
              <h3>
                <span className="h-ic t-red">
                  <Icon name="trash" size={15} />
                </span>
                Recently Deleted Schools
              </h3>
              <p>
                {filtered.length} of {D.length} school{D.length > 1 ? "s" : ""} · newest first
              </p>
            </div>
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <select
                className="input"
                style={{ width: "auto", height: 34 }}
                value={delPlan}
                onChange={(e) => setDelPlan(e.target.value as "all" | PlanTier)}
                aria-label="Filter deleted schools by plan"
              >
                <option value="all">All Plans</option>
                <option value="Starter">Starter Plan</option>
                <option value="Growth">Growth Plan</option>
                <option value="Enterprise">Enterprise Plan</option>
              </select>
              <div className="search">
                <Icon name="search" size={15} />
                <input
                  type="search"
                  placeholder="Search school or city"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  aria-label="Search deleted schools"
                />
              </div>
            </div>
          </div>
          <div className="table-wrap">
            <table className="table sa-table">
              <thead>
                <tr>
                  <th>School</th>
                  <th>Plan</th>
                  <th>Deleted On</th>
                  <th>Reason</th>
                  <th>Time Left To Restore</th>
                  <th className="r">Actions</th>
                </tr>
              </thead>
              <tbody>
                {visible.length ? (
                  visible.map((d) => {
                    const x = d.school;
                    const left = Math.max(0, d.daysLeftToRestore);
                    const pct = (left / RETENTION) * 100;
                    const ini = initials(x.name);
                    return (
                      <tr
                        key={x.id}
                        className={`tr-deleted${restoring === x.id ? " tr-restoring" : ""}`}
                        data-del-row={x.id}
                      >
                        <td>
                          <div className="person">
                            <span className="crest" data-tone={avatarTone(ini)}>
                              {ini}
                            </span>
                            <div>
                              <div className="cell-title">{x.name}</div>
                              <div className="cell-sub">
                                <Icon name="pin" size={12} />
                                {x.city}, {x.country} · <Icon name="users" size={12} />
                                {(x.studentsCount ?? 0).toLocaleString("en-US")} students
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="plan-cell nw">
                          <PlanBadge plan={x.plan} />
                          <span style={{ marginTop: 4 }}>{usd(priceOf(d))} / month</span>
                        </td>
                        <td className="nw">
                          <span className="row" style={{ gap: 6, flexWrap: "nowrap" }}>
                            <Icon name="calendar" size={13} />
                            {fdate(d.deletedAt.slice(0, 10))}
                          </span>
                          <span className="cell-sub">
                            by {d.deletedBy ?? "Super Admin"} · was {STATUS_LABEL[x.status]}
                          </span>
                        </td>
                        <td>
                          <div className="reason sm">{d.reason}</div>
                        </td>
                        <td>
                          <div className={`purge ${left <= 7 ? "soon" : ""}`}>
                            <span className="purge-t">
                              {left <= 7 ? (
                                <Icon name="alert" size={12} style={{ display: "inline", verticalAlign: "-2px", marginRight: 3 }} />
                              ) : null}
                              {left} day{left === 1 ? "" : "s"} left · {fshort(purgeOn(d))}
                            </span>
                            <span className="bar">
                              <span style={{ width: `${pct}%` }} />
                            </span>
                          </div>
                        </td>
                        <td className="r nw">
                          <div className="act-cell">
                            <button
                              className="icon-btn"
                              onClick={() => archive(d)}
                              title="Download backup"
                              aria-label={`Download backup for ${x.name}`}
                            >
                              <Icon name="download" />
                            </button>
                            <button className="btn btn-sm" onClick={() => restore(d)}>
                              <Icon name="undo" size={14} />
                              Restore
                            </button>{" "}
                            <button
                              className="icon-btn danger"
                              onClick={() => openPurge(d)}
                              title="Delete forever"
                              aria-label={`Delete ${x.name} forever`}
                            >
                              <Icon name="trash" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={6} className="empty-row">
                      No deleted schools match the selected plan filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <EmptyState
          icon="trash"
          title="No deleted schools"
          text="Schools you delete appear here for 30 days so you can restore them with all their data."
        >
          <button className="btn" onClick={() => router.push("/super-admin")}>
            <Icon name="grid" size={15} />
            Back To Overview
          </button>
        </EmptyState>
      )}

      <ModalAsDrawerContext.Provider value={false}>
        <DesignModal
          open={Boolean(purge)}
          onClose={closePurge}
          title="Delete forever?"
          sub={purge ? `${purge.school.name} · ${purge.school.city}, ${purge.school.country}` : undefined}
          width={480}
          foot={
            <>
              <button type="button" className="btn" onClick={closePurge}>
                <Icon name="x" size={15} />
                No
              </button>
              <button className="btn btn-danger" type="submit" form="purge-form" id="purge-btn">
                <Icon name="trash" size={15} />
                Yes, Delete Forever
              </button>
            </>
          }
        >
          {purge ? (
            <form id="purge-form" onSubmit={submitPurge} noValidate>
              <input type="hidden" name="id" value={purge.school.id} />
              <div className="danger-box">
                <Icon name="alert" size={18} />
                <div>
                  <b>Are you sure you want to permanently delete {purge.school.name}? This can’t be undone.</b>
                  <ul className="danger-list">
                    <li>
                      {(purge.school.studentsCount ?? 0).toLocaleString("en-US")} student records, staff logins and parent
                      accounts are erased
                    </li>
                    <li>Invoices and activity history are erased</li>
                    <li>The school can no longer be restored</li>
                  </ul>
                </div>
              </div>
            </form>
          ) : null}
        </DesignModal>
      </ModalAsDrawerContext.Provider>
    </>
  );
}
