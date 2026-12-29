"use client";

/** Parent Tests: app-only (user, 2026-12-28): cards, child pills, Upcoming / Results rows. */

import { ParentTabs } from "@/components/parent/ParentTabs";
import React from "react";
import { Icon } from "@/components/design/Icon";
import { CalendarFilter } from "@/components/design/CalendarFilter";
import { KidPills } from "@/components/parent/KidPills";
import { avgOf, usePcUi, usePcView } from "@/components/parent/pcUi";
import { DateTile, PcHead, PcStat, PSel, fshort, t12, Segx } from "@/components/parent/pcKit";

export function ParentTestsView() {
  const { ui, setUi, open } = usePcUi();
  const v = usePcView();
  const k = v.child, first = k.name.split(" ")[0];
  const L = v.tests.filter((t) => t.cls === k.className && (!ui.pTsMonth || t.date.startsWith(ui.pTsMonth))).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const upAll = L.filter((t) => !v.tsDone(t)), doneAll = L.filter(v.tsDone).reverse(), rep = v.feat("testreports");
  const subs = [...new Set(L.map((t) => t.subject).filter(Boolean))].sort();
  const subSel = ui.pTsSub !== "all" && !subs.includes(ui.pTsSub) ? "all" : ui.pTsSub;
  const mine = doneAll.map((t) => (t.scores![k.id] == null ? null : (t.scores![k.id]! / t.marks) * 100)).filter((x): x is number => x != null);
  const up = upAll.filter((t) => subSel === "all" || t.subject === subSel);
  const done = doneAll.filter((t) => subSel === "all" || t.subject === subSel);
  const showUp = ui.pTsTab === "upcoming" || !rep;

  return (
    <div className="pc-home pc-list">
      <PcHead v={v} title="Tests" sub={v.kids.length > 1 ? undefined : `${k.name} · ${k.className}`} />
      <div className="stats mb">
          <PcStat label="Upcoming Tests" value={upAll.length} sub={upAll.length ? `Next: ${upAll[0]!.subject} · ${fshort(upAll[0]!.date)}` : "None scheduled"} />
          <PcStat label="Completed" value={doneAll.length} sub="Graded tests" />
        {rep ? (
              <PcStat label="Average Score" value={mine.length ? Math.round(avgOf(mine)) + "%" : "—"} sub={`${first}’s average`} />
          ) : null}
      </div>
      <ParentTabs />
      <KidPills v={v} />
      <div className="mb pc-fee-bar">
        <div className="seg-pills">
          <Segx opts={rep ? [["upcoming", "Upcoming"], ["results", "Results"]] : [["upcoming", "Upcoming"]]} cur={showUp ? "upcoming" : "results"} onPick={(x) => setUi({ pTsTab: x })} />
        </div>
        <div className="pg-filters">
          {subs.length > 1 ? (
            <PSel name="sub" label="Filter by subject" opts={[["all", "All Subjects"], ...subs.map((x): [string, string] => [x, x])]} value={subSel} onChange={(x) => setUi({ pTsSub: x })} />
          ) : null}
          <CalendarFilter type="month" value={ui.pTsMonth} placeholder="All months" ariaLabel="Month" minWidth={160} clearable={false} onChange={(x) => setUi({ pTsMonth: x })} />
          {ui.pTsMonth ? (
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setUi({ pTsMonth: "" })}>
              <Icon name="x" size={13} />
              Reset
            </button>
          ) : null}
        </div>
      </div>
      <div className="card mb">
        {(showUp ? up : done).length ? (
          (showUp ? up : done).map((t) => {
            const sc = showUp ? null : t.scores![k.id], p = sc == null ? null : Math.round((sc / t.marks) * 100);
            const avg = showUp ? null : v.tsAvg(t);
            return (
              <button type="button" key={t.id} className="pc-fee pc-note" title="Click for details" onClick={() => open({ kind: "ts-view", id: t.id })}>
                <DateTile date={t.date} />
                <span className="pc-fee-t">
                  <span className="pc-note-top">
                    <i>{t.subject}</i>
                    <em>{t.kind}</em>
                  </span>
                  <b>{t.title}</b>
                  <small>{showUp ? [t12(t.time), t.topics].filter(Boolean).join(" · ") : avg == null ? `Out of ${t.marks}` : `Class average ${Math.round(avg)}%`}</small>
                </span>
                <span className="pc-note-end">
                  {showUp ? `${t.marks} marks` : sc == null ? (v.live ? "Not recorded" : "Absent") : `${sc}/${t.marks} (${p}%)`}
                </span>
                <Icon name="chevR" size={16} />
              </button>
            );
          })
        ) : (
          <div className="empty-row">{showUp ? "No upcoming tests." : "No test results yet."}</div>
        )}
      </div>
    </div>
  );
}
