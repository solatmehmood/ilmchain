"use client";

/** Accountant Collections And Receipts — exact port of design P['ac-collections'] (accountant-locked.html). */

import React from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/design/Icon";
import { SearchSelect } from "@/components/design/SearchSelect";
import { Badge } from "@/components/design/kit";
import { fdate, monthLabel } from "@/lib/design/charts";
import { AcHead, AdExportBtn, AdStat, DateWrap, StatClick, collList, money, pf, runExport, sgCSV, sgPDF } from "@/components/accountant/acKit";
import { cBal, feeSt, useAcUi, useAcView } from "@/components/accountant/acUi";

const METHODS = ["Cash", "Bank Transfer", "Online (1Link)", "Card", "Cheque"];

export function CollectionsView() {
  const router = useRouter();
  const v = useAcView();
  const { ui, setUi, open, log } = useAcUi();
  const pay = v.payments.slice().sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  const sum = (arr: typeof pay) => arr.reduce((a, p) => a + p.amount, 0);
  const out = v.challans.reduce((a, c) => a + cBal(c), 0);
  const list = collList(v, ui);
  const collMo = ui.collM && ui.collM !== "all" ? ui.collM : "";
  const hasCollF = !!collMo || ui.collMeth !== "all" || ui.collCls !== "all" || !!ui.collQ.trim();
  const monthLong = new Date(`${v.today.slice(0, 7)}-01T00:00:00`).toLocaleString("en-US", { month: "long" });
  const curM = v.today.slice(0, 7), cm = v.challans.filter((c) => c.month === curM), openCm = cm.filter((c) => cBal(c) > 0);
  const older = v.challans.filter((c) => c.month < curM && cBal(c) > 0);
  const tp = pay.filter((p) => p.date === v.today), mp = pay.filter((p) => p.date.startsWith(curM));
  const selMonth = (m: string) => setUi({ collM: m || "all" });
  const csv = () =>
    sgCSV(
      `ilmchain-collections-${ui.collM || "all"}.csv`,
      [["Receipt ID", "Date", "Student", "Class", "Challan", "Month", "Method", "Amount (PKR)"], ...list.map((p) => {
        const s = v.stu(p.student_id), c = v.challan(p.challan_id);
        return [p.id, p.date, s?.name ?? "", s?.className ?? "", p.challan_id, c ? monthLabel(c.month) : "", p.method, p.amount];
      })],
      `Collections exported (${list.length} receipts).`
    );
  const pdf = () =>
    sgPDF(v, "Collections & Receipts Report", `${collMo ? monthLabel(collMo) : "All Months"} · ${list.length} receipts`, ["Receipt", "Date", "Student", "Class", "Challan", "Method", "Amount"], list.map((p) => {
      const s = v.stu(p.student_id);
      return [p.id, fdate(p.date), s?.name ?? "", s?.className ?? "", p.challan_id, p.method, money(p.amount)];
    }));

  return (
    <>
      <AcHead
        v={v}
        title="Collections And Receipts"
        sub="Record full or partial payments against challans and issue printable receipts."
        actions={
          <>
            <AdExportBtn onClick={() => runExport("payments", v, ui, log)} />
            <button type="button" className="btn" onClick={csv}>
              <Icon name="download" size={14} />
              CSV
            </button>
            <button type="button" className="btn" onClick={pdf}>
              <Icon name="file" size={14} />
              PDF
            </button>
            <button type="button" className="btn btn-primary" onClick={() => open({ kind: "pay" })}>
              <Icon name="wallet" size={14} />
              Record Payment
            </button>
          </>
        }
      />
      <div className="stats mb">
        <StatClick onClick={() => selMonth(curM)}>
          <AdStat label="Collected today" value={money(sum(tp))} sub={pf(`${tp.length} receipts · ${fdate(v.today)}`)} />
        </StatClick>
        <StatClick onClick={() => selMonth(curM)}>
          <AdStat label={`Collected in ${monthLong}`} value={money(sum(mp))} sub={pf(`${mp.length} receipts`)} />
        </StatClick>
        <StatClick onClick={() => router.push("/accountant/challans")}>
          <AdStat label={`Outstanding (${monthLong.slice(0, 3)})`} value={money(cm.reduce((a, c) => a + cBal(c), 0))} sub={pf(`${openCm.length} of ${cm.length} vouchers unpaid`)} />
        </StatClick>
        <StatClick onClick={() => router.push("/accountant/defaulters")}>
          <AdStat label="Outstanding (all months)" value={money(out)} sub={`${v.challans.filter((c) => cBal(c) > 0).length} open · ${money(older.reduce((a, c) => a + cBal(c), 0))} older`} />
        </StatClick>
      </div>
      <div className="card">
        <div className="toolbar" style={{ flexWrap: "wrap", gap: 8 }}>
          <div className="search">
            <Icon name="search" size={15} />
            <input type="search" placeholder="Search receipts…" value={ui.collQ} onChange={(e) => setUi({ collQ: e.target.value })} aria-label="Search receipts" />
          </div>
          <DateWrap type="month" title="Filter receipts by any month" ariaLabel="Payment month" width={148} value={collMo} label={collMo ? monthLabel(collMo) : "All months"} onChange={selMonth} />
          <SearchSelect
            name="meth"
            compact
            opts={[["all", "All methods"], ...METHODS]}
            value={ui.collMeth}
            onChange={(val) => setUi({ collMeth: val })}
            aria-label="Payment method"
          />
          <SearchSelect
            name="cls"
            compact
            opts={[["all", "All classes"], ...v.classLabels]}
            value={ui.collCls}
            onChange={(val) => setUi({ collCls: val })}
            aria-label="Class"
          />
          {hasCollF ? (
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setUi({ collM: "all", collMeth: "all", collCls: "all", collQ: "" })}>
              <Icon name="x" size={13} />
              Reset
            </button>
          ) : null}
          <span className="grow" />
          <span className="sm muted">
            {pf(`${list.length} receipts`)} · <b className="strong">{money(list.reduce((a, p) => a + p.amount, 0))}</b>
          </span>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Receipt</th>
                <th>Date</th>
                <th>Student</th>
                <th>Challan</th>
                <th>Method</th>
                <th>Amount</th>
                <th>Challan Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {list.length ? (
                list.slice(0, 60).map((p) => {
                  const s = v.stu(p.student_id), c = v.challan(p.challan_id);
                  const st = c ? feeSt(c) : "Due";
                  return (
                    <tr className="clickable" key={p.id} onClick={() => open({ kind: "receipt", id: p.id })}>
                      <td className="mono nw strong">{p.id}</td>
                      <td className="nw">{fdate(p.date)}</td>
                      <td>
                        <div className="cell-title nw">{s?.name}</div>
                        <div className="cell-sub">{s?.className}</div>
                      </td>
                      <td>
                        <span className="mono">{p.challan_id}</span>
                        <div className="cell-sub">{c ? monthLabel(c.month) : ""}</div>
                      </td>
                      <td className="nw">
                        <span className="chip">{p.method}</span>
                      </td>
                      <td className="nw strong" style={{ color: "var(--emerald)" }}>
                        {money(p.amount)}
                      </td>
                      <td>
                        <Badge>{st}</Badge>
                      </td>
                      <td>
                        <button
                          className="btn btn-sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            open({ kind: "receipt", id: p.id });
                          }}
                        >
                          <Icon name="eye" size={13} />
                          Receipt
                        </button>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={8}>
                    <div className="empty-row">No receipts match these filters.</div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {list.length > 60 ? <div className="card-foot">Showing latest 60 of {list.length} receipts. Use search or month filter to narrow down.</div> : null}
      </div>
    </>
  );
}
