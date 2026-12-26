"use client";

/** Accountant Collections And Receipts — exact port of design P['ac-collections'] (accountant-locked.html). */

import React from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/design/Icon";
import { SearchSelect } from "@/components/design/SearchSelect";
import { Badge } from "@/components/design/kit";
import { fdate, monthLabel } from "@/lib/design/charts";
import { AcHead, AdStat, DateWrap, StatClick, collList, money, pf, sgCSV } from "@/components/accountant/acKit";
import { cBal, cTotal, feeSt, useAcUi, useAcView } from "@/components/accountant/acUi";

const METHODS = ["Cash", "Online (1Link)"];

export function CollectionsView() {
  const router = useRouter();
  const v = useAcView();
  const { ui, setUi, open, log } = useAcUi();
  const pay = v.payments.slice().sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  const sum = (arr: typeof pay) => arr.reduce((a, p) => a + p.amount, 0);
  const list = collList(v, ui);
  const collMo = ui.collM && ui.collM !== "all" ? ui.collM : "";
  const hasCollF = !!collMo || ui.collMeth !== "all" || ui.collCls !== "all" || !!ui.collQ.trim();
  // Cards follow the filters: vouchers by month, class and search; "Students paid" follows the receipt list.
  const q = ui.collQ.trim().toLowerCase();
  const vouchers = v.challans.filter((c) => {
    const s = v.stu(c.student_id);
    return (!collMo || c.month === collMo) && (ui.collCls === "all" || s?.className === ui.collCls) && (!q || `${c.id} ${s?.name ?? ""}`.toLowerCase().includes(q));
  });
  const billed = vouchers.reduce((a, c) => a + cTotal(c), 0), balance = vouchers.reduce((a, c) => a + cBal(c), 0);
  // With a method picked, "Collected" counts only that method; billed and balance have no method.
  const ids = new Set(vouchers.map((c) => c.id));
  const meth = ui.collMeth === "all" ? "" : ui.collMeth;
  const collected = meth ? sum(pay.filter((p) => ids.has(p.challan_id) && p.method === meth)) : billed - balance;
  const scope = `${ui.collCls === "all" ? "All classes" : ui.collCls} · ${collMo ? monthLabel(collMo) : "all months"}`;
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

  return (
    <>
      <AcHead
        v={v}
        title="Collections And Receipts"
        sub="Fee payments received and their receipts."
        actions={
          <>
            <button type="button" className="btn" onClick={csv}>
              <Icon name="download" size={14} />
              Export
            </button>
            <button type="button" className="btn btn-primary" onClick={() => open({ kind: "pay" })}>
              <Icon name="wallet" size={14} />
              Record Payment
            </button>
          </>
        }
      />
      <div className="stats mb">
        <AdStat label="Total billed" value={money(billed)} sub={scope} />
        <AdStat label={meth ? `Collected · ${meth}` : "Collected"} value={money(collected)} sub={billed ? `${Math.round((collected / billed) * 100)}% of billed` : "Nothing billed"} />
        <StatClick onClick={() => router.push("/accountant/defaulters")}>
          <AdStat label="Balance due" value={money(balance)} sub={pf(`${vouchers.filter((c) => cBal(c) > 0).length} vouchers unpaid`)} />
        </StatClick>
        <AdStat label="Students paid" value={new Set(list.map((p) => p.student_id)).size} sub={pf(`${list.length} receipts${meth ? ` · ${meth}` : ""}`)} />
      </div>
      <div className="pg-filters mb">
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
      </div>
      <div className="card">
        <div className="table-wrap">
          <table className="table ac-ch ac-coll">
            <thead>
              <tr>
                <th>Receipt</th>
                <th>Student</th>
                <th>Challan</th>
                <th>Method</th>
                <th>Amount</th>
                <th>Challan Status</th>
              </tr>
            </thead>
            <tbody>
              {list.length ? (
                list.slice(0, 60).map((p) => {
                  const s = v.stu(p.student_id), c = v.challan(p.challan_id);
                  const st = c ? feeSt(c) : "Due";
                  return (
                    <tr className="clickable" key={p.id} onClick={() => open({ kind: "receipt", id: p.id })}>
                      <td className="nw">
                        <button
                          type="button"
                          className="btn-link mono"
                          onClick={(e) => {
                            e.stopPropagation();
                            open({ kind: "receipt", id: p.id });
                          }}
                        >
                          {p.id}
                        </button>
                        <div className="cell-sub">{fdate(p.date)}</div>
                      </td>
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
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={6}>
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
