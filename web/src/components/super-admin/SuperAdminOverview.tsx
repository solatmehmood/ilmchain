"use client";

/* Exact DOM port of design-preview/super-admin-locked.html → P['sa-overview'] (final definition). */

import { monthWindow } from "@/lib/config/months";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { PlanTier, School, SchoolInvoice } from "@/lib/types/domain";
import { useSuperAdmin } from "@/lib/services/superAdminStore";
import { getAppToday } from "@/lib/services/authService";
import { Icon } from "@/components/design/Icon";
import { Badge, Chart, PageHead, PlanBadge, Stat, Tween } from "@/components/design/kit";
import { studentsShown } from "@/components/super-admin/studentCount";
import { AddSchoolDrawer } from "@/components/super-admin/AddSchoolDrawer";
import { SER, colChart, fdate, monthLabel as dMonthLabel, tipAttr, usd } from "@/lib/design/charts";

const DAY_MS = 86_400_000;
const FALLBACK_MONTHS = monthWindow(-2, 0);

function monthLabel(period: string): string {
  const [year, month] = period.split("-").map(Number);
  const name = new Date(Date.UTC(year, month - 1, 1)).toLocaleString("en-US", {
    month: "short",
    timeZone: "UTC",
  });
  return `${name} ${year}`;
}

function daysUntil(iso: string): number {
  return Math.round(
    (Date.parse(`${iso}T00:00:00Z`) - Date.parse(`${getAppToday()}T00:00:00Z`)) /
      DAY_MS
  );
}

function invoicesFor(school: School): SchoolInvoice[] {
  if (school.invoices?.length) return school.invoices;
  // No invoice table yet: production shows no invoices rather than invented history.
  if (school.status === "Trial" || isSupabaseConfigured()) return [];
  return FALLBACK_MONTHS.map((period, index) => ({
    id: `${school.id}-${period}`,
    period,
    issued: `${period}-01`,
    amount: school.monthlyFeePKR,
    paidOn:
      school.status === "Active" ||
      (school.status === "Grace" && index < FALLBACK_MONTHS.length - 1)
        ? `${period}-02`
        : undefined,
  }));
}

