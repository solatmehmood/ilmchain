"use client";

/** Accountant Overview — exact port of design P['ac-overview'] (accountant-locked.html). */

import React from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/design/Icon";
import { Chart, Tween } from "@/components/design/kit";
import { colChart, daysBetween, fdate, monthLabel, SER, tipAttr } from "@/lib/design/charts";
import { AcHead, AdExportBtn, AdStat, StatClick, WEEKDAY, fshort, greet, kTick, money, pf, runExport } from "@/components/accountant/acKit";
import { cBal, clsIc, cTotal, isOverdue, nextMonth, useAcUi, useAcView } from "@/components/accountant/acUi";

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dow = (iso: string) => new Date(`${iso}T00:00:00`).getDay();

export function AccountantOverview() {
  const router = useRouter();
  const v = useAcView();
  const { ui, setUi, open, log } = useAcUi();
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
  const od = v.challans.filter((c) => isOverdue(c)), outAll = od.reduce((a, c) => a + cBal(c), 0), defs = new Set(od.map((c) => c.student_id));
  const months = [...new Set(v.challans.map((c) => c.month))].sort();
  const mb = months.map((x) => v.challans.filter((c) => c.month === x).reduce((a, c) => a + cTotal(c), 0));
  const mg = months.map((x) => v.challans.filter((c) => c.month === x).reduce((a, c) => a + Math.min(c.paid, cTotal(c)), 0));
  const nx = nextMonth(months[months.length - 1] || m), nxGen = v.challans.filter((c) => c.month === nx).length;
  const partial = v.challans.filter((c) => c.paid > 0 && cBal(c) > 0).length, noV = v.students.filter((s) => !mc.some((c) => c.student_id === s.id)).length;
  const att: Array<[string, string, string, string, string]> = [];
  if (defs.size) att.push(["/accountant/defaulters", "alert", "t-red", `${defs.size} student${defs.size > 1 ? "s" : ""} overdue`, `${money(od.reduce((a, c) => a + cBal(c), 0))} past the due date · send reminders`]);
  if (partial) att.push(["/accountant/collections", "clock", "t-amber", `${partial} partly paid voucher${partial > 1 ? "s" : ""}`, "Balances still to collect"]);
  if (noV) att.push(["/accountant/class-fees", "file", "t-amber", `${noV} student${noV > 1 ? "s" : ""} without a ${monthLabel(m)} voucher`, "Open Class Fees to generate them"]);
  if (!nxGen) att.push(["/accountant/class-fees", "calendar", "t-blue", `${monthLabel(nx)} vouchers not generated yet`, `Generate by ${fdate(nx + "-01")} so families can pay on time`]);
  const wk = Math.floor(daysBetween(sess.startDate, today) / 7) + 1, totWk = Math.ceil(daysBetween(sess.startDate, sess.endDate) / 7);
  const recentPays = v.payments.slice().sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
  const go = (p: string) => router.push(p);
  const openClass = (c: string) => {
    setUi({ acCls: c, acMonth: m, acSt: "all", acView: "sheet" });
    go("/accountant/class-fees");
  };
  const chart = colChart({
    labels: months.map((x) => monthLabel(x)),
    series: [
      { name: "Billed", color: SER.b, data: mb },
      { name: "Collected", color: SER.a, data: mg },
    ],
    fmt: money,
    tickFmt: kTick,
    tips: (i) =>
      tipAttr(monthLabel(months[i]!), [
        [SER.b, "Billed", money(mb[i]!)],
        [SER.a, "Collected", money(mg[i]!)],
        ["", "Collection rate", (mb[i] ? Math.round((mg[i]! / mb[i]!) * 100) : 0) + "%"],
      ]),
    valueLabels: (i, j) => (j === 1 && mb[i] ? Math.round((mg[i]! / mb[i]!) * 100) + "%" : ""),
    aria: "Billed and collected by month",
  });

  return (
    <>
      <AcHead
        v={v}
        title={`${greet()}, ${v.person}`}
        sub={`Collections, fee vouchers, and dues at ${v.campusName}, at a glance.`}
        extra={
          <span className="greet-date">
            <Icon name="calendar" size={13} />
            {WEEKDAY[dow(today)]}, {fdate(today)} · Week {wk} of {totWk} · {sess.term}
          </span>
        }
        actions={
          <>
            <AdExportBtn onClick={() => runExport("acfeed", v, ui, log)} />
            <button type="button" className="btn" onClick={() => open({ kind: "bulk" })}>
              <Icon name="file" size={14} />
              Bulk Challans
            </button>
            <button type="button" className="btn btn-primary" onClick={() => open({ kind: "pay" })}>
              <Icon name="wallet" size={14} />
              Record Payment
            </button>
          </>
        }
      />
      <div className="stats mb">
        <StatClick title="Open Collections & Receipts" onClick={() => go("/accountant/collections")}>
          <AdStat label="Collected this month" value={money(pays.reduce((a, p) => a + p.amount, 0))} sub={`${pays.length} payment${pays.length === 1 ? "" : "s"} dated ${monthLabel(m)} · ${money(todayP.reduce((a, p) => a + p.amount, 0))} today`} />
        </StatClick>
        <StatClick title="Open Fees & Challans" onClick={() => go("/accountant/challans")}>
          <AdStat label="Outstanding balance" value={money(outAll)} sub={pf(`${od.length} overdue voucher${od.length === 1 ? "" : "s"} · past the due date`)} />
        </StatClick>
        <StatClick title="Open Class Fees" onClick={() => go("/accountant/class-fees")}>
          <AdStat label={`${MON[+m.slice(5) - 1]} collection rate`} value={billed ? Math.round((got / billed) * 100) + "%" : "—"} sub={`${money(got)} paid on ${monthLabel(m)} vouchers · ${money(billed)} billed`} />
        </StatClick>
        <StatClick title="Open Defaulters List" onClick={() => go("/accountant/defaulters")}>
          <AdStat label="Overdue students" value={<Tween k="ac-od" val={defs.size} />} sub={defs.size ? `${od.length} overdue voucher${od.length > 1 ? "s" : ""}` : "Nobody is overdue"} />
        </StatClick>
      </div>
      <div className="grid-2 mb">
        <div className="card">
          <div className="card-head">
            <div>
              <h3>
                <span className="h-ic t-blue">
                  <Icon name="chart" size={15} />
                </span>
                Billed vs. collected
              </h3>
              <p>By voucher month · PKR</p>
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
                <span className="h-ic t-navy">
                  <Icon name="grid" size={15} />
                </span>
                {monthLabel(m)} by class
              </h3>
              <p>Click any class to open its fee sheet</p>
            </div>
          </div>
          <div className="card-body cap-rows">
            {v.classLabels.map((c) => {
              const f = v.clsFee(c, m);
              return (
                <button className="ac-cls" key={c} onClick={() => openClass(c)}>
                  <div className="cap-top">
                    <span className="cls-ic">{clsIc(c)}</span>
                    <b>{c}</b>
                    <span className="cap-n">
                      <strong>{Math.round(f.rate)}%</strong> collected
                    </span>
                  </div>
                  <div className="cap-bar">
                    <span style={{ width: `${f.rate}%`, background: SER.a }} />
                  </div>
                  <div className="cap-sub">
                    {pf(`${money(f.got)} of ${money(f.billed)} · ${money(f.bal)} due · ${f.issued}/${f.kids.length} vouchers${f.overdue ? ` · ${f.overdue} overdue` : ""}`)}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
      <div className="grid-2">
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
        <div className="card">
          <div className="card-head">
            <div>
              <h3>
                <span className="h-ic t-green">
                  <Icon name="receipt" size={15} />
                </span>
                Recent payments
              </h3>
              <p>Latest {recentPays.length} fee receipts recorded</p>
            </div>
            <button type="button" className="btn btn-sm" onClick={() => go("/accountant/collections")}>
              View All
            </button>
          </div>
          <div className="table-wrap">
            <table className="table compact">
              <thead>
                <tr>
                  <th>Receipt</th>
                  <th>Student</th>
                  <th>Method</th>
                  <th>Amount</th>
                </tr>
              </thead>
              <tbody>
                {recentPays.length ? (
                  recentPays.map((p) => {
                    const s = v.stu(p.student_id);
                    return (
                      <tr className="click" key={p.id} onClick={() => open({ kind: "receipt", id: p.id })}>
                        <td className="mono strong">{p.id}</td>
                        <td>
                          <div className="strong">{s ? s.name : p.student_id}</div>
                          <div className="sm muted">
                            {s ? s.className : ""} · {fshort(p.date)}
                          </div>
                        </td>
                        <td>
                          <span className="chip">{p.method}</span>
                        </td>
                        <td className="strong num" style={{ color: "var(--emerald)" }}>
                          {money(p.amount)}
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={4}>
                      <div className="empty-row">No payments recorded yet.</div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </>
  );
}
