"use client";

/**
 * Exact port of design P['gp-notices'] (executive-principal-locked.html): 3 KPI stats and the
 * Published Announcements table with a scope filter. New Announcement opens the shared
 * NewAnnouncementModal (design sgOpenAddNotice), which writes to the executive store.
 */

import React, { useState } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { useExecutive, useGpCampuses } from "@/lib/services/executiveStore";
import { Icon } from "@/components/design/Icon";
import { fdate } from "@/lib/design/charts";
import { getAppToday } from "@/lib/services/authService";
import { GpBadge, GpHead, GpStat } from "@/components/executive/gpKit";
import { NewAnnouncementModal } from "@/components/executive/ExecutiveOverlays";

export function NoticesPtmView() {
  const { notices, ui, setUi } = useExecutive();
  const schoolName = useAuth().activeSchool?.name ?? "";
  const { C } = useGpCampuses();
  const [open, setOpen] = useState(false);
  // Email delivery is not wired yet, so every notice is in-app only; a future date reads as Upcoming, as in the design seed.
  const all = notices
    .map((n) => ({ id: n.id, date: n.date, scope: n.campusScope, audience: n.audience, title: n.title, body: n.summary, emailSent: false, status: n.date > getAppToday() ? "Upcoming" : "Published" }))
    .sort((a, b) => b.date.localeCompare(a.date));
  const fScope = ui.gpNotScope || "all";
  const list = all.filter((n) => fScope === "all" || n.scope === fScope);

  return (
    <>
      <GpHead
        title="Announcements"
        sub="Broadcast in-app notices to all campuses or specific campuses."
        actions={
          <button type="button" className="btn btn-primary" onClick={() => setOpen(true)}>
            <Icon name="plus" size={14} />
            New Announcement
          </button>
        }
      />
      <div className="stats">
        <GpStat label="Announcements" value={all.length} sub={`Published across ${schoolName}`} />
        <GpStat label="All-campus broadcasts" value={all.filter((n) => n.scope === "All Campuses").length} sub="Visible to every campus" />
        <GpStat label="Email delivery" value="—" sub="Recorded per send in notification logs" />
      </div>
      <div className="card">
        <div className="card-head" style={{ flexWrap: "wrap", gap: 10 }}>
          <div>
            <h3>
              <span className="h-ic t-navy">
                <Icon name="mail" size={15} />
              </span>
              Published Announcements ({list.length})
            </h3>
            <p>Notices shown in campus portals and delivered via email</p>
          </div>
          <select className="input" style={{ width: "auto", height: 34 }} value={fScope} onChange={(e) => setUi({ gpNotScope: e.target.value })} aria-label="Filter announcements by scope">
            <option value="all">All Scopes</option>
            <option value="All Campuses">All Campuses Only</option>
            {C.map((c) => (
              <option key={c.id} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Target Scope</th>
                <th>Announcement</th>
                <th>Email Alert</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {list.length ? (
                list.map((n) => (
                  <tr key={n.id}>
                    <td className="nw">{fdate(n.date)}</td>
                    <td>
                      <div className="strong">{n.scope}</div>
                      <div className="sm muted">{n.audience}</div>
                    </td>
                    <td>
                      <div className="strong">{n.title}</div>
                      {n.body ? <div className="sm muted">{n.body}</div> : null}
                    </td>
                    <td>
                      <span className="pill st-Grace" style={{ height: 22, fontSize: 11 }}>
                        In-App
                      </span>
                    </td>
                    <td>
                      <GpBadge t={n.status} kind={n.status === "Published" ? "green" : "blue"} />
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} className="empty-row">
                    No announcements match this filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      <NewAnnouncementModal open={open} onClose={() => setOpen(false)} />
    </>
  );
}
