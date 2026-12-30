"use client";

/**
 * App-only "Complaints And Feedback" page (user-approved 2026-12-10, not in the locked design).
 * Built only from the design kit + gpKit in the design's page grammar (head, stats, card + table,
 * drawer) while keeping the original app logic: type + campus filters, status/response update,
 * toast "Updated issue status to …".
 */

import { openNote } from "@/lib/services/executiveCampus";
import { Select } from "@/components/design/Select";
import React, { useEffect, useState } from "react";
import { useExecutive, useGpCampuses, type ExecutiveIssue, type IssueStatus } from "@/lib/services/executiveStore";
import { Icon } from "@/components/design/Icon";
import { DesignDrawer } from "@/components/design/kit";
import { fdate } from "@/lib/design/charts";
import { designToast } from "@/lib/design/toasts";
import { GpBadge, GpHead, GpStat, Segx, tblEmpty } from "@/components/executive/gpKit";
import { useGuard } from "@/components/executive/ExecutiveOverlays";

const TYPE_KIND: Record<string, string> = { Complaint: "red", Suggestion: "blue", Feedback: "green" };
const STATUS_KIND: Record<string, string> = { Open: "amber", "In Review": "blue", Resolved: "green" };

export function ComplaintsFeedbackView() {
  const { issues, ui, setUi } = useExecutive();
  const { C } = useGpCampuses();
  const [activeId, setActiveId] = useState<string | null>(null);
  const campusName = (id: string, fallback: string) => C.find((c) => c.id === id)?.name ?? fallback;
  const q = ui.cfQ.trim().toLowerCase();
  // The cards count what the type and campus filters show; status and search narrow the list only.
  const scoped = issues.filter((i) => (ui.cfType === "all" || i.type === ui.cfType) && (ui.cfCamp === "all" || i.campus_id === ui.cfCamp));
  const filtered = scoped.filter(
    (i) =>
      (ui.cfStat === "all" || (ui.cfStat === "open" ? i.status !== "Resolved" : i.status === ui.cfStat)) &&
      (!q || `${i.subject} ${i.reporterName} ${campusName(i.campus_id, i.campusName)}`.toLowerCase().includes(q))
  );
  const n = (st: IssueStatus) => scoped.filter((i) => i.status === st).length;

  return (
    <>
      <GpHead title="Complaints And Feedback" sub="Issues, complaints, suggestions and feedback from every campus." />
      <div className="card mb">
        <div className="cf-bar" style={{ borderBottom: 0 }}>
          <Segx
            opts={[
              ["all", "All"],
              ["Complaint", "Complaints"],
              ["Suggestion", "Suggestions"],
              ["Feedback", "Feedback"],
            ]}
            cur={ui.cfType}
            onPick={(v) => setUi({ cfType: v })}
          />
          <span className="grow" />
          <Select className="input" style={{ width: "auto", height: 34 }} value={ui.cfStat} onChange={(e) => setUi({ cfStat: e.target.value })} aria-label="Filter issues by status">
            <option value="all">All Statuses</option>
            <option value="open">Not Resolved</option>
            <option value="In Review">In Review</option>
            <option value="Resolved">Resolved</option>
          </Select>
          <Select className="input" style={{ width: "auto", height: 34 }} value={ui.cfCamp} onChange={(e) => setUi({ cfCamp: e.target.value })} aria-label="Filter issues by campus">
            <option value="all">All Campuses</option>
            {C.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </div>
      </div>
      <div className="stats stats-4">
        <GpStat label="Total" value={scoped.length} sub="Everything received" />
        <GpStat label="Open" value={n("Open")} sub={openNote(scoped.map((i) => ({ status: i.status, replied: !!i.response })))} />
        <GpStat label="In review" value={n("In Review")} sub="Being handled by the campus" />
        <GpStat label="Resolved" value={n("Resolved")} sub="Closed with a reply" />
      </div>
      <div className="card">
        <div className="cf-bar">
          <input type="search" className="input cf-search" placeholder="Search issues" value={ui.cfQ} onChange={(e) => setUi({ cfQ: e.target.value })} aria-label="Search issues" />
          <span className="grow" />
          <span className="sm muted">{filtered.length} shown</span>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Subject</th>
                <th>Reporter</th>
                <th>Date</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {filtered.length
                ? filtered.map((i) => (
                    <tr key={i.id} className="clickable" onClick={() => setActiveId(i.id)}>
                      <td>
                        <div className="strong">{i.subject}</div>
                        <div className="sm muted">
                          {i.type} · {campusName(i.campus_id, i.campusName)}
                        </div>
                      </td>
                      <td>
                        {i.reporterName}
                        <div className="sm muted">{i.reporterRole}</div>
                      </td>
                      <td className="nw">{fdate(i.date)}</td>
                      <td>
                        <GpBadge t={i.status} kind={STATUS_KIND[i.status]} />
                      </td>
                      <td className="r nw">
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveId(i.id);
                          }}
                        >
                          View
                        </button>
                      </td>
                    </tr>
                  ))
                : tblEmpty(5, "Nothing matches the selected filters.")}
            </tbody>
          </table>
        </div>
      </div>
      <ComplaintDrawer issue={issues.find((x) => x.id === activeId) ?? null} campus={(id, f) => campusName(id, f)} onClose={() => setActiveId(null)} />
    </>
  );
}

