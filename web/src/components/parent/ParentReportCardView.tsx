"use client";

/** Parent Report Card: app-only layout (user, 2026-12-28); the printed table is the design's. */

import { ParentTabs } from "@/components/parent/ParentTabs";
import React from "react";
import { KidPills } from "@/components/parent/KidPills";
import { Icon } from "@/components/design/Icon";
import { REMARK, gradeFor, gradeKind, pad, usePcUi, usePcView } from "@/components/parent/pcUi";
import { PcBadge, PcHead, PcStat, Segx } from "@/components/parent/pcKit";
import { printEl } from "@/lib/design/print";
import { useAuth } from "@/components/auth/AuthProvider";

export function ParentReportCardView() {
  const { ui, setUi } = usePcUi();
  const v = usePcView();
  const school = useAuth().activeSchool?.name;
  const s = v.child, term = ui.reportTerm;
  const rowsAll = v.reportRows(s, term);
  const nSub = rowsAll.length;
  const rows = rowsAll;
  const done = rowsAll.filter((x) => x.r);
  const tot = done.reduce((a, x) => a + x.r!.o, 0), max = done.reduce((a, x) => a + x.r!.max, 0);
  const pct = max ? (tot / max) * 100 : 0;
  const { pos, of } = v.posOf(s, term);
  const incomplete = v.live && done.length > 0 && done.length < nSub;
  const grade = done.length && !incomplete ? gradeFor(pct) : "—";

  return (
    <div className="pc-home pc-list">
      <PcHead
        v={v}
        title="Report Card"
        sub={v.kids.length > 1 ? undefined : `${s.name} · ${s.className}`}
        actions={
          <>
            <button type="button" className="btn btn-sm btn-primary" onClick={() => printEl("report-doc")}>
              <Icon name="printer" size={14} />
              Print
            </button>
          </>
        }
      />
      <div className="stats mb">
        <PcStat label="Total Marks" value={done.length ? `${tot} / ${max}` : "—"} sub={`${done.length} of ${nSub} subjects`} />
        <PcStat label="Percentage" value={done.length ? pct.toFixed(1) + "%" : "—"} sub="Overall score" />
        <PcStat label="Grade" value={grade} sub={incomplete ? "Incomplete" : done.length ? REMARK[gradeFor(pct)] : "Pending"} />
        <PcStat label="Class Position" value={done.length && pos ? `${pos} of ${of}` : "—"} sub={`In ${s.className}`} />
      </div>
      <ParentTabs />
      <KidPills v={v} />
      <div className="mb seg-pills">
        <Segx opts={[["First Term", "First Term"], ["Mid-Term", "Mid-Term"], ["Final Term", "Final Term"]]} cur={term} onPick={(x) => setUi({ reportTerm: x })} />
      </div>
      <div className="card" id="report-doc">
        <div className="pc-print-head">
          <b>{school}</b>
          <span>{`Report Card · ${s.name} · ${s.className} · Roll ${pad(s.roll)}`}</span>
        </div>
        {nSub ? (
          <div className="t-att-tb2">
            <b>{term}</b>
            {done.length < nSub ? <PcBadge t={incomplete ? "Incomplete" : "In Progress"} kind="amber" /> : <PcBadge t="Final" kind="green" />}
          </div>
        ) : null}
        <div className="table-wrap">
          <table className="table pc-rep-tbl">
            <thead>
              <tr>
                <th>Subject</th>
                <th>{v.live ? "Marks" : "Written / 70"}</th>
                <th>{v.live ? "Out of" : "Practical / 30"}</th>
                <th>{v.live ? "Percentage" : "Total / 100"}</th>
                <th>Grade</th>
                <th>Remarks</th>
              </tr>
            </thead>
            <tbody>
              {rows.length ? (
                rows.map((x) => (
                  <tr key={x.sub}>
                    <td className="strong">{x.sub}</td>
                    {x.r ? (
                      <>
                        <td data-label={v.live ? "Marks" : "Written / 70"} className="num">{v.live ? x.r.o : x.m!.w}</td>
                        <td data-label={v.live ? "Out of" : "Practical / 30"} className="num">{v.live ? x.r.max : x.m!.p}</td>
                        <td data-label={v.live ? "Percentage" : "Total / 100"} className="num strong">{v.live ? x.r.pct.toFixed(1) + "%" : x.r.t}</td>
                        <td data-label="Grade">
                          <PcBadge t={x.r.g} kind={gradeKind(x.r.g)} />
                        </td>
                        <td data-label={"Remarks"} className="sec">{v.live ? x.r.remark || "—" : REMARK[x.r.g]}</td>
                      </>
                    ) : (
                      <>
                        <td data-label={v.live ? "Marks" : "Written / 70"} className="muted">—</td>
                        <td data-label={v.live ? "Out of" : "Practical / 30"} className="muted">—</td>
                        <td data-label={v.live ? "Percentage" : "Total / 100"} className="muted">—</td>
                        <td data-label="Grade">
                          <PcBadge t="Pending" kind="gray" />
                        </td>
                        <td data-label="Remarks" className="muted">Awaiting results</td>
                      </>
                    )}
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6}>
                    <div className="empty-row">No results for this term yet.</div>
                  </td>
                </tr>
              )}
            </tbody>
            {done.length ? (
              <tfoot>
                <tr>
                  <td className="strong">Total</td>
                  <td data-label={v.live ? "Marks" : "Written / 70"} className="num strong">{v.live ? tot : done.reduce((a, x) => a + +x.m!.w, 0)}</td>
                  <td data-label={v.live ? "Out of" : "Practical / 30"} className="num strong">{v.live ? max : done.reduce((a, x) => a + +x.m!.p, 0)}</td>
                  <td data-label={v.live ? "Percentage" : "Total / 100"} className="num strong">{v.live ? pct.toFixed(1) + "%" : `${tot} / ${max}`}</td>
                  <td data-label="Grade" className="strong">{grade}</td>
                  <td data-label={"Remarks"} className="strong">{v.live ? "" : `${pct.toFixed(1)}%`}</td>
                </tr>
              </tfoot>
            ) : null}
          </table>
        </div>
        {v.live ? null : (
          <div className="card-foot" style={{ display: "block" }}>
            <div className="sm muted" style={{ marginBottom: 4 }}>
              Teacher’s Remarks · {v.teacherOf(s.className) === "Class Teacher" ? "—" : v.teacherOf(s.className)}
            </div>
            <div>{v.remarkOf()}</div>
          </div>
        )}
      </div>
    </div>
  );
}
