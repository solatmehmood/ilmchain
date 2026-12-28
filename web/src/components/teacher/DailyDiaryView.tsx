"use client";

/** Daily Diary: app-only minimal layout (user, 2026-12-28): type tabs, stat cards, filter row, table, as the other staff roles. */

import React from "react";
import { Icon } from "@/components/design/Icon";
import { DateWrap } from "@/components/admin/adKit";
import { fdate } from "@/lib/design/charts";
import { SearchSelect } from "@/components/design/SearchSelect";
import { useTcUi, useTcView } from "@/components/teacher/tcUi";
import { Segx, TcBadge, TcHead, diaryVisible, fshort, tcCSV } from "@/components/teacher/tcKit";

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
  const list = diaryVisible(v, ui);
  // Tab counts follow the class, subject and search filters, so they match the table.
  const scoped = diaryVisible(v, { ...ui, diaryType: "All" });
  const cntHw = scoped.filter((e) => e.type === "Homework").length;
  const cntDiary = scoped.filter((e) => e.type === "Diary").length;
  const cntNotice = scoped.filter((e) => e.type === "Notice").length;
  const subs = [...new Set(allMine.map((e) => e.subject).filter(Boolean))];
  const hasFilter = ui.diaryType !== "All" || ui.diaryCls !== "all" || ui.dSub !== "all" || (ui.dQ || "").trim() || ui.dDate;

  const csv = () => {
    const rows: Array<Array<string | number>> = [["Date", "Type", "Class", "Subject", "Title", "Details", "Due Date", "Posted By"]];
    list.forEach((e) => rows.push([e.date, e.type, e.cls, e.subject || "—", e.title, e.body, e.due || "—", e.by]));
    tcCSV(`daily-diary-${v.today}.csv`, rows, "Daily Diary CSV downloaded.");
  };

  return (
    <>
      <TcHead
        v={v}
        title="Daily Diary And Notices"
        sub="Homework, diary entries and notices for your classes."
        actions={
          <>
            <button type="button" className="btn" onClick={csv}>
              <Icon name="download" size={14} />
              Export
            </button>
            {v.myClasses.length ? (
            <button type="button" className="btn btn-primary" onClick={() => open({ kind: "add-diary" })}>
              <Icon name="plus" size={14} />
              Post Diary / Notice
            </button>
            ) : null}
          </>
        }
      />
      <div className="pg-filters mb">
          <div className="search">
            <Icon name="search" size={15} />
            <input type="search" placeholder="Search…" value={ui.dQ || ""} aria-label="Search diary" onChange={(e) => setUi({ dQ: e.target.value })} />
          </div>
          {v.myClasses.length > 1 ? (
            <SearchSelect
              name="cls"
              compact
              aria-label="Filter by class"
              opts={[["all", "All Classes"], ...v.myClasses]}
              value={ui.diaryCls}
              onChange={(val) => setUi({ diaryCls: val })}
            />
          ) : null}
          {subs.length > 1 ? (
            <SearchSelect
              name="dsub"
              compact
              aria-label="Filter by subject"
              opts={[["all", "All Subjects"], ...subs]}
              value={ui.dSub}
              onChange={(val) => setUi({ dSub: val })}
            />
          ) : null}
          <DateWrap
            type="date"
            title="Filter entries by posted date"
            ariaLabel="Posted date"
            width={148}
            value={ui.dDate || ""}
            label={ui.dDate ? fdate(ui.dDate) : "All dates"}
            onChange={(val) => setUi({ dDate: val })}
          />
          {hasFilter ? (
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setUi({ diaryType: "All", diaryCls: "all", dSub: "all", dQ: "", dDate: "" })}>
              <Icon name="x" size={13} />
              Reset
            </button>
          ) : null}
      </div>
      <div className="card">
        <div className="toolbar att-filter">
          <div className="seg-pills">
            <Segx
              opts={[
                ["All", `All (${scoped.length})`],
                ["Homework", `Homework (${cntHw})`],
                ["Diary", `Diary (${cntDiary})`],
                ["Notice", `Notice (${cntNotice})`],
              ]}
              cur={ui.diaryType}
              onPick={(x) => setUi({ diaryType: x })}
            />
          </div>
        </div>
        <div className="table-wrap">
          <table className="table t-list">
            <thead>
              <tr>
                <th>Title</th>
                <th>Class</th>
                <th>Type</th>
                <th>Posted</th>
                <th>Due</th>
              </tr>
            </thead>
            <tbody>
              {list.length ? (
                list.map((e) => (
                  <tr key={e.id} className="click" title="Click to read full entry" onClick={() => open({ kind: "diary-view", id: e.id })}>
                    <td>
                      <div className="cell-title">{e.title}</div>
                      <div className="cell-sub">{e.subject || "General"}</div>
                    </td>
                    <td className="nw">{e.cls === "All" ? "All Classes" : e.cls}</td>
                    <td>
                      <TcBadge t={e.type} />
                    </td>
                    <td className="nw">{fshort(e.date)}</td>
                    <td className="nw">{e.due ? fshort(e.due) : <span className="muted">—</span>}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5}>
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
