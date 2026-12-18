"use client";

/**
 * School Admin · School Reports — clean, tabbed operational reporting workspace
 * covering Attendance, Fees & Defaulters, Expenses & Assets, and Complaints.
 */

import { designToast } from "@/lib/design/toasts";
import React, { useEffect, useMemo, useState } from "react";
import { Icon } from "@/components/design/Icon";
import { EmptyState } from "@/components/design/kit";
import { fdate, monthLabel } from "@/lib/design/charts";
import { exportPrintPDF } from "@/lib/utils/format";
import { AdBadge, AdHead, AdStat, CardHead, DateWrap, Person, Segx, dlCSV, money } from "@/components/admin/adKit";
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
  const inPer = (d: string) => rpPer === "session" || String(d || "").startsWith(rpPer);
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
    const targetMonth = rpPer === "session" ? cur : rpPer;
    let alive = true;
    setAttLoading(true);
    apiFetchStudentAttendanceMonth(targetMonth)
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
  }, [backend, attendanceOn, rpPer, cur]);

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
  const isOverdue = (c: (typeof ch)[number]) => cBal(c) > 0 && c.dueDate < today;
  const byC: Record<string, { billed: number; got: number; bal: number; def: Set<string> }> = {};
  ch.forEach((c) => {
    const s = stu(c.student_id);
    if (!s) return;
    const o = (byC[s.className] ||= { billed: 0, got: 0, bal: 0, def: new Set() });
    o.billed += cTotal(c);
    o.got += Math.min(c.paid, cTotal(c));
    o.bal += cBal(c);
    if (isOverdue(c)) o.def.add(c.student_id);
  });
  const defMap: Record<string, { amt: number; n: number }> = {};
  ch.filter(isOverdue).forEach((c) => {
    const o = (defMap[c.student_id] ||= { amt: 0, n: 0 });
    o.amt += cBal(c);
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
  const combinedSpend = opex + assetTotal;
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

  const exportCsv = (k: string) => {
    const kinds = k === "all" ? enabledTabs.map((t) => t.id) : [k];
    const rows =
      k === "all"
        ? kinds.flatMap((x, i) => [...(i ? [[]] : []), [`${x.toUpperCase()} · ${perLbl}`], ...rpRows(x)])
        : rpRows(k);
    dlCSV(`school-${k}-report-${rpPer}.csv`, rows);
  };

  const exportPdf = (kind: string, title: string) => {
    if (kind === "all") {
      let all: Array<Array<string | number>> = [];
      enabledTabs.forEach((t) => {
        const d = rpRows(t.id);
        if (d.length) all = all.concat([[`${t.label.toUpperCase()} SUMMARY`]], d, [[]]);
      });
      exportPrintPDF(title, perLbl, [""], all);
      return;
    }
    const d = rpRows(kind);
    exportPrintPDF(title, perLbl, (d[0] ?? []).map(String), d.slice(1));
  };

  const customMo = rpPer !== "session" ? rpPer : "";

  return (
    <>
      <AdHead
        school={v.school}
        campus={v.campusName}
        title="School Reports"
        sub={`Consolidated campus performance across fees, attendance, spending, and feedback for ${perLbl}.`}
        actions={
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <button type="button" className="btn" onClick={() => exportPdf("all", "School Reports — Full Summary")}>
              <Icon name="file" size={14} />
              Export All PDF
            </button>
            <button type="button" className="btn btn-primary" onClick={() => exportCsv("all")}>
              <Icon name="download" size={14} />
              Export All CSV
            </button>
          </div>
        }
      />

      {/* Executive Summary KPI Strip */}
      <div className="stats stats-4">
        <AdStat
          label="Collected"
          value={v.dataStatus === "ready" ? money(totalCollected) : "—"}
          sub={v.dataStatus !== "ready" ? (v.dataStatus === "loading" ? "Loading…" : "Could not load") : collectionRate !== null ? `${collectionRate}% of ${money(totalBilled)} billed` : "No challans in period"}
        />
        <AdStat
          label="Average attendance"
          value={r1(attSummary.overallPct)}
          sub={
            attLoading
              ? "Loading monthly register…"
              : attSummary.totalLow
                ? `${attSummary.totalLow} student${attSummary.totalLow === 1 ? "" : "s"} below 85%`
                : `Across ${v.classLabels.length} sections`
          }
        />
        <AdStat
          label="Spend this month"
          value={money(opex)}
          sub={`${ex.length} expense${ex.length === 1 ? "" : "s"} · ${money(assetTotal)} assets`}
        />
        <AdStat
          label="Resolved"
          value={resRate !== null ? `${resRate}%` : "—"}
          sub={`${resolvedCount} of ${C.length} resolved · ${openCount} open`}
        />
      </div>

      {!enabledTabs.length ? (
        <EmptyState
          icon="toggle"
          title="No report modules enabled"
          text="Attendance, fees, expenses and complaints are all turned off for this school."
        />
      ) : (
        <>
          {/* Unified Navigation & Period Filter Bar */}
          <div className="card mb">
            <div className="toolbar" style={{ flexWrap: "wrap", gap: 10 }}>
              <Segx
                cur={tab}
                onPick={(x) => setActiveTab(x as ReportTab)}
                opts={enabledTabs.map((t) => [t.id, t.label])}
              />
              <span className="grow" />
              <Segx
                cur={[cur, prev, "session"].includes(rpPer) ? rpPer : ""}
                onPick={(x) => setUi({ rpPer: x })}
                opts={[
                  [cur, monthLabel(cur)],
                  [prev, monthLabel(prev)],
                  ["session", "Full Session"],
                ]}
              />
              <DateWrap
                type="month"
                title="Select any report month"
                ariaLabel="Select report month"
                width={142}
                value={customMo}
                label={customMo ? monthLabel(customMo) : "Pick Month"}
                onChange={(x) => setUi({ rpPer: x || "session" })}
              />
            </div>
          </div>

          {/* Active Report Section */}
          {tab === "fees" ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <div className="card">
                <CardHead
                  icon="wallet"
                  tone="t-blue"
                  title="Fee Collection by Class"
                  sub={`${perLbl} · Billed ${money(totalBilled)} · Collected ${money(totalCollected)} · Outstanding ${money(totalOutstanding)}`}
                  right={
                    <div style={{ display: "flex", gap: 6 }}>
                      <button type="button" className="btn btn-sm" onClick={() => exportCsv("fees")}>
                        <Icon name="download" size={14} />
                        CSV
                      </button>
                      <button type="button" className="btn btn-sm" onClick={() => exportPdf("fees", "Fee Collection Report")}>
                        <Icon name="file" size={14} />
                        PDF
                      </button>
                    </div>
                  }
                />
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Class &amp; Section</th>
                        <th className="r">Billed</th>
                        <th className="r">Collected</th>
                        <th className="r">Outstanding</th>
                        <th className="r">Collection %</th>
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
                              <td className="r">
                                <AdBadge t={`${rate}%`} kind={rate >= 85 ? "green" : rate >= 60 ? "amber" : "red"} />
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
                                className="btn btn-sm"
                                onClick={() => open({ kind: "student", id: d.s.id })}
                              >
                                View Profile
                              </button>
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
                sub={`${rpPer === "session" ? `${monthLabel(cur)} snapshot` : perLbl} · ${attSummary.totalAbsent} absent · ${attSummary.totalLate} late · ${attSummary.totalLow} below 85%`}
                right={
                  <div style={{ display: "flex", gap: 6 }}>
                    <button type="button" className="btn btn-sm" onClick={() => exportCsv("attendance")}>
                      <Icon name="download" size={14} />
                      CSV
                    </button>
                    <button type="button" className="btn btn-sm" onClick={() => exportPdf("attendance", "Attendance Report")}>
                      <Icon name="file" size={14} />
                      PDF
                    </button>
                  </div>
                }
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
                  sub={`${ex.length} expense record${ex.length === 1 ? "" : "s"} in ${perLbl} · Operating ${money(opex)} · Campus Assets ${money(assetTotal)}`}
                  right={
                    <div style={{ display: "flex", gap: 6 }}>
                      <button type="button" className="btn btn-sm" onClick={() => exportCsv("expenses")}>
                        <Icon name="download" size={14} />
                        CSV
                      </button>
                      <button type="button" className="btn btn-sm" onClick={() => exportPdf("expenses", "Expenses Report")}>
                        <Icon name="file" size={14} />
                        PDF
                      </button>
                    </div>
                  }
                />
                {combinedSpend > 0 ? (
                  <div className="card-body" style={{ paddingBottom: 4 }}>
                    <div className="rp-split">
                      <span className="op" style={{ flex: opex || 0.0001 }}>
                        {Math.round((opex / combinedSpend) * 100)}% Running costs ({money(opex)})
                      </span>
                      <span className="cx" style={{ flex: assetTotal || 0.0001 }}>
                        {Math.round((assetTotal / combinedSpend) * 100)}% Assets ({money(assetTotal)})
                      </span>
                    </div>
                  </div>
                ) : null}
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
                  sub={`${v.assets.length} tracked asset group${v.assets.length === 1 ? "" : "s"} · Total Valuation ${money(assetTotal)}`}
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
              <div className="card">
                <CardHead
                  icon="inbox"
                  tone="t-red"
                  title="Complaints & Feedback Summary"
                  sub={`${C.length} received in ${perLbl} · ${resolvedCount} resolved · ${openCount} still open`}
                  right={
                    <div style={{ display: "flex", gap: 6 }}>
                      <button type="button" className="btn btn-sm" onClick={() => exportCsv("complaints")}>
                        <Icon name="download" size={14} />
                        CSV
                      </button>
                      <button type="button" className="btn btn-sm" onClick={() => exportPdf("complaints", "Complaints Report")}>
                        <Icon name="file" size={14} />
                        PDF
                      </button>
                    </div>
                  }
                />
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Type</th>
                        <th className="r">Received</th>
                        <th className="r">Resolved</th>
                        <th className="r">Still Open</th>
                        <th className="r">Resolution Rate</th>
                      </tr>
                    </thead>
                    <tbody>
                      {kCat.length ? (
                        kCat.map(([c, o]) => {
                          const rate = o.n ? Math.round((o.res / o.n) * 100) : 0;
                          return (
                            <tr key={c}>
                              <td className="strong">{c}</td>
                              <td className="r mono">{o.n}</td>
                              <td className="r mono">{o.res}</td>
                              <td className="r mono">
                                {o.open ? <AdBadge t={String(o.open)} kind="red" /> : "0"}
                              </td>
                              <td className="r">
                                <AdBadge t={`${rate}%`} kind={rate >= 80 ? "green" : rate >= 50 ? "amber" : "red"} />
                              </td>
                            </tr>
                          );
                        })
                      ) : (
                        <tr>
                          <td colSpan={5}>
                            <div className="empty-row">No complaints or feedback received in {perLbl}.</div>
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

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
                                className="btn btn-sm"
                                onClick={() => open({ kind: "complaint", id: item.id })}
                              >
                                Review
                              </button>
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
