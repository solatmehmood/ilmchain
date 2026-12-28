"use client";

/** Teacher · Online Classes — same layout as School Admin Online Classes: tabs, filters, cards, live classes, table. */

import React from "react";
import { Icon } from "@/components/design/Icon";
import { SearchSelect } from "@/components/design/SearchSelect";
import { AdStat, StatClick } from "@/components/admin/adKit";
import { DT } from "@/components/admin/OnlineClassesView";
import { useTcUi, useTcView } from "@/components/teacher/tcUi";
import { OcBadge, PlatIc, Segx, TcHead, fshort, t12, tblEmpty, tcCSV } from "@/components/teacher/tcKit";

export function TeacherOnlineView() {
  const { ui, setUi, open } = useTcUi();
  const v = useTcView();
  const TODAY = v.today;
  const mine = v.myClasses, L = v.online.filter((o) => mine.includes(o.cls));
  const fCls = ui.tOcCls || "all", fPlat = ui.tOcPlat || "all", fQ = (ui.tOcQ || "").trim().toLowerCase();
  const st = (o: (typeof L)[number]) => v.ocStatus(o);
  const todayL = L.filter((o) => o.date === TODAY && !o.cancelled), live = L.filter((o) => st(o) === "Live");
  const sched = L.filter((o) => st(o) === "Scheduled").sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  const past = L.filter((o) => st(o) === "Ended");
  const view = ui.tOc;
  const scoped = L.filter((o) => (fCls === "all" || o.cls === fCls) && (fPlat === "all" || o.platform === fPlat) && (!fQ || `${o.subject} ${o.cls} ${o.teacher} ${o.platform}`.toLowerCase().includes(fQ)));
  const inView = (o: (typeof L)[number], x: string) => (x === "today" ? o.date === TODAY : x === "live" ? st(o) === "Live" : x === "upcoming" ? st(o) === "Scheduled" : x === "past" ? st(o) === "Ended" : true);
  const list = scoped.filter((o) => inView(o, view)).sort((a, b) => (view === "past" ? -1 : 1) * (a.date + a.start).localeCompare(b.date + b.start));
  const hasFilter = view !== "all" || fCls !== "all" || fPlat !== "all" || !!fQ;
  const show = (x: string) => setUi({ tOc: x, tOcCls: "all", tOcPlat: "all", tOcQ: "" });

  const csv = () => {
    const rows: Array<Array<string | number>> = [["Date", "Time", "Duration", "Class", "Subject", "Platform", "Host", "Status"]];
    list.forEach((o) => rows.push([o.date, t12(o.start), `${o.dur} min`, o.cls, o.subject, o.platform, o.teacher, v.ocStatus(o)]));
    tcCSV(`online-classes-${TODAY}.csv`, rows, "Online Classes CSV downloaded.");
  };

  return (
    <>
      <TcHead
        v={v}
        title="Online Classes"
        sub="Your online classes and meeting links."
        actions={
          <>
            <button type="button" className="btn" onClick={csv}>
              <Icon name="download" size={14} />
              Export
            </button>
            {v.myClasses.length ? (
            <button type="button" className="btn btn-primary" onClick={() => open({ kind: "add-online" })}>
              <Icon name="plus" size={14} />
              Schedule Online Class
            </button>
            ) : null}
          </>
        }
      />
      <div className="pg-tabs">
        <Segx
          cur={view}
          onPick={(x) => setUi({ tOc: x })}
          opts={[
            ["all", "All"],
            ["today", `Today (${scoped.filter((o) => inView(o, "today")).length})`],
            ["live", `Live (${scoped.filter((o) => inView(o, "live")).length})`],
            ["upcoming", `Scheduled (${scoped.filter((o) => inView(o, "upcoming")).length})`],
            ["past", `History (${scoped.filter((o) => inView(o, "past")).length})`],
          ]}
        />
        <span className="sm muted">
          {list.length} session{list.length === 1 ? "" : "s"}
        </span>
      </div>
      <div className="pg-filters mb">
          <div className="search">
            <Icon name="search" size={15} />
            <input type="search" placeholder="Search…" value={ui.tOcQ || ""} aria-label="Search online classes" onChange={(e) => setUi({ tOcQ: e.target.value })} />
          </div>
          {mine.length > 1 ? (
            <SearchSelect
              name="cls"
              compact
              aria-label="Filter by class"
              opts={[["all", "All Classes"], ...mine]}
              value={fCls}
              onChange={(val) => setUi({ tOcCls: val })}
            />
          ) : null}
          <SearchSelect
            name="plat"
            compact
            aria-label="Filter by platform"
            opts={[["all", "All Platforms"], ["Zoom", "Zoom"], ["Google Meet", "Google Meet"]]}
            value={fPlat}
            onChange={(val) => setUi({ tOcPlat: val })}
          />
          {hasFilter ? (
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => show("all")}>
              <Icon name="x" size={13} />
              Reset
            </button>
          ) : null}
      </div>
      <div className="stats mb">
        <StatClick title="Show live classes" onClick={() => show("live")}>
          <AdStat label="Live now" value={live.length} sub={live.length ? live.map((o) => o.cls).join(" · ") : "No class in session"} />
        </StatClick>
        <StatClick title="Show today's classes" onClick={() => show("today")}>
          <AdStat label="Today" value={todayL.length} sub={`${todayL.length === 1 ? "session" : "sessions"} today`} />
        </StatClick>
        <StatClick title="Show scheduled classes" onClick={() => show("upcoming")}>
          <AdStat label="Scheduled" value={sched.length} sub={sched.length ? `Next: ${fshort(sched[0]!.date)} · ${t12(sched[0]!.start)}` : "None upcoming"} />
        </StatClick>
        <StatClick title="Show completed classes" onClick={() => show("past")}>
          <AdStat label="Class history" value={past.length} sub="Completed sessions" />
        </StatClick>
      </div>
      {live.length ? (
        <div className="on-live">
          {live.map((o) => (
            <div className="card on-card" key={o.id}>
              <div className="on-top">
                <span>
                  <OcBadge st="Live" />
                  <PlatIc p={o.platform} />
                </span>
                <span className="sm muted num">{t12(o.start)} · {o.dur} min</span>
              </div>
              <div>
                <h4>{o.subject} · {o.cls}</h4>
                <div>{o.teacher}</div>
              </div>
              <div className="on-foot">
                <button type="button" className="btn btn-sm" onClick={() => open({ kind: "online", id: o.id })}>
                  <Icon name="eye" size={13} />
                  View
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : null}
      <div className="card mb">
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>When</th>
                <th>Class</th>
                <th>Platform</th>
                <th>Status</th>
                {v.live ? null : <th>Auto-Attendance</th>}
              </tr>
            </thead>
            <tbody>
              {list.length
                ? list.map((o) => {
                    const st = v.ocStatus(o), S = st === "Scheduled" || st === "Cancelled" ? null : v.ocSum(o);
                    const joined = S ? S.rows.filter((r) => !["Absent", "Not joined"].includes(r.st)).length : 0;
                    return (
                      <tr key={o.id} className="click" title={v.live ? "Click for details" : "Click to view attendance log"} onClick={() => open({ kind: "online", id: o.id })}>
                        <td className="nw">
                          <div className="row" style={{ gap: 10, flexWrap: "nowrap" }}>
                            <DT d={o.date} today={TODAY} />
                            <div>
                              <div className="strong">{t12(o.start)}</div>
                              <div className="cell-sub">{o.dur} min</div>
                            </div>
                          </div>
                        </td>
                        <td>
                          <div className="cell-title">{o.subject}</div>
                          <div className="cell-sub">
                            {o.cls}
                            {o.teacher === v.TEACHER ? "" : ` · ${o.teacher}`}
                          </div>
                        </td>
                        <td className="nw">
                          <PlatIc p={o.platform} />
                        </td>
                        <td className="nw">
                          <OcBadge st={st} />
                        </td>
                        <td className="nw" hidden={v.live}>
                          {S ? (
                            <>
                              <b className="num">
                                {joined}/{S.rows.length}
                              </b>{" "}
                              <span className="sm muted">joined</span>
                            </>
                          ) : (
                            <span className="sm muted">{st === "Cancelled" ? "Cancelled" : `Starts ${t12(o.start)}`}</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                : tblEmpty(v.live ? 4 : 5, "No online classes match this filter.")}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
