"use client";

/** School Admin · Complaints & Feedback — exact port of design P['ad-complaints'] (final definition). */

import { shortRef } from "@/lib/utils/shortRef";
import React from "react";
import { Icon } from "@/components/design/Icon";
import { SearchSelect } from "@/components/design/SearchSelect";
import { Tween } from "@/components/design/kit";
import { fdate } from "@/lib/design/charts";
import { downloadCSV } from "@/lib/utils/format";
import { designToast } from "@/lib/design/toasts";
import { AdHead, AdStat, Segx } from "@/components/admin/adKit";
import { useAdminUi, useAdminView } from "@/components/admin/adminUi";
import type { CampusIssue } from "@/lib/services/adminStore";

/** App issues hold at most one admin response: it counts as one reply. */
const replies = (c: CampusIssue) => (c.response ? 1 : 0);

export function AdminComplaintsView() {
  const { open, ui: U, setUi } = useAdminUi();
  const v = useAdminView();
  const today = v.today;
  const fStat = U.cmpStatus || "all", fSrc = U.cmpSource || "all", fType = U.cmpType || "all", fQ = (U.cmpQ || "").trim().toLowerCase();
  // Tabs and cards count what the dropdowns and search leave; the status tab then narrows the table.
  const C = v.issues.filter(
    (c) =>
      (fSrc === "all" || c.reporterRole === fSrc) &&
      (fType === "all" || c.type === fType) &&
      (!fQ || `${c.id} ${shortRef(c.id)} ${c.reporterName} ${c.subject} ${c.detail} ${c.type} ${c.reporterRole}`.toLowerCase().includes(fQ))
  );
  const n = (st: string) => C.filter((c) => c.status === st).length;
  const list = C.filter((c) => fStat === "all" || c.status === fStat).sort((a, b) => b.date.localeCompare(a.date));
  const res = n("Resolved"), rate = C.length ? Math.round((res / C.length) * 100) : 0;
  const oldest = C.filter((c) => c.status === "Open").map((c) => c.date).sort()[0];
  const view = (id: string) => open({ kind: "complaint", id });

  const rpRows = () => [["ID", "Date", "From", "Role", "Type", "Subject", "Status", "Replies"], ...list.map((c) => [c.id, c.date, c.reporterName, c.reporterRole, c.type, c.subject, c.status, replies(c)])];
  const exportCSV = () => {
    downloadCSV(`ilmchain-complaints-${today}.csv`, rpRows());
    designToast("Complaints & Feedback exported (CSV).", "ok");
  };

  return (
    <>
      <AdHead
        school={v.school}
        campus={v.campusName}
        title="Complaints And Feedback"
        sub="Messages from parents and teachers."
        actions={
          <button type="button" className="btn" onClick={exportCSV}>
            <Icon name="download" size={14} />
            Export
          </button>
        }
      />
      <div className="pg-tabs">
        <Segx
          cur={fStat}
          onPick={(x) => setUi({ cmpStatus: x })}
          opts={[
            ["all", `All (${C.length})`],
            ["Open", `Open (${n("Open")})`],
            ["In Review", `In Review (${n("In Review")})`],
            ["Resolved", `Resolved (${res})`],
          ]}
        />
      </div>
      <div className="pg-filters mb">
        <SearchSelect compact opts={[["all", "All roles"], ["Parent", "Parents"], ["Teacher", "Teachers"]]} value={fSrc} onChange={(val) => setUi({ cmpSource: val })} aria-label="Filter by role" />
        <SearchSelect compact opts={[["all", "All types"], ["Complaint", "Complaint"], ["Suggestion", "Suggestion"], ["Feedback", "Feedback"]]} value={fType} onChange={(val) => setUi({ cmpType: val })} aria-label="Filter by type" />
        <div className="search">
          <Icon name="search" size={15} />
          <input type="search" placeholder="Search messages…" value={U.cmpQ || ""} onChange={(e) => setUi({ cmpQ: e.target.value })} aria-label="Search complaints and feedback" />
        </div>
      </div>
      <div className="stats mb">
        <AdStat label="Open" value={<Tween k="cmp-open" val={n("Open")} />} sub={oldest ? `Oldest from ${fdate(oldest)}` : "Nothing waiting"} />
        <AdStat label="In review" value={<Tween k="cmp-rev" val={n("In Review")} />} sub="Being handled" />
        <AdStat label="Resolved" value={<Tween k="cmp-done" val={res} />} sub={`${rate}% of ${C.length} messages`} />
      </div>
      <div className="card">
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Date</th>
                <th>From</th>
                <th>Subject</th>
                <th>Type</th>
                <th>Status</th>
                <th aria-label="View" />
              </tr>
            </thead>
            <tbody>
              {list.length ? (
                list.map((c) => (
                  <tr className="click" key={c.id} onClick={() => view(c.id)}>
                    <td className="nw">{fdate(c.date)}</td>
                    <td>
                      <div className="strong">{c.reporterName}</div>
                      <div className="sm muted">{c.reporterRole}</div>
                    </td>
                    <td className="strong" style={{ maxWidth: 320, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {c.subject}
                    </td>
                    <td className="sec">{c.type || "Feedback"}</td>
                    <td>
                      <span className={`pill ${c.status === "Resolved" ? "st-Active" : c.status === "In Review" ? "st-Grace" : "st-Locked"}`} style={{ height: 23, fontSize: "11.5px" }}>
                        {c.status}
                      </span>
                    </td>
                    <td className="r">
                      <button
                        type="button"
                        className="btn btn-sm btn-ghost"
                        title="View and reply"
                        aria-label="View and reply"
                        onClick={(e) => {
                          e.stopPropagation();
                          view(c.id);
                        }}
                      >
                        <Icon name="eye" size={14} />
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6}>
                    <div className="empty-row">No messages match these filters.</div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
