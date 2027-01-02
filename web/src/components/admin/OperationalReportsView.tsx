"use client";

/**
 * School Admin · School Reports — clean, tabbed operational reporting workspace
 * covering Attendance, Fees & Defaulters, Expenses & Assets, and Complaints.
 */

import { dueOn, owedNow } from "@/components/accountant/acUi";
import { designToast } from "@/lib/design/toasts";
import React, { useEffect, useMemo, useState } from "react";
import { Icon } from "@/components/design/Icon";
import { Chart, EmptyState } from "@/components/design/kit";
import { colChart, donutChart, fdate, monthLabel, SER, tipAttr, usd } from "@/lib/design/charts";
import { AdBadge, AdHead, AdStat, CardHead, DateWrap, Person, Segx, dlCSV, kTick, money } from "@/components/admin/adKit";
import { useAdminUi, useAdminView } from "@/components/admin/adminUi";
import { cTotal } from "@/components/admin/AdminOverview";
import { cBal } from "@/components/admin/StudentsAdmissionsView";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { apiFetchStudentAttendanceMonth } from "@/lib/services/adminApi";

type ReportTab = "fees" | "attendance" | "expenses" | "complaints";

const r1 = (v: number | null) => (v == null ? "—" : `${Math.round(v * 10) / 10}%`);
const EARLY: Record<string, number> = { Playgroup: -3, Nursery: -2, Prep: -1, KG: 0 };
const WORD: Record<string, number> = { One: 1, Two: 2, Three: 3, Four: 4, Five: 5, Six: 6, Seven: 7, Eight: 8, Nine: 9, Ten: 10 };
const gNum = (c: string) => {
  const g = c.split("-")[0]!.trim();
  if (g in EARLY) return EARLY[g]!;
  const w = g.split(" ")[1];
  if (w && WORD[w]) return WORD[w]!;
  return +((c.match(/\d+/) || ["99"])[0]!);
};

