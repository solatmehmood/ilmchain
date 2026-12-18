"use client";

/** Exact port of design P['p-online'] (parent-locked.html ~10293) + A['p-oc-*' / 'p-oc-view']. */

import React from "react";
import { Icon } from "@/components/design/Icon";
import { OC_ATT_K, usePcUi, usePcView } from "@/components/parent/pcUi";
import { ChildBar, OcBadge, PcBadge, PcHead, PcStat, PSel, Segx, StatClick, fshort, t12, tblEmpty } from "@/components/parent/pcKit";

export function ParentOnlineView() {
  const { ui, setUi, open } = usePcUi();
  const v = usePcView();
  const k = v.child, first = k.name.split(" ")[0];
  const L = v.online.filter((o) => o.cls === k.className && !o.cancelled).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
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
    <>
      <PcHead v={v} title="Online Classes" sub={`${k.name} · ${k.className}`} />
      <ChildBar v={v} page="p-online" />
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
          <StatClick onClick={() => setUi({ pOcSt: "ended" })}>
            <PcStat label="Past Classes" value={past.length} sub="Attendance is not recorded" />
          </StatClick>
        ) : (
          <>
            <StatClick onClick={() => setUi({ pOcSt: "ended" })}>
              <PcStat label="Attended" value={`${ok}/${past.length}`} sub="Past classes" />
            </StatClick>
            <StatClick onClick={() => setUi({ pOcSt: "missed" })}>
              <PcStat label="Missed" value={past.length - ok} sub={past.length - ok ? "Click to view" : "None missed"} />
            </StatClick>
          </>
        )}
        <StatClick onClick={() => setUi({ pOcSt: "upcoming" })}>
          <PcStat label="Upcoming" value={upCnt} sub="Scheduled classes" />
        </StatClick>
      </div>
      <div className="card mb">
        <div className="t-att-tb1">
          <Segx opts={[["all", "All"], ["upcoming", "Upcoming"], ["ended", "Past"]]} cur={ui.pOcSt} onPick={(x) => setUi({ pOcSt: x })} />
          <PSel name="sub" label="Filter by subject" opts={[["all", "All Subjects"], ...subs.map((x): [string, string] => [x, x])]} value={subSel} onChange={(x) => setUi({ pOcSub: x })} />
          <span className="grow" />
          <span className="sm muted">
            {list.length} {list.length === 1 ? "class" : "classes"}
          </span>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Date And Time</th>
                <th>Subject</th>
                <th>Status</th>
                <th>{first}’s Attendance</th>
              </tr>
            </thead>
            <tbody>
              {list.length
                ? list.map((o) => {
                    const st = v.ocStatus(o), a = st === "Scheduled" ? null : v.ocAtt(o);
                    return (
                      <tr key={o.id} className="click" title="Click for details" onClick={() => open({ kind: "oc-view", id: o.id })}>
                        <td className="nw">
                          <div className="strong">{o.date === v.today ? "Today" : fshort(o.date)}</div>
                          <div className="cell-sub">
                            {t12(o.start)} · {o.dur} min
                          </div>
                        </td>
                        <td>
                          <div className="strong">{o.subject}</div>
                          <div className="cell-sub">
                            {o.teacher} · {o.platform}
                          </div>
                        </td>
                        <td className="nw">
                          <OcBadge st={st} />
                        </td>
                        <td className="nw">
                          {st === "Live" ? (
                            <a className="btn btn-sm btn-primary" href={o.link} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>
                              <Icon name="video" size={13} />
                              Join Now
                            </a>
                          ) : a ? (
                            <PcBadge t={a.st} kind={OC_ATT_K[a.st] || "gray"} />
                          ) : (
                            <span className="sm muted">Upcoming</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                : tblEmpty(4, "No online classes here.")}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
