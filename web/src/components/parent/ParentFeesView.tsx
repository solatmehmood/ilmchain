"use client";

/** Exact port of design P['p-fees'] (parent-locked.html ~6467) + A['p-fees-*' / 'pf-st' / 'ac-voucher' / 'receipt']. */

import React from "react";
import { Icon } from "@/components/design/Icon";
import { fdate, monthLabel } from "@/lib/design/charts";
import { usePcUi, usePcView } from "@/components/parent/pcUi";
import { ChildBar, PcBadge, PcExport, PcHead, PcStat, Segx, StatClick, money, pcPDF, tblEmpty, fshort } from "@/components/parent/pcKit";

export function ParentFeesView() {
  const { ui, setUi, open } = usePcUi();
  const v = usePcView();
  const s = v.child, chs = v.challansOf(s), pays = v.paymentsOf(s);
  const due = chs.filter((c) => v.cBal(c) > 0), bal = due.reduce((a, c) => a + v.cBal(c), 0);
  const fChs = chs.filter((c) => ui.pfSt === "all" || (ui.pfSt === "open" ? v.cBal(c) > 0 : v.cBal(c) === 0));
  const fineNow = due.reduce((a, c) => a + v.lateFineOf(c), 0);
  const nextDue = due.slice().sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];
  const paidAll = pays.reduce((a, p) => a + p.amount, 0);
  const kpi = (tab: string, st?: string) => setUi(st ? { pfTab: tab, pfSt: st } : { pfTab: tab });
  const pdf = () =>
    pcPDF(v, `Fees & Receipts · ${s.name}`, `${s.className} · ${chs.length} challans`, ["Challan", "Month", "Due Date", "Amount", "Paid", "Balance", "Status"],
      chs.map((c) => [c.id, monthLabel(c.month), fdate(c.dueDate), money(v.cTotal(c)), money(Math.min(c.paid, v.cTotal(c))), money(v.cBal(c)), v.cStatus(c)]));

  return (
    <>
      <PcHead
        v={v}
        title="Fees And Receipts"
        sub={`${s.name} · ${s.className}`}
        actions={
          <>
            <PcExport v={v} k="pfees" />
            <button type="button" className="btn btn-sm" onClick={pdf}>
              <Icon name="file" size={14} />
              Download PDF
            </button>
          </>
        }
      />
      <ChildBar v={v} page="p-fees" />
      <div className="stats mb">
        <StatClick onClick={() => kpi("challans", "open")}>
          <PcStat label="Amount Due" value={money(bal)} sub={due.length ? `${due.length} unpaid · due ${fshort(nextDue!.dueDate)}${fineNow ? ` · incl. ${money(fineNow)} late fine` : ""}` : "All fees paid"} />
        </StatClick>
        <StatClick onClick={() => kpi("receipts", "all")}>
          <PcStat label="Paid So Far" value={money(paidAll)} sub={`${pays.length} receipt${pays.length === 1 ? "" : "s"}`} />
        </StatClick>
        <StatClick onClick={() => kpi("challans", "all")}>
          <PcStat label="Monthly Fee" value={money(chs[0] ? v.cTotal(chs[0]) - chs[0].fine : 0)} sub={s.discount && s.discount !== "None" ? `${s.discount.replace(/\s*\d+%$/, "")} discount` : "Regular tuition"} />
        </StatClick>
      </div>
      {bal > 0 ? (
        <div className="banner grace" style={{ marginBottom: 16 }}>
          <Icon name="info" size={18} />
          <div className="b-txt">
            <b>{money(bal)} due.</b>{" "}
            {v.live
              ? (() => {
                  const bank = v.store.data.campusFees?.[s.campus_id]?.bank;
                  return bank?.name ? `Pay at ${bank.name}${bank.title ? `, account title ${bank.title}` : ""}${bank.accountNo ? `, account ${bank.accountNo}` : ""}, or at the school office.` : "Pay at the school office.";
                })()
              : "Pay via 1Link, Meezan Bank, or at the school office (Mon–Fri, 8:00 am – 2:00 pm)."}
          </div>
        </div>
      ) : null}
      <div className="card">
        <div className="t-ov-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={ui.pfTab === "challans"} className={`t-ov-tab ${ui.pfTab === "challans" ? "on" : ""}`} onClick={() => setUi({ pfTab: "challans" })}>
            Fee Challans<span className="t-cnt">{chs.length}</span>
          </button>
          <button type="button" role="tab" aria-selected={ui.pfTab === "receipts"} className={`t-ov-tab ${ui.pfTab === "receipts" ? "on" : ""}`} onClick={() => setUi({ pfTab: "receipts" })}>
            Payment Receipts<span className="t-cnt">{pays.length}</span>
          </button>
        </div>
        {ui.pfTab === "challans" ? (
          <>
            <div className="t-att-tb2">
              <Segx opts={[["all", "All"], ["open", "Due"], ["Paid", "Paid"]]} cur={ui.pfSt} onPick={(x) => setUi({ pfSt: x })} />
              <span className="sm muted">
                {fChs.length} {fChs.length === 1 ? "challan" : "challans"}
              </span>
            </div>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Month</th>
                    <th>Due Date</th>
                    <th>Total Fee</th>
                    <th>Paid</th>
                    <th>Balance</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {fChs.length ? (
                    fChs.map((c) => (
                      <tr key={c.id} className="click" title="Open challan" onClick={() => open({ kind: "voucher", id: c.id })}>
                        <td className="strong nw">{monthLabel(c.month)}</td>
                        <td className="nw">
                          <div>{fdate(c.dueDate)}</div>
                          {v.isOverdue(c) ? <div className="cell-sub warn-tx">Overdue</div> : null}
                        </td>
                        <td className="nw num">{money(v.cTotal(c))}</td>
                        <td className="nw num">{money(Math.min(c.paid, v.cTotal(c)))}</td>
                        <td className="nw num strong">
                          {money(v.cBal(c))}
                          {v.lateFineOf(c) ? <div className="cell-sub">incl. {money(v.lateFineOf(c))} late fine</div> : null}
                        </td>
                        <td>
                          <PcBadge t={v.cStatus(c)} />
                        </td>
                      </tr>
                    ))
                  ) : (
                    tblEmpty(6, "No challans here.")
                  )}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>For Month</th>
                  <th>Paid Via</th>
                  <th>Amount</th>
                  <th>Receipt</th>
                </tr>
              </thead>
              <tbody>
                {pays.length ? (
                  pays.map((p) => (
                    <tr key={p.id} className="click" title="View receipt" onClick={() => open({ kind: "receipt", id: p.id })}>
                      <td className="nw">{fdate(p.date)}</td>
                      <td className="strong nw">{monthLabel(v.challan(p.challan_id)?.month ?? "")}</td>
                      <td>{p.method}</td>
                      <td className="nw num strong" style={{ color: "var(--emerald)" }}>
                        {money(p.amount)}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            open({ kind: "receipt", id: p.id });
                          }}
                        >
                          <Icon name="eye" size={13} />
                          View
                        </button>
                      </td>
                    </tr>
                  ))
                ) : (
                  tblEmpty(5, "No payments recorded yet.")
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
