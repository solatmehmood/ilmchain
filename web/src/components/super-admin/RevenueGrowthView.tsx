"use client";

/* Exact DOM port of design-preview/super-admin-locked.html → P['sa-revenue'] (final definition). */

import { monthWindow } from "@/lib/config/months";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import React, { useMemo, useState } from "react";
import type { PlanTier, School, SchoolInvoice } from "@/lib/types/domain";
import { useSuperAdmin } from "@/lib/services/superAdminStore";
import { useToast } from "@/components/ui/ToastProvider";
import { downloadCSV } from "@/lib/utils/format";
import { Icon } from "@/components/design/Icon";
import { Badge, CalendarFilter, Chart, PageHead, PlanBadge, Stat, Tween } from "@/components/design/kit";
import { fdate, lineChart, monthLabel, usd } from "@/lib/design/charts";

const FALLBACK_MONTHS = monthWindow(-5, 0);

function invoicesFor(school: School): SchoolInvoice[] {
  if (school.invoices?.length) return school.invoices;
  // No invoice table yet: production shows no invoices rather than invented history.
  if (school.status === "Trial" || isSupabaseConfigured()) return [];
  return FALLBACK_MONTHS.map((period, i) => ({
    id: `${school.id}-${period}`,
    period,
    issued: `${period}-01`,
    amount: school.monthlyFeePKR,
    paidOn:
      school.status === "Active" || (school.status === "Grace" && i < FALLBACK_MONTHS.length - 1)
        ? `${period}-02`
        : undefined,
  }));
}

type PayStat = "all" | "paid" | "unpaid";

function sixMonthsEndingAt(period: string): string[] {
  const [yStr, mStr] = period.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  if (!y || !m) return FALLBACK_MONTHS;
  const out: string[] = [];
  for (let offset = 5; offset >= 0; offset--) {
    const dt = new Date(Date.UTC(y, m - 1 - offset, 1));
    out.push(`${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}`);
  }
  return out;
}

interface LedgerRow {
  school: string;
  slug: string;
  plan: PlanTier;
  period: string;
  amount: number;
  paidOn?: string;
  status: "Paid" | "Locked" | "Overdue";
}

