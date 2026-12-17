"use client";

/** Exact port of design P['t-online'] (teacher-locked.html ~9941) + A['t-oc-*'] handlers. */

import React from "react";
import { Icon } from "@/components/design/Icon";
import { SearchSelect } from "@/components/design/SearchSelect";
import { fdate } from "@/lib/design/charts";
import { useTcUi, useTcView } from "@/components/teacher/tcUi";
import { OcBadge, PlatIc, Segx, StatClick, TcHead, TcStat, fshort, t12, tblEmpty, tcCSV, tcPDF } from "@/components/teacher/tcKit";

export function TeacherOnlineView() {
  const { ui, setUi, open } = useTcUi();
  const v = useTcView();
  const TODAY = v.today;
  const mine = v.myClasses, L = v.online.filter((o) => mine.includes(o.cls));
  const fCls = ui.tOcCls || "all", fPlat = ui.tOcPlat || "all", fQ = (ui.tOcQ || "").trim().toLowerCase();
  const today = L.filter((o) => (o.date === TODAY || v.ocStatus(o) === "Live") && !o.cancelled), live = L.filter((o) => v.ocStatus(o) === "Live"), up = L.filter((o) => o.date > TODAY && !o.cancelled);
  let j = 0, t = 0;
  L.filter((o) => v.ocStatus(o) === "Ended").forEach((o) =>
    v.ocSum(o).rows.forEach((r) => {
      t++;
      if (r.st !== "Absent") j++;
    })
  );
  const view = ui.tOc;
  const scoped = L.filter((o) => (fCls === "all" || o.cls === fCls) && (fPlat === "all" || o.platform === fPlat) && (!fQ || `${o.subject} ${o.cls} ${o.teacher} ${o.platform}`.toLowerCase().includes(fQ)));
  const list = scoped.filter((o) => (view === "today" ? o.date === TODAY || v.ocStatus(o) === "Live" : view === "upcoming" ? o.date > TODAY : true)).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  const hasFilter = fCls !== "all" || fPlat !== "all" || !!fQ;
  const upNext = up.slice().sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))[0];

  const csv = () => {
    const rows: Array<Array<string | number>> = [["Date", "Time", "Duration", "Class", "Subject", "Platform", "Host", "Status"]];
    L.forEach((o) => rows.push([o.date, t12(o.start), `${o.dur} min`, o.cls, o.subject, o.platform, o.teacher, v.ocStatus(o)]));
    tcCSV(`online-classes-${TODAY}.csv`, rows, "Online Classes CSV downloaded.");
  };
  const pdf = () =>
    tcPDF(v, "Teacher Online Classes", `${L.length} sessions · ${v.TEACHER}`, ["Date", "Time", "Class", "Subject", "Platform", "Status"], L.map((o) => [fdate(o.date), t12(o.start), o.cls, o.subject, o.platform, v.ocStatus(o)]));

  return (
    <>
      <TcHead
        v={v}
        title="Online Classes"
        sub={`Zoom and Google Meet classes for ${mine.join(" and ")}${v.live ? "." : " — attendance is captured automatically from join logs."}`}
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
            <button type="button" className="btn btn-primary" onClick={() => open({ kind: "add-online" })}>
              <Icon name="plus" size={14} />
              Schedule Online Class
            </button>
          </>
        }
      />
      <div className="stats mb">
        <StatClick title="Filter today's classes" onClick={() => setUi({ tOc: "today" })}>
          <TcStat label="Classes Today" value={today.length} sub={`${live.length} live now`} />
        </StatClick>
        {v.live ? null : (
          <StatClick title="Show all classes" onClick={() => setUi({ tOc: "all" })}>
            <TcStat label="Join Rate" value={t ? `${Math.round((j / t) * 100)}%` : "—"} sub="From completed sessions" />
          </StatClick>
        )}
        <StatClick title="Filter upcoming classes" onClick={() => setUi({ tOc: "upcoming" })}>
          <TcStat label="Upcoming Classes" value={up.length} sub={upNext ? `Next: ${fshort(upNext.date)}` : "Nothing scheduled"} />
        </StatClick>
      </div>
      <div className="card mb">
        <div className="t-att-tb2">
          <Segx
            opts={[
              ["today", `Today (${scoped.filter((o) => o.date === TODAY).length})`],
              ["upcoming", `Upcoming (${scoped.filter((o) => o.date > TODAY).length})`],
              ["all", `All (${scoped.length})`],
            ]}
            cur={view}
            onPick={(x) => setUi({ tOc: x })}
          />
          <span className="sm muted">
            <strong>{list.length}</strong> {list.length === 1 ? "class" : "classes"}
          </span>
        </div>
        <div className="t-att-tb1">
          <SearchSelect
            name="cls"
            compact
            aria-label="Filter by class"
            opts={[["all", "All Classes"], ...mine]}
            value={fCls}
            onChange={(val) => setUi({ tOcCls: val })}
          />
          <SearchSelect
            name="plat"
            compact
            aria-label="Filter by platform"
            opts={[["all", "All Platforms"], ["Zoom", "Zoom"], ["Google Meet", "Google Meet"]]}
            value={fPlat}
            onChange={(val) => setUi({ tOcPlat: val })}
          />
          <div className="search">
            <Icon name="search" size={15} />
            <input type="search" placeholder="Search subject or class…" value={ui.tOcQ || ""} aria-label="Search online classes" onChange={(e) => setUi({ tOcQ: e.target.value })} />
          </div>
          {hasFilter ? (
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setUi({ tOcCls: "all", tOcPlat: "all", tOcQ: "" })}>
              <Icon name="x" size={13} />
              Reset
            </button>
          ) : null}
          <span className="grow" />
          <span className="sm muted">{v.live ? "Click any row for details" : "Click any row to view auto-attendance log"}</span>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>When</th>
                <th>Class And Subject</th>
                <th>Platform</th>
                <th>Status</th>
                {v.live ? null : <th>Auto-Attendance</th>}
                <th>Actions</th>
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
                          <div className="strong">{o.date === TODAY ? "Today" : fshort(o.date)}</div>
                          <div className="cell-sub">
                            {t12(o.start)} · {o.dur} min
                          </div>
                        </td>
                        <td>
                          <div className="strong">{o.subject}</div>
                          <div className="cell-sub">
                            {o.cls} · {o.teacher === v.TEACHER ? "You host" : o.teacher}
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
                        <td>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              open({ kind: "online", id: o.id });
                            }}
                          >
                            <Icon name={v.live ? "eye" : "activity"} size={13} />
                            {v.live ? "View" : "Log"}
                          </button>
                        </td>
                      </tr>
                    );
                  })
                : tblEmpty(v.live ? 5 : 6, "No online classes match this filter.")}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
