"use client";

/** Exact port of design P['p-overview'] (parent-locked.html ~6415) + A['p-att-f' / 'p-month'] + CHILD_PAGES child bar. */

import { monthWindow, shortMonthYear } from "@/lib/config/months";
import React from "react";
import { Icon } from "@/components/design/Icon";
import { EmptyState } from "@/components/design/kit";
import { fdate } from "@/lib/design/charts";
import { PC_HEX } from "@/lib/design/pcMarkup";
import { MON, att2label, daysBetween, dow, pad, usePcUi, usePcView } from "@/components/parent/pcUi";
import { ChildBar, PcBadge, PcExport, PcHead, PcStat, PSel, StatClick, WEEKDAY } from "@/components/parent/pcKit";
import { greet } from "@/components/executive/gpKit";

export function ParentOverview() {
  const { ui, setUi } = usePcUi();
  const v = usePcView();
  const s = v.child, a = v.attSummary(s);
  const ss = v.sess;
  const wk = Math.floor(daysBetween(ss.startDate, v.today) / 7) + 1, totWk = Math.ceil(daysBetween(ss.startDate, ss.endDate) / 7);
  const clsTeacher = v.teacherOf(s.className) === "Class Teacher" ? "—" : v.teacherOf(s.className);
  const head = (
    <PcHead
      v={v}
      role="Parent Portal"
      title={
        <>
          {greet()}, {v.person}
        </>
      }
      sub={`${s.name} · ${s.className} · Roll ${pad(s.roll)} · Class Teacher: ${clsTeacher}`}
      extra={
        <span className="greet-date">
          <Icon name="calendar" size={13} />
          {WEEKDAY[dow(v.today)]}, {fdate(v.today)} · Week {wk} of {totWk} · {ss.term}
        </span>
      }
      actions={v.feat("attendance") ? <PcExport v={v} k="childatt" /> : null}
    />
  );
  if (!v.feat("attendance"))
    return (
      <>
        {head}
        <EmptyState icon="check" title="Attendance is not enabled" text="Your school has not enabled the attendance module." />
      </>
    );

  const [y, m] = ui.pMonth.split("-").map(Number) as [number, number];
  const first = `${ui.pMonth}-01`, nDays = new Date(Date.UTC(y, m, 0)).getUTCDate(), lead = (dow(first) + 6) % 7;
  const recent = v.attRecs(s);
  const dayMap = Object.fromEntries(recent);
  const monthRecs = recent.filter((r) => r[0].startsWith(ui.pMonth));
  const mc = { P: 0, A: 0, L: 0, Lv: 0 };
  monthRecs.forEach((r) => mc[r[1]]++);
  const todayRec = recent.find((r) => r[0] === v.today)?.[1];
  const logRows = recent.filter(([, x]) => ui.pAttF === "all" || x === ui.pAttF).slice(0, 8);
  const toggle = (x: string) => setUi((u) => ({ pAttF: u.pAttF === x ? "all" : x }));
  const months = monthWindow(-2, 0);
  const goMonth = (d: number) => {
    const dt = new Date(Date.UTC(y, m - 1 + d, 1)), k = dt.toISOString().slice(0, 7);
    if (k >= months[0] && k <= months[2]) setUi({ pMonth: k });
  };

  return (
    <>
      {head}
      <ChildBar v={v} page="p-overview" />
      <div className="stats mb">
        <StatClick title="Show all attendance records" onClick={() => setUi({ pAttF: "all" })}>
          <PcStat label="Attendance Rate" value={a.pct === null ? "—" : a.pct + "%"} sub={v.live ? `${a.total} school days recorded · late counts as attended` : `${a.total} school days recorded`} />
        </StatClick>
        <StatClick title="Filter Present days" onClick={() => toggle("P")}>
          <PcStat label="Present" value={a.P} sub="Days present" />
        </StatClick>
        <StatClick title="Filter Absent days" onClick={() => toggle("A")}>
          <PcStat label="Absent" value={a.A} sub="Days absent" />
        </StatClick>
        <StatClick title="Filter Late days" onClick={() => toggle("L")}>
          <PcStat label="Late & Leave" value={a.L + a.Lv} sub={`${a.L} late · ${a.Lv} leave`} />
        </StatClick>
      </div>
      <div className="t-eq-row">
        <div className="card">
          <div className="card-head">
            <div>
              <h3>
                <span className="h-ic t-blue">
                  <Icon name="calendar" size={15} />
                </span>
                {MON[m - 1]} {y}
              </h3>
              <p>
                {monthRecs.length} school days · {mc.P} present, {mc.A} absent, {mc.L} late, {mc.Lv} leave
              </p>
            </div>
            <div className="row" style={{ gap: 6 }}>
              <PSel name="pmon" label="Select month" style={{ height: 32, minWidth: 110 }} opts={months.map((k): [string, string] => [k, shortMonthYear(k)])} value={ui.pMonth} onChange={(x) => setUi({ pMonth: x })} />
              <button type="button" className="icon-btn" aria-label="Previous month" disabled={ui.pMonth <= months[0]} style={ui.pMonth <= months[0] ? { opacity: 0.35, cursor: "default" } : undefined} onClick={() => goMonth(-1)}>
                <Icon name="chevL" size={16} />
              </button>
              <button type="button" className="icon-btn" aria-label="Next month" disabled={ui.pMonth >= months[2]} style={ui.pMonth >= months[2] ? { opacity: 0.35, cursor: "default" } : undefined} onClick={() => goMonth(1)}>
                <Icon name="chevR" size={16} />
              </button>
            </div>
          </div>
          <div className="card-body">
            <div className="cal">
              {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
                <div key={d} className="cal-h">
                  {d}
                </div>
              ))}
              {Array.from({ length: lead }, (_, i) => (
                <div key={`b${i}`} className="cal-d blank" />
              ))}
              {Array.from({ length: nDays }, (_, i) => {
                const iso = `${ui.pMonth}-${pad(i + 1)}`, w = dow(iso), x = dayMap[iso] as string | undefined;
                return (
                  <div key={iso} className={`cal-d ${w === 0 || w === 6 ? "we" : ""} ${x || ""} ${iso === v.today ? "today" : ""}`} title={`${fdate(iso)}${x ? " · " + att2label[x] : ""}`}>
                    {i + 1}
                    {x ? <span className="cd" /> : null}
                  </div>
                );
              })}
            </div>
            <div className="legend mt">
              <span>
                <i style={{ background: PC_HEX.present }} />
                Present
              </span>
              <span>
                <i style={{ background: PC_HEX.absent }} />
                Absent
              </span>
              <span>
                <i style={{ background: PC_HEX.late }} />
                Late
              </span>
              <span>
                <i style={{ background: "var(--accent)" }} />
                Leave
              </span>
            </div>
          </div>
        </div>
        <div className="card">
          <div className="card-head">
            <div>
              <h3>
                <span className="h-ic t-green">
                  <Icon name="check" size={15} />
                </span>
                Attendance Log
              </h3>
              <p>Today: {todayRec ? att2label[todayRec] : "Not marked yet"}</p>
            </div>
            <PSel name="patt" label="Filter attendance status" style={{ height: 32, minWidth: 115 }} opts={[["all", "All Status"], ["P", "Present"], ["A", "Absent"], ["L", "Late"], ["Lv", "Leave"]]} value={ui.pAttF} onChange={(x) => setUi({ pAttF: x })} />
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Day</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {logRows.length ? (
                  logRows.map(([d, x]) => (
                    <tr key={d}>
                      <td className="nw strong">{fdate(d)}</td>
                      <td className="sec">{WEEKDAY[dow(d)]!.slice(0, 3)}</td>
                      <td>
                        <PcBadge t={att2label[x]!} />
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={3}>
                      <div className="empty-row">No records for this status.</div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </>
  );
}
