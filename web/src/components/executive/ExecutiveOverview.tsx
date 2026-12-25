"use client";

import { sessionWeek } from "@/lib/config/demoDate";
import { isSupabaseConfigured } from "@/lib/supabase/env";

/** Exact port of design P['gp-overview'] (executive-principal-locked.html, final definition). */

import { curMon, curMonth, curMonYear, thisMonth } from "@/lib/config/months";
import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth/AuthProvider";
import { useExecutive, useGpCampuses } from "@/lib/services/executiveStore";
import { getAppToday } from "@/lib/services/authService";
import { useLiveSession, withLiveSession } from "@/lib/supabase/useLiveSessionName";
import { DEFAULT_SESSION } from "@/lib/services/mockData";
import { Icon } from "@/components/design/Icon";
import { Chart, Tween } from "@/components/design/kit";
import { SER, colChart, fdate, tipAttr, tipHTML, usd } from "@/lib/design/charts";
import { avatarTone, initials } from "@/lib/design/markup";
import { designToast } from "@/lib/design/toasts";
import { pctOf, CTONE, campusScore, campusScoreTip, cvRate, cvSpend, cvToday } from "@/lib/services/executiveCampus";
import { ExportBtn, GpStat, Segx, WEEKDAY, greet, kTick } from "@/components/executive/gpKit";
import { OverviewTrends } from "@/components/executive/OverviewTrends";
import { SyllabusProgressCard } from "@/components/executive/SyllabusProgressCard";
import { ExportCampusesModal } from "@/components/executive/ExecutiveOverlays";

/** Short campus label for charts (design c.name.replace(/ Campus$/, '')). */
export const shortName = (n: string) => n.replace(/ Campus$/, "").replace(/^Campus \d+ — /, "");

const SESSIONS: Array<{ id: string; tag: string; tone: string; desc: string }> = [
  { id: "2026–27", tag: "Active", tone: "b-green", desc: "Current academic year" },
  { id: "2025–26", tag: "Archive", tone: "b-gray", desc: "Completed academic year" },
  { id: "2027–28", tag: "Upcoming", tone: "b-blue", desc: "Next academic year" },
];