function ComplaintDrawer({ issue, campus, onClose }: { issue: ExecutiveIssue | null; campus: (id: string, fallback: string) => string; onClose: () => void }) {
  const { updateIssue } = useExecutive();
  const guard = useGuard();
  const [st, setSt] = useState<IssueStatus>("Open");
  const [resp, setResp] = useState("");
  useEffect(() => {
    if (!issue) return;
    setSt(issue.status);
    setResp(issue.response);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [issue?.id]);
  if (!issue) return null;
  const save = () => {
    if (!guard()) return;
    if (st === "Resolved" && !resp.trim()) {
      designToast("Write a response before marking the issue Resolved.", "error");
      return;
    }
    updateIssue(issue.id, { status: st, response: resp.trim() });
    designToast(`Updated issue status to ${st}.`, "ok");
    onClose();
  };
  return (
    <DesignDrawer
      open
      onClose={onClose}
      title="Issue Details"
      sub={`${campus(issue.campus_id, issue.campusName)} · Submitted ${fdate(issue.date)}`}
      foot={
        <>
          <button type="button" className="btn" onClick={onClose}>
            <Icon name="x" size={15} />
            Close
          </button>
          <button type="button" className="btn btn-primary" id="sg-save-issue-btn" onClick={save}>
            <Icon name="save" size={15} />
            Save Response
          </button>
        </>
      }
    >
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 14 }}>
        <GpBadge t={issue.type} kind={TYPE_KIND[issue.type]} />
        <GpBadge t={issue.status} kind={STATUS_KIND[issue.status]} />
      </div>
      <div className="sg-boundary-grid" style={{ marginTop: 0, marginBottom: 16 }}>
        <div className="sg-boundary-item">
          <span>Reported By</span>
          <b>{issue.reporterName}</b>
        </div>
        <div className="sg-boundary-item">
          <span>Role</span>
          <b>{issue.reporterRole}</b>
        </div>
      </div>
      <div style={{ padding: "14px 16px", border: "1px solid var(--border)", borderRadius: 10, background: "var(--fill-2)", marginBottom: 16 }}>
        <div className="strong" style={{ marginBottom: 6 }}>
          {issue.subject}
        </div>
        <p style={{ margin: 0, fontSize: "13.5px", color: "var(--text)", lineHeight: 1.6 }}>{issue.detail}</p>
      </div>
      <div className="sg-field">
        <label htmlFor="sg-issue-status">Status</label>
        <Select className="sg-input" id="sg-issue-status" value={st} onChange={(e) => setSt(e.target.value as IssueStatus)}>
          <option value="Open">Open</option>
          <option value="In Review">In Review</option>
          <option value="Resolved">Resolved</option>
        </Select>
      </div>
      <div className="sg-field">
        <label htmlFor="sg-issue-response">Response</label>
        <textarea
          className="sg-input"
          id="sg-issue-response"
          rows={4}
          style={{ height: "auto", padding: "10px 12px", resize: "vertical" }}
          placeholder="Write your response or instructions for the campus…"
          maxLength={2000}
          value={resp}
          onChange={(e) => setResp(e.target.value)}
        />
        <div className="sm muted" style={{ textAlign: "right", marginTop: 4 }}>{resp.length}/2000</div>
      </div>
    </DesignDrawer>
  );
}
