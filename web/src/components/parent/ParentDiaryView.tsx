"use client";

/** Parent Diary: app-only (user, 2026-12-28): cards, child pills, type pills, month filter, one row per entry. */

import React from "react";
import { Icon } from "@/components/design/Icon";
import { CalendarFilter } from "@/components/design/CalendarFilter";
import { KidPills } from "@/components/parent/KidPills";
import { usePcUi, usePcView } from "@/components/parent/pcUi";
import { PcExport, PcHead, PcStat, PSel, diaryVisible, fshort, Segx } from "@/components/parent/pcKit";

export function ParentDiaryView() {
  const { ui, setUi, open } = usePcUi();
  const v = usePcView();
  const s = v.child;
  const allChild = v.diary.filter((e) => e.cls === s.className || e.cls === "All");
  const hwDue = allChild.filter((e) => e.type === "Homework" && e.due && e.due >= v.today);
  // Cards count what the list holds for the chosen month.
  const inMonth = allChild.filter((e) => !ui.dMonth || e.date.startsWith(ui.dMonth));
  const cntHw = inMonth.filter((e) => e.type === "Homework").length;
  const cntDiary = inMonth.filter((e) => e.type === "Diary").length;
  const cntNotice = inMonth.filter((e) => e.type === "Notice").length;
  const subs = [...new Set(allChild.map((e) => e.subject).filter(Boolean))].sort();
  const list = diaryVisible(v, ui);
  const nextHw = hwDue.slice().sort((a, b) => a.due.localeCompare(b.due))[0];
  const filtered = ui.dMonth !== "" || ui.dSub !== "all";

  return (
    <div className="pc-home pc-list">
      <PcHead v={v} title="Diary" sub={v.kids.length > 1 ? undefined : `${s.name} · ${s.className}`} actions={<PcExport v={v} k="diary" />} />
      <div className="stats mb">
        <PcStat label="Homework" value={cntHw} sub={hwDue.length ? `${hwDue.length} due · next ${fshort(nextHw!.due)}` : "Nothing due"} />
        <PcStat label="Class Diary" value={cntDiary} sub="Daily lesson notes" />
        <PcStat label="Notices" value={cntNotice} sub="From the class teacher" />
      </div>
      <KidPills v={v} />
      <div className="mb pc-fee-bar">
        <div className="seg-pills">
          <Segx opts={[["All", "All"], ["Homework", "Homework"], ["Diary", "Class Diary"], ["Notice", "Notices"]]} cur={ui.pDiaryType} onPick={(x) => setUi({ pDiaryType: x })} />
        </div>
        <div className="pg-filters">
          {subs.length > 1 ? <PSel name="dsub" label="Filter by subject" opts={[["all", "All Subjects"], ...subs.map((x): [string, string] => [x, x])]} value={ui.dSub} onChange={(x) => setUi({ dSub: x })} /> : null}
          <CalendarFilter type="month" value={ui.dMonth} placeholder="All months" ariaLabel="Month" minWidth={160} clearable={false} onChange={(x) => setUi({ dMonth: x })} />
          {filtered ? (
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setUi({ dMonth: "", dSub: "all" })}>
              <Icon name="x" size={13} />
              Reset
            </button>
          ) : null}
        </div>
      </div>
      <div className="card">
        {list.length ? (
          list.map((e) => (
            <button type="button" key={e.id} className={`pc-fee pc-note ${e.type}`} title="Click to read" onClick={() => open({ kind: "diary-view", id: e.id })}>
              <span className="pc-note-date">
                <b>{fshort(e.date).split(" ")[0]}</b>
                <small>{fshort(e.date).split(" ")[1]}</small>
              </span>
              <span className="pc-fee-t">
                <span className="pc-note-top">
                  <i>{e.type === "Diary" ? "Class Diary" : e.type}</i>
                  {e.subject ? <em>{e.subject}</em> : null}
                </span>
                <b>{e.title}</b>
                <small>{e.body}</small>
              </span>
              <span className="pc-note-due">
                {e.due ? (
                  <>
                    <Icon name="calendar" size={13} />
                    Due {fshort(e.due)}
                  </>
                ) : null}
              </span>
              <Icon name="chevR" size={16} />
            </button>
          ))
        ) : (
          <div className="empty-row">{allChild.length ? "Nothing for this filter." : "No homework or notices yet."}</div>
        )}
      </div>
    </div>
  );
}
