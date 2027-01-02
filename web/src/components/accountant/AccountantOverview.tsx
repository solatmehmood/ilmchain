"use client";

/** Accountant Overview. App-only layout since 2026-12-26 (user): short KPI cards, chart beside attention, class grid, payments. */

import { sessionWeek } from "@/lib/config/demoDate";
import React from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/design/Icon";
import { Chart, Tween } from "@/components/design/kit";
import { colChart, donutChart, fdate, monthLabel, SER, tipAttr } from "@/lib/design/charts";
import { AcHead, AdStat, StatClick, WEEKDAY, greet, kTick, money, pf } from "@/components/accountant/acKit";
import { cBal, cTotal, feeSt, isOverdue, owedNow, nextMonth, useAcUi, useAcView } from "@/components/accountant/acUi";

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dow = (iso: string) => new Date(`${iso}T00:00:00`).getDay();

export function AccountantOverview() {
  const router = useRouter();
  const v = useAcView();
  const { setUi } = useAcUi();
  const { today, sess } = v;
  if (!v.feat("fees"))
    return (
      <>
        <AcHead v={v} title={`${greet()}, ${v.person}`} sub={`Accounts at ${v.campusName}.`} />
        <div className="card" data-feature-off="fees">
          <div className="card-body" style={{ padding: "44px 24px", textAlign: "center" }}>
            <span className="h-ic t-navy" style={{ margin: "0 auto 14px" }}>
              <Icon name="lock" size={18} />
            </span>
            <h3 style={{ marginBottom: 6 }}>Fees And Challans Is Turned Off</h3>
            <p className="sm muted" style={{ maxWidth: 460, margin: "0 auto" }}>
              This module is disabled for your school. Ask the Super Admin to switch it on under Feature Toggles for this campus.
            </p>
          </div>
        </div>
      </>
    );
  const m = v.curMonth;
  const pays = v.payments.filter((p) => p.date.startsWith(m)), todayP = v.payments.filter((p) => p.date === today);
  const mc = v.challans.filter((c) => c.month === m), billed = mc.reduce((a, c) => a + cTotal(c), 0), got = mc.reduce((a, c) => a + Math.min(c.paid, cTotal(c)), 0);
  const od = v.challans.filter((c) => isOverdue(c)), outAll = od.reduce((a, c) => a + owedNow(c, v.policy.lateFine, v.today), 0), defs = new Set(od.map((c) => c.student_id));
  const months = [...new Set(v.challans.map((c) => c.month))].sort();
  const [cy, cm] = m.split("-").map(Number);
  const six = Array.from({ length: 6 }, (_, i) => new Date(Date.UTC(cy!, cm! - 6 + i, 1)).toISOString().slice(0, 7));
  const mb = six.map((x) => v.challans.filter((c) => c.month === x).reduce((a, c) => a + cTotal(c), 0));
  const mg = six.map((x) => v.challans.filter((c) => c.month === x).reduce((a, c) => a + Math.min(c.paid, cTotal(c)), 0));
  const nx = nextMonth(months[months.length - 1] || m), nxGen = v.challans.filter((c) => c.month === nx).length;
  const partial = v.challans.filter((c) => c.paid > 0 && cBal(c) > 0).length, noV = v.students.filter((s) => !mc.some((c) => c.student_id === s.id)).length;
  const att: Array<[string, string, string, string, string]> = [];
  if (defs.size) att.push(["/accountant/defaulters", "alert", "t-red", `${defs.size} student${defs.size > 1 ? "s" : ""} overdue`, "Send reminders from the defaulters list"]);
  if (partial) att.push(["/accountant/collections", "clock", "t-amber", `${partial} partly paid voucher${partial > 1 ? "s" : ""}`, "Balances still to collect"]);
  if (noV) att.push(["/accountant/class-fees", "file", "t-amber", `${noV} student${noV > 1 ? "s" : ""} without a ${monthLabel(m)} voucher`, "Open Class Fees to generate them"]);
  if (!nxGen) att.push(["/accountant/class-fees", "calendar", "t-blue", `${monthLabel(nx)} vouchers not generated yet`, `Generate by ${fdate(nx + "-01")} so families can pay on time`]);
  const { wk, totWk } = sessionWeek(sess.startDate, sess.endDate, today);
  const go = (p: string) => router.push(p);
  const chart = colChart({
    labels: six.map((x) => MON[+x.slice(5) - 1]!),
    series: [
      { name: "Billed", color: SER.b, data: mb },
      { name: "Collected", color: SER.a, data: mg },
    ],
    fmt: money,
    tickFmt: kTick,
    tips: (i) =>
      tipAttr(monthLabel(six[i]!), [
        [SER.b, "Billed", money(mb[i]!)],
        [SER.a, "Collected", money(mg[i]!)],
        ["", "Collection rate", (mb[i] ? Math.round((mg[i]! / mb[i]!) * 100) : 0) + "%"],
      ]),
    aria: "Billed and collected by month",
  });
  // Staff payroll by month: paid and still to pay (net).
  const slips = six.map((x) => v.payrollSlips.filter((p) => p.month === x));
  const net = (i: number, paid: boolean) => slips[i]!.filter((p) => (p.status === "Paid") === paid).reduce((a, p) => a + p.netPayable, 0);
  const payroll = slips.some((l) => l.length)
    ? colChart({
        labels: six.map((x) => MON[+x.slice(5) - 1]!),
        series: [
          { name: "Paid", color: SER.a, data: six.map((_, i) => net(i, true)) },
          { name: "To pay", color: SER.b, data: six.map((_, i) => net(i, false)) },
        ],
        stacked: true,
        fmt: money,
        tickFmt: kTick,
        tips: (i) => tipAttr(monthLabel(six[i]!), [[SER.a, "Paid", money(net(i, true))], [SER.b, "To pay", money(net(i, false))]]),
        aria: "Staff payroll by month",
      })
    : null;
  const openChallans = (chStatus: string) => {
    setUi({ chMonth: m, chStatus, chTab: "challans" });
    go("/accountant/challans");
  };
  const donutCard = (pick: (name: string) => void, icon: string, tone: string, title: string, sub: string, segs: Array<{ name: string; value: number; color: string }>, center: string | number, unit: string, fmt: (n: number) => string, empty: string) => (
    <div className="card">
      <div className="card-head">
        <div>
          <h3>
            <span className={`h-ic ${tone}`}>
              <Icon name={icon} size={15} />
            </span>
            {title}
          </h3>
          <p>{sub}</p>
        </div>
      </div>
      <div className="card-body">
        {segs.some((x) => x.value) ? (
          <div
            className="ac-ov-pie"
            aria-label={title}
            onClick={(e) => {
              // Only a coloured slice is clickable; the legend below is not.
              const arc = (e.target as Element).closest(".dn-arc");
              const hit = arc ? segs.filter((x) => x.value)[[...arc.parentElement!.children].indexOf(arc)] : undefined;
              if (hit) pick(hit.name);
            }}
            dangerouslySetInnerHTML={{ __html: donutChart(segs, center, unit, title, 148, fmt) }}
          />
        ) : (
          <div className="empty-row">{empty}</div>
        )}
      </div>
    </div>
  );
  const stCount = (st: string) => mc.filter((c) => feeSt(c) === st).length;
  const dues = v.classLabels
    .map((c) => ({ c, bal: v.clsFee(c, m).bal }))
    .filter((x) => x.bal > 0)
    .sort((x, y) => y.bal - x.bal);
  const DUE_COLORS = ["var(--ic-chart-a)", "var(--ic-chart-b)", "var(--green)", "var(--amber)", "var(--red)"];
  const dueSegs = dues.slice(0, 3).map((x, i) => ({ name: x.c, value: x.bal, color: DUE_COLORS[i]! }));
  const otherDue = dues.slice(3).reduce((a, x) => a + x.bal, 0);
  if (otherDue) dueSegs.push({ name: "Other classes", value: otherDue, color: "var(--border-2)" });

  return (
    <>
      <AcHead
        v={v}
        title={`${greet()}, ${v.person}`}
        sub={`Fees and dues at ${v.campusName}.`}
        extra={
          <span className="greet-date">
            <Icon name="calendar" size={13} />
            {WEEKDAY[dow(today)]}, {fdate(today)} · Week {wk} of {totWk} · {sess.term}
          </span>
        }
      />
      <div className="ac-ov">
      <div className="stats mb">
        <StatClick title="Open Collections & Receipts" onClick={() => go("/accountant/collections")}>
          <AdStat label="Collected this month" value={money(pays.reduce((a, p) => a + p.amount, 0))} sub={`${pays.length} payment${pays.length === 1 ? "" : "s"} dated ${monthLabel(m)}`} />
        </StatClick>
        <StatClick title="Open Fees & Challans" onClick={() => { setUi({ chTab: "challans", chMonth: "all", chStatus: "Overdue", chCls: "all", chQ: "" }); go("/accountant/challans"); }}>
          <AdStat label="Outstanding balance" value={money(outAll)} sub={`Past due on ${od.length} voucher${od.length === 1 ? "" : "s"}`} />
        </StatClick>
        <StatClick title="Open Class Fees" onClick={() => go("/accountant/class-fees")}>
          <AdStat label={`${MON[+m.slice(5) - 1]} collection rate`} value={billed ? Math.round((got / billed) * 100) + "%" : "—"} sub={`${money(got)} of ${money(billed)} paid on ${monthLabel(m)} vouchers`} />
        </StatClick>
        <StatClick title="Open Defaulters List" onClick={() => go("/accountant/defaulters")}>
          <AdStat label="Overdue students" value={<Tween k="ac-od" val={defs.size} />} sub={defs.size ? "With a balance past the due date" : "Nobody is overdue"} />
        </StatClick>
      </div>
      <div className="ac-ov-2 mb">
        <div className="card">
          <div className="card-head">
            <div>
              <h3>
                <span className="h-ic t-blue">
                  <Icon name="chart" size={15} />
                </span>
                Billed vs. collected
              </h3>
              <p>Last 6 months · PKR</p>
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
            <Chart svg={chart} />
          </div>
        </div>
        <div className="card">
          <div className="card-head">
            <div>
              <h3>
                <span className="h-ic t-green">
                  <Icon name="wallet" size={15} />
                </span>
                Staff payroll
              </h3>
              <p>Last 6 months · PKR</p>
            </div>
          </div>
          <div className="card-body">{payroll ? <Chart svg={payroll} /> : <div className="empty-row">No payslips generated yet.</div>}</div>
        </div>
      </div>
      <div className="ac-ov-3">
        {donutCard(
          (name) => openChallans(name === "Partly paid" ? "Partial" : name),
          "file",
          "t-blue",
          "Voucher status",
          monthLabel(m),
          [
            { name: "Paid", value: stCount("Paid"), color: "var(--green)" },
            { name: "Partly paid", value: stCount("Partial"), color: "var(--amber)" },
            { name: "Due", value: stCount("Due"), color: "var(--border-2)" },
            { name: "Overdue", value: stCount("Overdue"), color: "var(--red)" },
          ],
          mc.length,
          "vouchers",
          String,
          "No vouchers this month."
        )}
        {donutCard(
          (name) => {
            if (name === "Other classes") return go("/accountant/defaulters");
            setUi({ acCls: name, acMonth: m, acSt: "all", acView: "sheet" });
            go("/accountant/class-fees");
          },
          "grid",
          "t-amber",
          "Highest dues by class",
          `${monthLabel(m)} vouchers · PKR`,
          dueSegs,
          kTick(dues.reduce((a, x) => a + x.bal, 0)),
          "due",
          money,
          "Nothing due on this month's vouchers."
        )}
        <div className="card">
          <div className="card-head">
            <div>
              <h3>
                <span className="h-ic t-amber">
                  <Icon name="flag" size={15} />
                </span>
                Needs attention today
              </h3>
              <p>{att.length ? pf(`${att.length} billing item${att.length === 1 ? "" : "s"} to review`) : "All accounts are up to date"}</p>
            </div>
          </div>
          {att.length ? (
            <div className="att-list">
              {att.map(([pg, ic, tone, t, d]) => (
                <div className="att-it" key={t}>
                  <span className={`h-ic ${tone}`}>
                    <Icon name={ic} size={15} />
                  </span>
                  <div className="att-t">
                    <b>{t}</b>
                    <span>{d}</span>
                  </div>
                  <button type="button" className="btn btn-sm" onClick={() => go(pg)}>
                    Open
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="empty-row">
              <Icon name="check-circle" size={18} />
              <div className="mt-s">All caught up.</div>
            </div>
          )}
        </div>
      </div>
      </div>
    </>
  );
}
