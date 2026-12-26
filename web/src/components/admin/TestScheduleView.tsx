"use client";

/** School Admin · Master Test Schedule — exact port of design P['ad-tests'] + tsWeekGrid() + tsListRows(). */

import { sameTime } from "@/lib/utils/paperSlot";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { shortRef } from "@/lib/utils/shortRef";
import React from "react";
import { Icon } from "@/components/design/Icon";
import { SearchSelect } from "@/components/design/SearchSelect";
import { Tween } from "@/components/design/kit";
import { addDays, daysBetween, fdate } from "@/lib/design/charts";
import { downloadCSV } from "@/lib/utils/format";
import { designToast } from "@/lib/design/toasts";
import { AdHead, AdStat, DateWrap, Segx, StatClick, WEEKDAY, fshort } from "@/components/admin/adKit";
import { useAdminUi, useAdminView } from "@/components/admin/adminUi";
import { DT } from "@/components/admin/OnlineClassesView";
import { t12 } from "@/components/admin/adDerive";
import type { CampusTest } from "@/lib/services/adminStore";

export const TEST_KINDS = ["Quiz", "Class Test", "Daily Test", "Weekly Test", "Unit Test", "Monthly Test", "Practical", "Mid-Term Exam", "Final Exam"];
/** Select option that reveals a free-text type ("Send-Up Exam", "Pre-Board", …). */
export const OTHER_KIND = "Other";
const dow = (iso: string) => new Date(`${iso}T00:00:00`).getDay();
export const wkStart = (d: string) => addDays(d, -((dow(d) + 6) % 7));
const kindCls = (k: string) => (/exam/i.test(k) ? "k-exam" : k === "Quiz" ? "k-quiz" : k === "Practical" ? "k-prac" : "k-unit");

/** App tests carry no type / time / duration / teacher: type from the title, design form defaults otherwise. */
export interface TsView extends CampusTest {
  kind: string;
  time: string;
  dur: number;
  teacher: string;
  done: boolean;
  avg: number;
}
export function useTests(): TsView[] {
  const { tests, classes, classLabel } = useAdminView();
  return tests.map((t) => ({
    ...t,
    kind: t.testType ?? (/quiz/i.test(t.title) ? "Quiz" : /practical/i.test(t.title) ? "Practical" : "Unit Test"),
    time: t.startTime ?? "09:00",
    dur: t.durationMin ?? 20,
    teacher: classes.find((c) => classLabel(c) === t.className)?.teacher ?? "—",
    done: t.status === "Completed",
    avg: t.avgScore != null && t.totalMarks ? Math.min(100, Math.max(0, (t.avgScore / t.totalMarks) * 100)) : 0,
  }));
}

