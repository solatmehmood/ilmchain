"use client";

/**
 * Exact port of design P['gp-finance'] (executive-principal-locked.html): month / campus /
 * expense-type filters, 4 KPI stats, fee + expense charts by campus, the month's expense
 * records, campus fee collection summary and the read-only defaulters sample.
 */

import { isSupabaseConfigured } from "@/lib/supabase/env";
import { curMonthYear } from "@/lib/config/months";
import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useExecutive, useGpCampuses } from "@/lib/services/executiveStore";
import { Icon } from "@/components/design/Icon";
import { CalendarFilter, Chart } from "@/components/design/kit";
import { SER, colChart, fdate, monthLabel, tipAttr, usd } from "@/lib/design/charts";
import { getAppToday } from "@/lib/services/authService";
import { cvRate } from "@/lib/services/executiveCampus";
import { GpBadge, GpHead, GpStat, kTick } from "@/components/executive/gpKit";
import { AddExpenseModal } from "@/components/executive/ExecutiveOverlays";
import { shortName } from "@/components/executive/ExecutiveOverview";

export function FinanceSummaryView() {
  const router = useRouter();
  const { ui, setUi } = useExecutive();
  const { C, V } = useGpCampuses();
  const [expOpen, setExpOpen] = useState(false);
  const thisMon = getAppToday().slice(0, 7);
  const fCamp = ui.gpFinCamp || "all", fType = ui.gpFinType || "all", fMon = ui.gpFinMon || thisMon;
  const monLbl = monthLabel(fMon);
  const monMult = fMon === thisMon ? 1 : isSupabaseConfigured() ? 0 : fMon === "2026-11" ? 0.92 : 0.85;
  const items = C.map((c, i) => ({ c, v: V[i]! })).filter((x) => fCamp === "all" || x.c.id === fCamp);
  const billed = Math.round(items.reduce((a, x) => a + x.v.fees.billed, 0) * monMult);
  const got = Math.round(items.reduce((a, x) => a + x.v.fees.collected, 0) * monMult);
  const allExp = items.flatMap((x) => x.v.expenses.map((e) => ({ ...e, campus: x.c.name })));
  const decExp = allExp.filter((e) => String(e.date || "").startsWith(fMon) && (fType === "all" || e.type === fType));
  const decTotal = decExp.reduce((a, e) => a + e.amount, 0);
  const decOpEx = decExp.filter((e) => e.type === "OpEx").reduce((a, e) => a + e.amount, 0);
  const decCapEx = decExp.filter((e) => e.type === "CapEx").reduce((a, e) => a + e.amount, 0);
  const shortLabels = items.map((x) => shortName(x.c.name));
  const campOpEx = items.map((x) => x.v.expenses.filter((e) => e.type === "OpEx" && String(e.date || "").startsWith(fMon)).reduce((a, e) => a + e.amount, 0));
  const campCapEx = items.map((x) => x.v.expenses.filter((e) => e.type === "CapEx" && String(e.date || "").startsWith(fMon)).reduce((a, e) => a + e.amount, 0));
  const billedC = items.map((x) => Math.round(x.v.fees.billed * monMult));
  const gotC = items.map((x) => Math.round(x.v.fees.collected * monMult));
  const defaultCid = fCamp !== "all" ? fCamp : undefined;
  const inspect = (id: string) => {
    setUi({ gpCampus: id, gpCampusOpen: true, gpCampusSub: null, gpStuCls: "all" });
    router.push("/executive/campuses");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  // The design's defaulter sample names its 2nd, 3rd and 1st campus.
  const cn = (i: number) => C[i]?.name ?? "";

  return (
    <>
      <GpHead
        title="Fees And Expenses"
        sub={`Executive fee revenue and OpEx / CapEx expenses for ${monLbl} across campuses.`}
        actions={
          <>
            <button type="button" className="btn btn-primary" onClick={() => setExpOpen(true)}>
              <Icon name="plus" size={14} />
              Add Expense
            </button>
            <button type="button" className="btn" onClick={() => router.push("/executive")}>
              Back To Overview
            </button>
          </>
        }
      />
      <div className="card mb" style={{ padding: "12px 18px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <span className="strong sm" style={{ color: "var(--navy)" }}>
            Filter Revenue &amp; Expenses:
          </span>
          <CalendarFilter
            type="month"
            value={fMon}
            onChange={(val) => setUi({ gpFinMon: val || thisMon })}
            ariaLabel="Select month"
            fontWeight={600}
          />
          <select className="input" style={{ width: "auto", height: 34 }} value={fCamp} onChange={(e) => setUi({ gpFinCamp: e.target.value })} aria-label="Filter by campus">
            <option value="all">All Campuses</option>
            {C.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select className="input" style={{ width: "auto", height: 34 }} value={fType} onChange={(e) => setUi({ gpFinType: e.target.value })} aria-label="Filter expense type">
            <option value="all">All Expense Types (OpEx And CapEx)</option>
            <option value="OpEx">OpEx Only</option>
            <option value="CapEx">CapEx Only</option>
          </select>
          <span className="grow" />
          <button type="button" className="btn btn-sm" onClick={() => setUi({ gpFinMon: thisMon, gpFinCamp: "all", gpFinType: "all" })}>
            Reset
          </button>
        </div>
      </div>
      <div className="stats">
        <GpStat label={`${monLbl} fee revenue`} value={usd(got)} sub={`${billed ? Math.round((got / billed) * 100) : 0}% of ${usd(billed)} billed`} />
        <GpStat label={`${monLbl} expenses`} value={usd(decTotal)} sub={`OpEx ${usd(decOpEx)} · CapEx ${usd(decCapEx)}`} />
        <GpStat label="Pending fees (PKR)" value={usd(Math.max(0, billed - got))} sub={`Uncollected balance in ${monLbl}`} />
        <GpStat label={`Net surplus (${monLbl})`} value={usd(got - decTotal)} sub={`Collected minus ${monLbl} expenses`} />
      </div>
      <div className="grid-2 mb sa-top">
        <div className="card">
          <div className="card-head">
            <div>
              <h3>
                <span className="h-ic t-green">
                  <Icon name="chart" size={15} />
                </span>
                {monLbl} Fee Revenue By Campus
              </h3>
              <p>Billed vs. collected in PKR</p>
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
            <Chart
              svg={colChart({
                h: 190,
                labels: shortLabels,
                series: [
                  { name: "Billed", color: SER.b, data: billedC },
                  { name: "Collected", color: SER.a, data: gotC },
                ],
                fmt: usd,
                tickFmt: kTick,
                tips: (i) => tipAttr(`${items[i]!.c.name} · ${monLbl}`, [[SER.b, "Billed", usd(billedC[i]!)], [SER.a, "Collected", usd(gotC[i]!)], ["", "Rate", cvRate(items[i]!.v) + "%"]]),
                aria: `${monLbl} fee revenue by campus`,
              })}
            />
          </div>
        </div>
        <div className="card">
          <div className="card-head">
            <div>
              <h3>
                <span className="h-ic t-amber">
                  <Icon name="receipt" size={15} />
                </span>
                {monLbl} Expenses By Campus
              </h3>
              <p>OpEx vs. CapEx spending in PKR</p>
            </div>
            <div className="ch-legend">
              <span>
                <i style={{ background: SER.a }} />
                OpEx
              </span>
              <span>
                <i style={{ background: SER.b }} />
                CapEx
              </span>
            </div>
          </div>
          <div className="card-body">
            <Chart
              svg={colChart({
                h: 190,
                labels: shortLabels,
                series: [
                  { name: "OpEx", color: SER.a, data: campOpEx },
                  { name: "CapEx", color: SER.b, data: campCapEx },
                ],
                stacked: true,
                fmt: usd,
                tickFmt: kTick,
                tips: (i) => tipAttr(`${items[i]!.c.name} · ${monLbl}`, [[SER.a, "OpEx", usd(campOpEx[i]!)], [SER.b, "CapEx", usd(campCapEx[i]!)], ["", "Total", usd(campOpEx[i]! + campCapEx[i]!)]]),
                aria: `${monLbl} expenses by campus`,
              })}
            />
          </div>
        </div>
      </div>
      <div className="card mb">
        <div className="card-head" style={{ flexWrap: "wrap", gap: 10 }}>
          <div>
            <h3>
              <span className="h-ic t-amber">
                <Icon name="receipt" size={15} />
              </span>
              {monLbl} Expenses By Campus (OpEx And CapEx)
            </h3>
            <p>
              Showing {decExp.length} recorded expense{decExp.length === 1 ? "" : "s"} for {monLbl}
            </p>
          </div>
          <button type="button" className="btn btn-sm btn-primary" onClick={() => setExpOpen(true)}>
            <Icon name="plus" size={13} />
            Add Expense
          </button>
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
                decExp.slice(0, 5).map((e, k) => (
                  <tr key={`${e.campus}-${e.date}-${k}`}>
                    <td className="nw">{fdate(e.date)}</td>
                    <td className="strong">{e.campus}</td>
                    <td>
                      <span className={`pill ${e.type === "OpEx" ? "st-Grace" : "st-Active"}`} style={{ height: 22, fontSize: 11 }}>
                        {e.type}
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
                    No {curMonthYear()} expenses match the selected filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      <div className="card mb">
        <div className="card-head">
          <div>
            <h3>
              <span className="h-ic t-green">
                <Icon name="wallet" size={15} />
              </span>
              Campus Fee Collection Summary
            </h3>
            <p>{curMonthYear()} billing and collection rate per campus</p>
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
              {items.map((x) => (
                <tr key={x.c.id}>
                  <td className="strong">{x.c.name}</td>
                  <td>{x.v.students}</td>
                  <td>{usd(x.v.fees.billed)}</td>
                  <td className="strong">{usd(x.v.fees.collected)}</td>
                  <td>
                    <GpBadge t={cvRate(x.v) + "%"} kind={cvRate(x.v) >= 85 ? "green" : "amber"} />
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
      <div className="card">
        <div className="card-head">
          <div>
            <h3>
              <span className="h-ic t-red">
                <Icon name="alert" size={15} />
              </span>
              Fee Defaulters And Parent WhatsApp Reminders (Read-Only)
            </h3>
            <p>3 sample overdue accounts across campuses and latest parent WhatsApp delivery status</p>
          </div>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Voucher</th>
                <th>Student And Campus</th>
                <th>Overdue (PKR)</th>
                <th>Parent WhatsApp Status</th>
                <th>Billing State</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="mono">V-2026-104</td>
                <td>
                  <div className="strong">Zara Siddiqui</div>
                  <div className="sm muted">{cn(1)} · Class One-B</div>
                </td>
                <td className="strong" style={{ color: "var(--red-tx)" }}>
                  PKR 3,000
                </td>
                <td>
                  <span className="pill st-Grace" style={{ height: 22, fontSize: 11 }}>
                    Defaulter Reminder Sent
                  </span>
                </td>
                <td>
                  <GpBadge t="Overdue" kind="red" />
                </td>
              </tr>
              <tr>
                <td className="mono">V-2026-112</td>
                <td>
                  <div className="strong">Bilal Hassan</div>
                  <div className="sm muted">{cn(2)} · Class One-C</div>
                </td>
                <td className="strong" style={{ color: "var(--red-tx)" }}>
                  PKR 1,500
                </td>
                <td>
                  <span className="pill st-Grace" style={{ height: 22, fontSize: 11 }}>
                    Voucher Created WhatsApp
                  </span>
                </td>
                <td>
                  <GpBadge t="Overdue" kind="red" />
                </td>
              </tr>
              <tr>
                <td className="mono">V-2026-098</td>
                <td>
                  <div className="strong">
                    Ayaan Malik{" "}
                    <span className="pill st-Active" style={{ height: 19, fontSize: 10, marginLeft: 4 }}>
                      2 Siblings
                    </span>
                  </div>
                  <div className="sm muted">{cn(0)} · Class One-A</div>
                </td>
                <td className="strong" style={{ color: "var(--green-tx)" }}>
                  PKR 0
                </td>
                <td>
                  <span className="pill st-Active" style={{ height: 22, fontSize: 11 }}>
                    Payment Received WhatsApp
                  </span>
                </td>
                <td>
                  <GpBadge t="Paid" kind="green" />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
      <AddExpenseModal open={expOpen} onClose={() => setExpOpen(false)} defaultCid={defaultCid} />
    </>
  );
}
