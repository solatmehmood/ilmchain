"use client";

/** Exact port of design P['p-tests'] (parent-locked.html ~10331) + A['p-ts-*' / 'p-ts-view']. */

import React from "react";
import { avgOf, usePcUi, usePcView } from "@/components/parent/pcUi";
import { ChildBar, PcBadge, PcHead, PcStat, PSel, StatClick, fshort, t12, tblEmpty } from "@/components/parent/pcKit";

export function ParentTestsView() {
  const { ui, setUi, open } = usePcUi();
  const v = usePcView();
  const k = v.child, first = k.name.split(" ")[0];
  const L = v.tests.filter((t) => t.cls === k.className).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const upAll = L.filter((t) => !v.tsDone(t)), doneAll = L.filter(v.tsDone).reverse(), rep = v.feat("testreports");
  const subs = [...new Set(L.map((t) => t.subject).filter(Boolean))].sort();
  const subSel = ui.pTsSub !== "all" && !subs.includes(ui.pTsSub) ? "all" : ui.pTsSub;
  const mine = doneAll.map((t) => (t.scores![k.id] == null ? null : (t.scores![k.id]! / t.marks) * 100)).filter((x): x is number => x != null);
  const up = upAll.filter((t) => subSel === "all" || t.subject === subSel);
  const done = doneAll.filter((t) => subSel === "all" || t.subject === subSel);
  const showUp = ui.pTsTab === "upcoming" || !rep;
  const nShown = ui.pTsTab === "upcoming" ? up.length : done.length;

  return (
    <>
      <PcHead v={v} title="Tests, Exams And Results" sub={`${k.name} · ${k.className}`} />
      <ChildBar v={v} page="p-tests" />
      <div className="stats mb">
        <StatClick onClick={() => setUi({ pTsTab: "upcoming" })}>
          <PcStat label="Upcoming Tests" value={upAll.length} sub={upAll.length ? `Next: ${upAll[0]!.subject} · ${fshort(upAll[0]!.date)}` : "None scheduled"} />
        </StatClick>
        <StatClick onClick={() => setUi({ pTsTab: "results" })}>
          <PcStat label="Completed" value={doneAll.length} sub="Graded tests" />
        </StatClick>
        {rep ? (
          <StatClick onClick={() => setUi({ pTsTab: "results" })}>
            <PcStat label="Average Score" value={mine.length ? Math.round(avgOf(mine)) + "%" : "—"} sub={`${first}’s average`} />
          </StatClick>
        ) : null}
      </div>
      <div className="card mb">
        <div className="t-ov-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={ui.pTsTab === "upcoming"} className={`t-ov-tab ${ui.pTsTab === "upcoming" ? "on" : ""}`} onClick={() => setUi({ pTsTab: "upcoming" })}>
            Upcoming Tests<span className="t-cnt">{upAll.length}</span>
          </button>
          {rep ? (
            <button type="button" role="tab" aria-selected={ui.pTsTab === "results"} className={`t-ov-tab ${ui.pTsTab === "results" ? "on" : ""}`} onClick={() => setUi({ pTsTab: "results" })}>
              Test Results<span className="t-cnt">{doneAll.length}</span>
            </button>
          ) : null}
        </div>
        <div className="t-att-tb1">
          <PSel name="sub" label="Filter by subject" opts={[["all", "All Subjects"], ...subs.map((x): [string, string] => [x, x])]} value={subSel} onChange={(x) => setUi({ pTsSub: x })} />
          <span className="grow" />
          <span className="sm muted">
            {nShown} {nShown === 1 ? "test" : "tests"}
          </span>
        </div>
        {showUp ? (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Test And Topics</th>
                  <th>Time</th>
                  <th>Marks</th>
                </tr>
              </thead>
              <tbody>
                {up.length
                  ? up.map((t) => (
                      <tr key={t.id} className="click" title="Click for topics" onClick={() => open({ kind: "ts-view", id: t.id })}>
                        <td className="nw">{fshort(t.date)}</td>
                        <td>
                          <div className="strong">
                            {t.subject} · {t.kind}
                          </div>
                          <div className="cell-sub">{t.topics}</div>
                        </td>
                        <td className="nw">{t12(t.time)}</td>
                        <td className="num strong">{t.marks}</td>
                      </tr>
                    ))
                  : tblEmpty(4, "No upcoming tests.")}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Test</th>
                  <th>Score</th>
                  <th>Class Avg</th>
                  <th>Result</th>
                </tr>
              </thead>
              <tbody>
                {done.length
                  ? done.map((t) => {
                      const sc = t.scores![k.id], p = sc == null ? null : Math.round((sc / t.marks) * 100), avgRaw = v.tsAvg(t), a = avgRaw == null ? null : Math.round(avgRaw), none = v.live ? "Not recorded" : "Absent";
                      return (
                        <tr key={t.id} className="click" title="Click for details" onClick={() => open({ kind: "ts-view", id: t.id })}>
                          <td className="nw">{fshort(t.date)}</td>
                          <td>
                            <div className="strong">
                              {t.subject} · {t.kind}
                            </div>
                            <div className="cell-sub">{t.title}</div>
                          </td>
                          <td className="num strong">{sc == null ? none : `${sc}/${t.marks} (${p}%)`}</td>
                          <td className="num">{a == null ? "—" : `${a}%`}</td>
                          <td>{p == null ? <PcBadge t={none} kind="gray" /> : a == null ? <PcBadge t="Graded" kind="blue" /> : p >= a ? <PcBadge t="Above Average" kind="green" /> : <PcBadge t="Below Average" kind="amber" />}</td>
                        </tr>
                      );
                    })
                  : tblEmpty(5, "No test results yet.")}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
