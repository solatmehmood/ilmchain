"use client";

/** Exact port of design P['t-ptm'] (teacher-locked.html ~7958) + tPtmRows (~7941) + A['t-ptm-*'] / A['ptm-*'] handlers. */

import React from "react";
import { Icon } from "@/components/design/Icon";
import { SearchSelect } from "@/components/design/SearchSelect";
import { addDays, fdate } from "@/lib/design/charts";
import { useTcUi, useTcView, type TcPtm } from "@/components/teacher/tcUi";
import { Segx, StatClick, TcBadge, TcHead, TcStat, fshort, ptmFiltered, ptmKids, t12, tcCSV, tcPDF } from "@/components/teacher/tcKit";

const PTM_K: Record<string, string> = { Upcoming: "blue", Completed: "green", Cancelled: "gray" };

export function TeacherPtmView() {
  const { ui, setUi, open } = useTcUi();
  const v = useTcView();
  const TODAY = v.today;
  const S = v.ptmScope;
  const ptmNeeds = (p: TcPtm) => p.status === "Upcoming" && p.date < TODAY;
  const up = S.filter((p) => p.status === "Upcoming" && p.date >= TODAY).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  const done = S.filter((p) => p.status === "Completed");
  const nx = up[0], wk = up.filter((p) => p.date <= addDays(TODAY, 7)).length;
  const met = new Set(done.flatMap((p) => p.sids)).size;
  const ptmCls = ui.ptmCls;
  const list = ptmFiltered(v, ui);
  const cnt = (st: string) => S.filter((p) => st === "all" || p.status === st).length;
  const hasFilter = ui.ptmSt !== "all" || ptmCls !== "all" || !!(ui.ptmQ || "").trim();
  const edit = (id: string) => open({ kind: "ptm", id });

  const csv = () => {
    const rows: Array<Array<string | number>> = [["Date", "Time", "Class", "Students", "Agenda", "Format", "Status", "Notes"]];
    list.forEach((p) => {
      const who = ptmKids(v, p).map((k) => k.name).join("; ") || "All families";
      rows.push([p.date, `${t12(p.start)} - ${t12(p.end)}`, p.cls, who, p.agenda, p.mode === "Online" ? "Online" : p.venue || "In-person", p.status, p.notes || ""]);
    });
    tcCSV(`parent-meetings-${TODAY}.csv`, rows, "Parent Meetings CSV downloaded.");
  };
  const pdf = () =>
    tcPDF(
      v,
      "Parent Meetings",
      `${list.length} meetings · ${v.TEACHER}`,
      ["Date", "Time", "Class", "Students", "Agenda", "Format", "Status"],
      list.map((p) => [fdate(p.date), `${t12(p.start)}–${t12(p.end)}`, p.cls, ptmKids(v, p).map((k) => k.name).join(", ") || "All families", p.agenda, p.mode === "Online" ? "Online" : p.venue || "In-person", p.status])
    );

  return (
    <>
      <TcHead
        v={v}
        title="Parent Meetings"
        sub={`Schedule and track parent-teacher meetings for ${v.myClasses.join(" and ")}.`}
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
            <button type="button" className="btn btn-primary" onClick={() => open({ kind: "ptm" })}>
              <Icon name="plus" size={14} />
              Schedule PTM
            </button>
          </>
        }
      />
      <div className="stats mb">
        <StatClick title="Filter upcoming meetings" onClick={() => setUi({ ptmSt: "Upcoming" })}>
          <TcStat label="Upcoming Meetings" value={up.length} sub={nx ? `Next on ${fshort(nx.date)} · ${t12(nx.start)}` : "Nothing scheduled"} />
        </StatClick>
        <StatClick title="Filter completed meetings" onClick={() => setUi({ ptmSt: "Completed" })}>
          <TcStat label="Completed" value={done.length} sub={`${met} student${met === 1 ? "" : "s"} discussed`} />
        </StatClick>
        <StatClick title="Show all meetings" onClick={() => setUi({ ptmSt: "all" })}>
          <TcStat label="Total Meetings" value={S.length} sub={`${wk} scheduled in next 7 days`} />
        </StatClick>
      </div>
      <div className="card">
        <div className="t-att-tb2">
          <Segx
            opts={[
              ["all", `All (${cnt("all")})`],
              ["Upcoming", `Upcoming (${cnt("Upcoming")})`],
              ["Completed", `Completed (${cnt("Completed")})`],
              ["Cancelled", `Cancelled (${cnt("Cancelled")})`],
            ]}
            cur={ui.ptmSt}
            onPick={(x) => setUi({ ptmSt: x })}
          />
          <span className="sm muted" id="ptm-count">
            <strong>{list.length}</strong> {list.length === 1 ? "meeting" : "meetings"}
          </span>
        </div>
        <div className="t-att-tb1">
          <SearchSelect
            name="cls"
            compact
            aria-label="Filter by class"
            opts={[["all", "All Classes"], ...v.myClasses]}
            value={ptmCls}
            onChange={(val) => setUi({ ptmCls: val })}
          />
          <div className="search">
            <Icon name="search" size={15} />
            <input type="search" placeholder="Search student or agenda…" value={ui.ptmQ || ""} aria-label="Search meetings" onChange={(e) => setUi({ ptmQ: e.target.value })} />
          </div>
          {hasFilter ? (
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setUi({ ptmSt: "all", ptmCls: "all", ptmQ: "" })}>
              <Icon name="x" size={13} />
              Reset
            </button>
          ) : null}
          <span className="grow" />
          <span className="sm muted">Click any row to edit or add outcome notes</span>
        </div>
        <div className="table-wrap">
          <table className="table t-ptm-tbl">
            <thead>
              <tr>
                <th>Date And Time</th>
                <th>Class And Students</th>
                <th>Agenda</th>
                <th>Format</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody id="ptm-body">
              {list.length ? (
                list.map((p) => {
                  const kids = ptmKids(v, p);
                  const whoText = kids.length ? kids.map((k) => k.name).join(", ") : p.cls === "All classes" ? "All families" : `All families in ${p.cls}`;
                  return (
                    <tr key={p.id} className={`click ${ptmNeeds(p) ? "row-warn" : ""}`} title="Click to view or edit meeting" onClick={() => edit(p.id)}>
                      <td className="nw">
                        <div className="strong">{fdate(p.date)}</div>
                        <div className="cell-sub">
                          {t12(p.start)} – {t12(p.end)}
                        </div>
                      </td>
                      <td>
                        <div className="strong t-ptm-ell">{p.cls}</div>
                        <div className="cell-sub t-ptm-ell">{whoText}</div>
                      </td>
                      <td>
                        <div className="strong t-ptm-ell">{p.agenda}</div>
                        {p.notes ? <div className="cell-sub t-ptm-ell">{p.notes}</div> : null}
                      </td>
                      <td className="nw">
                        {p.mode === "Online" ? (
                          <a className="ptm-link" href={p.link} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>
                            <Icon name="video" size={13} />
                            Online
                          </a>
                        ) : (
                          <span className="sec">{p.venue || "In-person"}</span>
                        )}
                      </td>
                      <td className="nw">
                        <div>
                          <TcBadge t={p.status} kind={PTM_K[p.status] || "gray"} />
                        </div>
                        {ptmNeeds(p) ? <div className="cell-sub warn-tx">Update status</div> : null}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={5}>
                    <div className="empty-row">No parent meetings match this filter.</div>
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
