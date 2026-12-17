"use client";

/** School Admin · Complaints & Feedback — exact port of design P['ad-complaints'] (final definition). */

import { isSupabaseConfigured } from "@/lib/supabase/env";
import { shortRef } from "@/lib/utils/shortRef";
import React from "react";
import { Icon } from "@/components/design/Icon";
import { SearchSelect } from "@/components/design/SearchSelect";
import { Tween } from "@/components/design/kit";
import { fdate } from "@/lib/design/charts";
import { downloadCSV, exportPrintPDF } from "@/lib/utils/format";
import { designToast } from "@/lib/design/toasts";
import { AdExportBtn, AdHead, AdStat, Segx, StatClick, dlCSV } from "@/components/admin/adKit";
import { useAdminUi, useAdminView } from "@/components/admin/adminUi";
import type { CampusIssue } from "@/lib/services/adminStore";

/** App issues hold at most one admin response: it counts as one reply. */
const replies = (c: CampusIssue) => (c.response ? 1 : 0);

export function AdminComplaintsView() {
  const { open, ui: U, setUi } = useAdminUi();
  const v = useAdminView();
  const C = v.issues, today = v.today;
  const n = (st: string) => C.filter((c) => c.status === st).length;
  const fStat = U.cmpStatus || "all", fSrc = U.cmpSource || "all", fType = U.cmpType || "all", fQ = (U.cmpQ || "").trim().toLowerCase();
  const list = C.filter(
    (c) =>
      (fStat === "all" || c.status === fStat) &&
      (fSrc === "all" || c.reporterRole === fSrc) &&
      (fType === "all" || c.type === fType) &&
      (!fQ || `${c.id} ${shortRef(c.id)} ${c.reporterName} ${c.subject} ${c.detail} ${c.type} ${c.reporterRole}`.toLowerCase().includes(fQ))
  ).sort((a, b) => b.date.localeCompare(a.date));
  const res = n("Resolved"), rate = C.length ? Math.round((res / C.length) * 100) : 0;
  const hasF = fStat !== "all" || fSrc !== "all" || fType !== "all" || !!fQ;
  const view = (id: string) => open({ kind: "complaint", id });

  const rpRows = () => [["ID", "Date", "From", "Type", "Category", "Subject", "Status", "Replies"], ...C.map((c) => [c.id, c.date, c.reporterName, c.type, c.type, c.subject, c.status, replies(c)])];
  const exportCSV = () => {
    downloadCSV(`ilmchain-complaints-${today}.csv`, rpRows());
    designToast("Complaints & Feedback exported (CSV).", "ok");
  };
  const exportPDF = () =>
    exportPrintPDF(
      "Complaints & Feedback Report",
      `${v.campusName} · ${C.length} total items`,
      ["ID", "Date", "Reported By", "Role", "Category", "Subject", "Status"],
      C.map((c) => [shortRef(c.id), fdate(c.date), c.reporterName, c.reporterRole, c.type || "Feedback", c.subject, c.status])
    );
  const exportAll = () =>
    dlCSV("complaints-feedback.csv", [
      ["ID", "Date", "From", "Source", "Type", "Category", "Subject", "Status", "Replies", "Last reply"],
      ...list.map((c) => [c.id, c.date, c.reporterName, c.reporterRole, c.type, c.type, c.subject, c.status, replies(c), ""]),
    ]);

  return (
    <>
      <AdHead
        school={v.school}
        campus={v.campusName}
        title="Complaints And Feedback"
        sub="Clean, centralized desk for parent and teacher complaints, suggestions, and feedback."
        actions={
          <>
            {isSupabaseConfigured() ? null : <AdExportBtn onClick={exportAll} />}
            <button type="button" className="btn" onClick={exportCSV}>
              <Icon name="download" size={14} />
              CSV
            </button>
            <button type="button" className="btn" onClick={exportPDF}>
              <Icon name="file" size={14} />
              PDF
            </button>
          </>
        }
      />
      <div className="stats mb">
        <StatClick onClick={() => setUi({ cmpStatus: "all" })}>
          <AdStat
            label="Total messages"
            value={<Tween k="cmp-tot" val={C.length} />}
            sub={`${C.filter((c) => c.reporterRole === "Parent").length} parents · ${C.filter((c) => c.reporterRole === "Teacher").length} teachers`}
          />
        </StatClick>
        <StatClick onClick={() => setUi({ cmpStatus: "Open" })}>
          <AdStat label="Open" value={<Tween k="cmp-open" val={n("Open")} />} sub="Awaiting first response" />
        </StatClick>
        <StatClick onClick={() => setUi({ cmpStatus: "In Review" })}>
          <AdStat label="In review" value={<Tween k="cmp-rev" val={n("In Review")} />} sub="Currently being handled" />
        </StatClick>
        <StatClick onClick={() => setUi({ cmpStatus: "Resolved" })}>
          <AdStat label="Resolved" value={<Tween k="cmp-done" val={res} />} sub={`${rate}% resolution rate`} />
        </StatClick>
      </div>
      <div className="card">
        <div className="toolbar" style={{ flexWrap: "wrap", gap: 8 }}>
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
          <SearchSelect
            compact
            opts={[
              ["all", "All Roles"],
              ["Parent", "Parents"],
              ["Teacher", "Teachers"],
            ]}
            value={fSrc}
            onChange={(val) => setUi({ cmpSource: val })}
            aria-label="Filter by role"
          />
          <SearchSelect
            compact
            opts={[
              ["all", "All Categories"],
              ["Complaint", "Complaint"],
              ["Suggestion", "Suggestion"],
              ["Feedback", "Feedback"],
            ]}
            value={fType}
            onChange={(val) => setUi({ cmpType: val })}
            aria-label="Filter by category"
          />
          <div className="search">
            <Icon name="search" size={15} />
            <input type="search" placeholder="Search complaints…" value={U.cmpQ || ""} onChange={(e) => setUi({ cmpQ: e.target.value })} aria-label="Search complaints and feedback" />
          </div>
          {hasF ? (
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setUi({ cmpStatus: "all", cmpSource: "all", cmpType: "all", cmpQ: "" })}>
              <Icon name="x" size={13} />
              Reset
            </button>
          ) : null}
          <span className="grow" />
          <span className="sm muted">
            {list.length} item{list.length === 1 ? "" : "s"}
          </span>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>ID And Date</th>
                <th>Reported By</th>
                <th>Category</th>
                <th>Subject</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {list.length ? (
                list.map((c) => {
                  const stTone = c.status === "Resolved" ? "st-Active" : c.status === "In Review" ? "st-Grace" : "st-Locked";
                  const catTone = c.type === "Complaint" ? "st-Locked" : c.type === "Suggestion" ? "st-Grace" : "st-Active";
                  const r = replies(c);
                  return (
                    <tr className="click" key={c.id} onClick={() => view(c.id)}>
                      <td className="nw">
                        <div className="mono strong">{shortRef(c.id)}</div>
                        <div className="sm muted">{fdate(c.date)}</div>
                      </td>
                      <td>
                        <div className="strong">{c.reporterName}</div>
                        <div className="sm muted">{c.reporterRole}</div>
                      </td>
                      <td>
                        <span className={`pill ${catTone}`} style={{ height: 23, fontSize: "11.5px" }}>
                          {c.type || "Feedback"}
                        </span>
                      </td>
                      <td style={{ maxWidth: 300 }}>
                        <div className="strong" style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                          {c.subject}
                        </div>
                        <div className="sm muted">{r ? `${r} repl${r === 1 ? "y" : "ies"}` : "Awaiting first reply"}</div>
                      </td>
                      <td>
                        <span className={`pill ${stTone}`} style={{ height: 23, fontSize: "11.5px" }}>
                          {c.status}
                        </span>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            view(c.id);
                          }}
                        >
                          <Icon name="eye" size={13} />
                          View / Reply
                        </button>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={6}>
                    <div className="empty-row">No complaints or feedback match these filters.</div>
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