export function RevenueGrowthView() {
  const { schools: S, plans } = useSuperAdmin();
  const { toast } = useToast();
  const [fMonth, setMonth] = useState<string>("");
  const [fPlan, setPlan] = useState<"all" | PlanTier>("all");
  const [fStat, setStat] = useState<PayStat>("all");

  const priceOf = (tier: PlanTier) => plans.find((p) => p.tier === tier)?.monthlyFeePKR ?? 0;

  const d = useMemo(() => {
    const allMonths = [...new Set(S.flatMap((x) => invoicesFor(x).map((i) => i.period)))].sort().slice(-6);
    const activeMonths = fMonth ? [fMonth] : allMonths;
    const filteredSchools = S.filter((x) => fPlan === "all" || x.plan === fPlan);
    const ledger: LedgerRow[] = [];
    filteredSchools.forEach((x) => {
      invoicesFor(x).forEach((i) => {
        if (!activeMonths.includes(i.period)) return;
        const isPaid = !!i.paidOn;
        if (fStat === "paid" && !isPaid) return;
        if (fStat === "unpaid" && isPaid) return;
        ledger.push({
          school: x.name,
          slug: x.slug,
          plan: x.plan,
          period: i.period,
          amount: i.amount,
          paidOn: i.paidOn,
          status: isPaid ? "Paid" : x.status === "Locked" ? "Locked" : "Overdue",
        });
      });
    });
    ledger.sort((a, b) => b.period.localeCompare(a.period));

    const totalInv = ledger.reduce((a, r) => a + r.amount, 0);
    const totalCol = ledger.filter((r) => r.paidOn).reduce((a, r) => a + r.amount, 0);
    const totalDue = totalInv - totalCol;
    const colRate = totalInv ? Math.round((totalCol / totalInv) * 100) : null;
    const lockedRisk = filteredSchools
      .filter((x) => x.status === "Locked")
      .reduce((a, x) => a + (priceOf(x.plan) || x.monthlyFeePKR), 0);

    const baseHistoryMap = new Map<string, { invoiced: number; collected: number }>(isSupabaseConfigured() ? [] : [
      ["2026-07", { invoiced: 90000, collected: 75000 }],
      ["2026-08", { invoiced: 105000, collected: 90000 }],
      ["2026-09", { invoiced: 150000, collected: 150000 }],
      ["2026-10", { invoiced: 120000, collected: 105000 }],
      ["2026-11", { invoiced: 135000, collected: 120000 }],
      ["2026-12", { invoiced: Math.max(totalInv, 150000), collected: Math.max(totalCol, 135000) }],
    ]);
    const invoicePeriodTotals = new Map<string, { invoiced: number; collected: number }>();
    filteredSchools.forEach((x) => {
      invoicesFor(x).forEach((i) => {
        const cur = invoicePeriodTotals.get(i.period) ?? { invoiced: 0, collected: 0 };
        cur.invoiced += i.amount;
        if (i.paidOn) cur.collected += i.amount;
        invoicePeriodTotals.set(i.period, cur);
      });
    });
    const planMult = fPlan === "Starter" ? 0.25 : fPlan === "Growth" ? 0.45 : fPlan === "Enterprise" ? 0.6 : 1;
    const windowMonths = fMonth ? sixMonthsEndingAt(fMonth) : FALLBACK_MONTHS;
    const hist = windowMonths.map((period) => {
      const base = baseHistoryMap.get(period);
      if (base) {
        return {
          period,
          invoiced: Math.round(base.invoiced * planMult),
          collected: Math.round(base.collected * planMult),
        };
      }
      const actual = invoicePeriodTotals.get(period);
      return {
        period,
        invoiced: actual?.invoiced ?? 0,
        collected: actual?.collected ?? 0,
      };
    });
    const noData = hist.every((h) => h.invoiced === 0 && h.collected === 0);
    const maxItem = hist.reduce((a, b) => (b.collected > a.collected ? b : a), hist[0]);
    const minItem = hist.reduce((a, b) => (b.collected < a.collected ? b : a), hist[0]);
    const curCol = hist[hist.length - 1].collected;
    const prevCol = hist[hist.length - 2].collected;
    const delta = curCol - prevCol;
    const deltaPct = prevCol ? Math.round((Math.abs(delta) / prevCol) * 100) : 0;
    const trendState = delta > 0 ? "Gaining" : delta < 0 ? "Losing" : "Steady";
    const prevLabel = monthLabel(hist[hist.length - 2].period);
    const trendSub =
      delta > 0
        ? `+${deltaPct}% vs ${prevLabel} · Gaining`
        : delta < 0
          ? `-${deltaPct}% vs ${prevLabel} · Losing`
          : "No change vs prior month";

    const chartSvg = lineChart("ln-rev", {
      pts: hist.map((h) => ({ l: monthLabel(h.period).split(" ")[0], v: h.collected })),
      h: 210,
      min: 0,
      max: Math.max(10000, Math.ceil((maxItem.collected * 1.15) / 10000) * 10000),
      fmt: usd,
      tickFmt: (v) => (v >= 1000 ? Math.round(v / 1000) + "k" : String(Math.round(v))),
      target: Math.round(hist.reduce((a, b) => a + b.collected, 0) / hist.length),
      targetLabel: "Avg",
      aria: "Monthly revenue high and low trend graph in PKR",
    });

    // Supabase: no invoices exist yet, so show what the contracts imply (Active and Grace pay; trials are separate).
    const billing = S.filter((x) => x.status === "Active" || x.status === "Grace");
    const expected = billing.reduce((a, x) => a + x.monthlyFeePKR, 0);
    const trial = S.filter((x) => x.status === "Trial");
    const trialFee = trial.reduce((a, x) => a + x.monthlyFeePKR, 0);

    return {
      expected, trialFee, billingN: billing.length, trialN: trial.length,
      allMonths, ledger, totalInv, totalCol, totalDue, colRate, lockedRisk,
      hist, noData, maxItem, minItem, delta, trendState, trendSub, chartSvg,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [S, plans, fMonth, fPlan, fStat]);

  const exportCsv = () => {
    if (!d.ledger.length) {
      toast("Nothing to export", "info", isSupabaseConfigured() ? "Invoices are not issued yet." : "No revenue rows match the current filters.");
      return;
    }
    downloadCSV("ilmchain-revenue-report.csv", [
      ["School", "Slug", "Month", "Plan", "Amount_PKR", "Paid_On", "Status"],
      ...d.ledger.map((r) => [r.school, r.slug, r.period, r.plan, r.amount, r.paidOn || "", r.status]),
    ]);
    toast("Revenue report exported.", "ok", `${d.ledger.length} PKR records downloaded as ilmchain-revenue-report.csv.`);
  };

  const reset = () => {
    setMonth("");
    setPlan("all");
    setStat("all");
  };

  const live = isSupabaseConfigured();
  const unpaidN = d.ledger.filter((r) => !r.paidOn).length;
  const deltaCls = d.delta > 0 ? "st-Active" : d.delta < 0 ? "st-Locked" : "st-Grace";

  return (
    <>
      <PageHead
        title="Revenue And Growth"
        sub="Monitor platform revenue in PKR, track monthly gains or losses, filter by plan or status, and export reports."
        actions={
          <button type="button" className="btn btn-primary" onClick={exportCsv}>
            <Icon name="download" size={14} />
            Export Report (CSV)
          </button>
        }
      />
      <div className="stats">
        {live ? (
          <Stat
            label="Expected monthly subscription"
            icon="wallet"
            tone="green"
            value={<Tween k="rev-exp" val={d.expected} fmt="usd" />}
            sub={`${d.billingN} Active / Grace school${d.billingN === 1 ? "" : "s"} · ${d.trialN} on trial (${usd(d.trialFee)}, not billed)`}
          />
        ) : (
          <Stat
            label="Collected revenue"
            icon="wallet"
            tone="green"
            value={<Tween k="rev-col" val={d.totalCol} fmt="usd" />}
            sub={d.colRate === null ? "No invoices yet" : `${d.colRate}% of ${usd(d.totalInv)} invoiced`}
          />
        )}
        <Stat
          label="Net monthly trend"
          icon="chart"
          tone="blue"
          value={(d.delta >= 0 ? "+" : "-") + usd(Math.abs(d.delta))}
          sub={d.trendSub}
        />
        <Stat
          label="Unpaid / overdue"
          icon="clock"
          tone="amber"
          value={<Tween k="rev-due" val={d.totalDue} fmt="usd" />}
          sub={live ? "Invoices are not issued yet" : `${unpaidN} unpaid invoice${unpaidN === 1 ? "" : "s"}`}
        />
        <Stat
          label="At-risk (locked)"
          icon="lock"
          tone="red"
          value={<Tween k="rev-risk" val={d.lockedRisk} fmt="usd" />}
          sub="monthly revenue paused by lockout"
        />
      </div>
      <div className="card mb">
        <div className="toolbar" style={{ flexWrap: "wrap", gap: 10 }}>
          <CalendarFilter
            type="month"
            value={fMonth}
            onChange={setMonth}
            minWidth={195}
            ariaLabel="Filter by specific month and year"
          />
          <select
            className="input"
            style={{ width: "auto", minWidth: 150, height: 34 }}
            value={fPlan}
            onChange={(e) => setPlan(e.target.value as "all" | PlanTier)}
            aria-label="Filter plan"
          >
            <option value="all">All Plans</option>
            {(["Starter", "Growth", "Enterprise"] as PlanTier[]).map((t) => (
              <option key={t} value={t}>
                {t} ({usd(priceOf(t))})
              </option>
            ))}
          </select>
          <select
            className="input"
            style={{ width: "auto", minWidth: 150, height: 34 }}
            value={fStat}
            onChange={(e) => setStat(e.target.value as PayStat)}
            aria-label="Filter payment status"
          >
            <option value="all">All Payment Statuses</option>
            <option value="paid">Paid Only</option>
            <option value="unpaid">Unpaid / Overdue</option>
          </select>
          <span className="grow" />
          <button type="button" className="btn btn-sm" onClick={reset}>
            Reset Filters
          </button>
        </div>
      </div>
      <div className="grid-2 mb sa-top">
        <div className="card">
          <div className="card-head">
            <div>
              <h3>
                <span className="h-ic t-navy">
                  <Icon name="chart" size={15} />
                </span>
                Monthly Revenue High / Low Graph (PKR)
              </h3>
              <p>6-month collected revenue peaks and dips across {fPlan === "all" ? "all plans" : fPlan + " plan"}</p>
            </div>
            {d.noData ? null : (
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <span className="pill st-Active" style={{ height: 24, fontSize: "11.5px" }}>
                  High: {monthLabel(d.maxItem.period)} · {usd(d.maxItem.collected)}
                </span>
                <span className="pill st-Locked" style={{ height: 24, fontSize: "11.5px" }}>
                  Low: {monthLabel(d.minItem.period)} · {usd(d.minItem.collected)}
                </span>
              </div>
            )}
          </div>
          <div className="card-body">
            {d.noData ? <div className="empty-row">{live ? "Invoices are not issued yet." : "No invoices yet."}</div> : <Chart id="ln-rev" svg={d.chartSvg} />}
          </div>
        </div>
        <div className="card">
          <div className="card-head">
            <div>
              <h3>
                <span className="h-ic t-blue">
                  <Icon name="activity" size={15} />
                </span>
                Month-By-Month Revenue Report
              </h3>
              <p>Compare this month vs. prior months (Gaining / Losing)</p>
            </div>
            {d.noData ? null : (
              <span className={`pill ${deltaCls}`} style={{ height: 24, fontSize: "11.5px" }}>
                {d.trendState}
              </span>
            )}
          </div>
          <div className="card-body" style={{ paddingTop: 4 }}>
            {d.noData ? <div className="empty-row">{live ? "Invoices are not issued yet." : "No invoices yet."}</div> : null}
            {(d.noData ? [] : d.hist)
              .map((h, idx) => {
                const prev = idx > 0 ? d.hist[idx - 1].collected : h.collected;
                const diff = h.collected - prev;
                const isHi = h.period === d.maxItem.period, isLo = h.period === d.minItem.period;
                const pillCls = diff > 0 ? "st-Active" : diff < 0 ? "st-Locked" : "st-Grace";
                const lbl =
                  idx === 0
                    ? "Baseline"
                    : diff > 0
                      ? `▲ +${usd(diff)} Gaining`
                      : diff < 0
                        ? `▼ -${usd(Math.abs(diff))} Losing`
                        : "Flat";
                return (
                  <div
                    key={h.period}
                    className="row-between"
                    style={{ padding: "9px 0", borderBottom: "1px solid var(--border)" }}
                  >
                    <div>
                      <div className="strong">
                        {monthLabel(h.period)}
                        {fMonth && h.period === fMonth ? (
                          <span className="pill st-Grace" style={{ height: 20, fontSize: "10.5px", marginLeft: 6 }}>
                            Selected
                          </span>
                        ) : null}
                        {isHi ? (
                          <span className="pill st-Active" style={{ height: 20, fontSize: "10.5px", marginLeft: 6 }}>
                            Peak High
                          </span>
                        ) : isLo ? (
                          <span className="pill st-Locked" style={{ height: 20, fontSize: "10.5px", marginLeft: 6 }}>
                            Low
                          </span>
                        ) : null}
                      </div>
                      <div className="sm muted">
                        Collected <strong>{usd(h.collected)}</strong> · Invoiced {usd(h.invoiced)}
                      </div>
                    </div>
                    <span className={`pill ${pillCls}`} style={{ height: 24, fontSize: "11.5px" }}>
                      {lbl}
                    </span>
                  </div>
                );
              })
              .reverse()}
          </div>
        </div>
      </div>
      <div className="card">
        <div className="card-head">
          <div>
            <h3>
              <span className="h-ic t-navy">
                <Icon name="wallet" size={15} />
              </span>
              Revenue Ledger
            </h3>
            <p>
              Showing {Math.min(d.ledger.length, 5)} of {d.ledger.length} matching invoice records (PKR)
            </p>
          </div>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>School</th>
                <th>Month</th>
                <th>Plan</th>
                <th>Amount (PKR)</th>
                <th>Paid On</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {d.ledger.length ? (
                d.ledger.slice(0, 5).map((r, i) => (
                  <tr key={`${r.slug}-${r.period}-${i}`}>
                    <td>
                      <div className="strong">{r.school}</div>
                      <div className="mono sm muted">ilmchain.com/{r.slug}</div>
                    </td>
                    <td>{monthLabel(r.period)}</td>
                    <td>
                      <PlanBadge plan={r.plan} />
                    </td>
                    <td className="strong">{usd(r.amount)}</td>
                    <td>{r.paidOn ? fdate(r.paidOn) : <span className="muted">—</span>}</td>
                    <td>
                      <Badge>{r.status === "Paid" ? "Active" : r.status === "Locked" ? "Locked" : "Grace"}</Badge>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="empty-row">
                    {live ? "Invoices are not issued yet." : "No revenue records match the selected filters."}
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