export function TestScheduleView() {
  const { open, ui: U, setUi } = useAdminUi();
  const v = useAdminView();
  const { today } = v;
  const all = useTests();
  // Exams have their own tab; quizzes, class tests and practicals share the other. Clashes look at both.
  const tab = U.tsTab === "exams" ? "exams" : "tests";
  const inTab = (kind: string) => /exam/i.test(kind) === (tab === "exams");
  const T = all.filter((t) => inTab(t.kind));
  const ui = {
    tsView: U.tsView || "week", tsWeek: U.tsWeek || wkStart(today), tsCls: U.tsCls || "all", tsSub: U.tsSub || "all", tsList: U.tsList || "upcoming",
     tsKind: U.tsKind || "all", tsDate: U.tsDate || "",
  };
  const up = T.filter((t) => !t.done);
  const upAll = all.filter((t) => !t.done);
  const byDay: Record<string, TsView[]> = {};
  upAll.forEach((t) => {
    (byDay[`${t.className}|${t.date}`] ||= []).push(t);
  });
  const isClash = (t: TsView) => !t.done && upAll.some((x) => x.id !== t.id && x.className === t.className && x.date === t.date && sameTime(t, x));
  // Days on which a class is double booked (only older entries; new ones are refused on save).
  const clashDays = Object.values(byDay).filter((a) => a.some(isClash)).length;
  const ws = wkStart(today), wkEnd = addDays(ws, 11);
  const n14 = up.filter((t) => t.date <= addDays(today, 14)).length;
  const thisWk = up.filter((t) => t.date >= today && t.date <= addDays(ws, 4)).length;
  const nextWk = up.filter((t) => t.date >= addDays(ws, 7) && t.date <= wkEnd).length;
  const subs = [...new Set(T.map((t) => t.subject))].sort();
  const tsFilter = (t: TsView) =>
    (ui.tsCls === "all" || t.className === ui.tsCls) &&
    (ui.tsSub === "all" || t.subject === ui.tsSub) &&
    (ui.tsKind === "all" || t.kind === ui.tsKind) &&
    (!ui.tsDate || ui.tsView !== "list" || t.date === ui.tsDate);
  const hasFilter = ui.tsCls !== "all" || ui.tsSub !== "all" || ui.tsKind !== "all" || !!ui.tsDate;
  const listFilter = (t: TsView) => ui.tsList === "all" || (ui.tsList === "upcoming") !== t.done;
  const month = ui.tsWeek.slice(0, 7);
  const first = `${month}-01`;
  const gridStart = wkStart(first);
  const cells = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i)).filter((d, i) => i < 35 || d.startsWith(month));
  const monthName = new Date(`${first}T00:00:00`).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  const sunday = T.some((t) => t.date.startsWith(month) && dow(t.date) === 0 && tsFilter(t));
  const goMonth = (step: number) => setUi({ tsWeek: addDays(first, step < 0 ? -1 : 32).slice(0, 7) + "-01" });
  const openT = (t: TsView) => open({ kind: "test", id: t.id });

  // Month view: the shown month, done and upcoming alike. List view: its tab.
  const shownTests = () => T.filter((t) => tsFilter(t) && (ui.tsView === "list" ? listFilter(t) : t.date.startsWith(month)));
  const matched = shownTests().length;
  const kinds = [...new Set([...TEST_KINDS.filter(inTab), ...T.map((t) => t.kind)])];
  const csvRows = () => shownTests().map((t) => [t.id, t.date, t12(t.time), t.dur, t.className, t.subject, t.kind, t.title, t.teacher, t.totalMarks, t.done ? "Completed" : "Upcoming", ...(isSupabaseConfigured() ? [t.topics ?? ""] : [])]);
  const exportCSV = () => {
    const rows = csvRows();
    downloadCSV(`ilmchain-test-schedule-${ui.tsDate || today}.csv`, [["Test ID", "Date", "Time", "Duration (min)", "Class", "Subject", "Type", "Title", "Teacher", "Marks", "Status", ...(isSupabaseConfigured() ? ["Topics"] : [])], ...rows]);
    designToast(`Test schedule exported (${rows.length} tests).`, "ok");
  };
  const listRows = T.filter((t) => tsFilter(t) && listFilter(t)).sort((a, b) =>
    ui.tsList === "done" ? (b.date + b.time).localeCompare(a.date + a.time) : (a.date + a.time).localeCompare(b.date + b.time)
  );

  return (
    <>
      <AdHead
        school={v.school}
        campus={v.campusName}
        title="Tests And Exams"
        sub="Tests and exams for every class."
        actions={
          <>
            <button type="button" className="btn" onClick={exportCSV}>
              <Icon name="download" size={14} />
              Export
            </button>
            <button type="button" className="btn btn-primary" onClick={() => open({ kind: "add-test" })}>
              <Icon name="plus" size={15} />
              Schedule test / exam
            </button>
          </>
        }
      />
      <div className="pg-tabs">
        <Segx
          cur={tab}
          onPick={(x) => setUi({ tsTab: x, tsKind: "all" })}
          opts={[
            ["tests", "Tests"],
            ["exams", "Exams"],
          ]}
        />
      </div>
      <div className="pg-filters mb">
        <SearchSelect
          name="cls"
          compact
          opts={[["all", "All classes"], ...v.classLabels]}
          value={ui.tsCls}
          onChange={(val) => setUi({ tsCls: val })}
          aria-label="Filter by class"
        />
        <SearchSelect
          name="sub"
          compact
          opts={[["all", "All subjects"], ...subs]}
          value={ui.tsSub}
          onChange={(val) => setUi({ tsSub: val })}
          aria-label="Filter by subject"
        />
        <SearchSelect
          compact
          opts={[["all", "All types"], ...kinds]}
          value={ui.tsKind}
          onChange={(val) => setUi({ tsKind: val })}
          aria-label="Filter by test type"
        />
        {ui.tsView === "list" ? (
          <DateWrap type="date" title="Filter by exact test date" ariaLabel="Filter by exact test date" width={148} value={ui.tsDate} label={ui.tsDate ? fdate(ui.tsDate) : "Select Date"} onChange={(x) => setUi({ tsDate: x })} />
        ) : null}
        {hasFilter ? (
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => setUi({ tsCls: "all", tsSub: "all", tsKind: "all", tsDate: "" })}>
            <Icon name="x" size={13} />
            Reset
          </button>
        ) : null}
      </div>
      <div className="stats mb">
        <StatClick onClick={() => setUi({ tsView: "list", tsList: "upcoming" })}>
          <AdStat label={`Upcoming ${tab} (14 days)`} value={<Tween k="ts-n" val={n14} />} sub={`${up.length} scheduled in total`} />
        </StatClick>
        <StatClick onClick={() => setUi({ tsView: "week", tsWeek: ws })}>
          <AdStat label="This week / next week" value={`${thisWk} / ${nextWk}`} sub={`Week of ${fshort(ws)} and ${fshort(addDays(ws, 7))}`} />
        </StatClick>
        <StatClick onClick={() => setUi({ tsView: "list", tsList: "upcoming" })}>
          <AdStat label="Schedule clashes" value={<Tween k="ts-c" val={clashDays} />} sub={clashDays ? "Same class, same time" : "No overlaps"} />
        </StatClick>
      </div>
      <div className="card">
      <div className="pg-tabs ts-bar">
          {ui.tsView !== "list" ? (
            <div className="wk-nav">
              <button className="icon-btn" onClick={() => goMonth(-1)} aria-label="Previous month">
                <Icon name="chevron" size={16} />
              </button>
              <DateWrap type="month" title="Pick a month" ariaLabel="Pick a month" width={180} value={month} label={monthName} onChange={(x) => setUi({ tsWeek: x ? `${x}-01` : today })} />
              <button className="icon-btn nx" onClick={() => goMonth(1)} aria-label="Next month">
                <Icon name="chevron" size={16} />
              </button>
              {month !== today.slice(0, 7) ? (
                <button className="btn btn-sm" onClick={() => setUi({ tsWeek: today })}>
                  Today
                </button>
              ) : null}
            </div>
          ) : (
            <Segx cur={ui.tsList} onPick={(x) => setUi({ tsList: x })} opts={[["upcoming", "Upcoming"], ["done", "Completed"], ["all", "All"]]} />
          )}
          <span className="sm muted cal-count">
            {matched} {tab === "exams" ? "exam" : "test"}{matched === 1 ? "" : "s"}
          </span>
          <Segx
            cur={ui.tsView}
            onPick={(x) => setUi({ tsView: x })}
            opts={[
              ["week", <><Icon name="calendar" size={13} />Calendar</>],
              ["list", <><Icon name="list" size={13} />List</>],
            ]}
          />
      </div>
        {ui.tsView === "week" ? (
          <>
                      <div className="cal" style={{ ["--d" as string]: sunday ? 7 : 6 }}>
              {[1, 2, 3, 4, 5, 6, ...(sunday ? [0] : [])].map((n) => <div className="cal-head" key={n}>{WEEKDAY[n]!.slice(0, 3)}</div>)}
              {cells.filter((d) => sunday || dow(d) !== 0).map((d) => {
                if (!d.startsWith(month)) return <div className="cal-day out" key={d} />;
                const list = shownTests().filter((t) => t.date === d).sort((x, y) => x.time.localeCompare(y.time) || x.className.localeCompare(y.className));
                return (
                  <div className={`cal-day${d === today ? " now" : ""}${list.length ? "" : " free"}`} key={d}>
                    <span className="cal-no num">{+d.slice(8)}<i>{WEEKDAY[dow(d)]!.slice(0, 3)}</i></span>
                    {list.slice(0, 3).map((t) => (
                      <button type="button" className={`cal-test ${kindCls(t.kind)}${t.done ? " done" : ""}`} key={t.id} title={`${t.kind} · ${t.title} · ${t12(t.time)}`} onClick={() => openT(t)}>
                        <b>{t.subject}</b>
                        <span>{t.className.replace("Class ", "")}</span>
                      </button>
                    ))}
                    {list.length > 3 ? (
                      <button type="button" className="cal-more" onClick={() => setUi({ tsView: "list", tsList: "all", tsDate: d })}>+{list.length - 3} more</button>
                    ) : null}
                  </div>
                );
              })}
            </div>
            {tab === "tests" ? (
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
                  <th>Teacher</th>
                  <th>Marks</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {listRows.length ? (
                  listRows.map((t) => {
                    const dd = daysBetween(today, t.date);
                    return (
                      <tr className={`click ${isClash(t) ? "row-clash" : ""}`} key={t.id} onClick={() => openT(t)}>
                        <td className="nw">
                          <div className="row" style={{ gap: 10, flexWrap: "nowrap" }}>
                            <DT d={t.date} today={today} />
                            <div>
                              <div className="strong">
                                {WEEKDAY[dow(t.date)]!.slice(0, 3)} · {t12(t.time)}
                              </div>
                              <div className="cell-sub">{t.dur} min</div>
                            </div>
                          </div>
                        </td>
                        <td className="nw">{t.className}</td>
                        <td>
                          <div className="cell-title">{t.subject}</div>
                          <div className="cell-sub">{t.title}</div>
                        </td>
                        <td>
                          <span className={`kind ${kindCls(t.kind)}`}>{t.kind}</span>
                        </td>
                        <td className="nw sec">{t.teacher}</td>
                        <td className="r num">{t.totalMarks}</td>
                        <td>
                          {t.done ? (
                            <span className="badge b-green">Done · avg {Math.round(t.avg)}%</span>
                          ) : isClash(t) ? (
                            <span className="badge b-red">
                              <Icon name="alert" size={11} /> Clash
                            </span>
                          ) : (
                            <span className="badge b-blue">{dd === 0 ? "Today" : `In ${dd} day${dd > 1 ? "s" : ""}`}</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={7}>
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
