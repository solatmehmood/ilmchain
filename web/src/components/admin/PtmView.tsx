"use client";

/** School Admin · Parent-Teacher Meetings — exact port of design ptmPage(false) (P['ad-ptm']) + ptmRows(). */

import React from "react";
import { Icon } from "@/components/design/Icon";
import { SearchSelect } from "@/components/design/SearchSelect";
import { Tween } from "@/components/design/kit";
import { addDays } from "@/lib/design/charts";
import { AdExportBtn, AdHead, AdStat, Segx, StatClick, WEEKDAY, dlCSV, fshort } from "@/components/admin/adKit";
import { useAdminUi, useAdminView, type AdPtm } from "@/components/admin/adminUi";
import { DT } from "@/components/admin/OnlineClassesView";
import { Av } from "@/components/admin/SiblingLinksView";
import { t12 } from "@/components/admin/adDerive";

const dow = (iso: string) => new Date(`${iso}T00:00:00`).getDay();
const OPTS = ["Upcoming", "Completed", "Cancelled"] as const;

export function PtmView() {
  const { open, ui: U, setUi, guard, locked } = useAdminUi();
  const v = useAdminView();
  const { today, students } = v;
  const ui = { ptmSt: U.ptmSt || "all", ptmCls: U.ptmCls || "all", ptmQ: U.ptmQ || "" };
  const S = v.ptms;
  const kidsOf = (p: AdPtm) => p.sids.map((id) => students.find((s) => s.id === id)).filter((s): s is NonNullable<typeof s> => !!s);
  const needs = (p: AdPtm) => p.status === "Upcoming" && p.date < today;
  const up = S.filter((p) => p.status === "Upcoming" && p.date >= today).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  const wk = up.filter((p) => p.date <= addDays(today, 7)).length;
  const met = new Set(S.filter((p) => p.status === "Completed").flatMap((p) => p.sids)).size;
  const cnt = (st: string) => S.filter((p) => st === "all" || p.status === st).length;
  const q = ui.ptmQ.trim().toLowerCase();
  const list = S.filter(
    (p) =>
      (ui.ptmSt === "all" || p.status === ui.ptmSt) &&
      (ui.ptmCls === "all" || p.cls === ui.ptmCls) &&
      (!q || `${p.id} ${p.cls} ${p.teacher} ${p.agenda} ${kidsOf(p).map((k) => k.name).join(" ")}`.toLowerCase().includes(q))
  ).sort((a, b) =>
    (a.status === "Upcoming") !== (b.status === "Upcoming")
      ? a.status === "Upcoming" ? -1 : 1
      : a.status === "Upcoming" ? (a.date + a.start).localeCompare(b.date + b.start) : (b.date + b.start).localeCompare(a.date + a.start)
  );
  const famCount = (fid: string | undefined, ks: ReturnType<typeof kidsOf>) => (fid ? ks.filter((x) => x.familyId === fid).length : 0);
  const setStatus = async (id: string, st: AdPtm["status"]) => {
    if (!guard()) return;
    const row = S.find((p) => p.id === id);
    if (row && !(await v.savePtm({ ...row, status: st }))) return;
  };
  const exportAll = () =>
    dlCSV("parent-meetings.csv", [
      ["ID", "Date", "Start", "Class", "Teacher", "Students", "Format", "Venue / link", "Agenda", "Status", "Outcome"],
      ...list.map((p) => [p.id, p.date, p.start, p.cls, p.teacher, kidsOf(p).map((k) => k.name).join("; "), p.mode, p.mode === "Online" ? p.link : p.venue, p.agenda, p.status, p.notes]),
    ]);

  return (
    <>
      <AdHead
        school={v.school}
        campus={v.campusName}
        title="Parent-Teacher Meetings"
        sub="Meetings with parents and their outcomes."
        actions={
          <>
            <AdExportBtn onClick={exportAll} />
            <button type="button" className="btn btn-primary" onClick={() => open({ kind: "add-ptm" })}>
              <Icon name="plus" size={15} />
              Schedule PTM
            </button>
          </>
        }
      />
      <div className="pg-tabs">
        <Segx cur={ui.ptmSt} onPick={(x) => setUi({ ptmSt: x })} opts={["all", ...OPTS].map((x): [string, string, number] => [x, x === "all" ? "All" : x, cnt(x)])} />
      </div>
      <div className="pg-filters mb">
        <SearchSelect
          name="cls"
          compact
          opts={[["all", "All classes"], ["All classes", "Whole-school PTMs"], ...v.classLabels]}
          value={ui.ptmCls}
          onChange={(val) => setUi({ ptmCls: val })}
          aria-label="Filter by class"
        />
        <div className="search">
          <Icon name="search" size={15} />
          <input type="search" placeholder="Search meetings…" value={ui.ptmQ} onChange={(e) => setUi({ ptmQ: e.target.value })} aria-label="Search meetings" />
        </div>
      </div>
      <div className="stats mb">
        <StatClick onClick={() => setUi({ ptmSt: "Upcoming" })}>
          <AdStat label="Upcoming meetings" value={<Tween k="ptm-u" val={up.length} />} sub={up[0] ? `Next on ${fshort(up[0].date)} · ${wk} in 7 days` : "Nothing scheduled"} />
        </StatClick>
        <StatClick onClick={() => setUi({ ptmSt: "Completed" })}>
          <AdStat label="Completed" value={<Tween k="ptm-c" val={cnt("Completed")} />} sub={`${met} student${met === 1 ? "" : "s"} discussed individually`} />
        </StatClick>
        <StatClick onClick={() => setUi({ ptmSt: "Upcoming" })}>
          <AdStat label="Needs update" value={String(S.filter(needs).length)} sub="Date passed, still upcoming" />
        </StatClick>
      </div>
      <div className="card">
        <div className="table-wrap">
          <table className="table res-table ptm-table">
            <thead>
              <tr>
                <th>When</th>
                <th>Class And Teacher</th>
                <th>Students</th>
                <th>Where</th>
                <th>Agenda And Outcome</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody id="ptm-body">
              {list.length ? (
                list.map((p) => {
                  const ks = kidsOf(p);
                  return (
                    <tr className={needs(p) ? "row-warn" : ""} key={p.id}>
                      <td className="nw">
                        <div className="row" style={{ gap: 10, flexWrap: "nowrap" }}>
                          <DT d={p.date} today={today} />
                          <div>
                            <div className="strong">
                              {t12(p.start)}
                            </div>
                            <div className="cell-sub">
                              {WEEKDAY[dow(p.date)]!.slice(0, 3)}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="cell-title">{p.cls}</div>
                        <div className="cell-sub">{p.teacher}</div>
                      </td>
                      <td>
                        <div className="kid-wrap">
                          {ks.length ? (
                            ks.slice(0, 2).map((s) => (
                              <span className="kid-chip" title={`${s.name} · ${s.className}`} key={s.id}>
                                <Av name={s.name} cls="xs" />
                                {s.name}
                                {v.feat("siblings") && famCount(s.familyId, ks) > 1 ? (
                                  <i className="sib-i" title="Siblings">
                                    <Icon name="link" size={10} />
                                  </i>
                                ) : null}
                              </span>
                            ))
                          ) : (
                            <span className="muted sm">{p.cls === "All classes" ? "All families" : `All families in ${p.cls}`}</span>
                          )}
                          {ks.length > 2 ? <span className="muted sm" title={ks.slice(2).map((s) => s.name).join(", ")}>+{ks.length - 2} more</span> : null}
                        </div>
                      </td>
                      <td className="nw">
                        {p.mode === "Online" ? (
                          /^https?:\/\//i.test(p.link) ? (
                            <a className="ptm-link" href={p.link} target="_blank" rel="noopener noreferrer">
                              <Icon name="video" size={13} />
                              Online · join link
                            </a>
                          ) : (
                            <span className="ptm-venue muted">
                              <Icon name="video" size={13} />
                              Online · no valid link
                            </span>
                          )
                        ) : (
                          <span className="ptm-venue">
                            <Icon name="pin" size={13} />
                            {p.venue || "School"}
                          </span>
                        )}
                      </td>
                      <td className="ptm-ag">
                        <div className="clamp2">{p.agenda}</div>
                        {p.notes ? (
                          <div className="cell-sub">
                            <Icon name="info" size={11} /> {p.notes}
                          </div>
                        ) : null}
                      </td>
                      <td className="nw">
                        <SearchSelect
                          compact
                          className={`st-sel s-${p.status.toLowerCase()}`}
                          opts={[...OPTS]}
                          value={p.status}
                          onChange={(val) => setStatus(p.id, val as AdPtm["status"])}
                          aria-label={`Status of ${p.id}`}
                          disabled={locked}
                        />
                        {needs(p) ? <div className="cell-sub warn-tx">Date passed — update</div> : null}
                      </td>
                      <td className="r">
                        <button className="icon-btn" onClick={() => open({ kind: "edit-ptm", id: p.id })} title="Edit meeting" aria-label={`Edit ${p.id}`}>
                          <Icon name="edit" size={16} />
                        </button>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={7}>
                    <div className="empty-row">No meetings match these filters.</div>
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