export function SuperAdminOverview() {
  const router = useRouter();
  const { schools, plans } = useSuperAdmin();
  const [planFilter, setPlanFilter] = useState<"all" | PlanTier>("all");
  const [addOpen, setAddOpen] = useState(false);

  const metrics = useMemo(() => {
    const countByStatus = (status: School["status"]) =>
      schools.filter((s) => s.status === status).length;

    const priced = (status: School["status"]) =>
      schools
        .filter((s) => s.status === status)
        .reduce((acc, s) => acc + s.monthlyFeePKR, 0);

    const activeValue = priced("Active");
    const graceValue = priced("Grace");
    const activeMrr = activeValue + graceValue;
    const lockedValue = priced("Locked");
    const totalMonthly = activeMrr + lockedValue;
    const campuses = schools.reduce((acc, s) => acc + s.campuses.length, 0);
    const multiCampus = schools.filter((s) => s.campuses.length > 1).length;
    const students = schools.reduce((acc, s) => acc + studentsShown(s).n, 0);
    const studentsApprox = schools.some((s) => studentsShown(s).approx);

    const monthTotals = new Map<
      string,
      { invoiced: number; collected: number }
    >();
    let overdue = 0;
    let unpaidCount = 0;

    for (const school of schools) {
      for (const invoice of invoicesFor(school)) {
        const current = monthTotals.get(invoice.period) ?? {
          invoiced: 0,
          collected: 0,
        };
        current.invoiced += invoice.amount;
        if (invoice.paidOn) {
          current.collected += invoice.amount;
        } else {
          overdue += invoice.amount;
          unpaidCount += 1;
        }
        monthTotals.set(invoice.period, current);
      }
    }

    const allMonths = Array.from(monthTotals.keys()).sort();
    const months = (allMonths.length ? allMonths : FALLBACK_MONTHS).slice(-4);
    const invoiced = months.map((m) => monthTotals.get(m)?.invoiced ?? 0);
    const collected = months.map((m) => monthTotals.get(m)?.collected ?? 0);
    const totalInvoiced = invoiced.reduce((a, b) => a + b, 0);
    const totalCollected = collected.reduce((a, b) => a + b, 0);
    const collectionRate = totalInvoiced
      ? Math.round((totalCollected / totalInvoiced) * 100)
      : null;

    const endingSoon = schools
      .map((school) => {
        const endsOn = school.trialEndsAt || school.nextInvoiceDate;
        const daysLeft = school.status === "Locked" ? 0 : daysUntil(endsOn);
        return { school, daysLeft, endsOn };
      })
      .filter((item) => item.daysLeft <= 7)
      .sort((a, b) => a.daysLeft - b.daysLeft);

    // Design-preview nextBill(): next 1st-of-month on/after today.
    const todayParts = getAppToday().split("-").map(Number);
    const nextBillingCycle =
      todayParts[2] >= 1
        ? `${todayParts[1] === 12 ? todayParts[0] + 1 : todayParts[0]}-${String(
            todayParts[1] === 12 ? 1 : todayParts[1] + 1
          ).padStart(2, "0")}-01`
        : `${todayParts[0]}-${String(todayParts[1]).padStart(2, "0")}-01`;

    return {
      activeValue,
      graceValue,
      activeMrr,
      lockedValue,
      totalMonthly,
      campuses,
      multiCampus,
      students,
      studentsApprox,
      months,
      invoiced,
      collected,
      totalInvoiced,
      collectionRate,
      overdue,
      unpaidCount,
      endingSoon,
      nextBillingCycle,
      activeCount: countByStatus("Active"),
      graceCount: countByStatus("Grace"),
      lockedCount: countByStatus("Locked"),
    };
  }, [schools]);

  const planRows = useMemo(
    () =>
      (["Starter", "Growth", "Enterprise"] as PlanTier[]).map((tier) => {
        // Same definition as the Total below: billing schools only (Active, Grace, Locked), trials excluded.
        const list = schools.filter((s) => s.plan === tier && s.status !== "Trial");
        const sum = list.reduce((acc, s) => acc + s.monthlyFeePKR, 0);
        return {
          tier,
          count: list.length,
          sum,
          unit: plans.find((p) => p.tier === tier)?.monthlyFeePKR ?? list[0]?.monthlyFeePKR ?? 0,
          share: metrics.totalMonthly
            ? Math.round((sum / metrics.totalMonthly) * 100)
            : 0,
        };
      }),
    [metrics.totalMonthly, plans, schools]
  );

  const endingFiltered = useMemo(
    () =>
      metrics.endingSoon.filter(
        (item) => planFilter === "all" || item.school.plan === planFilter
      ),
    [metrics.endingSoon, planFilter]
  );

  const statusPct = (value: number) =>
    metrics.totalMonthly ? ((value / metrics.totalMonthly) * 100).toFixed(2) : "0";
  const { months, invoiced: inv, collected: col } = metrics;
  const chartSvg = metrics.totalInvoiced > 0
    ? colChart({
        h: 195,
        labels: months.map((m) => dMonthLabel(m)),
        series: [
          { name: "Invoiced", color: SER.b, data: inv },
          { name: "Collected", color: SER.a, data: col },
        ],
        fmt: usd,
        tickFmt: (v) => (v >= 1000 ? Math.round(v / 1000) + "k" : String(Math.round(v))),
        tips: (i) =>
          tipAttr(dMonthLabel(months[i]), [
            [SER.b, "Invoiced", usd(inv[i])],
            [SER.a, "Collected", usd(col[i])],
            ["", "Collection rate", (inv[i] ? Math.round((col[i] / inv[i]) * 100) : 0) + "%"],
          ]),
        aria: "Billing and revenue progress by month",
      })
    : "";

  const marqueeItems = metrics.endingSoon.map((item, idx) => (
    <React.Fragment key={item.school.id}>
      {idx > 0 ? <span className="sg-marquee-sep">•</span> : null}
      <span>
        {item.school.name} —{" "}
        <strong>
          {item.daysLeft <= 0
            ? "Expired (Read-Only Lockout)"
            : `${item.daysLeft} day${item.daysLeft === 1 ? "" : "s"} left · ends ${fdate(item.endsOn)}`}
        </strong>
      </span>
    </React.Fragment>
  ));

  const goSchools = () => router.push("/super-admin/schools");
  const lockedOrGrace = metrics.lockedCount ? "Locked" : metrics.graceCount ? "Grace" : "all";

  return (
    <>
      {metrics.endingSoon.length ? (
        <div className="sg-marquee-bar" role="status" aria-live="polite" title="Hover to pause alert">
          <span className="sg-marquee-tag">
            <Icon name="alert" size={13} />
            1-Week Expiry Alert ({metrics.endingSoon.length})
          </span>
          <div className="sg-marquee-viewport">
            <div className="sg-marquee-track">
              {marqueeItems}
              <span className="sg-marquee-sep">•</span>
              {marqueeItems}
            </div>
          </div>
        </div>
      ) : null}
      <PageHead
        title="Platform Overview"
        sub="One clear view of every school, subscription, and campus on Ilmchain."
        actions={
          <>
            <button className="btn" onClick={goSchools}>
              <Icon name="grid" size={14} />
              Schools And Billing
            </button>
            <button className="btn btn-primary" onClick={() => setAddOpen(true)}>
              <Icon name="plus" />
              Add School
            </button>
          </>
        }
      />
      <div className="stats">
        <button type="button" className="sg-stat-click" onClick={goSchools} title="View all registered schools">
          <Stat
            label="Registered schools"
            icon="building"
            tone="navy"
            value={<Tween k="ov-schools" val={schools.length} />}
            sub={`${metrics.campuses} campuses · ${metrics.activeCount} active · ${metrics.graceCount} grace · ${metrics.lockedCount} locked`}
          />
        </button>
        <button type="button" className="sg-stat-click" onClick={goSchools} title="View schools and campuses">
          <Stat
            label="Total students"
            icon="users"
            tone="blue"
            value={<Tween k="ov-stu" val={metrics.students} />}
            sub={`across ${metrics.campuses} campuses · ${metrics.multiCampus} multi-campus group${metrics.multiCampus === 1 ? "" : "s"}${metrics.studentsApprox ? " · includes approx. figures until students are enrolled" : ""}`}
          />
        </button>
        <button
          type="button"
          className="sg-stat-click"
          onClick={() => router.push("/super-admin/revenue")}
          title="Open Revenue & Growth analytics"
        >
          <Stat
            label="Monthly revenue (MRR)"
            icon="wallet"
            tone="green"
            value={<Tween k="ov-mrr" val={metrics.activeMrr} fmt="usd" />}
            sub={`${usd(metrics.activeMrr * 12)}/yr · ${metrics.collectionRate === null ? "No invoices yet" : `${metrics.collectionRate}% collection rate`}`}
          />
        </button>
        <button
          type="button"
          className="sg-stat-click"
          onClick={() => router.push(`/super-admin/schools?status=${lockedOrGrace}`)}
          title="View overdue & renewal accounts"
        >
          <Stat
            label="Overdue And renewals"
            icon="alert"
            tone="amber"
            value={<Tween k="ov-owed" val={metrics.overdue} fmt="usd" />}
            sub={`${metrics.unpaidCount} unpaid · ${metrics.endingSoon.length} ending ≤ 7 days`}
          />
        </button>
      </div>
      <div className="grid-2 mb sa-top">
        <div className="card">
          <div className="card-head">
            <div>
              <h3>
                <span className="h-ic t-navy">
                  <Icon name="chart" size={15} />
                </span>
                Billing And Revenue Progress
              </h3>
              <p>Invoiced vs. collected in PKR ({metrics.collectionRate === null ? "No invoices yet" : `${metrics.collectionRate}% collected`})</p>
            </div>
            <div className="ch-legend">
              <span>
                <i style={{ background: "var(--blue)" }} />
                Invoiced
              </span>
              <span>
                <i style={{ background: "var(--navy)" }} />
                Collected
              </span>
            </div>
          </div>
          <div className="card-body">
            {metrics.totalInvoiced > 0 ? <Chart svg={chartSvg} /> : <div className="empty-row">No invoices yet.</div>}
            <div className="mix-wrap">
              <div className="row-between">
                <span className="sm strong">School status distribution</span>
                <span className="sm muted">
                  {schools.length} schools · {usd(metrics.totalMonthly)} / mo
                </span>
              </div>
              <div className="mixbar" role="img" aria-label="School status distribution">
                <span className="mx-a" style={{ width: `${statusPct(metrics.activeValue)}%` }} />
                <span className="mx-g" style={{ width: `${statusPct(metrics.graceValue)}%` }} />
                <span className="mx-l" style={{ width: `${statusPct(metrics.lockedValue)}%` }} />
              </div>
              <div className="legend">
                <span>
                  <i style={{ background: "var(--emerald)" }} />
                  Active ({metrics.activeCount}) · {usd(metrics.activeValue)}
                </span>
                <span>
                  <i style={{ background: "var(--amber)" }} />
                  Grace ({metrics.graceCount}) · {usd(metrics.graceValue)}
                </span>
                <span>
                  <i style={{ background: "var(--rose)" }} />
                  Locked ({metrics.lockedCount}) · {usd(metrics.lockedValue)}
                </span>
              </div>
            </div>
          </div>
        </div>
        <div className="card">
          <div className="card-head">
            <div>
              <h3>
                <span className="h-ic t-navy">
                  <Icon name="layers" size={15} />
                </span>
                Subscription Plans Breakdown
              </h3>
              <p>Billing schools (trials excluded) and monthly contract value by tier (PKR)</p>
            </div>
            <button className="btn btn-sm" onClick={() => router.push("/super-admin/plans")}>
              Edit Plans
            </button>
          </div>
          <div className="card-body" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            {planRows.map((row) => (
              <div key={row.tier}>
                <div className="row-between" style={{ marginBottom: 6 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <PlanBadge plan={row.tier} /> <span className="sm muted">{usd(row.unit)}/mo</span>
                  </div>
                  <div className="sm">
                    <span className="strong">
                      {row.count} school{row.count === 1 ? "" : "s"}
                    </span>{" "}
                    <span className="muted">({usd(row.sum)})</span>
                  </div>
                </div>
                <div style={{ height: 8, borderRadius: 999, background: "var(--fill)", overflow: "hidden" }}>
                  <div
                    style={{
                      height: "100%",
                      width: `${row.share}%`,
                      background:
                        row.tier === "Enterprise" ? "var(--navy)" : row.tier === "Growth" ? "var(--blue)" : "var(--emerald)",
                      borderRadius: 999,
                    }}
                  />
                </div>
              </div>
            ))}
            <div
              style={{
                marginTop: "auto",
                paddingTop: 14,
                borderTop: "1px solid var(--border)",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                fontSize: "12.5px",
                color: "var(--text-2)",
              }}
            >
              <span>
                Next billing cycle: <strong>{fdate(metrics.nextBillingCycle)}</strong>
              </span>
              <span>
                Total: <strong>{usd(metrics.totalMonthly)} / mo</strong>
              </span>
            </div>
          </div>
        </div>
      </div>
      <div className="card mb">
        <div className="card-head" style={{ flexWrap: "wrap", gap: 10 }}>
          <div>
            <h3>
              <span className="h-ic t-amber">
                <Icon name="clock" size={15} />
              </span>
              Subscriptions Ending Within 7 Days
            </h3>
            <p>
              {endingFiltered.length} school{endingFiltered.length === 1 ? "" : "s"} expiring within 1 week or already in
              grace / lockout
            </p>
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <select
              className="input"
              style={{ width: "auto", height: 32 }}
              value={planFilter}
              onChange={(e) => setPlanFilter(e.target.value as "all" | PlanTier)}
              aria-label="Filter expiring schools by plan"
            >
              <option value="all">All Plans</option>
              <option value="Starter">Starter</option>
              <option value="Growth">Growth</option>
              <option value="Enterprise">Enterprise</option>
            </select>
            <button className="btn btn-sm" onClick={goSchools}>
              Manage Billing
            </button>
          </div>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>School And Slug</th>
                <th>Plan (PKR)</th>
                <th>Expiry Date</th>
                <th>Time Left</th>
                <th>Status</th>
                <th className="r">Action</th>
              </tr>
            </thead>
            <tbody>
              {endingFiltered.length ? (
                endingFiltered.map(({ school: x, daysLeft, endsOn }) => (
                  <tr key={x.id}>
                    <td>
                      <div className="strong">{x.name}</div>
                      <div className="mono sm muted">ilmchain.com/{x.slug}</div>
                    </td>
                    <td>
                      <div className="strong">{usd(x.monthlyFeePKR)}/mo</div>
                      <div style={{ marginTop: 3 }}>
                        <PlanBadge plan={x.plan} />
                      </div>
                    </td>
                    <td>{fdate(endsOn)}</td>
                    <td>
                      {daysLeft <= 0 ? (
                        <span className="pill st-Locked" style={{ height: 24, fontSize: "11.5px" }}>
                          Expired
                        </span>
                      ) : (
                        <span
                          className={`pill ${daysLeft <= 3 ? "st-Locked" : "st-Grace"}`}
                          style={{ height: 24, fontSize: "11.5px" }}
                        >
                          {daysLeft} day{daysLeft === 1 ? "" : "s"} left
                        </span>
                      )}
                    </td>
                    <td>
                      <Badge>{x.status === "Trial" ? "15-Day Trial" : x.status}</Badge>
                    </td>
                    <td className="r">
                      <button
                        className="btn btn-sm"
                        onClick={() => router.push(`/super-admin/schools?highlight=${encodeURIComponent(x.id)}`)}
                      >
                        Renew / Bill
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="empty-row">
                    No subscriptions ending within the next 7 days.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      <AddSchoolDrawer
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onView={(id) => router.push(`/super-admin/schools?open=${id}`)}
      />
    </>
  );
}
