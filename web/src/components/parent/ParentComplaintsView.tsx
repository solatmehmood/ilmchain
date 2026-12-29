"use client";

/** Parent Complaints And Feedback: app-only (user, 2026-12-28), same layout as Diary: cards, status pills, month, rows. */

import { ParentTabs } from "@/components/parent/ParentTabs";
import React from "react";
import { CalendarFilter } from "@/components/design/CalendarFilter";
import { Icon } from "@/components/design/Icon";
import { usePcUi, usePcView } from "@/components/parent/pcUi";
import { DateTile, PcBadge, PcExport, PcHead, PcStat, Segx } from "@/components/parent/pcKit";

export function ParentComplaintsView() {
  const { ui, setUi, open } = usePcUi();
  const v = usePcView();
  const mine = v.complaints.filter((c) => !ui.cfMonth || c.date.startsWith(ui.cfMonth)).sort((a, b) => b.date.localeCompare(a.date));
  const list = mine.filter((c) => ui.myCf === "all" || c.status === ui.myCf);
  const count = (st: string) => mine.filter((c) => c.status === st).length;

  return (
    <div className="pc-home pc-list">
      <PcHead
        v={v}
        title="Complaints And Feedback"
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
        <PcStat label="Open" value={count("Open")} sub="Waiting for reply" />
        <PcStat label="In Review" value={count("In Review")} sub="Being looked into" />
        <PcStat label="Resolved" value={count("Resolved")} sub="Completed" />
      </div>
      <ParentTabs />
      <div className="mb pc-fee-bar">
        <div className="seg-pills">
          <Segx opts={[["all", "All"], ["Open", "Open"], ["In Review", "In Review"], ["Resolved", "Resolved"]]} cur={ui.myCf} onPick={(x) => setUi({ myCf: x })} />
        </div>
        <div className="pg-filters">
          <CalendarFilter type="month" value={ui.cfMonth} placeholder="All months" ariaLabel="Month" minWidth={160} clearable={false} onChange={(x) => setUi({ cfMonth: x })} />
          {ui.cfMonth ? (
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setUi({ cfMonth: "" })}>
              <Icon name="x" size={13} />
              Reset
            </button>
          ) : null}
        </div>
      </div>
      <div className="card mb">
        {list.length ? (
          list.map((c) => (
            <button type="button" key={c.id} className="pc-fee pc-note" title="Click to read replies" onClick={() => open({ kind: "fb-view", id: c.id })}>
              <DateTile date={c.date} />
              <span className="pc-fee-t">
                <span className="pc-note-top">
                  <i>{c.type}</i>
                  <em>{c.category.replace(/ & /g, " And ")}</em>
                </span>
                <b>{c.subject}</b>
                <small>{c.thread.length ? `${c.thread.length} ${c.thread.length === 1 ? "reply" : "replies"} · ${c.body}` : c.body}</small>
              </span>
              <span className="pc-note-end">
                <PcBadge t={c.status} />
              </span>
              <Icon name="chevR" size={16} />
            </button>
          ))
        ) : (
          <div className="empty-row">{v.complaints.length ? "No messages here." : "No messages sent yet."}</div>
        )}
      </div>
    </div>
  );
}
