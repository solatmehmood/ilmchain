"use client";

/** Exact port of design P['t-feedback'] (teacher-locked.html ~6350) + A['t-fb-*'] / A['my-cf'] handlers. */

import React, { useState } from "react";
import { StudentFeedbackPanel } from "@/components/teacher/StudentFeedbackPanel";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { Icon } from "@/components/design/Icon";
import { SearchSelect } from "@/components/design/SearchSelect";
import { fdate } from "@/lib/design/charts";
import { useTcUi, useTcView } from "@/components/teacher/tcUi";
import { Segx, TcBadge, TcHead, tcCSV } from "@/components/teacher/tcKit";

export function TeacherFeedbackView() {
  const [about, setAbout] = useState("school");
  const { ui, setUi, open } = useTcUi();
  const v = useTcView();
  const mine = v.complaints.slice().sort((a, b) => b.date.localeCompare(a.date));
  const cats = [...new Set(mine.map((c) => c.category).filter(Boolean))].sort();
  const cat = ui.tFbCat !== "all" && !cats.includes(ui.tFbCat) ? "all" : ui.tFbCat || "all";
  const q = (ui.tFbQ || "").trim().toLowerCase();
  const scoped = mine.filter((c) => (cat === "all" || c.category === cat) && (!q || `${c.id} ${c.subject} ${c.category} ${c.body}`.toLowerCase().includes(q)));
  const list = scoped.filter((c) => ui.myCf === "all" || c.status === ui.myCf);
  const nOpen = scoped.filter((c) => c.status === "Open").length;
  const nRev = scoped.filter((c) => c.status === "In Review").length;
  const nRes = scoped.filter((c) => c.status === "Resolved").length;
  const hasFilter = ui.myCf !== "all" || cat !== "all" || !!q;

  const csv = () => {
    const rows: Array<Array<string | number>> = [["ID", "Date", "Type", "Category", "Subject", "Status", "Replies"]];
    list.forEach((c) => rows.push([c.id, c.date, c.type, c.category, c.subject, c.status, c.thread.length]));
    tcCSV(`teacher-feedback-${v.today}.csv`, rows, "Feedback CSV downloaded.");
  };

  const tabs = isSupabaseConfigured() ? (
    <div className="mb seg-pills">
      <Segx opts={[["school", "To School"], ["students", "About Students"]]} cur={about} onPick={setAbout} />
    </div>
  ) : null;
  if (about === "students") return <StudentFeedbackPanel tabs={tabs} />;

  return (
    <>
      <TcHead
        v={v}
        title="Feedback To School"
        sub="Your messages to the school and their replies."
        actions={
          <>
            <button type="button" className="btn" onClick={csv}>
              <Icon name="download" size={14} />
              Export
            </button>
            <button type="button" className="btn btn-primary" onClick={() => open({ kind: "add-feedback" })}>
              <Icon name="plus" size={14} />
              Submit Feedback
            </button>
          </>
        }
      />
      {tabs}
      <div className="pg-filters mb">
          <div className="search">
            <Icon name="search" size={15} />
            <input type="search" placeholder="Search…" value={ui.tFbQ || ""} aria-label="Search submissions" onChange={(e) => setUi({ tFbQ: e.target.value })} />
          </div>
          {cats.length > 1 ? (
            <SearchSelect
              name="cat"
              compact
              aria-label="Filter by category"
              opts={[["all", "All Categories"], ...cats]}
              value={cat}
              onChange={(val) => setUi({ tFbCat: val })}
            />
          ) : null}
          {hasFilter ? (
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setUi({ myCf: "all", tFbCat: "all", tFbQ: "" })}>
              <Icon name="x" size={13} />
              Reset
            </button>
          ) : null}
      </div>
      <div className="card">
        <div className="toolbar att-filter">
          <div className="seg-pills">
            <Segx
              opts={[
                ["all", `All (${scoped.length})`],
                ["Open", `Open (${nOpen})`],
                ["In Review", `In Review (${nRev})`],
                ["Resolved", `Resolved (${nRes})`],
              ]}
              cur={ui.myCf}
              onPick={(x) => setUi({ myCf: x })}
            />
          </div>
        </div>
        <div className="table-wrap">
          <table className="table t-list">
            <thead>
              <tr>
                <th>Subject</th>
                <th>Category</th>
                <th>Date</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {list.length ? (
                list.map((c) => (
                  <tr key={c.id} className="click" title="Click to view details & responses" onClick={() => open({ kind: "fb-view", id: c.id })}>
                    <td>
                      <div className="strong">{c.subject}</div>
                      <div className="t-diary-snip">{c.thread.length ? `${c.thread.length} ${c.thread.length === 1 ? "reply" : "replies"} · ` : ""}{c.body}</div>
                    </td>
                    <td className="nw">
                      <span className="chip">{c.category}</span>
                    </td>
                    <td className="nw">{fdate(c.date)}</td>
                    <td className="nw">
                      <TcBadge t={c.status} />
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={4}>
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
