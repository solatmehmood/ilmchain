"use client";

/** Parent Online Classes: app-only (user, 2026-12-28): cards, child pills, rows. */

import { ParentTabs } from "@/components/parent/ParentTabs";
import React from "react";
import { CalendarFilter } from "@/components/design/CalendarFilter";
import { KidPills } from "@/components/parent/KidPills";
import { Icon } from "@/components/design/Icon";
import { OC_ATT_K, usePcUi, usePcView } from "@/components/parent/pcUi";
import { DateTile, OcBadge, PcBadge, PcHead, PcStat, PSel, t12, Segx } from "@/components/parent/pcKit";

export function ParentOnlineView() {
  const { ui, setUi, open } = usePcUi();
  const v = usePcView();
  const k = v.child;
  const L = v.online.filter((o) => o.cls === k.className && !o.cancelled && (!ui.pOcMonth || o.date.startsWith(ui.pOcMonth))).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  const subs = [...new Set(L.map((o) => o.subject).filter(Boolean))].sort();
  const subSel = ui.pOcSub !== "all" && !subs.includes(ui.pOcSub) ? "all" : ui.pOcSub;
  const past = L.filter((o) => v.ocStatus(o) === "Ended"), att = past.map((o) => v.ocAtt(o)), ok = att.filter((a) => a.st !== "Absent").length;
  const live = L.find((o) => v.ocStatus(o) === "Live");
  const upCnt = L.filter((o) => v.ocStatus(o) !== "Ended").length;
  const list = L.filter((o) => {
    const st = v.ocStatus(o), a = st === "Scheduled" ? null : v.ocAtt(o);
    const stOk = ui.pOcSt === "all" || (ui.pOcSt === "upcoming" ? st !== "Ended" : ui.pOcSt === "missed" ? st === "Ended" && !!a && a.st === "Absent" : st === "Ended");
    return stOk && (subSel === "all" || o.subject === subSel);
  });

  return (
    <div className="pc-home pc-list">
      <PcHead v={v} title="Online Classes" sub={v.kids.length > 1 ? undefined : `${k.name} · ${k.className}`} />
      {live ? (
        <div className="card oc-live-card mb">
          <span className="oc-st live">
            <i />
            Live
          </span>
          <div className="grow">
            <b>{live.subject} is live now</b>
            <div className="sm muted">
              {live.teacher} · {live.platform}
            </div>
          </div>
          <a className="btn btn-primary btn-sm" href={live.link} target="_blank" rel="noopener noreferrer">
            <Icon name="video" size={14} />
            Join Class
          </a>
        </div>
      ) : null}
      <div className="stats mb">
        {v.live ? (
            <PcStat label="Past Classes" value={past.length} sub="Attendance is not recorded" />
        ) : (
          <>
              <PcStat label="Attended" value={`${ok}/${past.length}`} sub="Past classes" />
              <PcStat label="Missed" value={past.length - ok} sub={past.length - ok ? "Click to view" : "None missed"} />
          </>
        )}
          <PcStat label="Upcoming" value={upCnt} sub="Scheduled classes" />
      </div>
      <ParentTabs />
      <KidPills v={v} />
      <div className="mb pc-fee-bar">
        <div className="seg-pills">
          <Segx opts={[["all", "All"], ["upcoming", "Upcoming"], ["ended", "Past"]]} cur={ui.pOcSt} onPick={(x) => setUi({ pOcSt: x })} />
        </div>
        <div className="pg-filters">
          {subs.length > 1 ? (
            <PSel name="sub" label="Filter by subject" opts={[["all", "All Subjects"], ...subs.map((x): [string, string] => [x, x])]} value={subSel} onChange={(x) => setUi({ pOcSub: x })} />
          ) : null}
          <CalendarFilter type="month" value={ui.pOcMonth} placeholder="All months" ariaLabel="Month" minWidth={160} clearable={false} onChange={(x) => setUi({ pOcMonth: x })} />
          {ui.pOcMonth ? (
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setUi({ pOcMonth: "" })}>
              <Icon name="x" size={13} />
              Reset
            </button>
          ) : null}
        </div>
      </div>
      <div className="card mb">
        {list.length ? (
          list.map((o) => {
            const st = v.ocStatus(o), a = st === "Scheduled" ? null : v.ocAtt(o);
            return (
              <button type="button" key={o.id} className="pc-fee pc-note" title="Click for details" onClick={() => open({ kind: "oc-view", id: o.id })}>
                <DateTile date={o.date} />
                <span className="pc-fee-t">
                  <span className="pc-note-top">
                    <i>{o.date === v.today ? "Today" : o.platform}</i>
                    {o.date === v.today ? <em>{o.platform}</em> : null}
                  </span>
                  <b>{o.subject}</b>
                  <small>
                    {t12(o.start)} · {o.dur} min · {o.teacher}
                  </small>
                </span>
                <span className="pc-note-end">
                  <OcBadge st={st} />
                  {!v.live && a ? <PcBadge t={a.st} kind={OC_ATT_K[a.st] || "gray"} /> : null}
                </span>
                <Icon name="chevR" size={16} />
              </button>
            );
          })
        ) : (
          <div className="empty-row">No online classes here.</div>
        )}
      </div>
    </div>
  );
}
