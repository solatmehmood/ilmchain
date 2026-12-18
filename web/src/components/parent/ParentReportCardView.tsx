"use client";

/** Exact port of design P['p-report'] (parent-locked.html ~6541) + A['p-rep-*' / 'print-report' / 'report-term']. */

import React from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/design/Icon";
import { REMARK, gradeFor, gradeKind, pad, usePcUi, usePcView } from "@/components/parent/pcUi";
import { ChildBar, PcBadge, PcHead, PcStat, Seg, StatClick, pcPDF, printEl } from "@/components/parent/pcKit";

export function ParentReportCardView() {
  const { ui, setUi } = usePcUi();
  const v = usePcView();
  const router = useRouter();
  const s = v.child, term = ui.reportTerm;
  const rowsAll = v.reportRows(s, term);
  const nSub = rowsAll.length;
  const rows = rowsAll.filter((x) => ui.pRepF === "all" || (ui.pRepF === "graded" ? !!x.r : !x.r));
  const done = rowsAll.filter((x) => x.r);
  const tot = done.reduce((a, x) => a + x.r!.o, 0), max = done.reduce((a, x) => a + x.r!.max, 0);
  const pct = max ? (tot / max) * 100 : 0;
  const { pos, of } = v.posOf(s, term);
  const toggle = (x: string) => setUi((u) => ({ pRepF: u.pRepF === x ? "all" : x }));
  const pdf = () =>
    pcPDF(v, `Report Card · ${s.name}`, `${term} · ${s.className} · Roll ${pad(s.roll)}`, v.live ? ["Subject", "Marks", "Out of", "Percentage", "Grade", "Remarks"] : ["Subject", "Written / 70", "Practical / 30", "Total / 100", "Grade", "Remarks"],
      rowsAll.map((x) =>
        v.live
          ? [x.sub, x.r ? x.r.o : "—", x.r ? x.r.max : "—", x.r ? x.r.pct.toFixed(1) + "%" : "—", x.r ? x.r.g : "Pending", x.r ? x.r.remark || "—" : "Awaiting results"]
          : [x.sub, x.r ? x.m!.w : "—" , x.r ? x.m!.p : "—", x.r ? x.r.t : "—", x.r ? x.r.g : "Pending", x.r ? REMARK[x.r.g]! : "Awaiting results"]
      ));

  return (
    <>
      <PcHead
        v={v}
        title="Report Card"
        sub={`${s.name} · ${s.className}`}
        actions={
          <>
            <button type="button" className="btn btn-sm" onClick={pdf}>
              <Icon name="file" size={14} />
              Download PDF
            </button>
            <button type="button" className="btn btn-sm btn-primary" onClick={() => printEl("report-doc")}>
              <Icon name="printer" size={14} />
              Print
            </button>
          </>
        }
      />
      <ChildBar v={v} page="p-report" />
      <div className="stats mb">
        <StatClick onClick={() => toggle("graded")}>
          <PcStat label="Total Marks" value={done.length ? `${tot} / ${max}` : "—"} sub={`${done.length} of ${nSub} subjects`} />
        </StatClick>
        <StatClick onClick={() => toggle("all")}>
          <PcStat label="Percentage" value={done.length ? pct.toFixed(1) + "%" : "—"} sub="Overall score" />
        </StatClick>
        <StatClick onClick={() => toggle(done.length < nSub ? "pending" : "graded")}>
          <PcStat label="Grade" value={done.length ? gradeFor(pct) : "—"} sub={done.length ? REMARK[gradeFor(pct)] : "Pending"} />
        </StatClick>
        <StatClick
          onClick={() => {
            setUi({ pTsTab: "results" });
            router.push("/parent/tests");
            window.scrollTo(0, 0);
          }}
        >
          <PcStat label="Class Position" value={done.length && pos ? `${pos} of ${of}` : "—"} sub={`In ${s.className}`} />
        </StatClick>
      </div>
      <div className="card" id="report-doc">
        <div className="t-att-tb2">
          <Seg opts={[["First Term", "First Term"], ["Mid-Term", "Mid-Term"], ["Final Term", "Final Term"]]} cur={term} onPick={(x) => setUi({ reportTerm: x })} />
          {done.length < nSub ? <PcBadge t="In Progress" kind="amber" /> : <PcBadge t="Final" kind="green" />}
        </div>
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
                    <div className="empty-row">No subjects here.</div>
                  </td>
                </tr>
              )}
            </tbody>
            {done.length && ui.pRepF === "all" ? (
              <tfoot>
                <tr>
                  <td className="strong">Total</td>
                  <td data-label={v.live ? "Marks" : "Written / 70"} className="num strong">{v.live ? tot : done.reduce((a, x) => a + +x.m!.w, 0)}</td>
                  <td data-label={v.live ? "Out of" : "Practical / 30"} className="num strong">{v.live ? max : done.reduce((a, x) => a + +x.m!.p, 0)}</td>
                  <td data-label={v.live ? "Percentage" : "Total / 100"} className="num strong">{v.live ? pct.toFixed(1) + "%" : `${tot} / ${max}`}</td>
                  <td data-label="Grade" className="strong">{gradeFor(pct)}</td>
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
    </>
  );
}
