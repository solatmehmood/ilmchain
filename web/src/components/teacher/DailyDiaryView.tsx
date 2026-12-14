"use client";

/** Exact port of design P['t-diary'] (teacher-locked.html ~6221) + A['t-diary-*'] handlers. */

import React from "react";
import { Icon } from "@/components/design/Icon";
import { SearchSelect } from "@/components/design/SearchSelect";
import { fdate } from "@/lib/design/charts";
import { useTcUi, useTcView } from "@/components/teacher/tcUi";
import { StatClick, TcBadge, TcHead, TcStat, diaryVisible, fshort, tcCSV, tcPDF } from "@/components/teacher/tcKit";

/** Design seg(action, opts, cur): `.seg` tab strip (not titleFixed). */
export function Seg({ opts, cur, onPick }: { opts: Array<[string, string]>; cur: string; onPick: (v: string) => void }) {
  return (
    <div className="seg" role="tablist">
      {opts.map(([val, l]) => (
        <button key={val} type="button" role="tab" aria-selected={val === cur} className={val === cur ? "on" : ""} onClick={() => onPick(val)}>
          {l}
        </button>
      ))}
    </div>
  );
}

export function DailyDiaryView() {
  const { ui, setUi, open } = useTcUi();
  const v = useTcView();
  const allMine = v.diary.filter((e) => e.cls === "All" || v.myClasses.includes(e.cls));
  const cntHw = allMine.filter((e) => e.type === "Homework").length;
  const cntHwDue = allMine.filter((e) => e.type === "Homework" && e.due && e.due >= v.today).length;
  const cntDiary = allMine.filter((e) => e.type === "Diary").length;
  const cntNotice = allMine.filter((e) => e.type === "Notice").length;
  const list = diaryVisible(v, ui);
  const subs = [...new Set(allMine.map((e) => e.subject).filter(Boolean))];
  const hasFilter = ui.diaryType !== "All" || ui.diaryCls !== "all" || ui.dSub !== "all" || (ui.dQ || "").trim();

  const csv = () => {
    const rows: Array<Array<string | number>> = [["Date", "Type", "Class", "Subject", "Title", "Details", "Due Date", "Posted By"]];
    list.forEach((e) => rows.push([e.date, e.type, e.cls, e.subject || "—", e.title, e.body, e.due || "—", e.by]));
    tcCSV(`daily-diary-${v.today}.csv`, rows, "Daily Diary CSV downloaded.");
  };
  const pdf = () => {
    const rows = list.map((e) => [fdate(e.date), e.type, e.cls, e.subject || "—", e.title, e.due ? fshort(e.due) : "—", e.by]);
    tcPDF(v, "Daily Diary & Notices", `${list.length} entries · ${ui.diaryCls === "all" ? "All assigned classes" : ui.diaryCls}`, ["Date", "Type", "Class", "Subject", "Title", "Due", "By"], rows);
  };

  return (
    <>
      <TcHead
        v={v}
        title="Daily Diary And Notices"
        sub="Publish homework, class diary updates, and notices for your students and parents."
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
            <button type="button" className="btn btn-primary" onClick={() => open({ kind: "add-diary" })}>
              <Icon name="plus" size={14} />
              Post Diary / Notice
            </button>
          </>
        }
      />
      <div className="stats mb">
        <StatClick title="Show all entries" onClick={() => setUi({ diaryType: "All" })}>
          <TcStat label="Total Posts" value={allMine.length} sub={`Across ${v.myClasses.length} assigned classes`} />
        </StatClick>
        <StatClick title="Filter Homework" onClick={() => setUi({ diaryType: "Homework" })}>
          <TcStat label="Homework" value={cntHw} sub={cntHwDue ? `${cntHwDue} upcoming due` : "No pending due dates"} />
        </StatClick>
        <StatClick title="Filter Class Diary" onClick={() => setUi({ diaryType: "Diary" })}>
          <TcStat label="Class Diary" value={cntDiary} sub="Daily lesson summaries" />
        </StatClick>
        <StatClick title="Filter Notices" onClick={() => setUi({ diaryType: "Notice" })}>
          <TcStat label="Notices" value={cntNotice} sub="Class & school announcements" />
        </StatClick>
      </div>
      <div className="card">
        <div className="t-att-tb2">
          <Seg
            opts={[
              ["All", `All (${allMine.length})`],
              ["Homework", `Homework (${cntHw})`],
              ["Diary", `Diary (${cntDiary})`],
              ["Notice", `Notice (${cntNotice})`],
            ]}
            cur={ui.diaryType}
            onPick={(x) => setUi({ diaryType: x })}
          />
          <span className="sm muted">
            <strong>{list.length}</strong> {list.length === 1 ? "entry" : "entries"}
          </span>
        </div>
        <div className="t-att-tb1">
          <SearchSelect
            name="cls"
            compact
            aria-label="Filter by class"
            opts={[["all", "All Classes"], ...v.myClasses]}
            value={ui.diaryCls}
            onChange={(val) => setUi({ diaryCls: val })}
          />
          <SearchSelect
            name="dsub"
            compact
            aria-label="Filter by subject"
            opts={[["all", "All Subjects"], ...subs]}
            value={ui.dSub}
            onChange={(val) => setUi({ dSub: val })}
          />
          <div className="search">
            <Icon name="search" size={15} />
            <input type="search" placeholder="Search diary…" value={ui.dQ || ""} aria-label="Search diary" onChange={(e) => setUi({ dQ: e.target.value })} />
          </div>
          {hasFilter ? (
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setUi({ diaryType: "All", diaryCls: "all", dSub: "all", dQ: "" })}>
              <Icon name="x" size={13} />
              Reset
            </button>
          ) : null}
          <span className="grow" />
          <span className="sm muted">Click any row to read full entry</span>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Type</th>
                <th>Class And Subject</th>
                <th>Title And Details</th>
                <th>Due Date</th>
                <th>Posted By</th>
              </tr>
            </thead>
            <tbody>
              {list.length ? (
                list.map((e) => (
                  <tr key={e.id} className="click" title="Click to read full entry" onClick={() => open({ kind: "diary-view", id: e.id })}>
                    <td className="nw">{fdate(e.date)}</td>
                    <td>
                      <TcBadge t={e.type} />
                    </td>
                    <td>
                      <div className="strong nw">{e.cls === "All" ? "All Classes" : e.cls}</div>
                      <div className="cell-sub nw">{e.subject ? e.subject : "General"}</div>
                    </td>
                    <td>
                      <div className="strong">{e.title}</div>
                      <div className="t-diary-snip">{e.body}</div>
                    </td>
                    <td className="nw">
                      {e.due ? (
                        <span className="t-diary-due">
                          <Icon name="calendar" size={12} />
                          {fshort(e.due)}
                        </span>
                      ) : (
                        <span className="muted">—</span>
                      )}
                    </td>
                    <td className="nw sec">{e.by}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6}>
                    <div className="empty-row">No diary entries match your current filter.</div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
