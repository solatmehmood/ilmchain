"use client";

/** School Admin · Master Test Schedule — exact port of design P['ad-tests'] + tsWeekGrid() + tsListRows(). */

import { isSupabaseConfigured } from "@/lib/supabase/env";
import { shortRef } from "@/lib/utils/shortRef";
import React from "react";
import { Icon } from "@/components/design/Icon";
import { SearchSelect } from "@/components/design/SearchSelect";
import { Tween } from "@/components/design/kit";
import { addDays, daysBetween, fdate } from "@/lib/design/charts";
import { exportPrintPDF, downloadCSV } from "@/lib/utils/format";
import { designToast } from "@/lib/design/toasts";
import { AdExportBtn, AdHead, AdStat, DateWrap, Segx, StatClick, WEEKDAY, dlCSV, fshort } from "@/components/admin/adKit";
import { useAdminUi, useAdminView } from "@/components/admin/adminUi";
import { DT } from "@/components/admin/OnlineClassesView";
import { t12 } from "@/components/admin/adDerive";
import type { CampusTest } from "@/lib/services/adminStore";

const CLASS_CODE: Record<string, string> = { Nursery: "N", Prep: "P", "Class One": "1", "Class Two": "2", "Class Three": "3", "Class Four": "4", "Class Five": "5" };
export const TEST_KINDS = ["Quiz", "Class Test", "Unit Test", "Monthly Test", "Practical", "Mid-Term Exam", "Final Exam"];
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
    avg: t.avgScore != null ? (t.avgScore / t.totalMarks) * 100 : 0,
  }));
}

