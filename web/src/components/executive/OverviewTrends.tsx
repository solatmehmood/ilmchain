"use client";

/* Database mode (owner, 2026-12-25): whole-school trends with best and weakest campus, so the cards
   stay the same size however many campuses there are. The demo keeps the design's per-campus graphs. */

import React from "react";
import { Icon } from "@/components/design/Icon";
import { Chart } from "@/components/design/kit";
import { SER, colChart, fdate, lineChart, monthLabel, tipAttr, usd } from "@/lib/design/charts";
import { getAppToday } from "@/lib/services/authService";
import { cvRate, type CampusView } from "@/lib/services/executiveCampus";
import { kTick } from "@/components/executive/gpKit";

type Item = { name: string; v: CampusView };
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
const lastMonths = (n: number) =>
  Array.from({ length: n }, (_, i) => {
    const d = new Date(`${getAppToday().slice(0, 7)}-01T00:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() - (n - 1 - i));
    return d.toISOString().slice(0, 7);
  });

/** "▲ 2% from last month": change between the last two points; `upIsGood` sets the colour. */
function Change({ now, prev, unit, since, upIsGood = true }: { now?: number; prev?: number; unit: "pts" | "%"; since: string; upIsGood?: boolean }) {
  if (now == null || prev == null || (unit === "%" && !prev)) return null;
  const d = Math.round(unit === "%" ? ((now - prev) / prev) * 100 : now - prev);
  const good = d === 0 ? null : d > 0 === upIsGood;
  return (
    <span className="sm strong" style={{ color: good == null ? "var(--muted)" : good ? "var(--green-tx)" : "var(--red-tx)" }}>
      {d > 0 ? "▲" : d < 0 ? "▼" : "•"} {Math.abs(d)}{unit === "%" ? "%" : " points"} from {since}
    </span>
  );
}

/** Highest and lowest campus of one figure; hidden until two campuses have it. */
function Ends({ list, labels, fmt }: { list: Array<{ name: string; n: number }>; labels: [string, string]; fmt: (n: number) => string }) {
  if (list.length < 2) return null;
  const s = [...list].sort((a, b) => b.n - a.n);
  const hi = s[0]!, lo = s[s.length - 1]!;
  return (
    <div className="sm muted" style={{ display: "grid", gap: 2, marginTop: 10 }}>
      <span>{labels[0]}: <b>{hi.name}</b> {fmt(hi.n)}</span>
      <span>{labels[1]}: <b>{lo.name}</b> {fmt(lo.n)}</span>
    </div>
  );
}

function Head({ icon, tone, title, sub }: { icon: string; tone: string; title: string; sub: React.ReactNode }) {
  return (
    <div className="card-head">
      <div>
        <h3><span className={`h-ic ${tone}`}><Icon name={icon} size={15} /></span>{title}</h3>
        <p>{sub}</p>
      </div>
    </div>
  );
}

const Empty = () => <p className="sm muted" style={{ padding: "60px 0", textAlign: "center" }}>No figures recorded yet.</p>;

export function OverviewTrends({ items, fees, attendance, expenses }: { items: Item[]; fees: boolean; attendance: boolean; expenses: boolean }) {
  const months = lastMonths(6);

  const money = months
    .map((m) => {
      const rows = items.flatMap((x) => x.v.fees.months.filter((r) => r.m === m));
      return { m, billed: sum(rows.map((r) => r.billed)), collected: sum(rows.map((r) => r.collected)) };
    })
    .filter((r) => r.billed || r.collected);
  const rate = (r?: { billed: number; collected: number }) => (r && r.billed ? (r.collected / r.billed) * 100 : undefined);

  // Weekly school attendance, each campus weighted by its number of students.
  const weekKeys = [...new Set(items.flatMap((x) => x.v.att.weeks.map((w) => w.w)))].sort();
  const weeks = weekKeys.map((w) => {
    const rows = items.flatMap((x) => x.v.att.weeks.filter((k) => k.w === w && k.pct != null).map((k) => ({ pct: k.pct!, n: x.v.students || 1 })));
    return { w, pct: rows.length ? Math.round((sum(rows.map((r) => r.pct * r.n)) / sum(rows.map((r) => r.n))) * 10) / 10 : null };
  }).filter((r): r is { w: string; pct: number } => r.pct != null);

  const spent = (m: string, type: "OpEx" | "CapEx") => sum(items.flatMap((x) => x.v.expenses.filter((e) => e.type === type && e.date.startsWith(m)).map((e) => e.amount)));
  const costs = months.map((m) => ({ m, op: spent(m, "OpEx"), cap: spent(m, "CapEx") })).filter((r) => r.op || r.cap);
  const cost = (r?: { op: number; cap: number }) => (r ? r.op + r.cap : undefined);
  const thisMonthKey = months[months.length - 1]!;

  const low = weeks.length ? Math.max(0, Math.floor(Math.min(...weeks.map((w) => w.pct), 90) / 10) * 10 - 10) : 0;

  return (
    <div className="grid-3 mb gp-charts">
      {fees ? (
        <div className="card">
          <Head icon="wallet" tone="t-green" title="Fee Revenue" sub={<Change now={rate(money.at(-1))} prev={rate(money.at(-2))} unit="pts" since="last month" />} />
          <div className="card-body">
            {money.length ? (
              <Chart
                svg={colChart({
                  labels: money.map((r) => monthLabel(r.m)),
                  series: [
                    { name: "Billed", color: SER.b, data: money.map((r) => r.billed) },
                    { name: "Collected", color: SER.a, data: money.map((r) => r.collected) },
                  ],
                  fmt: usd,
                  tickFmt: kTick,
                  tips: (i) => tipAttr(monthLabel(money[i]!.m), [[SER.b, "Billed", usd(money[i]!.billed)], [SER.a, "Collected", usd(money[i]!.collected)]]),
                  aria: "School fees billed and collected by month",
                })}
              />
            ) : <Empty />}
            <Ends labels={["Best collection", "Weakest"]} fmt={(n) => `${n}%`} list={items.filter((x) => x.v.fees.billed > 0).map((x) => ({ name: x.name, n: cvRate(x.v) }))} />
          </div>
        </div>
      ) : null}
      {attendance ? (
        <div className="card">
          <Head icon="check" tone="t-blue" title="Attendance" sub={<Change now={weeks.at(-1)?.pct} prev={weeks.at(-2)?.pct} unit="pts" since="last week" />} />
          <div className="card-body">
            {weeks.length ? (
              <Chart
                svg={lineChart("gp-school-att", {
                  pts: weeks.map((r) => ({ l: fdate(r.w).replace(/,? \d{4}$/, ""), v: r.pct })),
                  min: low,
                  max: 100,
                  target: 90,
                  fmt: (n) => n + "%",
                  tickFmt: (n) => Math.round(n) + "%",
                  aria: "School attendance by week",
                })}
              />
            ) : <Empty />}
            <Ends labels={["Best", "Weakest"]} fmt={(n) => `${n}%`} list={items.filter((x) => x.v.att.term != null).map((x) => ({ name: x.name, n: x.v.att.term! }))} />
          </div>
        </div>
      ) : null}
      {expenses ? (
        <div className="card">
          <Head icon="receipt" tone="t-amber" title="Expenses" sub={<Change now={cost(costs.at(-1))} prev={cost(costs.at(-2))} unit="%" since="last month" upIsGood={false} />} />
          <div className="card-body">
            {costs.length ? (
              <Chart
                svg={colChart({
                  labels: costs.map((r) => monthLabel(r.m)),
                  series: [
                    { name: "Running costs", color: SER.a, data: costs.map((r) => r.op) },
                    { name: "One-time purchases", color: SER.b, data: costs.map((r) => r.cap) },
                  ],
                  stacked: true,
                  fmt: usd,
                  tickFmt: kTick,
                  tips: (i) => tipAttr(monthLabel(costs[i]!.m), [[SER.a, "Running costs", usd(costs[i]!.op)], [SER.b, "One-time purchases", usd(costs[i]!.cap)], ["", "Total", usd(cost(costs[i])!)]]),
                  aria: "School spending by month",
                })}
              />
            ) : <Empty />}
            <Ends
              labels={["Highest this month", "Lowest"]}
              fmt={usd}
              list={items
                .map((x) => ({ name: x.name, n: sum(x.v.expenses.filter((e) => e.date.startsWith(thisMonthKey)).map((e) => e.amount)) }))
                .filter((x) => x.n > 0)}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
