"use client";

/** Teacher · Tests And Exams — same layout as School Admin: tabs, filters, cards, calendar or list. */

import React, { useState } from "react";
import { Icon } from "@/components/design/Icon";
import { SearchSelect } from "@/components/design/SearchSelect";
import { addDays, daysBetween, fdate } from "@/lib/design/charts";
import { sameTime } from "@/lib/utils/paperSlot";
import { AdStat, DateWrap, StatClick } from "@/components/admin/adKit";
import { TEST_KINDS, wkStart } from "@/components/admin/TestScheduleView";
import { useTcUi, useTcView, dow, type TcTest } from "@/components/teacher/tcUi";
import { DT, Segx, TcHead, WEEKDAY, fshort, kindCls, t12, tcCSV } from "@/components/teacher/tcKit";

export function TeacherTestsView() {
  const { open } = useTcUi();
  const v = useTcView();
  const today = v.today;
  const [ui, set] = useState({ tab: "tests", view: "list", month: today.slice(0, 7), list: "all", cls: "all", sub: "all", kind: "all", date: "" });
  const put = (x: Partial<typeof ui>) => set((y) => ({ ...y, ...x }));

  const all = v.tests.filter((t) => v.myClasses.includes(t.cls));
  // Exams have their own tab; quizzes, class tests and practicals share the other.
  const inTab = (kind: string) => /exam/i.test(kind) === (ui.tab === "exams");
  const every = all.filter((t) => inTab(t.kind));
  // Cards and List show my own tests; the Calendar also shows other teachers' (read-only).
  const T = every.filter((t) => t.mine);
  const up = T.filter((t) => !t.done);
  const isClash = (t: TcTest) => !t.done && all.some((x) => !x.done && x.id !== t.id && x.cls === t.cls && x.date === t.date && sameTime(t, x));
  const clashDays = new Set(all.filter(isClash).map((t) => `${t.cls}|${t.date}`)).size;
  const ws = wkStart(today);
  const n14 = up.filter((t) => t.date >= today && t.date <= addDays(today, 14)).length;
  const thisWk = up.filter((t) => t.date >= today && t.date <= addDays(ws, 4)).length;
  const nextWk = up.filter((t) => t.date >= addDays(ws, 7) && t.date <= addDays(ws, 11)).length;
  const subs = [...new Set(every.map((t) => t.subject).filter(Boolean))].sort();
  const kinds = [...new Set([...TEST_KINDS.filter(inTab), ...every.map((t) => t.kind)])];
  const match = (t: TcTest) =>
    (ui.cls === "all" || t.cls === ui.cls) && (ui.sub === "all" || t.subject === ui.sub) && (ui.kind === "all" || t.kind === ui.kind) && (!ui.date || ui.view !== "list" || t.date === ui.date);
  const inList = (t: TcTest) => ui.list === "all" || (ui.list === "upcoming") !== t.done;
  const hasFilter = ui.cls !== "all" || ui.sub !== "all" || ui.kind !== "all" || !!ui.date;

  const first = `${ui.month}-01`;
  const cells = Array.from({ length: 42 }, (_, i) => addDays(wkStart(first), i)).filter((d, i) => i < 35 || d.startsWith(ui.month));
  const monthName = new Date(`${first}T00:00:00`).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  const sunday = every.some((t) => t.date.startsWith(ui.month) && dow(t.date) === 0 && match(t));
  const goMonth = (step: number) => put({ month: addDays(first, step < 0 ? -1 : 32).slice(0, 7) });

  // Month view: the shown month, done and upcoming alike. List view: its tab.
  const shown = (ui.view === "list" ? T : every).filter((t) => match(t) && (ui.view === "list" ? inList(t) : t.date.startsWith(ui.month)));
  const rows = [...shown].sort((a, b) => (ui.list === "done" ? -1 : 1) * (a.date + a.time).localeCompare(b.date + b.time));
  const openT = (t: TcTest) => open({ kind: "test", id: t.id });

  const csv = () => {
    const out: Array<Array<string | number>> = [["Date", "Class", "Subject", "Type", "Title", "Time", "Marks", "Status"]];
    shown.forEach((t) => out.push([t.date, t.cls, t.subject, t.kind, t.title, t12(t.time), t.marks, t.done ? `Completed (${Math.round(t.avg)}%)` : "Scheduled"]));
    tcCSV(`teacher-tests-${today}.csv`, out, "Tests And Exams CSV downloaded.");
  };

  return (
    <>
      <TcHead
        v={v}
        title="Tests And Exams"
        sub="Tests and exams for your classes."
        actions={
          <>
            <button type="button" className="btn" onClick={csv}>
              <Icon name="download" size={14} />
              Export
            </button>
            {v.myClasses.length ? (
            <button type="button" className="btn btn-primary" onClick={() => open({ kind: "add-test" })}>
              <Icon name="plus" size={15} />
              Schedule Test / Exam
            </button>
            ) : null}
          </>
        }
      />
      <div className="pg-tabs">
        <Segx cur={ui.tab} onPick={(x) => put({ tab: x, kind: "all", sub: "all" })} opts={[["tests", "Tests"], ["exams", "Exams"]]} />
      </div>
      <div className="pg-filters mb">
        {v.myClasses.length > 1 ? (
          <SearchSelect name="cls" compact aria-label="Filter by class" opts={[["all", "All classes"], ...v.myClasses]} value={ui.cls} onChange={(x) => put({ cls: x })} />
        ) : null}
        <SearchSelect name="sub" compact aria-label="Filter by subject" opts={[["all", "All subjects"], ...subs]} value={ui.sub} onChange={(x) => put({ sub: x })} />
        <SearchSelect compact aria-label="Filter by test type" opts={[["all", "All types"], ...kinds]} value={ui.kind} onChange={(x) => put({ kind: x })} />
        {ui.view === "list" ? (
          <DateWrap type="date" title="Filter by exact test date" ariaLabel="Filter by exact test date" width={148} value={ui.date} label={ui.date ? fdate(ui.date) : "Select Date"} onChange={(x) => put({ date: x })} />
        ) : null}
        {hasFilter ? (
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => put({ cls: "all", sub: "all", kind: "all", date: "" })}>
            <Icon name="x" size={13} />
            Reset
          </button>
        ) : null}
      </div>
      <div className="stats mb">
        <StatClick onClick={() => put({ view: "list", list: "upcoming" })}>
          <AdStat label={`Upcoming ${ui.tab} (14 days)`} value={n14} sub={`${up.length} scheduled in total`} />
        </StatClick>
        <StatClick onClick={() => put({ view: "week", month: today.slice(0, 7) })}>
          <AdStat label="This week / next week" value={`${thisWk} / ${nextWk}`} sub={`Week of ${fshort(ws)} and ${fshort(addDays(ws, 7))}`} />
        </StatClick>
        <StatClick onClick={() => put({ view: "list", list: "upcoming" })}>
          <AdStat label="Schedule clashes" value={clashDays} sub={clashDays ? "Same class, same time" : "No overlaps"} />
        </StatClick>
      </div>
      <div className="card">
        <div className="pg-tabs ts-bar">
          {ui.view !== "list" ? (
            <div className="wk-nav">
              <button type="button" className="icon-btn" onClick={() => goMonth(-1)} aria-label="Previous month">
                <Icon name="chevron" size={16} />
              </button>
              <DateWrap type="month" title="Pick a month" ariaLabel="Pick a month" width={180} value={ui.month} label={monthName} onChange={(x) => put({ month: x || today.slice(0, 7) })} />
              <button type="button" className="icon-btn nx" onClick={() => goMonth(1)} aria-label="Next month">
                <Icon name="chevron" size={16} />
              </button>
              {ui.month !== today.slice(0, 7) ? (
                <button type="button" className="btn btn-sm" onClick={() => put({ month: today.slice(0, 7) })}>
                  Today
                </button>
              ) : null}
            </div>
          ) : (
            <div className="seg-pills">
              <Segx
                cur={ui.list}
                onPick={(x) => put({ list: x })}
                opts={[["all", `All (${T.filter(match).length})`], ["upcoming", `Upcoming (${up.filter(match).length})`], ["done", `Completed (${T.filter((t) => t.done && match(t)).length})`]]}
              />
            </div>
          )}
          <span className="sm muted cal-count">
            {shown.length} {ui.tab === "exams" ? "exam" : "test"}{shown.length === 1 ? "" : "s"}
          </span>
          <Segx
            cur={ui.view}
            onPick={(x) => put({ view: x })}
            opts={[
              ["list", <><Icon name="list" size={13} />List</>],
              ["week", <><Icon name="calendar" size={13} />Calendar</>],
            ]}
          />
        </div>
        {ui.view === "week" ? (
          <>
            <div className="cal" style={{ ["--d" as string]: sunday ? 7 : 6 }}>
              {[1, 2, 3, 4, 5, 6, ...(sunday ? [0] : [])].map((n) => <div className="cal-head" key={n}>{WEEKDAY[n]!.slice(0, 3)}</div>)}
              {cells.filter((d) => sunday || dow(d) !== 0).map((d) => {
                if (!d.startsWith(ui.month)) return <div className="cal-day out" key={d} />;
                const day = shown.filter((t) => t.date === d).sort((x, y) => x.time.localeCompare(y.time) || x.cls.localeCompare(y.cls));
                return (
                  <div className={`cal-day${d === today ? " now" : ""}${day.length ? "" : " free"}`} key={d}>
                    <span className="cal-no num">{+d.slice(8)}<i>{WEEKDAY[dow(d)]!.slice(0, 3)}</i></span>
                    {day.slice(0, 3).map((t) => (
                      <button type="button" className={`cal-test ${kindCls(t.kind)}${t.done ? " done" : ""}`} key={t.id} title={`${t.kind} · ${t.title} · ${t12(t.time)}`} onClick={() => openT(t)}>
                        <b>{t.subject}</b>
                        <span>{t.cls.replace("Class ", "")}</span>
                      </button>
                    ))}
                    {day.length > 3 ? (
                      <button type="button" className="cal-more" onClick={() => put({ view: "list", list: "all", date: d })}>+{day.length - 3} more</button>
                    ) : null}
                  </div>
                );
              })}
            </div>
            {ui.tab === "tests" ? (
              <div className="ts-foot">
                <span className="ts-legend">
                  <i className="k-quiz" />
                  Quiz
                  <i className="k-unit" />
                  Class / unit test
                  <i className="k-prac" />
                  Practical
                </span>
              </div>
            ) : null}
          </>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Class</th>
                  <th>Subject And Topics</th>
                  <th>Type</th>
                  <th>Marks</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.length ? (
                  rows.map((t) => {
                    const dd = daysBetween(today, t.date);
                    return (
                      <tr className={`click ${isClash(t) ? "row-clash" : ""}`} key={t.id} onClick={() => openT(t)}>
                        <td className="nw">
                          <div className="row" style={{ gap: 10, flexWrap: "nowrap" }}>
                            <DT d={t.date} today={today} />
                            <div>
                              <div className="strong">{WEEKDAY[dow(t.date)]!.slice(0, 3)} · {t12(t.time)}</div>
                              <div className="cell-sub">{t.dur} min</div>
                            </div>
                          </div>
                        </td>
                        <td className="nw">{t.cls}</td>
                        <td>
                          <div className="cell-title">{t.subject}</div>
                          <div className="cell-sub">{t.title}</div>
                        </td>
                        <td>
                          <span className={`kind ${kindCls(t.kind)}`}>{t.kind}</span>
                        </td>
                        <td className="r num">{t.marks}</td>
                        <td>
                          {t.done ? (
                            <span className="badge b-green">Done · avg {Math.round(t.avg)}%</span>
                          ) : isClash(t) ? (
                            <span className="badge b-red">
                              <Icon name="alert" size={11} /> Clash
                            </span>
                          ) : (
                            <span className="badge b-blue">{dd === 0 ? "Today" : dd < 0 ? "Awaiting marks" : `In ${dd} day${dd > 1 ? "s" : ""}`}</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={6}>
                      <div className="empty-row">No tests match these filters.</div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
