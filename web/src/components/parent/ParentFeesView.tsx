"use client";

/** Parent Fees: app-only (user, 2026-12-28): amount due first, then one row per month or receipt. */

import { dueOn } from "@/components/accountant/acUi";
import React from "react";
import { Icon } from "@/components/design/Icon";
import { fdate, monthLabel } from "@/lib/design/charts";
import { CalendarFilter } from "@/components/design/CalendarFilter";
import { ParentProof, useParentProofs } from "@/components/parent/ParentProof";
import { KidPills } from "@/components/parent/KidPills";
import { usePcUi, usePcView } from "@/components/parent/pcUi";
import { PcBadge, PcExport, inPfMonth, PcHead, PcStat, money, Segx } from "@/components/parent/pcKit";

export function ParentFeesView() {
  const { ui, setUi, open } = usePcUi();
  const v = usePcView();
  const proofs = useParentProofs(v.live);
  const s = v.child, chs = v.challansOf(s), pays = v.paymentsOf(s);
  const due = chs.filter((c) => v.cBal(c) > 0), bal = due.reduce((a, c) => a + v.cBal(c), 0);
  const rows = due.filter((c) => inPfMonth(ui, c.month));
  const receipts = pays.filter((x) => inPfMonth(ui, v.challan(x.challan_id)?.month ?? ""));
  const fineNow = due.reduce((a, c) => a + v.lateFineOf(c), 0);
  const nextDue = due.slice().sort((a, b) => dueOn(a).localeCompare(dueOn(b)))[0];
  const paidAll = pays.reduce((a, p) => a + p.amount, 0);
  const monthly = chs[0] ? v.cTotal(chs[0]) - chs[0].fine : 0;
  const bank = v.live ? v.store.data.campusFees?.[s.campus_id]?.bank : null;
  const how = v.live
    ? bank?.name
      ? `Pay at ${bank.name}${bank.title ? `, account title ${bank.title}` : ""}${bank.accountNo ? `, account ${bank.accountNo}` : ""}, or at the school office.`
      : "Pay at the school office."
    : "Pay via 1Link, Meezan Bank, or at the school office (Mon–Fri, 8:00 am – 2:00 pm).";

  return (
    <div className="pc-home pc-fees">
      <PcHead v={v} title="Fees" sub={v.kids.length > 1 ? undefined : `${s.name} · ${s.className}`} actions={<PcExport v={v} k="pfees" />} />
      <div className="stats mb">
        <PcStat label="Amount Due" value={money(bal)} sub={due.length ? `${due.length} unpaid · due ${fdate(dueOn(nextDue!))}${fineNow ? ` · incl. ${money(fineNow)} late fine` : ""}` : "All fees paid"} />
        <PcStat label="Monthly Fee" value={money(monthly)} sub={s.discount && s.discount !== "None" ? `${s.discount.replace(/\s*\d+%$/, "")} discount` : "Regular tuition"} />
        <PcStat label="Paid So Far" value={money(paidAll)} sub={`${pays.length} receipt${pays.length === 1 ? "" : "s"}`} />
      </div>
      {bal ? (
        <p className="pc-how mb">
          <Icon name="info" size={15} />
          {how}
        </p>
      ) : null}
      <KidPills v={v} />
      <div className="mb pc-fee-bar">
        <div className="seg-pills">
          <Segx opts={[["challans", `To Pay (${rows.length})`], ["receipts", `Paid (${receipts.length})`]]} cur={ui.pfTab} onPick={(x) => setUi({ pfTab: x })} />
        </div>
        <div className="pg-filters">
          <CalendarFilter type="month" value={ui.pfMonth} placeholder="All months" ariaLabel="Month" minWidth={160} clearable={false} onChange={(x) => setUi({ pfMonth: x })} />
          {ui.pfMonth ? (
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setUi({ pfMonth: "" })}>
              <Icon name="x" size={13} />
              Reset
            </button>
          ) : null}
        </div>
      </div>
      <div className="card">
        {ui.pfTab === "challans" ? (
          rows.length ? (
            rows.map((c) => {
              const owes = v.cBal(c);
              const late = v.isOverdue(c);
              return (
                <React.Fragment key={c.id}>
                <button type="button" className="pc-fee" title="Open challan" onClick={() => open({ kind: "voucher", id: c.id })}>
                  <span className="pc-fee-t">
                    <b>{monthLabel(c.month)}</b>
                    <small>
                      Due {fdate(dueOn(c))}
                      {v.lateFineOf(c) ? ` · includes ${money(v.lateFineOf(c))} late fine` : ""}
                      {owes && c.paid ? ` · ${money(c.paid)} paid` : ""}
                    </small>
                  </span>
                  <strong>{money(owes || v.cTotal(c))}</strong>
                  <span className="pc-fee-s">{late ? <PcBadge t="Overdue" /> : <PcBadge t={v.cStatus(c)} />}</span>
                  <Icon name="chevR" size={16} />
                </button>
                {v.live ? <ParentProof challanNo={c.id} proof={proofs.of(c.id)} onSent={proofs.reload} /> : null}
                </React.Fragment>
              );
            })
          ) : (
            <div className="empty-row">{due.length ? "Nothing to pay for this month." : "Nothing to pay."}</div>
          )
        ) : receipts.length ? (
          receipts.map((p) => (
            <button type="button" key={p.id} className="pc-fee" title="View receipt" onClick={() => open({ kind: "receipt", id: p.id })}>
              <span className="pc-fee-t">
                <b>{monthLabel(v.challan(p.challan_id)?.month ?? "")}</b>
                <small>
                  Paid {fdate(p.date)} · {p.method}
                </small>
              </span>
              <strong>{money(p.amount)}</strong>
              <span className="pc-fee-s">
                <PcBadge t="Paid" />
              </span>
              <Icon name="chevR" size={16} />
            </button>
          ))
        ) : (
          <div className="empty-row">{pays.length ? "No receipts for this month." : "No payments recorded yet."}</div>
        )}
      </div>
    </div>
  );
}
