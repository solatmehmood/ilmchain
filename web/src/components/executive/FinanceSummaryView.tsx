"use client";

/**
 * Exact port of design P['gp-finance'] (executive-principal-locked.html): month / campus /
 * expense-type filters, split into Fees and Expenses tabs (owner-approved 2026-12-16; the design's
 * hardcoded defaulters sample is not rendered).
 */

import { Select } from "@/components/design/Select";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useExecutive, useGpCampuses } from "@/lib/services/executiveStore";
import { Icon } from "@/components/design/Icon";
import { CalendarFilter, Chart } from "@/components/design/kit";
import { SER, colChart, fdate, monthLabel, tipAttr, usd } from "@/lib/design/charts";
import { getAppToday } from "@/lib/services/authService";
import { pctOf } from "@/lib/services/executiveCampus";
import { GpBadge, GpHead, GpStat, Segx, kTick } from "@/components/executive/gpKit";
import { AddExpenseModal } from "@/components/executive/ExecutiveOverlays";
import { shortName } from "@/components/executive/ExecutiveOverview";

/** Draws a chart at the card's own width, so it fills the card and its text keeps one size. */
export function FitChart({ count, make }: { count: number; make: (w: number) => string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const watch = new ResizeObserver(() => setWidth(el.clientWidth));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  // Database mode fills the card; the demo keeps the design's centred chart. Never under 80 units a campus, so names do not collide.
  const live = isSupabaseConfigured();
  return (
    <div ref={ref} style={live ? undefined : { maxWidth: 640, margin: "0 auto" }}>
      {width ? <Chart svg={make(live ? Math.max(width, count * 80) : 560)} /> : null}
    </div>
  );
}

export function FinanceSummaryView() {
  const router = useRouter();
  const { ui, setUi, payroll, received } = useExecutive();
  const { C, V, sfeat } = useGpCampuses();
  const [expOpen, setExpOpen] = useState(false);
  const thisMon = getAppToday().slice(0, 7);
  const fCamp = ui.gpFinCamp || "all", fType = ui.gpFinType || "all", fMon = ui.gpFinMon || thisMon;
  const monLbl = monthLabel(fMon);
  // Live: that month's vouchers (the API returns the last three months). Demo: the design scales the current month.
  const liveMon = isSupabaseConfigured() && fMon !== thisMon;
  const monMult = fMon === thisMon || liveMon ? 1 : fMon === "2026-11" ? 0.92 : 0.85;
  const feeOf = (v: (typeof V)[number]) => (liveMon ? (v.fees.months.find((m) => m.m === fMon) ?? { billed: 0, collected: 0 }) : v.fees);
  const items = C.map((c, i) => ({ c, v: V[i]! })).filter((x) => fCamp === "all" || x.c.id === fCamp);
  const billed = Math.round(items.reduce((a, x) => a + feeOf(x.v).billed, 0) * monMult);
  const got = Math.round(items.reduce((a, x) => a + feeOf(x.v).collected, 0) * monMult);
  const allExp = items.flatMap((x) => x.v.expenses.map((e) => ({ ...e, campus: x.c.name })));
  const decExp = allExp.filter((e) => String(e.date || "").startsWith(fMon) && (fType === "all" || e.type === fType));
  const decTotal = decExp.reduce((a, e) => a + e.amount, 0);
  const decOpEx = decExp.filter((e) => e.type === "OpEx").reduce((a, e) => a + e.amount, 0);
  const decCapEx = decExp.filter((e) => e.type === "CapEx").reduce((a, e) => a + e.amount, 0);
  const shortLabels = items.map((x) => shortName(x.c.name));
  const campOpEx = items.map((x) => x.v.expenses.filter((e) => e.type === "OpEx" && String(e.date || "").startsWith(fMon)).reduce((a, e) => a + e.amount, 0));
  const campCapEx = items.map((x) => x.v.expenses.filter((e) => e.type === "CapEx" && String(e.date || "").startsWith(fMon)).reduce((a, e) => a + e.amount, 0));
  const billedC = items.map((x) => Math.round(feeOf(x.v).billed * monMult));
  const gotC = items.map((x) => Math.round(feeOf(x.v).collected * monMult));
  const defaultCid = fCamp !== "all" ? fCamp : undefined;
  const inspect = (id: string) => {
    setUi({ gpCampus: id, gpCampusOpen: true, gpCampusSub: null, gpStuCls: "all" });
    router.push("/owner/campuses");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const expensesOn = !isSupabaseConfigured() || sfeat("expenses");
  const view = expensesOn && ui.gpFinView === "expenses" ? "expenses" : "fees";
  // Net surplus counts every expense of the month, whatever the type filter on the Expenses tab says.
  const monthSpend = allExp.filter((e) => String(e.date || "").startsWith(fMon)).reduce((a, e) => a + e.amount, 0);
  // Money received in the month (payment date), not what has been paid against that month's vouchers.
  const monthReceived = isSupabaseConfigured() ? received.filter((p) => p.month === fMon && items.some((x) => x.c.id === p.campus_id)).reduce((a, p) => a + p.amount, 0) : got;
  // Approved and paid salaries of the chosen campuses are their own line of the surplus (live data only).
  const monthPayroll = payroll.filter((p) => p.month === fMon && items.some((x) => x.c.id === p.campus_id)).reduce((a, p) => a + p.amount, 0);

  return (
    <>
      <GpHead
        title="Fees And Expenses"
        sub={`Fee revenue and expenses for ${monLbl} across campuses.`}
        actions={
          <>
            {expensesOn && !isSupabaseConfigured() ? (
              <button type="button" className="btn btn-primary" onClick={() => setExpOpen(true)}>
                <Icon name="plus" size={14} />
                Add Expense
              </button>
            ) : null}
            {isSupabaseConfigured() ? null : (
              <button type="button" className="btn" onClick={() => router.push("/owner")}>
                Back To Overview
              </button>
            )}
          </>
        }
      />
      <div className="card mb" style={{ padding: "12px 18px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <Segx
            opts={[
              ["fees", "Fees"],
              ...(expensesOn ? ([["expenses", "Expenses"]] as Array<[string, string]>) : []),
            ]}
            cur={view}
            onPick={(x) => setUi({ gpFinView: x })}
          />
          <span className="grow" />
          <CalendarFilter
            type="month"
            value={fMon}
            onChange={(val) => setUi({ gpFinMon: val || thisMon })}
            ariaLabel="Select month"
            fontWeight={600}
          />
          <Select className="input" style={{ width: "auto", height: 34 }} value={fCamp} onChange={(e) => setUi({ gpFinCamp: e.target.value })} aria-label="Filter by campus">
            <option value="all">All Campuses</option>
            {C.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
          {view === "expenses" ? (
            <Select className="input" style={{ width: "auto", height: 34 }} value={fType} onChange={(e) => setUi({ gpFinType: e.target.value })} aria-label="Filter expense type">
              <option value="all">All Expense Types</option>
              <option value="OpEx">Running costs (bills, stationery, repairs)</option>
              <option value="CapEx">One-time purchases (furniture, computers, vehicles)</option>
            </Select>
          ) : null}
          {fMon !== thisMon || fCamp !== "all" || fType !== "all" ? (
            <button type="button" className="btn btn-sm" onClick={() => setUi({ gpFinMon: thisMon, gpFinCamp: "all", gpFinType: "all" })}>
              Reset
            </button>
          ) : null}
        </div>
      </div>
      {view === "fees" ? (
        <div className="stats">
          <GpStat label={`${monLbl} fee revenue`} value={usd(got)} sub={`${pctOf(got, billed)}% of ${usd(billed)} billed on ${monLbl} vouchers`} />
          <GpStat label="Pending fees (PKR)" value={usd(Math.max(0, billed - got))} sub={`Uncollected balance in ${monLbl}`} />
          <GpStat label={`Net surplus (${monLbl})`} value={usd(monthReceived - monthSpend - monthPayroll)} sub={isSupabaseConfigured() ? `Received ${usd(monthReceived)} minus expenses ${usd(monthSpend)} and payroll ${usd(monthPayroll)}` : `Collected minus ${monLbl} expenses`} />
        </div>
      ) : (
        <div className="stats">
          <GpStat label={`${monLbl} expenses`} value={usd(decTotal)} sub={`${decExp.length} record${decExp.length === 1 ? "" : "s"}`} />
          <GpStat label="Running costs" value={usd(decOpEx)} sub="Bills, stationery, repairs" />
          <GpStat label="One-time purchases" value={usd(decCapEx)} sub="Furniture, computers, vehicles" />
        </div>
      )}
      {view === "fees" ? (
        <>
      <div className="card mb">
        <div className="card-head">
          <div>
            <h3>
              <span className="h-ic t-green">
                <Icon name="chart" size={15} />
              </span>
              {monLbl} Fee Revenue By Campus
            </h3>
            <p>{isSupabaseConfigured() ? "Billed vs. collected in PKR, with the share collected" : "Billed vs. collected in PKR"}</p>
          </div>
          <div className="ch-legend">
            <span>
              <i style={{ background: SER.b }} />
              Billed
            </span>
            <span>
              <i style={{ background: SER.a }} />
              Collected
            </span>
          </div>
        </div>
        <div className="card-body">
          {![...billedC, ...gotC].some(Boolean) ? (
            <p className="sm muted" style={{ padding: "60px 0", textAlign: "center" }}>No figures recorded yet.</p>
          ) : (
          <FitChart
            count={shortLabels.length}
            make={(w) =>
              colChart({
                w,
                h: isSupabaseConfigured() ? 230 : 190,
                labels: shortLabels,
                series: [
                  { name: "Billed", color: SER.b, data: billedC },
                  { name: "Collected", color: SER.a, data: gotC },
                ],
                valueLabels: (i, j) => (isSupabaseConfigured() && j === 0 && billedC[i] ? `${pctOf(gotC[i]!, billedC[i]!)}%` : null),
                fmt: usd,
                tickFmt: kTick,
                tips: (i) => tipAttr(`${items[i]!.c.name} · ${monLbl}`, [[SER.b, "Billed", usd(billedC[i]!)], [SER.a, "Collected", usd(gotC[i]!)], ...(billedC[i] ? [["", "Rate", pctOf(gotC[i]!, billedC[i]!) + "%"] as [string, string, string]] : [])]),
                aria: `${monLbl} fee revenue by campus`,
              })
            }
          />
          )}
        </div>
      </div>
      {/* Database mode: the graph already shows billed, collected and the rate, so no summary table (owner, 2026-12-25). */}
      {isSupabaseConfigured() ? null : (
      <div className="card mb">
        <div className="card-head">
          <div>
            <h3>
              <span className="h-ic t-green">
                <Icon name="wallet" size={15} />
              </span>
              Campus Fee Collection Summary
            </h3>
            <p>{monLbl} billing and collection rate per campus</p>
          </div>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Campus</th>
                <th>Students</th>
                <th>Billed (PKR)</th>
                <th>Collected (PKR)</th>
                <th>Collection Rate</th>
                <th className="r">Action</th>
              </tr>
            </thead>
            <tbody>
              {items.map((x, i) => (
                <tr key={x.c.id}>
                  <td className="strong">{x.c.name}</td>
                  <td>{x.v.students}</td>
                  <td>{usd(billedC[i]!)}</td>
                  <td className="strong">{usd(gotC[i]!)}</td>
                  <td>
                    {billedC[i] ? <GpBadge t={pctOf(gotC[i]!, billedC[i]!) + "%"} kind={pctOf(gotC[i]!, billedC[i]!) >= 85 ? "green" : "amber"} /> : "—"}
                  </td>
                  <td className="r">
                    <button type="button" className="btn btn-sm" onClick={() => inspect(x.c.id)}>
                      Inspect Campus
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      )}
        </>
      ) : (
        <>
      <div className="card mb">
        <div className="card-head">
          <div>
            <h3>
              <span className="h-ic t-amber">
                <Icon name="receipt" size={15} />
              </span>
              {monLbl} Expenses By Campus
            </h3>
            <p>Running costs vs. one-time purchases in PKR</p>
          </div>
          <div className="ch-legend">
            <span>
              <i style={{ background: SER.a }} />
              Running costs
            </span>
            <span>
              <i style={{ background: SER.b }} />
              One-time purchases
            </span>
          </div>
        </div>
        <div className="card-body">
          {![...campOpEx, ...campCapEx].some(Boolean) ? (
            <p className="sm muted" style={{ padding: "60px 0", textAlign: "center" }}>No figures recorded yet.</p>
          ) : (
          <FitChart
            count={shortLabels.length}
            make={(w) =>
              colChart({
                w,
                h: isSupabaseConfigured() ? 230 : 190,
                labels: shortLabels,
                series: [
                  { name: "Running costs", color: SER.a, data: campOpEx },
                  { name: "One-time purchases", color: SER.b, data: campCapEx },
                ],
                stacked: true,
                fmt: usd,
                tickFmt: kTick,
                tips: (i) => tipAttr(`${items[i]!.c.name} · ${monLbl}`, [[SER.a, "Running costs", usd(campOpEx[i]!)], [SER.b, "One-time purchases", usd(campCapEx[i]!)], ["", "Total", usd(campOpEx[i]! + campCapEx[i]!)]]),
                aria: `${monLbl} expenses by campus`,
              })
            }
          />
          )}
        </div>
      </div>
      <div className="card mb">
        <div className="card-head" style={{ flexWrap: "wrap", gap: 10 }}>
          <div>
            <h3>
              <span className="h-ic t-amber">
                <Icon name="receipt" size={15} />
              </span>
              {monLbl} Expense Records
            </h3>
            <p>
              Showing {decExp.length} recorded expense{decExp.length === 1 ? "" : "s"} for {monLbl}
            </p>
          </div>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Campus</th>
                <th>Type</th>
                <th>Category And Description</th>
                <th className="r">Amount (PKR)</th>
              </tr>
            </thead>
            <tbody>
              {decExp.length ? (
                decExp.map((e, k) => (
                  <tr key={`${e.campus}-${e.date}-${k}`}>
                    <td className="nw">{fdate(e.date)}</td>
                    <td className="strong">{e.campus}</td>
                    <td>
                      <span className={`pill ${e.type === "OpEx" ? "st-Grace" : "st-Active"}`} style={{ height: 22, fontSize: 11 }}>
                        {e.type === "OpEx" ? "Running cost" : "One-time purchase"}
                      </span>
                    </td>
                    <td>
                      <div className="strong">{e.cat}</div>
                      <div className="sm muted">{e.desc}</div>
                    </td>
                    <td className="r strong">{usd(e.amount)}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} className="empty-row">
                    No {monLbl} expenses match the selected filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
        </>
      )}
      <AddExpenseModal open={expOpen} onClose={() => setExpOpen(false)} defaultCid={defaultCid} />
    </>
  );
}
