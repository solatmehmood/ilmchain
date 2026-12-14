"use client";

/** Exact port of design P['t-feedback'] (teacher-locked.html ~6350) + A['t-fb-*'] / A['my-cf'] handlers. */

import React from "react";
import { Icon } from "@/components/design/Icon";
import { SearchSelect } from "@/components/design/SearchSelect";
import { fdate } from "@/lib/design/charts";
import { useTcUi, useTcView } from "@/components/teacher/tcUi";
import { Segx, StatClick, TcBadge, TcHead, TcStat, tcCSV, tcPDF } from "@/components/teacher/tcKit";

export function TeacherFeedbackView() {
  const { ui, setUi, open } = useTcUi();
  const v = useTcView();
  const mine = v.complaints.slice().sort((a, b) => b.date.localeCompare(a.date));
  const cats = [...new Set(mine.map((c) => c.category).filter(Boolean))].sort();
  const cat = ui.tFbCat !== "all" && !cats.includes(ui.tFbCat) ? "all" : ui.tFbCat || "all";
  const q = (ui.tFbQ || "").trim().toLowerCase();
  const list = mine.filter((c) => (ui.myCf === "all" || c.status === ui.myCf) && (cat === "all" || c.category === cat) && (!q || `${c.id} ${c.subject} ${c.category} ${c.body}`.toLowerCase().includes(q)));
  const nOpen = mine.filter((c) => c.status === "Open").length;
  const nRev = mine.filter((c) => c.status === "In Review").length;
  const nRes = mine.filter((c) => c.status === "Resolved").length;
  const hasFilter = ui.myCf !== "all" || cat !== "all" || !!q;

  const csv = () => {
    const rows: Array<Array<string | number>> = [["ID", "Date", "Type", "Category", "Subject", "Status", "Replies"]];
    mine.forEach((c) => rows.push([c.id, c.date, c.type, c.category, c.subject, c.status, c.thread.length]));
    tcCSV(`teacher-feedback-${v.today}.csv`, rows, "Feedback CSV downloaded.");
  };
  const pdf = () =>
    tcPDF(v, "Teacher Feedback Submissions", `${mine.length} submissions · ${v.TEACHER}`, ["ID", "Date", "Category", "Subject", "Status", "Replies"], mine.map((c) => [c.id, fdate(c.date), c.category, c.subject, c.status, c.thread.length]));

  return (
    <>
      <TcHead
        v={v}
        title="Feedback To School"
        sub="Share feedback or raise concerns with school administration and track responses."
        actions={
          <>
            <button type="button" className="btn" onClick={csv}>
              <Icon name="download" size={14} />
              Export CSV
            </button>
            <button type="button" className="btn" onClick={pdf}>
              <Icon name="file" size={14} />
              Export PDF
            </button>
            <button type="button" className="btn btn-primary" onClick={() => open({ kind: "add-feedback" })}>
              <Icon name="plus" size={14} />
              Submit Feedback
            </button>
          </>
        }
      />
      <div className="stats mb">
        <StatClick title="Show all submissions" onClick={() => setUi({ myCf: "all" })}>
          <TcStat label="Submitted" value={mine.length} sub="By you this session" />
        </StatClick>
        <StatClick title="Filter open submissions" onClick={() => setUi({ myCf: "Open" })}>
          <TcStat label="Open" value={nOpen} sub={nRev ? `+ ${nRev} in review` : "Awaiting admin response"} />
        </StatClick>
        <StatClick title="Filter resolved submissions" onClick={() => setUi({ myCf: "Resolved" })}>
          <TcStat label="Resolved" value={nRes} sub="Closed by administration" />
        </StatClick>
      </div>
      <div className="card">
        <div className="t-att-tb2">
          <Segx
            opts={[
              ["all", `All (${mine.length})`],
              ["Open", `Open (${nOpen})`],
              ["In Review", `In Review (${nRev})`],
              ["Resolved", `Resolved (${nRes})`],
            ]}
            cur={ui.myCf}
            onPick={(x) => setUi({ myCf: x })}
          />
          <span className="sm muted">
            <strong>{list.length}</strong> {list.length === 1 ? "item" : "items"}
          </span>
        </div>
        <div className="t-att-tb1">
          <SearchSelect
            name="cat"
            compact
            aria-label="Filter by category"
            opts={[["all", "All Categories"], ...cats]}
            value={cat}
            onChange={(val) => setUi({ tFbCat: val })}
          />
          <div className="search">
            <Icon name="search" size={15} />
            <input type="search" placeholder="Search subject or ID…" value={ui.tFbQ || ""} aria-label="Search submissions" onChange={(e) => setUi({ tFbQ: e.target.value })} />
          </div>
          {hasFilter ? (
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setUi({ myCf: "all", tFbCat: "all", tFbQ: "" })}>
              <Icon name="x" size={13} />
              Reset
            </button>
          ) : null}
          <span className="grow" />
          <span className="sm muted">Click any row to view responses</span>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Date</th>
                <th>Category</th>
                <th>Subject And Summary</th>
                <th>Replies</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {list.length ? (
                list.map((c) => (
                  <tr key={c.id} className="click" title="Click to view details & responses" onClick={() => open({ kind: "fb-view", id: c.id })}>
                    <td className="mono strong nw">{c.id}</td>
                    <td className="nw">{fdate(c.date)}</td>
                    <td className="nw">
                      <span className="chip">{c.category}</span>
                    </td>
                    <td>
                      <div className="strong">{c.subject}</div>
                      <div className="t-diary-snip">{c.body}</div>
                    </td>
                    <td className="nw">
                      {c.thread.length ? (
                        <>
                          <span className="strong">{c.thread.length}</span> <span className="sm muted">{c.thread.length === 1 ? "reply" : "replies"}</span>
                        </>
                      ) : (
                        <span className="muted">Pending</span>
                      )}
                    </td>
                    <td className="nw">
                      <TcBadge t={c.status} />
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6}>
                    <div className="empty-row">{ui.myCf === "all" && !hasFilter ? "You have not submitted any feedback yet." : "No submissions match this filter."}</div>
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