export function ExecutiveOverview() {
  const router = useRouter();
  const { session, activeSchool } = useAuth();
  const { setUi, sessionName, setSessionName, staff, payroll } = useExecutive();
  const { C, V, sfeat } = useGpCampuses();
  const [exportOpen, setExportOpen] = useState(false);
  const [sessOpen, setSessOpen] = useState(false);
  const [rankView, setRankView] = useState("top");
  const sessRef = useRef<HTMLDivElement | null>(null);
  const school = activeSchool?.name ?? "";
  const principal = session?.user.name ?? "";

  useEffect(() => {
    if (!sessOpen) return;
    const onDown = (e: MouseEvent) => {
      if (sessRef.current && !sessRef.current.contains(e.target as Node)) setSessOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSessOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [sessOpen]);

  // With a database the running session may not be one of the design's three: list it as the active one.
  const sessions = SESSIONS.some((x) => x.id === sessionName) ? SESSIONS : [{ id: sessionName, tag: "Active", tone: "b-green", desc: "Current academic year" }];
  const curSession = sessions.find((x) => x.id === sessionName) ?? sessions[0]!;

  const sum = (f: (v: (typeof V)[number]) => number) => V.reduce((a, v) => a + f(v), 0);
  const stu = sum((v) => v.students), secs = sum((v) => v.sections), staffTotal = sum((v) => v.staff);
  const pres = sum((v) => v.att.present), mk = sum((v) => v.att.marked), un = sum((v) => v.att.unmarked);
  const billed = sum((v) => v.fees.billed), got = sum((v) => v.fees.collected);
  const openCf = sum((v) => v.complaints.filter((x) => x.status !== "Resolved").length);
  const totSpend = sum((v) => cvSpend(v, "OpEx")) + sum((v) => cvSpend(v, "CapEx"));
  const today = getAppToday();
  const monthPrefix = today.slice(0, 7);
  const monthSpend = (t: "OpEx" | "CapEx") => sum((v) => v.expenses.filter((x) => x.type === t && x.date.startsWith(monthPrefix)).reduce((a, x) => a + x.amount, 0));
  const curPayroll = payroll.filter((p) => p.month === monthPrefix).reduce((a, p) => a + p.amount, 0);
  const curOp = monthSpend("OpEx"), curCap = monthSpend("CapEx"), curSpend = curOp + curCap;
  const go = (href: string) => router.push(href);
  const inspect = (id: string) => {
    setUi({ gpCampus: id, gpCampusOpen: true, gpCampusSub: null, gpStuCls: "all" });
    router.push("/owner/campuses");
  };

  const short = C.map((c) => shortName(c.name));
  const op = V.map((v) => cvSpend(v, "OpEx")), cx = V.map((v) => cvSpend(v, "CapEx"));

  const perfList = C.map((c, idx) => {
    const v = V[idx]!;
    const s = campusScore(v);
    const gaps: string[] = [], strengths: string[] = [];
    if (s.hasAtt && s.att < 90) gaps.push(`Attendance ${s.att}%`);
    if (s.hasFee && s.fee < 80) gaps.push(`Fee collection ${s.fee}%`);
    if (s.acad !== null && s.acad < 75) gaps.push(`Academic avg ${s.acad}%`);
    if (s.open >= 2) gaps.push(`${s.open} open issues`);
    if (s.att >= 92) strengths.push(`Attendance ${s.att}%`);
    if (s.fee >= 85) strengths.push(`Collection ${s.fee}%`);
    if (s.acad !== null && s.acad >= 78) strengths.push(`Academics ${s.acad}%`);
    return { c, idx, ...s, gaps, strengths };
  }).sort((a, b) => Number(a.noData) - Number(b.noData) || b.score - a.score);
  // A long school shows 5 rows only: the best, or the weakest first (owner, 2026-12-25). Ranks stay school-wide.
  const longRank = perfList.length > 5;
  const ranked = perfList.map((p, rank) => ({ p, rank }));
  const weakest = ranked.filter((x) => !x.p.noData).reverse();
  const rankRows = !longRank ? ranked : (rankView === "attention" ? weakest : ranked).slice(0, 5);
  const scored = perfList.filter((p) => !p.noData);

  const ss = withLiveSession(DEFAULT_SESSION, useLiveSession());
  const { wk, totWk } = sessionWeek(ss.startDate, ss.endDate, today);
  const dow = new Date(`${today}T00:00:00Z`).getUTCDay();

  return (
    <>
      <div className="page-head">
        <div>
          <div className="crumbs">
            {school}
            <span>/</span>All Campuses<span>/</span>School Owner
          </div>
          <h1>
            {greet()}, {principal}
          </h1>
          <p>{C.length === 1 ? `Everything happening at ${school}, at a glance.` : `Everything happening across all ${C.length} ${school} campuses, at a glance.`}</p>
          <span className="greet-date">
            <Icon name="calendar" size={13} />
            {WEEKDAY[dow]}, {fdate(today)} · Week {wk} of {totWk} · {ss.term}
          </span>
        </div>
        <div className="page-actions" style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <ExportBtn onClick={() => setExportOpen(true)} />
          <div className="menu-wrap" ref={sessRef}>
            <button
              type="button"
              className="btn"
              aria-label="Switch academic session"
              aria-expanded={sessOpen}
              aria-haspopup="menu"
              onClick={() => setSessOpen((o) => !o)}
            >
              <Icon name="calendar" size={14} />
              <span>Session {curSession.id}</span>
              <span className={`badge ${curSession.tone}`} style={{ height: 20, fontSize: 11, padding: "0 7px" }}>
                {curSession.tag}
              </span>
              <Icon name="chevron" size={14} />
            </button>
            <div className={`menu${sessOpen ? " open" : ""}`} role="menu" style={{ minWidth: 240 }}>
              <div className="menu-label">Academic Session</div>
              {sessions.map((item) => {
                const on = item.id === curSession.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="menuitem"
                    className={`menu-item${on ? " on" : ""}`}
                    onClick={() => {
                      setSessionName(item.id);
                      setSessOpen(false);
                      designToast("Academic session switched.", "info", `Now viewing Session ${item.id} across ${school}.`);
                    }}
                  >
                    <span style={{ minWidth: 0, flex: 1 }}>
                      <span className="mi-t" style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
                        Session {item.id}
                        <span className={`badge ${item.tone}`} style={{ height: 19, fontSize: 10.5, padding: "0 6px" }}>
                          {item.tag}
                        </span>
                      </span>
                      <br />
                      <span className="mi-s">{item.desc}</span>
                    </span>
                    {on ? (
                      <span className="tick">
                        <Icon name="tick" size={14} />
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      <div className="stats stats-4">
        <button type="button" className="sg-stat-click" onClick={() => go("/owner/campuses")} title="Open Campus Selector">
          <GpStat label="Total campuses" value={<Tween k="gp-camp" val={C.length} />} sub={`${C.filter((c) => c.status === "Active").length} active · ${secs} sections`} />
        </button>
        <button type="button" className="sg-stat-click" onClick={() => go("/owner/campuses")} title="View students by campus">
          <GpStat label="Total students" value={<Tween k="gp-stu" val={stu} />} sub={`Across ${C.length} ${C.length === 1 ? "campus" : "campuses"} · ${secs} sections`} />
        </button>
        <button type="button" className="sg-stat-click" onClick={() => go("/owner/staff")} title="Open Staff Directory">
          <GpStat label="Total staff" value={<Tween k="gp-staff" val={staffTotal} />} sub="Admins, Accountants & Teachers" />
        </button>
        {sfeat("fees") ? (
          <button type="button" className="sg-stat-click" onClick={() => { setUi({ gpFinView: "fees", gpFinMon: thisMonth(), gpFinCamp: "all", gpFinType: "all" }); go("/owner/finance"); }} title="Open Fees & Expenses">
            <GpStat label={`${curMonYear()} fee revenue`} value={usd(got)} sub={`${billed ? pctOf(got, billed) : 0}% of ${usd(billed)} billed this month`} />
          </button>
        ) : null}
        {sfeat("expenses") ? (
          <button type="button" className="sg-stat-click" onClick={() => { setUi({ gpFinView: "expenses", gpFinMon: thisMonth(), gpFinCamp: "all", gpFinType: "all" }); go("/owner/finance"); }} title="Open Current Month Expenses">
            <GpStat label={`${curMonYear()} expenses`} value={usd(curSpend)} sub={`Running ${usd(curOp)} · One-time ${usd(curCap)} · Session ${usd(totSpend)}`} />
          </button>
        ) : null}
        {sfeat("fees") ? (
          <button type="button" className="sg-stat-click" onClick={() => { setUi({ gpFinView: "fees", gpFinMon: thisMonth(), gpFinCamp: "all", gpFinType: "all" }); go("/owner/finance"); }} title={`View ${curMonYear()} Net Surplus`}>
            <GpStat label={`${curMonYear()} net surplus`} value={usd(got - curSpend - curPayroll)} sub={isSupabaseConfigured() ? `${curMon()} revenue minus expenses ${usd(curSpend)} and payroll ${usd(curPayroll)}` : `${curMon()} revenue minus ${curMon()} expenses`} />
          </button>
        ) : null}
        {sfeat("attendance") ? (
          <button type="button" className="sg-stat-click" onClick={() => { setUi({ gpOpsView: "students", gpOpsCamp: "all" }); go("/owner/ops"); }} title={isSupabaseConfigured() ? "Open Attendance" : "Open Attendance & Issues"}>
            <GpStat label="Attendance today" value={mk ? pctOf(pres, mk, 1) + "%" : "—"} sub={`${pres} of ${mk} present · ${un} unmarked`} />
          </button>
        ) : null}
        {sfeat("complaints") ? (
          <button type="button" className="sg-stat-click" onClick={() => { if (isSupabaseConfigured()) { setUi({ cfType: "all", cfCamp: "all", cfStat: "open", cfQ: "" }); return go("/owner/complaints"); } setUi({ gpOpsView: "issues", gpOpsTab: "all", gpOpsCamp: "all", gpOpsStat: "open", gpOpsQ: "" }); go("/owner/ops"); }} title={isSupabaseConfigured() ? "Open Complaints And Feedback" : "Open Attendance & Issues"}>
            <GpStat label="Open issues" value={<Tween k="gp-cf" val={openCf} />} sub={`Complaints & feedback across ${C.length} ${C.length === 1 ? "campus" : "campuses"}`} />
          </button>
        ) : null}
      </div>

      {isSupabaseConfigured() ? (
        <OverviewTrends items={C.map((c, i) => ({ name: shortName(c.name), v: V[i]! }))} fees={sfeat("fees")} attendance={sfeat("attendance")} expenses={sfeat("expenses")} />
      ) : sfeat("fees") || sfeat("attendance") || sfeat("expenses") ? (
        <div className="grid-3 mb gp-charts">
          {sfeat("fees") ? (
            <div className="card">
              <div className="card-head">
                <div>
                  <h3>
                    <span className="h-ic t-green">
                      <Icon name="wallet" size={15} />
                    </span>
                    {curMonYear()} Fee Revenue By Campus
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
                    labels: short,
                    series: [
                      { name: "Billed", color: SER.b, data: V.map((v) => v.fees.billed) },
                      { name: "Collected", color: SER.a, data: V.map((v) => v.fees.collected) },
                    ],
                    fmt: usd,
                    tickFmt: kTick,
                    tips: (i) => tipAttr(C[i]!.name, [[SER.b, "Billed", usd(V[i]!.fees.billed)], [SER.a, "Collected", usd(V[i]!.fees.collected)], ["", "Collection rate", cvRate(V[i]!) + "%"]]),
                    aria: `${curMonth()} fee billed and collected by campus`,
                  })}
                />
              </div>
            </div>
          ) : null}
          {sfeat("attendance") ? (
            <div className="card">
              <div className="card-head">
                <div>
                  <h3>
                    <span className="h-ic t-blue">
                      <Icon name="check" size={15} />
                    </span>
                    Term Attendance By Campus
                  </h3>
                  <p>{isSupabaseConfigured() ? "All recorded days · marker = 90% target" : "Since 01 Oct · marker = 90% target"}</p>
                </div>
              </div>
              <div className="card-body">
                <div className="gp-bars">
                  {C.map((c, i) => {
                    const p = V[i]!.att.term, t = cvToday(V[i]!);
                    return (
                      <div
                        key={c.id}
                        className="gp-bar-row"
                        data-tip={tipHTML(c.name, [["", "Term attendance", p != null ? p + "%" : "—"], ["", "Today", t != null ? t + "%" : "Not marked"]])}
                      >
                        <span className="gb-l">{short[i]}</span>
                        <span className="gb-track">
                          <span className={`gb-fill ${p != null && p < 90 ? "warn" : ""}`} style={{ width: `${p || 0}%` }} />
                          <i className="gb-target" style={{ left: "90%" }} />
                        </span>
                        <b className="gb-v">{p != null ? p + "%" : "—"}</b>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : null}
          {sfeat("expenses") ? (
            <div className="card">
              <div className="card-head">
                <div>
                  <h3>
                    <span className="h-ic t-amber">
                      <Icon name="receipt" size={15} />
                    </span>
                    Expenses By Campus
                  </h3>
                  <p>Session spending in PKR</p>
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
                <Chart
                  svg={colChart({
                    labels: short,
                    series: [
                      { name: "Running costs", color: SER.a, data: op },
                      { name: "One-time purchases", color: SER.b, data: cx },
                    ],
                    stacked: true,
                    fmt: usd,
                    tickFmt: kTick,
                    tips: (i) => tipAttr(C[i]!.name, [[SER.a, "Running costs", usd(op[i]!)], [SER.b, "One-time purchases", usd(cx[i]!)], ["", "Total", usd(op[i]! + cx[i]!)]]),
                    aria: "Spending by campus, operating and capital stacked",
                  })}
                />
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="card mb">
        <div className="card-head" style={{ flexWrap: "wrap", gap: 10 }}>
          <div>
            <h3>
              <span className="h-ic t-green">
                <Icon name="award" size={15} />
              </span>
              Campus Performance Ranking
            </h3>
            <p>Composite score based on attendance, fee collection, academics, and open issues</p>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {scored[0] ? (
              <span className="pill st-Active" style={{ height: 24, fontSize: "11.5px" }}>
                Top: {scored[0].c.name} ({scored[0].score}/100)
              </span>
            ) : null}
            {scored.length > 1 ? (
              <span className={`pill ${scored[scored.length - 1]!.standingCls}`} style={{ height: 24, fontSize: "11.5px" }}>
                Lagging: {scored[scored.length - 1]!.c.name} ({scored[scored.length - 1]!.score}/100)
              </span>
            ) : null}
          </div>
        </div>
        {isSupabaseConfigured() && perfList.length > 1 ? (
          <div className="row" style={{ gap: 8, flexWrap: "wrap", padding: "12px 18px 0" }}>
            {[...new Set(perfList.map((p) => p.standingLbl))].map((l) => (
              <span key={l} className={`pill ${perfList.find((p) => p.standingLbl === l)!.standingCls}`} style={{ height: 24, fontSize: "11.5px" }}>
                {perfList.filter((p) => p.standingLbl === l).length} {l}
              </span>
            ))}
          </div>
        ) : null}
        {longRank ? (
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap", padding: "12px 18px 0" }}>
            <Segx opts={[["top", "Top 5"], ["attention", "Needs Attention"]]} cur={rankView} onPick={setRankView} />
            <button type="button" className="btn btn-sm" onClick={() => { setUi({ gpCampusOpen: false, gpCampusSub: null }); router.push("/owner/campuses"); }}>
              View All {perfList.length} Campuses
            </button>
          </div>
        ) : null}
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Rank</th>
                <th>Campus</th>
                <th>Performance Score</th>
                <th>Strengths / Gaps</th>
                <th>Standing</th>
                <th className="r">Action</th>
              </tr>
            </thead>
            <tbody>
              {!rankRows.length ? (
                <tr>
                  <td colSpan={6} className="muted">No campus has attendance, fee or result data to compare yet.</td>
                </tr>
              ) : null}
              {rankRows.map(({ p, rank }) => (
                <tr key={p.c.id}>
                  <td>
                    <span className="strong mono">#{rank + 1}</span>
                  </td>
                  <td>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <div style={{ minWidth: 130 }}>
                        <div className="strong">{p.c.name}</div>
                        <div className="sm muted">{p.c.head}</div>
                      </div>
                    </div>
                  </td>
                  <td style={{ minWidth: 150 }}>
                    <div
                      data-tip={campusScoreTip(p.c.name, p)}
                      style={{ display: "flex", alignItems: "center", gap: 10, cursor: "help" }}
                    >
                      <div style={{ flex: 1, height: 8, borderRadius: 999, background: "var(--fill)", overflow: "hidden" }}>
                        <div style={{ height: "100%", width: `${p.score}%`, background: p.barColor, borderRadius: 999 }} />
                      </div>
                      <span className="strong num">{p.noData ? "—" : `${p.score}/100`}</span>
                    </div>
                  </td>
                  <td>
                    {p.noData ? (
                      <span className="sm muted">No data yet</span>
                    ) : p.gaps.length ? (
                      <span style={{ color: "var(--red-tx)", fontSize: "12.5px" }}>Lacks: {p.gaps.join(" · ")}</span>
                    ) : (
                      <span style={{ color: "var(--green-tx)", fontSize: "12.5px" }}>Strong: {p.strengths.join(" · ") || "All metrics on target"}</span>
                    )}
                  </td>
                  <td>
                    <span className={`pill ${p.standingCls}`} style={{ height: 23, fontSize: "11.5px" }}>
                      {p.standingLbl}
                    </span>
                  </td>
                  <td className="r">
                    <button type="button" className="btn btn-sm" onClick={() => inspect(p.c.id)}>
                      Inspect
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card mb">
        <div className="card-head">
          <div>
            <h3>
              <span className="h-ic t-navy">
                <Icon name="layers" size={15} />
              </span>
              How {school} Is Organised
            </h3>
            <p>Leadership and campus structure · each campus runs its own day-to-day</p>
          </div>
        </div>
        <div className="org-body">
          <div className="org-node top">
            <span className="avatar" data-tone={avatarTone(initials(principal))}>
              {initials(principal)}
            </span>
            <span className="o-t">
              <b>{principal}</b>
              <span>School Owner · All {C.length} Campuses</span>
            </span>
          </div>
          <div className={`org-row ${C.length > 5 ? "many" : ""}`} style={{ ["--n" as string]: C.length }}>
            {C.map((c, i) => (
              <div className="org-col" key={c.id}>
                <button
                  className="org-node"
                  title={`Open ${c.name} staff`}
                  onClick={() => {
                    setUi({ gsCampus: c.id });
                    router.push("/owner/staff");
                  }}
                >
                  <span className="o-t">
                    <b>{c.name}</b>
                    <span>School Admin · {c.head}</span>
                  </span>
                </button>
                <div className="org-leaf">
                  <span>
                    <Icon name="wallet" size={11} />
                    <b>{staff.filter((s) => s.campus_id === c.id && s.role === "Accountant").length}</b> Accountant
                  </span>
                  <span>
                    <Icon name="book" size={11} />
                    <b>{V[i]!.teachers}</b> Teachers
                  </span>
                  <span>
                    <Icon name="users" size={11} />
                    <b>{V[i]!.students}</b> Students
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {sfeat("syllabus") ? <SyllabusProgressCard campuses={C.map((c) => ({ id: c.id, name: c.name }))} /> : null}

      <ExportCampusesModal open={exportOpen} onClose={() => setExportOpen(false)} />
    </>
  );
}