export function TestScheduleView() {
  const { open, ui: U, setUi } = useAdminUi();
  const v = useAdminView();
  const { today } = v;
  const T = useTests();
  const ui = {
    tsView: U.tsView || "week", tsWeek: U.tsWeek || wkStart(today), tsCls: U.tsCls || "all", tsSub: U.tsSub || "all", tsList: U.tsList || "upcoming",
    tsKind: U.tsKind || "all", tsTeacher: U.tsTeacher || "all", tsDate: U.tsDate || "", tsQ: U.tsQ || "",
  };
  const up = T.filter((t) => !t.done);
  const byDay: Record<string, TsView[]> = {}, byWk: Record<string, TsView[]> = {};
  up.forEach((t) => {
    (byDay[`${t.className}|${t.date}`] ||= []).push(t);
    (byWk[`${t.className}|${wkStart(t.date)}`] ||= []).push(t);
  });
  const C = {
    days: Object.values(byDay).filter((a) => a.length > 1),
    weeks: Object.entries(byWk).filter(([, a]) => a.length >= 4).map(([k, a]) => ({ cls: k.split("|")[0]!, week: k.split("|")[1]!, n: a.length })),
  };
  const isClash = (t: TsView) => !t.done && T.filter((x) => !x.done && x.className === t.className && x.date === t.date).length > 1;
  const ws = wkStart(today), wkEnd = addDays(ws, 11);
  const n14 = up.filter((t) => t.date <= addDays(today, 14)).length;
  const thisWk = up.filter((t) => t.date >= today && t.date <= addDays(ws, 4)).length;
  const nextWk = up.filter((t) => t.date >= addDays(ws, 7) && t.date <= wkEnd).length;
  const subs = [...new Set(T.map((t) => t.subject))].sort();
  const teachers = [...new Set(T.map((t) => t.teacher))].sort();
  const q = ui.tsQ.trim().toLowerCase();
  const tsFilter = (t: TsView) =>
    (ui.tsCls === "all" || t.className === ui.tsCls) &&
    (ui.tsSub === "all" || t.subject === ui.tsSub) &&
    (ui.tsKind === "all" || t.kind === ui.tsKind) &&
    (ui.tsTeacher === "all" || t.teacher === ui.tsTeacher) &&
    (!ui.tsDate || t.date === ui.tsDate) &&
    (!q || `${t.id} ${t.className} ${t.subject} ${t.title} ${t.teacher} ${t.kind}`.toLowerCase().includes(q));
  const hasFilter = ui.tsCls !== "all" || ui.tsSub !== "all" || ui.tsKind !== "all" || ui.tsTeacher !== "all" || !!ui.tsDate || !!q;
  const listFilter = (t: TsView) => ui.tsList === "all" || (ui.tsList === "upcoming") !== t.done;
  const matched = T.filter((t) => tsFilter(t) && (ui.tsView === "week" || listFilter(t))).length;
  const scrollAlerts = () => document.querySelector(".ts-alerts")?.scrollIntoView({ behavior: "smooth" });
  const openT = (t: TsView) => open({ kind: "test", id: t.id });

  const csvRows = () => T.filter((t) => tsFilter(t) && listFilter(t)).map((t) => [t.id, t.date, t12(t.time), t.dur, t.className, t.subject, t.kind, t.title, t.teacher, t.totalMarks, t.done ? "Completed" : "Upcoming", ...(isSupabaseConfigured() ? [t.topics ?? ""] : [])]);
  const exportCSV = () => {
    const rows = csvRows();
    downloadCSV(`ilmchain-test-schedule-${ui.tsDate || today}.csv`, [["Test ID", "Date", "Time", "Duration (min)", "Class", "Subject", "Type", "Title", "Teacher", "Marks", "Status", ...(isSupabaseConfigured() ? ["Topics"] : [])], ...rows]);
    designToast(`Test schedule exported (${rows.length} tests).`, "ok");
  };
  const exportPDF = () =>
    exportPrintPDF("Tests And Exams Schedule", `${csvRows().length} tests`, ["Test ID", "Date", "Time", "Class", "Subject", "Type", "Title", "Teacher", "Marks", "Status"], csvRows().map((r) => [shortRef(String(r[0])), fdate(String(r[1])), r[2]!, r[4]!, r[5]!, r[6]!, r[7]!, r[8]!, r[9]!, r[10]!]));
  const exportAll = () =>
    dlCSV("test-schedule.csv", [
      ["ID", "Date", "Time", "Class", "Subject", "Type", "Title", "Topics", "Teacher", "Marks", "Status", "Class average %"],
      ...T.map((t) => [t.id, t.date, t.time, t.className, t.subject, t.kind, t.title, t.topics ?? "", t.teacher, t.totalMarks, t.done ? "Completed" : "Upcoming", t.done ? Math.round(t.avg) : ""]),
    ]);

  const days = [0, 1, 2, 3, 4].map((i) => addDays(ui.tsWeek, i));
  const gridCls = v.classLabels.filter((c) => ui.tsCls === "all" || c === ui.tsCls);
  const listRows = T.filter((t) => tsFilter(t) && listFilter(t)).sort((a, b) =>
    ui.tsList === "done" ? (b.date + b.time).localeCompare(a.date + a.time) : (a.date + a.time).localeCompare(b.date + b.time)
  );

  return (
    <>
      <AdHead
        school={v.school}
        campus={v.campusName}
        title="Tests And Exams"
        sub="Every upcoming and completed test across classes, subjects, and teachers — with automatic clash detection."
        actions={
          <>
            {isSupabaseConfigured() ? null : <AdExportBtn onClick={exportAll} />}
            <button type="button" className="btn" onClick={exportCSV}>
              <Icon name="download" size={14} />
              CSV
            </button>
            <button type="button" className="btn" onClick={exportPDF}>
              <Icon name="file" size={14} />
              PDF
            </button>
            <button type="button" className="btn btn-primary" onClick={() => open({ kind: "add-test" })}>
              <Icon name="plus" size={15} />
              Schedule test / exam
            </button>
          </>
        }
      />
      <div className="stats mb">
        <StatClick onClick={() => setUi({ tsView: "list", tsList: "upcoming" })}>
          <AdStat label="Upcoming tests (14 days)" value={<Tween k="ts-n" val={n14} />} sub={`${up.length} scheduled in total`} />
        </StatClick>
        <StatClick onClick={() => setUi({ tsView: "week", tsWeek: ws })}>
          <AdStat label="This week / next week" value={`${thisWk} / ${nextWk}`} sub={`Week of ${fshort(ws)} and ${fshort(addDays(ws, 7))}`} />
        </StatClick>
        <StatClick onClick={scrollAlerts}>
          <AdStat label="Schedule clashes" value={<Tween k="ts-c" val={C.days.length} />} sub={C.days.length ? "Same class, same day" : "No overlaps"} />
        </StatClick>
        <StatClick onClick={scrollAlerts}>
          <AdStat label="Heavy weeks" value={<Tween k="ts-h" val={C.weeks.length} />} sub={C.weeks.length ? "4 or more tests for one class" : "Load is balanced"} />
        </StatClick>
      </div>
      {C.days.length || C.weeks.length ? (
        <div className="card mb ts-alerts">
          <div className="card-head">
            <div>
              <h3>
                <span className="h-ic t-red">
                  <Icon name="alert" size={15} />
                </span>
                Overlaps to review
              </h3>
              <p>Move one test so a class never sits two papers on the same day</p>
            </div>
          </div>
          {C.days.map((a) => (
            <div className="ta-row" key={a[0]!.className + a[0]!.date}>
              <span className="ta-ic">
                <Icon name="alert" size={15} />
              </span>
              <div className="ta-t">
                <b>
                  {a[0]!.className} · {WEEKDAY[dow(a[0]!.date)]}, {fdate(a[0]!.date)}
                </b>
                <span>{a.map((t) => `${t.subject} ${t.kind.toLowerCase()} (${t12(t.time)})`).join(" and ")}</span>
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {a.map((t) => (
                  <button className="btn btn-sm" key={t.id} onClick={() => openT(t)}>
                    <Icon name="edit" size={13} />
                    {t.subject}
                  </button>
                ))}
              </div>
            </div>
          ))}
          {C.weeks.map((w) => (
            <div className="ta-row warn" key={w.cls + w.week}>
              <span className="ta-ic">
                <Icon name="clock" size={15} />
              </span>
              <div className="ta-t">
                <b>
                  {w.cls} · week of {fdate(w.week)}
                </b>
                <span>{w.n} tests in five school days — consider spreading them out</span>
              </div>
              <button className="btn btn-sm" onClick={() => setUi({ tsView: "week", tsWeek: w.week })}>
                <Icon name="calendar" size={13} />
                View week
              </button>
            </div>
          ))}
        </div>
      ) : null}
      <div className="card">
        <div className="toolbar" style={{ flexWrap: "wrap", gap: 10, borderBottom: "1px solid var(--border)" }}>
          <Segx
            cur={ui.tsView}
            onPick={(x) => setUi({ tsView: x })}
            opts={[
              ["week", <><Icon name="grid" size={13} />Week</>],
              ["list", <><Icon name="list" size={13} />List</>],
            ]}
          />
          {ui.tsView === "week" ? (
            <div className="wk-nav">
              <button className="icon-btn" onClick={() => setUi({ tsWeek: addDays(ui.tsWeek, -7) })} aria-label="Previous week">
                <Icon name="chevron" size={16} />
              </button>
              <b>
                {fshort(ui.tsWeek)} – {fdate(addDays(ui.tsWeek, 4))}
              </b>
              <button className="icon-btn nx" onClick={() => setUi({ tsWeek: addDays(ui.tsWeek, 7) })} aria-label="Next week">
                <Icon name="chevron" size={16} />
              </button>
              {ui.tsWeek !== ws ? (
                <button className="btn btn-sm" onClick={() => setUi({ tsWeek: ws })}>
                  This week
                </button>
              ) : null}
            </div>
          ) : (
            <Segx cur={ui.tsList} onPick={(x) => setUi({ tsList: x })} opts={[["upcoming", "Upcoming"], ["done", "Completed"], ["all", "All"]]} />
          )}
          <span className="grow" />
          <span className="ts-legend">
            <i className="k-exam" />
            Exam
            <i className="k-quiz" />
            Quiz
            <i className="k-unit" />
            Class / unit test
            <i className="k-prac" />
            Practical
          </span>
        </div>
        <div className="toolbar" style={{ flexWrap: "wrap", gap: 8, background: "var(--fill-2)" }}>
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
            opts={[["all", "All types"], ...new Set([...TEST_KINDS, ...T.map((x) => x.kind)])]}
            value={ui.tsKind}
            onChange={(val) => setUi({ tsKind: val })}
            aria-label="Filter by test type"
          />
          <SearchSelect
            compact
            opts={[["all", "All teachers"], ...teachers]}
            value={ui.tsTeacher}
            onChange={(val) => setUi({ tsTeacher: val })}
            aria-label="Filter by teacher"
          />
          <DateWrap type="date" title="Filter by exact test date" ariaLabel="Filter by exact test date" width={148} value={ui.tsDate} label={ui.tsDate ? fdate(ui.tsDate) : "Select Date"} onChange={(x) => setUi({ tsDate: x })} />
          <div className="search">
            <Icon name="search" size={15} />
            <input type="search" placeholder="Search tests…" value={ui.tsQ} onChange={(e) => setUi({ tsQ: e.target.value })} aria-label="Search tests" />
          </div>
          {hasFilter ? (
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setUi({ tsCls: "all", tsSub: "all", tsKind: "all", tsTeacher: "all", tsDate: "", tsQ: "" })}>
              <Icon name="x" size={13} />
              Reset
            </button>
          ) : null}
          <span className="grow" />
          <span className="sm muted">
            {matched} test{matched === 1 ? "" : "s"}
          </span>
        </div>
        {ui.tsView === "week" ? (
          <div className="card-body ts-wrap">
            <div className="ts-grid" style={{ ["--d" as string]: 5 }}>
              <div className="tg-h tg-corner">Class</div>
              {days.map((d) => (
                <div className={`tg-h ${d === today ? "today" : ""}`} key={d}>
                  <b>{WEEKDAY[dow(d)]!.slice(0, 3)}</b>
                  <span>{fshort(d)}</span>
                </div>
              ))}
              {gridCls.map((c) => (
                <React.Fragment key={c}>
                  <div className="tg-cls">
                    <span className="cls-ic">
                      {CLASS_CODE[c.split("-")[0]!] || ""}
                      {c.split("-")[1] || ""}
                    </span>
                    <b>{c}</b>
                  </div>
                  {days.map((d) => {
                    const ts = T.filter((t) => t.className === c && t.date === d && tsFilter(t)).sort((a, b) => a.time.localeCompare(b.time));
                    const clash = ts.filter((t) => !t.done).length > 1;
                    return (
                      <div className={`tg-cell ${clash ? "clash" : ""} ${d < today ? "past" : ""}`} key={d}>
                        {clash ? (
                          <span className="tg-flag">
                            <Icon name="alert" size={11} />
                            Clash
                          </span>
                        ) : null}
                        {ts.map((t) => (
                          <button className={`ts-chip ${kindCls(t.kind)} ${t.done ? "done" : ""}`} key={t.id} onClick={() => openT(t)}>
                            <span className="tc-k">
                              {t.kind} · {t12(t.time)}
                            </span>
                            <b>{t.subject}</b>
                            <small>{t.title}</small>
                            {t.done ? <span className="tc-avg">Avg {Math.round(t.avg)}%</span> : null}
                          </button>
                        ))}
                      </div>
                    );
                  })}
                </React.Fragment>
              ))}
            </div>
          </div>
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