export function OperationalReportsView() {
  const { open, ui: U, setUi } = useAdminUi();
  const v = useAdminView();
  const { today, students, feat } = v;
  const backend = isSupabaseConfigured();

  const cur = today.slice(0, 7);
  const prev = (() => {
    const [y, m] = cur.split("-").map(Number) as [number, number];
    return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
  })();

  const rpPer = U.rpPer || cur;
  // Full session means this session's months only, whatever else is loaded.
  const inPer = (d: string) => {
    const m = String(d || "").slice(0, 7);
    return rpPer === "session" ? m >= v.sess.startDate.slice(0, 7) && m <= v.sess.endDate.slice(0, 7) : m === rpPer;
  };
  // The attendance register is read one month at a time.
  const attMonth = rpPer === "session" ? cur : rpPer;
  const perLbl = rpPer === "session" ? `Full Session (${v.sess.name})` : monthLabel(rpPer);
  const stu = (id: string) => students.find((s) => s.id === id);
  // Supabase mode loads only recent challans up front; a longer report period tops up the older months.
  const { ensureChallansSince, challanEpoch } = v;
  const periodFrom = rpPer === "session" ? v.sess.startDate.slice(0, 7) : rpPer;
  useEffect(() => {
    void ensureChallansSince(periodFrom);
  }, [periodFrom, ensureChallansSince, challanEpoch]);

  const enabledTabs = useMemo(() => {
    const list: Array<{ id: ReportTab; label: string; icon: string }> = [];
    if (feat("fees")) list.push({ id: "fees", label: "Fees & Defaulters", icon: "wallet" });
    if (feat("attendance")) list.push({ id: "attendance", label: "Attendance", icon: "check" });
    if (feat("expenses")) list.push({ id: "expenses", label: "Expenses & Assets", icon: "receipt" });
    if (feat("complaints")) list.push({ id: "complaints", label: "Complaints", icon: "inbox" });
    return list;
  }, [feat]);

  const [activeTab, setActiveTab] = useState<ReportTab>(() => enabledTabs[0]?.id ?? "fees");
  const tab: ReportTab = enabledTabs.some((t) => t.id === activeTab) ? activeTab : enabledTabs[0]?.id ?? "fees";

  // Live monthly student attendance (when a specific month is selected in Supabase mode)
  const [attLoading, setAttLoading] = useState(false);
  const [attRows, setAttRows] = useState<
    Array<{ studentId: string; admissionNo: string; date: string; status: "Present" | "Absent" | "Late"; note: string | null }>
  >([]);

  // `feat` is a new function whenever the store changes; depending on it would restart the fetch on every challan load.
  const attendanceOn = feat("attendance");
  useEffect(() => {
    if (!backend || !attendanceOn) return;
    let alive = true;
    setAttLoading(true);
    apiFetchStudentAttendanceMonth(attMonth)
      .then((rows) => {
        if (alive) setAttRows(rows);
      })
      .catch((err) => {
        if (!alive) return;
        setAttRows([]);
        designToast(err instanceof Error ? `Could not load attendance. ${err.message}` : "Could not load attendance.", "error");
      })
      .finally(() => {
        if (alive) setAttLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [backend, attendanceOn, attMonth]);

  /* 1. Attendance summary by class */
  const attSummary = useMemo(() => {
    const stuById = new Map(students.map((s) => [s.id, s]));
    const stuByDbId = new Map(students.filter((s) => s.dbId).map((s) => [s.dbId!, s]));
    const byClass = new Map<
      string,
      { days: Set<string>; present: number; late: number; leave: number; absent: number; byStu: Map<string, { ok: number; total: number }> }
    >();

    for (const c of v.classLabels) {
      byClass.set(c, { days: new Set(), present: 0, late: 0, leave: 0, absent: 0, byStu: new Map() });
    }

    for (const r of attRows) {
      const s = stuById.get(r.admissionNo) ?? stuByDbId.get(r.studentId);
      if (!s) continue;
      let bucket = byClass.get(s.className);
      if (!bucket) {
        bucket = { days: new Set(), present: 0, late: 0, leave: 0, absent: 0, byStu: new Map() };
        byClass.set(s.className, bucket);
      }
      bucket.days.add(r.date);
      const isLeave = r.status === "Absent" && Boolean(r.note?.toLowerCase().includes("leave"));
      if (r.status === "Present") bucket.present++;
      else if (r.status === "Late") bucket.late++;
      else if (isLeave) bucket.leave++;
      else bucket.absent++;

      const st = bucket.byStu.get(s.id) ?? { ok: 0, total: 0 };
      st.total++;
      if (r.status === "Present" || r.status === "Late") st.ok++;
      bucket.byStu.set(s.id, st);
    }

    const rows = Array.from(byClass.entries())
      .sort((a, b) => gNum(a[0]) - gNum(b[0]))
      .map(([c, b]) => {
        const totalMarks = b.present + b.late + b.leave + b.absent;
        const pct = totalMarks > 0 ? Math.round(((b.present + b.late) / totalMarks) * 1000) / 10 : null;
        let low = 0;
        for (const st of b.byStu.values()) {
          if (st.total > 0 && (st.ok / st.total) * 100 < 85) low++;
        }
        return {
          c,
          days: b.days.size,
          pct,
          present: b.present,
          absent: b.absent,
          late: b.late,
          leave: b.leave,
          low,
        };
      });

    const markedClasses = rows.filter((x) => x.pct !== null);
    // Weighted by marks, so a small class does not count as much as a large one.
    const allMarks = markedClasses.reduce((a, x) => a + x.present + x.late + x.leave + x.absent, 0);
    const overallPct =
      allMarks > 0
        ? Math.round((markedClasses.reduce((a, x) => a + x.present + x.late, 0) / allMarks) * 1000) / 10
        : null;
    const totalAbsent = rows.reduce((a, x) => a + x.absent, 0);
    const totalLate = rows.reduce((a, x) => a + x.late, 0);
    const totalLow = rows.reduce((a, x) => a + x.low, 0);

    return { rows, overallPct, totalAbsent, totalLate, totalLow };
  }, [attRows, students, v.classLabels]);

  /* 2. Fees & Defaulters */
  const ch = v.challans.filter((c) => inPer(c.month));
  const isOverdue = (c: (typeof ch)[number]) => cBal(c) > 0 && dueOn(c) < today;
  const byC: Record<string, { billed: number; got: number; bal: number; def: Set<string> }> = {};
  ch.forEach((c) => {
    const s = stu(c.student_id);
    // Money of students who have left still counts, so cards, chart and Accountant figures agree.
    const o = (byC[s?.className ?? "Left school"] ||= { billed: 0, got: 0, bal: 0, def: new Set() });
    o.billed += cTotal(c);
    o.got += Math.min(c.paid, cTotal(c));
    o.bal += cBal(c);
    if (isOverdue(c)) o.def.add(c.student_id);
  });
  const defMap: Record<string, { amt: number; n: number }> = {};
  ch.filter(isOverdue).forEach((c) => {
    const o = (defMap[c.student_id] ||= { amt: 0, n: 0 });
    o.amt += owedNow(c, v.lateFinePKR, today);
    o.n++;
  });
  const defs = Object.entries(defMap)
    .map(([sid, o]) => ({ s: stu(sid), ...o }))
    .filter((x): x is { s: NonNullable<ReturnType<typeof stu>>; amt: number; n: number } => !!x.s)
    .sort((a, b) => b.amt - a.amt);
  const feeRows = Object.entries(byC).sort((a, b) => gNum(a[0]) - gNum(b[0]));
  const totalBilled = feeRows.reduce((a, [, o]) => a + o.billed, 0);
  const totalCollected = feeRows.reduce((a, [, o]) => a + o.got, 0);
  const totalOutstanding = feeRows.reduce((a, [, o]) => a + o.bal, 0);
  const collectionRate = totalBilled ? Math.round((totalCollected / totalBilled) * 100) : null;

  /* 3. Expenses (OpEx) & Campus Assets (CapEx) */
  const ex = v.expenses.filter((x) => inPer(x.date));
  const opex = ex.reduce((a, x) => a + x.amountPKR, 0);
  const assetTotal = v.assets.reduce((a, x) => a + x.qty * x.valuePKR, 0);
  const catMap: Record<string, { type: "OpEx" | "Asset"; amt: number; n: number }> = {};
  ex.forEach((x) => {
    const o = (catMap[x.category] ||= { type: "OpEx", amt: 0, n: 0 });
    o.amt += x.amountPKR;
    o.n++;
  });
  const expenseCats = Object.entries(catMap).sort((a, b) => b[1].amt - a[1].amt);

  /* 4. Complaints & Feedback */
  const C = v.issues.filter((c) => inPer(c.date));
  const kMap: Record<string, { n: number; res: number; open: number }> = {};
  C.forEach((c) => {
    const o = (kMap[c.type] ||= { n: 0, res: 0, open: 0 });
    o.n++;
    if (c.status === "Resolved") o.res++;
    else o.open++;
  });
  const kCat = Object.entries(kMap).sort((a, b) => b[1].n - a[1].n);
  const resolvedCount = C.filter((c) => c.status === "Resolved").length;
  const openCount = C.length - resolvedCount;
  const resRate = C.length ? Math.round((resolvedCount / C.length) * 100) : null;

  /* Export builders */
  const rpRows = (kind: string): Array<Array<string | number>> => {
    if (kind === "attendance")
      return [
        ["Class", "Days Marked", "Attendance %", "Present", "Late", "Leave", "Absent", "Below 85%"],
        ...attSummary.rows.map((x) => [x.c, x.days, x.pct != null ? `${x.pct}%` : "—", x.present, x.late, x.leave, x.absent, x.low]),
      ];
    if (kind === "fees")
      return [
        ["Class", "Billed", "Collected", "Outstanding", "Defaulters"],
        ...feeRows.map(([c, o]) => [c, o.billed, o.got, o.bal, o.def.size]),
        [],
        ["Defaulter", "Admission no.", "Class", "Overdue challans", "Overdue amount"],
        ...defs.map((d) => [d.s.name, d.s.id, d.s.className, d.n, d.amt]),
      ];
    if (kind === "expenses")
      return [
        ["Date", "Category", "Description", "Status", "Amount (PKR)"],
        ...ex.map((x) => [x.date, x.category, x.title, x.status, x.amountPKR]),
      ];
    if (kind === "complaints")
      return [
        ["ID", "Date", "From", "Type", "Subject", "Status"],
        ...C.map((c) => [c.id, c.date, c.reporterName, c.type, c.subject, c.status]),
      ];
    return [];
  };

  const exportCsv = () => dlCSV(`school-${tab}-report-${tab === "attendance" ? attMonth : rpPer}.csv`, rpRows(tab));

  // Figures for the open report only.
  const ready = v.dataStatus === "ready";
  const cash = (n: number) => (ready ? money(n) : "—");
  const figures: Record<ReportTab, Array<[label: string, value: string, sub: string]>> = {
    fees: [
      ["Billed", cash(totalBilled), perLbl],
      ["Collected", cash(totalCollected), collectionRate !== null ? `${collectionRate}% of billed` : "Nothing billed"],
      ["Outstanding", cash(totalOutstanding), "Still to be paid"],
      ["Defaulters", String(defs.length), "Students with overdue challans"],
    ],
    attendance: [
      ["Attendance rate", r1(attSummary.overallPct), attLoading ? "Loading register…" : monthLabel(attMonth)],
      ["Absent", String(attSummary.totalAbsent), monthLabel(attMonth)],
      ["Late", String(attSummary.totalLate), monthLabel(attMonth)],
      ["Below 85%", String(attSummary.totalLow), "Students to follow up"],
    ],
    expenses: [
      ["Running costs", cash(opex), perLbl],
      ["Campus assets", cash(assetTotal), `${v.assets.length} asset group${v.assets.length === 1 ? "" : "s"}`],
      ["Expense records", String(ex.length), perLbl],
    ],
    complaints: [
      ["Received", String(C.length), perLbl],
      ["Resolved", String(resolvedCount), resRate !== null ? `${resRate}% of received` : "Nothing received"],
      ["Still open", String(openCount), "Waiting for a reply"],
    ],
  };

  /* Charts: one over time or by group, one share-of-total, for the open report. */
  type ChartDef = { icon: string; tone: string; title: string; sub: string; svg: string | null; empty: string; legend?: string[] };
  const chart = (c: ChartDef) => (
    <div className="card">
      <CardHead icon={c.icon} tone={c.tone} title={c.title} sub={c.sub} />
      <div className="card-body">
        {c.svg === null ? (
          <div className="empty-row">{c.empty}</div>
        ) : (
          <>
            <Chart svg={c.svg} />
            {c.legend ? (
              <div className="ch-legend">
                {c.legend.map((name, i) => (
                  <span key={name}>
                    <i style={{ background: i ? SER.b : SER.a }} />
                    {name}
                  </span>
                ))}
              </div>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
  const columns = (labels: string[], names: string[], data: number[][], fmt: (n: number) => string, tick: (n: number) => string, int: boolean, aria: string) =>
    data.some((d) => d.some(Boolean))
      ? colChart({
          w: 760,
          labels,
          series: names.map((name, i) => ({ name, color: i ? SER.b : SER.a, data: data[i]! })),
          stacked: true,
          int,
          tickFmt: tick,
          fmt,
          tips: (i) => tipAttr(labels[i]!, names.map((name, k): [string, string, string] => [k ? SER.b : SER.a, name, fmt(data[k]![i]!)])),
          aria,
        })
      : null;
  const TINTS = [SER.a, SER.b, "var(--amber)", "var(--rose)", "var(--border-2)"];
  const share = (segs: Array<[name: string, value: number, color?: string]>, center: string | number, sub: string, aria: string, fmt?: (n: number) => string) =>
    segs.some(([, value]) => value)
      ? donutChart(segs.map(([name, value, color], i) => ({ name, value, color: color ?? TINTS[i]! })), center, sub, aria, 148, fmt)
      : null;

  const grades = [...new Set(feeRows.map(([c]) => c.split("-")[0]!.trim()))];
  const gradeSum = (key: "got" | "bal") => grades.map((g) => feeRows.filter(([c]) => c.split("-")[0]!.trim() === g).reduce((a, [, o]) => a + o[key], 0));
  const paidN = ch.filter((c) => cBal(c) <= 0).length;
  const overdueN = ch.filter(isOverdue).length;
  const partN = ch.filter((c) => cBal(c) > 0 && c.paid > 0 && !isOverdue(c)).length;

  const dayMap: Record<string, { ok: number; total: number }> = {};
  const known = new Set(students.flatMap((s) => [s.id, s.dbId]));
  for (const r of attRows) {
    if (!known.has(r.admissionNo) && !known.has(r.studentId)) continue;
    const d = (dayMap[r.date] ||= { ok: 0, total: 0 });
    d.total++;
    if (r.status !== "Absent") d.ok++;
  }
  const days = Object.keys(dayMap).sort();
  const marksOf = (k: "present" | "late" | "leave" | "absent") => attSummary.rows.reduce((a, x) => a + x[k], 0);

  const sixMonths: string[] = [];
  for (let m = attMonth; sixMonths.length < 6; ) {
    sixMonths.unshift(m);
    const [y, n] = m.split("-").map(Number) as [number, number];
    m = n === 1 ? `${y - 1}-12` : `${y}-${String(n - 1).padStart(2, "0")}`;
  }
  const spend = sixMonths.map((m) => v.expenses.filter((x) => x.date.startsWith(m)).reduce((a, x) => a + x.amountPKR, 0));
  const topCats = expenseCats.slice(0, 4).map(([name, o]): [string, number] => [name, o.amt]);
  const otherCats = expenseCats.slice(4).reduce((a, [, o]) => a + o.amt, 0);

  const count = (n: number) => String(n);
  const charts: Record<ReportTab, { main: ChartDef; split: ChartDef }> = {
    fees: {
      main: { icon: "chart", tone: "t-green", title: "Collection by Class", sub: `${perLbl} · PKR`, empty: "No fee challans in this period.", legend: ["Collected", "Outstanding"], svg: columns(grades.map((g) => g.replace(/^Class /, "")), ["Collected", "Outstanding"], [gradeSum("got"), gradeSum("bal")], usd, kTick, false, "Fees collected and outstanding by class") },
      split: { icon: "card", tone: "t-blue", title: "Challan Status", sub: perLbl, empty: "No fee challans in this period.", svg: share([["Paid", paidN, "var(--green)"], ["Partly paid", partN, "var(--amber)"], ["Not yet due", ch.length - paidN - partN - overdueN, "var(--border-2)"], ["Overdue", overdueN, "var(--rose)"]], ch.length, "challans", "Fee challans by status") },
    },
    attendance: {
      main: { icon: "chart", tone: "t-green", title: "Daily Attendance", sub: `${monthLabel(attMonth)} · % present or late`, empty: "No attendance marked in this month.", svg: columns(days.map((d) => String(+d.slice(8))), ["Attendance"], [days.map((d) => Math.round((dayMap[d]!.ok / dayMap[d]!.total) * 100))], (n) => `${n}%`, (n) => `${n}%`, true, "Attendance percentage by day") },
      split: { icon: "check", tone: "t-blue", title: "Attendance Split", sub: monthLabel(attMonth), empty: "No attendance marked in this month.", svg: share([["Present", marksOf("present"), "var(--green)"], ["Late", marksOf("late"), "var(--amber)"], ["Leave", marksOf("leave"), "var(--border-2)"], ["Absent", marksOf("absent"), "var(--rose)"]], r1(attSummary.overallPct), "attendance", "Attendance marks by status") },
    },
    expenses: {
      main: { icon: "chart", tone: "t-amber", title: "Running Costs Trend", sub: `6 months to ${monthLabel(attMonth)} · PKR`, empty: "No expenses in these months.", svg: columns(sixMonths.map((m) => monthLabel(m)), ["Running costs"], [spend], usd, kTick, false, "Running costs by month") },
      split: { icon: "receipt", tone: "t-blue", title: "By Category", sub: perLbl, empty: "No expenses in this period.", svg: share([...topCats, ...(otherCats ? [["Other", otherCats] as [string, number]] : [])], expenseCats.length, expenseCats.length === 1 ? "category" : "categories", "Running costs by category", kTick) },
    },
    complaints: {
      main: { icon: "chart", tone: "t-blue", title: "By Type", sub: perLbl, empty: "Nothing received in this period.", legend: ["Resolved", "Still open"], svg: columns(kCat.map(([c]) => c), ["Resolved", "Still open"], [kCat.map(([, o]) => o.res), kCat.map(([, o]) => o.open)], count, count, true, "Complaints and feedback by type") },
      split: { icon: "inbox", tone: "t-red", title: "By Status", sub: perLbl, empty: "Nothing received in this period.", svg: share([["Resolved", resolvedCount, "var(--green)"], ["In review", C.filter((c) => c.status === "In Review").length, "var(--amber)"], ["Open", openCount - C.filter((c) => c.status === "In Review").length, "var(--rose)"]], C.length, "received", "Complaints by status") },
    },
  };

  return (
    <>
      <AdHead
        school={v.school}
        campus={v.campusName}
        title="School Reports"
        sub="Fees, attendance, spending and feedback."
        actions={
          <button type="button" className="btn" disabled={!enabledTabs.length} onClick={exportCsv}>
            <Icon name="download" size={14} />
            Export
          </button>
        }
      />

      {!enabledTabs.length ? (
        <EmptyState
          icon="toggle"
          title="No report modules enabled"
          text="Attendance, fees, expenses and complaints are all turned off for this school."
        />
      ) : (
        <>
          <div className="pg-tabs">
            <Segx cur={tab} onPick={(x) => setActiveTab(x as ReportTab)} opts={enabledTabs.map((t) => [t.id, t.label])} />
          </div>
          <div className="pg-filters mb">
            <DateWrap
              type="month"
              title="Pick the report month and year"
              ariaLabel="Report month"
              width={200}
              value={rpPer === "session" ? "" : rpPer}
              label={rpPer === "session" ? "Full session" : monthLabel(rpPer)}
              onChange={(x) => setUi({ rpPer: x || "session" })}
            />
          </div>
          <div className="stats mb">
            {figures[tab].map(([label, value, sub]) => (
              <AdStat key={label} label={label} value={value} sub={sub} />
            ))}
          </div>

          <div className="ad-ov-main mb">
            {chart(charts[tab].main)}
            {chart(charts[tab].split)}
          </div>

          {/* Active Report Section */}
          {tab === "fees" ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <div className="card">
                <CardHead
                  icon="wallet"
                  tone="t-blue"
                  title="Fee Collection by Class"
                  sub={perLbl}
                />
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Class &amp; Section</th>
                        <th className="r">Billed</th>
                        <th className="r">Collected</th>
                        <th className="r">Outstanding</th>
                        <th>Collection Rate</th>
                        <th className="r">Defaulters</th>
                      </tr>
                    </thead>
                    <tbody>
                      {feeRows.length ? (
                        feeRows.map(([c, o]) => {
                          const rate = o.billed > 0 ? Math.round((o.got / o.billed) * 100) : 0;
                          return (
                            <tr key={c}>
                              <td className="strong">{c}</td>
                              <td className="r mono">{money(o.billed)}</td>
                              <td className="r mono">{money(o.got)}</td>
                              <td className="r mono">{money(o.bal)}</td>
                              <td>
                                <div className="rp-bar">
                                  <span className="trk">
                                    <span style={{ width: `${rate}%`, background: rate >= 85 ? "var(--emerald)" : rate >= 60 ? "var(--amber)" : "var(--rose)" }} />
                                  </span>
                                  <b>{rate}%</b>
                                </div>
                              </td>
                              <td className="r mono">
                                {o.def.size ? <AdBadge t={String(o.def.size)} kind="red" /> : "0"}
                              </td>
                            </tr>
                          );
                        })
                      ) : (
                        <tr>
                          <td colSpan={6}>
                            <div className="empty-row">No fee challans recorded for {perLbl}.</div>
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="card">
                <CardHead
                  icon="alert"
                  tone="t-red"
                  title="Overdue Accounts"
                  sub={
                    defs.length
                      ? `${defs.length} student${defs.length === 1 ? "" : "s"} with overdue challans in ${perLbl}`
                      : `No overdue challans in ${perLbl}`
                  }
                />
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Student</th>
                        <th>Class</th>
                        <th className="r">Overdue Challans</th>
                        <th className="r">Overdue Amount</th>
                        <th className="r">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {defs.length ? (
                        defs.map((d) => (
                          <tr key={d.s.id}>
                            <td>
                              <Person name={d.s.name} sub={d.s.id} />
                            </td>
                            <td className="sm">{d.s.className}</td>
                            <td className="r mono">{d.n}</td>
                            <td className="r mono" style={{ fontWeight: 600 }}>
                              {money(d.amt)}
                            </td>
                            <td className="r">
                              <button
                                type="button"
                                className="btn btn-sm btn-ghost" title="View profile" aria-label="View profile"
                                onClick={() => open({ kind: "student", id: d.s.id })}
                              ><Icon name="eye" size={14} /></button>
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={5}>
                            <div className="empty-row">All challans in this period are settled or within due date.</div>
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : tab === "attendance" ? (
            <div className="card">
              <CardHead
                icon="check"
                tone="t-green"
                title="Class Attendance Summary"
                sub={monthLabel(attMonth)}
              />
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Class &amp; Section</th>
                      <th className="r">Days Marked</th>
                      <th>Attendance Rate</th>
                      <th className="r">Present</th>
                      <th className="r">Late</th>
                      <th className="r">Leave</th>
                      <th className="r">Absent</th>
                      <th className="r">Below 85%</th>
                    </tr>
                  </thead>
                  <tbody>
                    {attSummary.rows.length ? (
                      attSummary.rows.map((x) => (
                        <tr key={x.c}>
                          <td className="strong">{x.c}</td>
                          <td className="r mono">{x.days}</td>
                          <td>
                            {x.pct !== null ? (
                              <div className="rp-bar">
                                <span className="trk">
                                  <span
                                    style={{
                                      width: `${x.pct}%`,
                                      background:
                                        x.pct >= 90 ? "var(--emerald)" : x.pct >= 85 ? "var(--amber)" : "var(--rose)",
                                    }}
                                  />
                                </span>
                                <b>{r1(x.pct)}</b>
                              </div>
                            ) : (
                              <span className="muted">Not marked</span>
                            )}
                          </td>
                          <td className="r mono">{x.present}</td>
                          <td className="r mono">{x.late}</td>
                          <td className="r mono">{x.leave}</td>
                          <td className="r mono">{x.absent}</td>
                          <td className="r mono">
                            {x.low ? <AdBadge t={String(x.low)} kind="amber" /> : "0"}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={8}>
                          <div className="empty-row">No classes configured yet.</div>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : tab === "expenses" ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <div className="card">
                <CardHead
                  icon="receipt"
                  tone="t-amber"
                  title="Operating Expenses by Category"
                  sub={perLbl}
                />
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Category</th>
                        <th className="r">Entries</th>
                        <th className="r">Amount</th>
                        <th className="r">Share of running costs</th>
                      </tr>
                    </thead>
                    <tbody>
                      {expenseCats.length ? (
                        expenseCats.map(([c, o]) => (
                          <tr key={c}>
                            <td className="strong">{c}</td>
                            <td className="r mono">{o.n}</td>
                            <td className="r mono">{money(o.amt)}</td>
                            <td className="r mono">{opex ? `${Math.round((o.amt / opex) * 100)}%` : "0%"}</td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={4}>
                            <div className="empty-row">No operating expenses recorded in {perLbl}.</div>
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="card">
                <CardHead
                  icon="box"
                  tone="t-navy"
                  title="Campus Asset Register"
                  sub="Everything registered for this campus"
                />
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Asset</th>
                        <th>Category</th>
                        <th className="r">Quantity</th>
                        <th className="r">Unit Value</th>
                        <th className="r">Total Value</th>
                        <th>Condition</th>
                      </tr>
                    </thead>
                    <tbody>
                      {v.assets.length ? (
                        v.assets.map((a) => (
                          <tr key={a.id}>
                            <td className="strong">{a.name}</td>
                            <td className="sm">{a.category}</td>
                            <td className="r mono">{a.qty}</td>
                            <td className="r mono">{money(a.valuePKR)}</td>
                            <td className="r mono" style={{ fontWeight: 600 }}>
                              {money(a.qty * a.valuePKR)}
                            </td>
                            <td>
                              <AdBadge
                                t={a.condition}
                                kind={a.condition === "Good" ? "green" : "amber"}
                              />
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={6}>
                            <div className="empty-row">No campus assets registered yet.</div>
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              {C.length ? (
                <div className="card">
                  <CardHead
                    icon="message"
                    tone="t-blue"
                    title="Submissions in Period"
                    sub={`Click any item to review or respond`}
                  />
                  <div className="table-wrap">
                    <table className="table">
                      <thead>
                        <tr>
                          <th>Date</th>
                          <th>From</th>
                          <th>Type</th>
                          <th>Subject</th>
                          <th>Status</th>
                          <th className="r">Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {C.map((item) => (
                          <tr key={item.id}>
                            <td className="sm mono">{fdate(item.date)}</td>
                            <td className="sm">
                              {item.reporterName} <span className="muted">({item.reporterRole})</span>
                            </td>
                            <td className="sm">{item.type}</td>
                            <td className="strong">{item.subject}</td>
                            <td>
                              <AdBadge
                                t={item.status}
                                kind={item.status === "Resolved" ? "green" : item.status === "In Review" ? "amber" : "red"}
                              />
                            </td>
                            <td className="r">
                              <button
                                type="button"
                                className="btn btn-sm btn-ghost" title="Review" aria-label="Review"
                                onClick={() => open({ kind: "complaint", id: item.id })}
                              ><Icon name="eye" size={14} /></button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </>
      )}
    </>
  );
}
