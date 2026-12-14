"use client";

/** Exact port of design P['p-complaints'] (parent-locked.html ~6577) + A['p-cf-*' / 'my-cf' / 't-fb-view' / 'add-parent-cf']. */

import React from "react";
import { Icon } from "@/components/design/Icon";
import { usePcUi, usePcView } from "@/components/parent/pcUi";
import { PcBadge, PcExport, PcHead, PcStat, Segx, StatClick, fshort } from "@/components/parent/pcKit";

export function ParentComplaintsView() {
  const { ui, setUi, open } = usePcUi();
  const v = usePcView();
  const mine = v.complaints.slice().sort((a, b) => b.date.localeCompare(a.date));
  const list = mine.filter((c) => ui.myCf === "all" || c.status === ui.myCf);
  const nOpen = mine.filter((c) => c.status === "Open").length;
  const nRev = mine.filter((c) => c.status === "In Review").length;
  const nRes = mine.filter((c) => c.status === "Resolved").length;
  const kpi = (st: string) => setUi((u) => ({ myCf: u.myCf === st ? "all" : st }));

  return (
    <>
      <PcHead
        v={v}
        title="Complaints And Feedback"
        sub="Submit a complaint or feedback to the school and read replies."
        actions={
          <>
            <PcExport v={v} k="mycf" />
            <button type="button" className="btn btn-primary" onClick={() => open({ kind: "add-cf" })}>
              <Icon name="plus" size={14} />
              Submit Complaint / Feedback
            </button>
          </>
        }
      />
      <div className="stats mb">
        <StatClick onClick={() => kpi("Open")}>
          <PcStat label="Open" value={nOpen} sub="Waiting for reply" />
        </StatClick>
        <StatClick onClick={() => kpi("In Review")}>
          <PcStat label="In Review" value={nRev} sub="Being looked into" />
        </StatClick>
        <StatClick onClick={() => kpi("Resolved")}>
          <PcStat label="Resolved" value={nRes} sub="Completed" />
        </StatClick>
      </div>
      <div className="card">
        <div className="t-att-tb2">
          <Segx opts={[["all", "All"], ["Open", "Open"], ["In Review", "In Review"], ["Resolved", "Resolved"]]} cur={ui.myCf} onPick={(x) => setUi({ myCf: x })} />
          <span className="sm muted">
            {list.length} {list.length === 1 ? "message" : "messages"}
          </span>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Topic</th>
                <th>Replies</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {list.length ? (
                list.map((c) => (
                  <tr key={c.id} className="click" title="Click to read replies" onClick={() => open({ kind: "fb-view", id: c.id })}>
                    <td className="nw">{fshort(c.date)}</td>
                    <td>
                      <div className="strong">{c.subject}</div>
                      <div className="t-diary-snip">
                        {c.category} · {c.body}
                      </div>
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
                      <PcBadge t={c.status} />
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={4}>
                    <div className="empty-row">{mine.length ? "No messages in this tab." : "No messages sent yet."}</div>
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
