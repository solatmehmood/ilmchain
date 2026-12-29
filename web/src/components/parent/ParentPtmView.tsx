"use client";

/** Parent Meetings: app-only (user, 2026-12-28), same layout as Diary: cards, child pills, type pills, month, rows. */

import { ParentTabs } from "@/components/parent/ParentTabs";
import React from "react";
import { CalendarFilter } from "@/components/design/CalendarFilter";
import { Icon } from "@/components/design/Icon";
import { KidPills } from "@/components/parent/KidPills";
import { PTM_K, usePcUi, usePcView } from "@/components/parent/pcUi";
import { DateTile, PcBadge, PcHead, PcStat, fshort, t12, Segx } from "@/components/parent/pcKit";

export function ParentPtmView() {
  const { ui, setUi, open } = usePcUi();
  const v = usePcView();
  const k = v.child;
  const rel = v.ptms.filter((p) => v.ptmForKid(p, k) && (!ui.ptmMonth || p.date.startsWith(ui.ptmMonth)));
  const isUp = (p: (typeof rel)[number]) => p.status === "Upcoming" && p.date >= v.today;
  const up = rel.filter(isUp).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  const past = rel.filter((p) => !isUp(p)).sort((a, b) => (b.date + b.start).localeCompare(a.date + a.start));
  const list = ui.pPtmSt === "upcoming" ? up : ui.pPtmSt === "past" ? past : [...up, ...past];

  return (
    <div className="pc-home pc-list">
      <PcHead v={v} title="Parent Meetings" sub={v.kids.length > 1 ? undefined : `${k.name} · ${k.className}`} />
      <div className="stats mb">
        <PcStat label="Upcoming" value={up.length} sub={up[0] ? `Next: ${fshort(up[0].date)}` : "None scheduled"} />
        <PcStat label="Past Meetings" value={past.length} sub="Completed" />
        <PcStat label="All Meetings" value={rel.length} sub={ui.ptmMonth ? "This month filter" : "So far"} />
      </div>
      <ParentTabs />
      <KidPills v={v} />
      <div className="mb pc-fee-bar">
        <div className="seg-pills">
          <Segx opts={[["all", "All"], ["upcoming", "Upcoming"], ["past", "Past"]]} cur={ui.pPtmSt} onPick={(x) => setUi({ pPtmSt: x })} />
        </div>
        <div className="pg-filters">
          <CalendarFilter type="month" value={ui.ptmMonth} placeholder="All months" ariaLabel="Month" minWidth={160} clearable={false} onChange={(x) => setUi({ ptmMonth: x })} />
          {ui.ptmMonth ? (
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setUi({ ptmMonth: "" })}>
              <Icon name="x" size={13} />
              Reset
            </button>
          ) : null}
        </div>
      </div>
      <div className="card mb">
        {list.length ? (
          list.map((p) => (
            <button type="button" key={p.id} className="pc-fee pc-note" title="Click for meeting details" onClick={() => open({ kind: "ptm-view", id: p.id })}>
              <DateTile date={p.date} />
              <span className="pc-fee-t">
                <span className="pc-note-top">
                  <i>{p.mode === "Online" ? "Online" : "In person"}</i>
                  <em>{p.teacher}</em>
                </span>
                <b>{p.agenda}</b>
                <small>
                  {t12(p.start)} – {t12(p.end)}
                </small>
              </span>
              <span className="pc-note-end">
                <PcBadge t={p.status} kind={PTM_K[p.status] || "gray"} />
              </span>
              <Icon name="chevR" size={16} />
            </button>
          ))
        ) : (
          <div className="empty-row">No meetings here.</div>
        )}
      </div>
    </div>
  );
}
