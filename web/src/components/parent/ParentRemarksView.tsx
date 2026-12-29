"use client";

/** Parent Teacher Feedback: app-only (user, 2026-12-28), same layout as Diary. */

import { ParentTabs } from "@/components/parent/ParentTabs";
import React from "react";
import { CalendarFilter } from "@/components/design/CalendarFilter";
import { Icon } from "@/components/design/Icon";
import { KidPills } from "@/components/parent/KidPills";
import { usePcUi, usePcView } from "@/components/parent/pcUi";
import { DateTile, PcBadge, PcHead, PcStat, Segx } from "@/components/parent/pcKit";

export function ParentRemarksView() {
  const { ui, setUi, open } = usePcUi();
  const v = usePcView();
  const k = v.child;
  const mine = v.teacherNotes.filter((n) => n.studentId === k.id && (!ui.tfMonth || n.date.startsWith(ui.tfMonth)));
  const list = mine.filter((n) => ui.tfType === "all" || n.type === ui.tfType);
  const count = (t: string) => mine.filter((n) => n.type === t).length;

  return (
    <div className="pc-home pc-list">
      <PcHead v={v} title="Teacher Feedback" sub={v.kids.length > 1 ? undefined : `${k.name} · ${k.className}`} />
      <div className="stats mb">
        <PcStat label="Needs Improvement" value={count("Needs Improvement")} sub="Please discuss at home" />
        <PcStat label="Appreciation" value={count("Appreciation")} sub="Well done" />
        <PcStat label="All Feedback" value={mine.length} sub="From teachers" />
      </div>
      <ParentTabs />
      <KidPills v={v} />
      <div className="mb pc-fee-bar">
        <div className="seg-pills">
          <Segx opts={[["all", "All"], ["Needs Improvement", "Needs Improvement"], ["Appreciation", "Appreciation"]]} cur={ui.tfType} onPick={(x) => setUi({ tfType: x })} />
        </div>
        <div className="pg-filters">
          <CalendarFilter type="month" value={ui.tfMonth} placeholder="All months" ariaLabel="Month" minWidth={160} clearable={false} onChange={(x) => setUi({ tfMonth: x })} />
          {ui.tfMonth ? (
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setUi({ tfMonth: "" })}>
              <Icon name="x" size={13} />
              Reset
            </button>
          ) : null}
        </div>
      </div>
      <div className="card mb">
        {list.length ? (
          list.map((n) => (
            <button type="button" key={n.id} className="pc-fee pc-note" title="Click for details" onClick={() => open({ kind: "tf-view", id: n.id })}>
              <DateTile date={n.date} />
              <span className="pc-fee-t">
                <span className="pc-note-top">
                  <i>{n.area}</i>
                  <em>{n.teacher}</em>
                </span>
                <b>{n.note}</b>
              </span>
              <span className="pc-note-end">
                <PcBadge t={n.type} kind={n.type === "Appreciation" ? "green" : "amber"} />
              </span>
              <Icon name="chevR" size={16} />
            </button>
          ))
        ) : (
          <div className="empty-row">No teacher feedback here.</div>
        )}
      </div>
    </div>
  );
}
