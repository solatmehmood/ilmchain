"use client";

/** Exact port of design P['t-tests'] (teacher-locked.html ~9988) + A['t-ts-*'] handlers. */

import { TestMarksDrawer } from "@/components/design/TestMarksDrawer";
import { useTeacher } from "@/lib/services/teacherStore";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import React, { useState } from "react";
import { Icon } from "@/components/design/Icon";
import { SearchSelect } from "@/components/design/SearchSelect";
import { fdate } from "@/lib/design/charts";
import { useTcUi, useTcView, dow } from "@/components/teacher/tcUi";
import { DT, Segx, StatClick, TcBadge, TcHead, TcStat, WEEKDAY, fshort, t12, tblEmpty, tcCSV, tcPDF } from "@/components/teacher/tcKit";

export function TeacherTestsView() {
  const { ui, setUi, open } = useTcUi();
  const v = useTcView();
  const mine = v.myClasses;
  const base = v.tests.filter((t) => mine.includes(t.cls)).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const fCls = ui.tTsCls || "all", fQ = (ui.tTsQ || "").trim().toLowerCase();
  const classScoped = base.filter((t) => fCls === "all" || t.cls === fCls);
  const subs = [...new Set(classScoped.map((t) => t.subject).filter(Boolean))].sort();
  const activeSub = ui.tTsSub !== "all" && !subs.includes(ui.tTsSub) ? "all" : ui.tTsSub || "all";
  const filteredAll = classScoped.filter((t) => (activeSub === "all" || t.subject === activeSub) && (!fQ || `${t.title} ${t.subject} ${t.kind} ${t.cls}`.toLowerCase().includes(fQ)));
  const up = filteredAll.filter((t) => !t.done), done = filteredAll.filter((t) => t.done);
  const list = ui.tTs === "upcoming" ? up : ui.tTs === "completed" ? done.slice().reverse() : filteredAll;
  const hasFilter = fCls !== "all" || activeSub !== "all" || !!fQ;
  const [marks, setMarks] = useState<{ id: string; title: string; sub: string } | null>(null);
  const { reload } = useTeacher();
  const avgOf = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);

  /** Design t-ts-csv / t-ts-pdf list (filters use the raw ui sub value). */
  const exportList = () => {
    const fSub = ui.tTsSub || "all";
    const all = v.tests.filter((t) => mine.includes(t.cls) && (fCls === "all" || t.cls === fCls) && (fSub === "all" || t.subject === fSub) && (!fQ || `${t.title} ${t.subject} ${t.kind} ${t.cls}`.toLowerCase().includes(fQ)));
    return ui.tTs === "upcoming" ? all.filter((t) => !t.done) : ui.tTs === "completed" ? all.filter((t) => t.done) : all;
  };
  const csv = () => {
    const rows: Array<Array<string | number>> = [["Date", "Class", "Subject", "Type", "Title", "Time", "Marks", "Status"]];
    exportList().forEach((t) => rows.push([t.date, t.cls, t.subject, t.kind, t.title, t12(t.time), t.marks, t.done ? `Completed (${Math.round(t.avg)}%)` : "Scheduled"]));
    tcCSV(`teacher-tests-${v.today}.csv`, rows, "Tests And Exams CSV downloaded.");
  };
  const pdf = () => {
    const l = exportList(), fSub = ui.tTsSub || "all";
    tcPDF(v, "Teacher Tests And Exams", `${l.length} tests · ${fCls === "all" ? "All Classes" : fCls}${fSub !== "all" ? " · " + fSub : ""}`, ["Date", "Class", "Subject", "Type", "Title", "Time", "Marks", "Status"], l.map((t) => [fdate(t.date), t.cls, t.subject, t.kind, t.title, t12(t.time), t.marks, t.done ? `Avg ${Math.round(t.avg)}%` : "Scheduled"]));
  };

  return (
    <>
      <TcHead
        v={v}
        title="Tests And Exams"
        sub={`Quizzes, tests and exams for ${mine.join(" and ")}. Clashes with other tests are flagged when you save.`}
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
            <button type="button" className="btn btn-primary" onClick={() => open({ kind: "add-test" })}>
              <Icon name="plus" size={14} />
              Schedule Test / Exam
            </button>
          </>
        }
      />
      <div className="stats mb">
        <StatClick title="Filter upcoming tests" onClick={() => setUi({ tTs: "upcoming" })}>
          <TcStat label="Upcoming Tests" value={up.length} sub={up.length ? `Next: ${up[0]!.subject} · ${fshort(up[0]!.date)}` : "Nothing scheduled"} />
        </StatClick>
        <StatClick title="Filter completed tests" onClick={() => setUi({ tTs: "completed" })}>
          <TcStat label="Tests Completed" value={done.length} sub="Marked and published" />
        </StatClick>
        <StatClick title="Show all tests" onClick={() => setUi({ tTs: "all" })}>
          <TcStat label="Average Test Score" value={done.length ? `${Math.round(avgOf(done.map((t) => t.avg)))}%` : "—"} sub="Across completed tests" />
        </StatClick>
      </div>
      <div className="card mb">
        <div className="t-att-tb2">
          <Segx
            opts={[
              ["upcoming", `Upcoming (${up.length})`],
              ["completed", `Completed (${done.length})`],
              ["all", `All (${filteredAll.length})`],
            ]}
            cur={ui.tTs}
            onPick={(x) => setUi({ tTs: x })}
          />
          <span className="sm muted">
            <strong>{list.length}</strong> {list.length === 1 ? "test" : "tests"}
          </span>
        </div>
        <div className="t-att-tb1">
          <SearchSelect
            name="cls"
            compact
            aria-label="Filter by class"
            opts={[["all", "All Classes"], ...mine]}
            value={fCls}
            onChange={(val) => setUi({ tTsCls: val, tTsSub: "all" })}
          />
          <SearchSelect
            name="sub"
            compact
            aria-label="Filter by subject"
            opts={[["all", "All Subjects"], ...subs]}
            value={activeSub}
            onChange={(val) => setUi({ tTsSub: val })}
          />
          <div className="search">
            <Icon name="search" size={15} />
            <input type="search" placeholder="Search test title or subject…" value={ui.tTsQ || ""} aria-label="Search tests" onChange={(e) => setUi({ tTsQ: e.target.value })} />
          </div>
          {hasFilter ? (
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setUi({ tTsCls: "all", tTsSub: "all", tTsQ: "" })}>
              <Icon name="x" size={13} />
              Reset
            </button>
          ) : null}
          <span className="grow" />
          <span className="sm muted">Click any row to view or edit</span>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Test</th>
                <th>Class</th>
                <th>Time</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {list.length
                ? list.map((t) => (
                    <tr key={t.id} className="clickable" onClick={() => open({ kind: "test", id: t.id })}>
                      <td className="nw">
                        <DT d={t.date} today={v.today} />
                      </td>
                      <td>
                        <div className="cell-title">
                          {t.subject} · {t.kind}
                        </div>
                        <div className="cell-sub">{t.title}</div>
                      </td>
                      <td className="nw">{t.cls}</td>
                      <td className="nw">
                        {WEEKDAY[dow(t.date)]!.slice(0, 3)} · {t12(t.time)}
                        <div className="cell-sub">
                          {t.dur} min · {t.marks} marks
                        </div>
                      </td>
                      <td className="nw">
                        {t.done ? (
                          <>
                            <div>
                              <TcBadge t="Completed" kind="green" />
                            </div>
                            <div className="cell-sub">Avg {Math.round(t.avg)}%</div>
                          </>
                        ) : (
                          <div>
                            <TcBadge t="Scheduled" kind="blue" />
                          </div>
                        )}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            open({ kind: "test", id: t.id });
                          }}
                        >
                          <Icon name={t.done || !t.mine ? "eye" : "edit"} size={13} />
                          {t.done || !t.mine ? "View" : "Edit"}
                        </button>
                        {isSupabaseConfigured() && t.mine && t.date <= v.today ? (
                          <button
                            type="button"
                            className="btn btn-sm"
                            style={{ marginLeft: 6 }}
                            onClick={(e) => {
                              e.stopPropagation();
                              setMarks({ id: t.id, title: `${t.subject} ${t.kind}`, sub: `${t.cls} · ${fdate(t.date)}` });
                            }}
                          >
                            Marks
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  ))
                : tblEmpty(6, "No tests match this filter.")}
            </tbody>
          </table>
        </div>
      </div>
      <TestMarksDrawer testId={marks?.id ?? null} title={marks?.title ?? ""} sub={marks?.sub ?? ""} onClose={() => setMarks(null)} onSaved={() => void reload()} />
    </>
  );
}
