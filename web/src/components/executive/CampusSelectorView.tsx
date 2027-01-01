"use client";

/**
 * Exact port of design P['gp-campus'] (executive-principal-locked.html, final definition):
 *   Level 1 — Campuses Directory (KPI cards + filterable campus table)
 *   Level 2 — one campus: top bar, hero, 6 KPI cards, 2 charts
 *   Level 3 — campus sub-pages: students, staff (CRUD), fees, expenses, attendance, results
 * Level/campus/sub state lives in the executive store `ui` (design global `ui`).
 */

import { Select } from "@/components/design/Select";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { AddCampusDrawer } from "@/components/executive/AddCampusDrawer";
import { curMon, curMonth, curMonYear, thisMonth } from "@/lib/config/months";
import React, { useEffect, useRef, useState } from "react";
import { toDbId } from "@/lib/supabase/idMap";
import { issueRef } from "@/lib/utils/issueRef";
import { useRouter } from "next/navigation";
import { useExecutive, useGpCampuses, type ExecutiveStaffMember, type ExecutiveUi, type StaffRoleLabel } from "@/lib/services/executiveStore";
import { getAppToday } from "@/lib/services/authService";
import { Icon } from "@/components/design/Icon";
import { CalendarFilter, Chart, EmptyState } from "@/components/design/kit";
import { SER, colChart, fdate, lineChart, monthLabel, tipAttr, tipHTML, usd } from "@/lib/design/charts";
import { designToast } from "@/lib/design/toasts";
import { openNote, CTONE, avgOf, pctOf, campusScore, campusScoreTip, cvOpen, cvRate, cvToday, gpGrade, type CampusView, type GpCampus } from "@/lib/services/executiveCampus";
import {
  STAFF_ATT_KIND,
  STAFF_ATT_LABEL,
  summarizeStaffAtt,
  useStaffAttendance,
  type StaffAttStatus,
} from "@/lib/services/staffAttendance";
import { ExportBtn, GpBadge, GpHead, GpStat, Person, RoleBadge, Segx, amp, fshort, kTick, pf, tblEmpty } from "@/components/executive/gpKit";
import {
  AddExpenseModal,
  EditCampusModal,
  ExportCampusesModal,
  StaffDeleteModal,
  StaffFormDrawer,
  useGuard,
  useStaffDeleteCheck,
} from "@/components/executive/ExecutiveOverlays";

type Sub = NonNullable<ExecutiveUi["gpCampusSub"]>;

export function CampusSelectorView() {
  const router = useRouter();
  const { ui, setUi, staff, sessionName, updateStaffMember } = useExecutive();
  const { C: allC, V, cfeat } = useGpCampuses();
  const guard = useGuard();
  const delCheck = useStaffDeleteCheck();
  const [exportOpen, setExportOpen] = useState(false);
  const [expenseFor, setExpenseFor] = useState<string | null>(null);
  const [editCampus, setEditCampus] = useState<GpCampus | null>(null);
  const [staffForm, setStaffForm] = useState<{ cid: string; id?: string } | null>(null);
  const [delId, setDelId] = useState<string | null>(null);
  const [addCampus, setAddCampus] = useState(false);

  // Design countUpStats(): stat values count up only when the page view opens, not on level changes.
  const levelKey = `${ui.gpCampusOpen}|${ui.gpCampusSub}`;
  const firstLevel = useRef(levelKey);
  const moved = useRef(false);
  if (levelKey !== firstLevel.current) moved.current = true;
  const noCount = moved.current;

  const explore = (id: string) => {
    setUi({ gpCampus: id, gpCampusOpen: true, gpCampusSub: null, gpStuCls: "all" });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const openSub = (k: Sub) => {
    setUi({ gpCampusSub: k });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const peopleOf = (c: GpCampus) => staff.filter((s) => s.campus_id === c.id);

  const enriched = allC.map((x, idx) => ({ x, idx, v: V[idx]!, ...campusScore(V[idx]!) }));

  const overlays = (
    <>
      <ExportCampusesModal open={exportOpen} onClose={() => setExportOpen(false)} />
      <AddExpenseModal open={expenseFor !== null} onClose={() => setExpenseFor(null)} defaultCid={expenseFor ?? undefined} />
      <EditCampusModal open={editCampus !== null} onClose={() => setEditCampus(null)} campus={editCampus} />
      <StaffFormDrawer open={staffForm !== null} onClose={() => setStaffForm(null)} cid={staffForm?.cid ?? ""} id={staffForm?.id} />
      <StaffDeleteModal open={delId !== null} onClose={() => setDelId(null)} staffId={delId} />
      {isSupabaseConfigured() ? <AddCampusDrawer open={addCampus} onClose={() => setAddCampus(false)} /> : null}
    </>
  );

  /* ---------------- LEVEL 1: All Campuses Directory ---------------- */
  if (!ui.gpCampusOpen) {
    const q = ui.gpCampQ.trim().toLowerCase(), stF = ui.gpCampSt, perfF = ui.gpCampPerf;
    const filtered = enriched.filter(
      (it) =>
        (stF === "all" || it.x.status === stF) &&
        (perfF === "all" || it.standing === perfF) &&
        (!q || `${it.x.name} ${it.x.area} ${it.x.head}`.toLowerCase().includes(q))
    );
    return (
      <>
        <GpHead
          title="Campuses Directory"
          sub={`Monitor ${allC.length === 1 ? "your campus" : `all ${allC.length} campuses`} — check progress, attendance, and revenue, then click any campus to explore charts, classes, and students.`}
          actions={
            <>
              <ExportBtn onClick={() => setExportOpen(true)} />
              {isSupabaseConfigured() ? (
                <button type="button" className="btn btn-primary" data-write="" onClick={() => guard() && setAddCampus(true)}>
                  <Icon name="plus" size={15} />
                  Add Campus
                </button>
              ) : null}
            </>
          }
        />
        <div className="card">
          <div className="card-head" style={{ flexWrap: "wrap", gap: 10 }}>
            <div>
              <h3>
                <span className="h-ic t-navy">
                  <Icon name="building" size={15} />
                </span>
                All Campuses ({filtered.length} of {allC.length})
              </h3>
              <p>Click any campus row or Explore to open campus-specific charts, classes, and students</p>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <div className="search" style={{ minWidth: 190 }}>
                <Icon name="search" size={15} />
                <input type="search" placeholder="Search campus" value={ui.gpCampQ} onChange={(e) => setUi({ gpCampQ: e.target.value })} aria-label="Search campuses" />
              </div>
              <Select className="input" style={{ width: "auto", height: 34 }} value={perfF} onChange={(e) => setUi({ gpCampPerf: e.target.value })} aria-label="Filter campus performance">
                <option value="all">All Performance</option>
                <option value="well">Performing Well</option>
                <option value="steady">Steady</option>
                <option value="attention">Needs Attention</option>
              </Select>
              <Select className="input" style={{ width: "auto", height: 34 }} value={stF} onChange={(e) => setUi({ gpCampSt: e.target.value })} aria-label="Filter campus status">
                <option value="all">All Statuses</option>
                <option value="Active">Active</option>
                <option value="Setting Up">Setting Up</option>
              </Select>
              {q || perfF !== "all" || stF !== "all" ? (
                <button type="button" className="btn btn-sm" onClick={() => setUi({ gpCampQ: "", gpCampPerf: "all", gpCampSt: "all" })}>
                  Reset
                </button>
              ) : null}
            </div>
          </div>
          <div className="table-wrap">
            <table className="table" data-campus-dir="">
              <thead>
                <tr>
                  <th>Campus And School Admin</th>
                  <th>Students</th>
                  <th>Attendance</th>
                  <th>{curMon()} Revenue (PKR)</th>
                  <th>Progress</th>
                  <th>Standing</th>
                  <th className="r">Action</th>
                </tr>
              </thead>
              <tbody>
                {filtered.length ? (
                  filtered.map((it) => (
                    <tr key={it.x.id} className="clickable" onClick={() => explore(it.x.id)}>
                      <td>
                        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                          <div>
                            <div className="strong">{it.x.name}</div>
                            <div className="sm muted">
                              {[it.x.area, it.x.head].filter(Boolean).join(" · ")}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="nw">
                        <div className="strong">{it.v.students}</div>
                        <div className="sm muted">{pf(`${it.v.sections} classes`)}</div>
                      </td>
                      <td className="nw strong">{it.v.att.term != null ? it.v.att.term + "%" : "—"}</td>
                      <td className="nw">
                        <div className="strong" style={{ color: "var(--green-tx)" }}>
                          {usd(it.v.fees.collected)}
                        </div>
                        <div className="sm muted">{it.hasFee ? `${it.fee}% collected` : "No fees billed"}</div>
                      </td>
                      <td style={{ minWidth: 130 }}>
                        <div
                          data-tip={campusScoreTip(it.x.name, it)}
                          style={{ display: "flex", alignItems: "center", gap: 8, cursor: "help" }}
                        >
                          <div style={{ flex: 1, height: 7, borderRadius: 999, background: "var(--fill)", overflow: "hidden" }}>
                            <div style={{ height: "100%", width: `${it.score}%`, background: it.barColor, borderRadius: 999 }} />
                          </div>
                          <span className="strong num sm">{it.noData ? "—" : `${it.score}%`}</span>
                        </div>
                      </td>
                      <td>
                        <span className={`pill ${it.standingCls}`} style={{ height: 22, fontSize: 11 }}>
                          {it.standingLbl}
                        </span>
                      </td>
                      <td className="r nw">
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          onClick={(e) => {
                            e.stopPropagation();
                            explore(it.x.id);
                          }}
                        >
                          Explore →
                        </button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={7} className="empty-row">
                      No campuses match your search or filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
        {overlays}
      </>
    );
  }

  /* ---------------- LEVEL 2 & 3 ---------------- */
  const item = enriched.find((it) => it.x.id === ui.gpCampus) || enriched[0];
  if (!item) return <EmptyState icon="building" title="No Campuses Yet" text="Campuses appear here once they are added." />;
  const c = item.x, i = item.idx, v = item.v;
  const sub = ui.gpCampusSub;
  const monthPre = getAppToday().slice(0, 7);
  const decOp = v.expenses.filter((e) => e.type === "OpEx" && e.date.startsWith(monthPre)).reduce((a, e) => a + e.amount, 0);
  const decCap = v.expenses.filter((e) => e.type === "CapEx" && e.date.startsWith(monthPre)).reduce((a, e) => a + e.amount, 0);
  const decExp = decOp + decCap;
  const acadAvg = v.results.length ? Math.round(avgOf(v.results.map((r) => r.avg))) : null;
  // Database mode: only terms with marks are offered, the latest first chosen.
  const terms = v.resultTerms ?? [];
  const term = terms.find((t) => t.term === ui.gpTerm) ?? terms[terms.length - 1];
  const termAvg = isSupabaseConfigured() ? (term?.score ?? null) : acadAvg;
  const addStaff = () => guard() && setStaffForm({ cid: c.id });
  // Database mode: a campus card opens its sidebar page with this campus already selected in the filter.
  const openCard = (k: Sub) => {
    if (!isSupabaseConfigured()) return openSub(k);
    const fin = { gpFinMon: thisMonth(), gpFinCamp: c.id, gpFinType: "all" };
    const ops = { gpOpsCamp: c.id, gpOpsStat: "all", gpOpsTab: "all", gpOpsQ: "" };
    const to = {
      students: ["/owner/students", { gpPageCamp: c.id, gpStuCls: "all" }],
      results: ["/owner/results", { gpPageCamp: c.id }],
      staff: ["/owner/staff", { gsCampus: c.id, gsQ: "", gsRole: "all" }],
      fees: ["/owner/finance", { ...fin, gpFinView: "fees" }],
      expenses: ["/owner/finance", { ...fin, gpFinView: "expenses" }],
      attendance: ["/owner/ops", { ...ops, gpOpsView: "students" }],
    } as const;
    setUi(to[k][1]);
    router.push(to[k][0]);
  };

  /* ---------------- LEVEL 3 ---------------- */
  if (sub) {
    const meta: Record<Sub, { title: string; desc: string }> = {
      students: { title: "Students & Classes", desc: `All classes, class progress, and student records strictly scoped to ${c.name}` },
      staff: { title: isSupabaseConfigured() ? "Campus Staff" : "Campus Staff (CRUD)", desc: isSupabaseConfigured() ? `School Admin, Accountants, and Teachers at ${c.name}` : `Add, edit, or remove School Admin, Accountants, and Teachers at ${c.name}` },
      fees: { title: "Fee Revenue & Defaulters", desc: `Monthly fee billing, collections, and defaulters for ${c.name}` },
      expenses: { title: "Expenses", desc: `Running costs and one-time purchases recorded at ${c.name}` },
      attendance: { title: "Attendance, Diary & Online Classes", desc: `Daily attendance, homework compliance, and Zoom/Meet auto-attendance for ${c.name}` },
      results: { title: "Results, Tests, PTMs & Complaints", desc: `Academic results, test reports, PTMs, and complaints at ${c.name}` },
    };
    let body: React.ReactNode = null;
    if (sub === "students") body = isSupabaseConfigured() ? <LiveStudentsBody c={c} /> : <StudentsBody c={c} v={v} noCount={noCount} />;
    else if (sub === "staff") {
      const list = peopleOf(c);
      const sQ = ui.gpStQ.trim().toLowerCase();
      const rows = list.filter(
        (s) => (ui.gpStRole === "all" || s.role === ui.gpStRole) && (!sQ || `${s.name} ${s.role} ${s.assignment} ${s.email} ${s.phone}`.toLowerCase().includes(sQ))
      );
      body = (
        <div className="card">
          <div className="card-head" style={{ flexWrap: "wrap", gap: 10 }}>
            <div>
              <h3>
                <span className="h-ic t-navy">
                  <Icon name="users" size={15} />
                </span>
                {c.name} Staff ({rows.length} of {list.length})
              </h3>
              <p>{`Strictly scoped to ${c.name} — add, edit, or remove any staff member`}</p>
            </div>
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <input type="search" className="input" style={{ width: 170, height: 32 }} placeholder="Search staff" value={ui.gpStQ} onChange={(e) => setUi({ gpStQ: e.target.value })} aria-label="Search campus staff" />
              <Select className="input" style={{ width: "auto", height: 32 }} value={ui.gpStRole} onChange={(e) => setUi({ gpStRole: e.target.value })} aria-label="Filter staff role">
                <option value="all">All Roles</option>
                <option value="School Admin">School Admin</option>
                <option value="Accountant">Accountant</option>
                <option value="Teacher">Teacher</option>
              </Select>
              <button type="button" className="btn btn-sm btn-primary" data-write="" onClick={addStaff}>
                <Icon name="plus" size={14} />
                Add Staff
              </button>
            </div>
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Staff Member</th>
                  <th>Role</th>
                  <th>Assignment</th>
                  <th>Contact</th>
                  <th>Status</th>
                  <th className="r">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.length
                  ? rows.map((s) => (
                      <tr key={s.id}>
                        <td>
                          <Person name={s.name} sub={s.email} />
                        </td>
                        <td>
                          {isSupabaseConfigured() ? <GpBadge t={s.role} kind="gray" /> : <Select
                            className="input"
                            style={{ width: "auto", height: 30, fontSize: 12, padding: "0 8px", fontWeight: 600 }}
                            value={s.role}
                            onChange={(e) => quickRole(s, e.target.value as StaffRoleLabel)}
                            aria-label={`Change role for ${s.name}`}
                          >
                            <option value="School Admin">School Admin</option>
                            <option value="Accountant">Accountant</option>
                            <option value="Teacher">Teacher</option>
                          </Select>}
                        </td>
                        <td>{s.assignment || "—"}</td>
                        <td className="sm muted">{s.phone || s.email || "—"}</td>
                        <td>
                          <GpBadge t={s.status} kind={s.status === "Active" ? "green" : "amber"} />
                        </td>
                        <td className="r nw">
                          <>
                          <button type="button" className="btn btn-sm" data-write="" onClick={() => guard() && setStaffForm({ cid: c.id, id: s.id })}>
                            <Icon name="edit" size={13} />
                            Edit
                          </button>{" "}
                          <button
                            type="button"
                            className="btn btn-sm btn-ghost gs-del"
                            data-write=""
                            aria-label={`Delete ${s.name}`}
                            onClick={() => delCheck(s) && setDelId(s.id)}
                          >
                            <Icon name="trash" size={13} />
                            Delete
                          </button>
                          </>
                        </td>
                      </tr>
                    ))
                  : tblEmpty(6, "No staff members match the selected filters.")}
              </tbody>
            </table>
          </div>
        </div>
      );
    } else if (sub === "fees") {
      const fMon = ui.gpCampRevMon || thisMonth();
      // Live: that month's vouchers (the API returns the last three months). Demo: the design scales the current month.
      const mult = fMon === thisMonth() || isSupabaseConfigured() ? 1 : fMon === "2026-11" ? 0.92 : 0.85;
      const monFees = isSupabaseConfigured() && fMon !== thisMonth() ? (v.fees.months.find((x) => x.m === fMon) ?? { billed: 0, collected: 0 }) : v.fees;
      body = !cfeat(c, "fees") ? (
        <EmptyState icon="toggle" title={`Fees Is Turned Off For ${c.name}`} text="Turn it on under Feature Toggles." />
      ) : (
        <>
          <div className="card mb" style={{ padding: "12px 18px" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
              <div className="strong sm" style={{ color: "var(--navy)" }}>
                Revenue Month Filter — {c.name}
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <CalendarFilter
                  type="month"
                  value={fMon}
                  onChange={(val) => setUi({ gpCampRevMon: val || thisMonth() })}
                  ariaLabel="Select revenue month"
                />
                <span className="pill st-Active" style={{ height: 24, fontSize: "11.5px" }}>
                  Collected: {usd(Math.round(monFees.collected * mult))} / {usd(Math.round(monFees.billed * mult))}
                </span>
              </div>
            </div>
          </div>
          <FeesBody c={c} v={v} noCount={noCount} />
        </>
      );
    } else if (sub === "expenses") {
      body = !cfeat(c, "expenses") ? (
        <EmptyState icon="toggle" title={`Expenses Is Turned Off For ${c.name}`} text="Turn it on under Feature Toggles." />
      ) : (
        <>
          <div className="card mb" style={{ padding: "12px 18px" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
              <div className="strong sm" style={{ color: "var(--navy)" }}>
                {c.name} Expenses
              </div>
              {isSupabaseConfigured() ? null : (
                <button type="button" className="btn btn-sm btn-primary" onClick={() => setExpenseFor(c.id)}>
                  <Icon name="plus" size={14} />
                  Add Expense
                </button>
              )}
            </div>
          </div>
          <ExpensesBody v={v} cur={ui.gpExp} onPick={(x) => setUi({ gpExp: x })} noCount={noCount} />
        </>
      );
    } else if (sub === "attendance") {
      body = (
        <>
          {cfeat(c, "attendance") ? <AttendanceBody c={c} v={v} noCount={noCount} /> : null}
          {cfeat(c, "online") ? (
            <div className="mt">
              {isSupabaseConfigured() ? <LiveOnlineBody c={c} /> : <OnlineBody c={c} />}
            </div>
          ) : null}
        </>
      );
    } else if (sub === "results") {
      body = <ResultsContent c={c} v={v} noCount={noCount} />;
    }
    const SUBS: Array<[Sub, string]> = [["students", "Students"], ["staff", "Staff"], ["fees", "Revenue"], ["expenses", "Expenses"], ["attendance", "Attendance"], ["results", "Results And Issues"]];
    return (
      <>
        <div className="card mb" style={{ padding: "12px 18px" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <button type="button" className="btn btn-sm" onClick={() => setUi({ gpCampusSub: null })}>
                ← Back To {c.name} Overview
              </button>
              <button type="button" className="btn btn-sm" onClick={() => setUi({ gpCampusOpen: false, gpCampusSub: null })}>
                All Campuses
              </button>
            </div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {SUBS.map(([k, l]) => (
                <button key={k} type="button" className={`btn btn-sm ${sub === k ? "btn-primary" : ""}`} onClick={() => openCard(k)}>
                  {l}
                </button>
              ))}
            </div>
          </div>
        </div>
        <GpHead title={amp(`${c.name} · ${meta[sub].title}`)} sub={meta[sub].desc} actions={<ExportBtn onClick={() => setExportOpen(true)} />} />
        <div id="gp-body" className="gp-body">
          {body}
        </div>
        {overlays}
      </>
    );
  }

  /* ---------------- LEVEL 2 ---------------- */
  const live = isSupabaseConfigured();
  const liveMonths = live
    ? [...new Set([...v.fees.months.map((x) => x.m), ...v.expenses.map((x) => x.date.slice(0, 7)), monthPre])].filter((m) => m <= monthPre).sort().slice(-3)
    : [];
  const revLabels = live ? liveMonths.map((m) => monthLabel(m)) : ["Oct", "Nov", "Dec"];
  const revData = live
    ? liveMonths.map((m) => v.fees.months.find((x) => x.m === m)?.collected ?? 0)
    : [Math.round(v.fees.collected * 0.84), Math.round(v.fees.collected * 0.92), v.fees.collected];
  const expData = live
    ? liveMonths.map((m) => v.expenses.filter((x) => x.date.startsWith(m)).reduce((a, x) => a + x.amount, 0))
    : [Math.round(decExp * 0.88), Math.round(decExp * 0.95), decExp];
  const wkPts = live
    ? v.att.weeks.map((w) => ({ l: fshort(w.w), v: w.pct ?? 0 }))
    : v.att.weeks.length
      ? v.att.weeks.map((w, idx) => ({ l: "W" + (idx + 1), v: w.pct != null ? w.pct : item.att }))
      : [{ l: "W1", v: 88 }, { l: "W2", v: 91 }, { l: "W3", v: 90 }, { l: "W4", v: item.att }];
  const cStaff = peopleOf(c).length;
  return (
    <>
      <div className="card mb" style={{ padding: "12px 18px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <button type="button" className="btn btn-sm" onClick={() => setUi({ gpCampusOpen: false, gpCampusSub: null })}>
              ← All Campuses
            </button>
            <Select className="input" style={{ width: "auto", minWidth: 210, height: 34, fontWeight: 600 }} value={c.id} onChange={(e) => explore(e.target.value)} aria-label="Switch campus">
              {allC.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </Select>
            {isSupabaseConfigured() && !terms.length ? null : (
              <Select className="input" style={{ width: "auto", height: 34 }} value={isSupabaseConfigured() ? term!.term : ui.gpTerm || "First Term"} onChange={(e) => setUi({ gpTerm: e.target.value })} aria-label="Filter academic term">
                {(isSupabaseConfigured() ? terms.map((t) => t.term) : ["First Term", "Mid-Term"]).map((t) => (
                  <option key={t} value={t}>
                    Session {sessionName} · {t}
                  </option>
                ))}
              </Select>
            )}
          </div>
          <span
            className={`pill ${item.standingCls}`}
            data-tip={campusScoreTip(c.name, item)}
            style={{ height: 24, fontSize: "11.5px", cursor: "help" }}
          >
            {item.noData ? item.standingLbl : `${item.standingLbl} · ${item.score}/100`}
          </span>
        </div>
      </div>
      <div className="card gp-hero">
        <div className="gh-t">
          <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
            <h2>{c.name}</h2>
            <GpBadge t={c.status} kind={c.status === "Active" ? "green" : "amber"} />
          </div>
          <div className="gh-meta">
            <span>
              <Icon name="pin" size={13} />
              {c.area}
            </span>
            <span>
              <Icon name="user" size={13} />
              {c.head} · School Admin
            </span>
            {c.email ? (
              <span>
                <Icon name="mail" size={13} />
                {c.email}
              </span>
            ) : null}
            {c.phone ? (
              <span>
                <Icon name="phone" size={13} />
                {c.phone}
              </span>
            ) : null}
            {c.opened ? (
              <span>
                <Icon name="flag" size={13} />
                Since {c.opened}
              </span>
            ) : null}
          </div>
        </div>
        <div className="gh-acts" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button type="button" className="btn btn-sm" onClick={() => setEditCampus(c)}>
            <Icon name="edit" size={14} />
            Edit Campus Info
          </button>
          {isSupabaseConfigured() ? null : (
            <button type="button" className="btn btn-sm" onClick={addStaff}>
              <Icon name="plus" size={14} />
              Add Staff
            </button>
          )}
          <button type="button" className="btn btn-sm btn-primary" onClick={() => { setUi({ gsCampus: c.id, gsQ: "", gsRole: "all" }); router.push("/owner/staff"); }}>
            <Icon name="users" size={14} />
            Manage Staff
          </button>
        </div>
      </div>
      <div className="sg-grid-3 mb">
        <button type="button" className="sg-stat-click" onClick={() => openCard("students")} title="Open Students & Classes page">
          <GpStat noCount={noCount} label="Students & classes" value={v.students} sub={pf(`${v.sections} active classes · click to view progress`)} />
        </button>
        <button type="button" className="sg-stat-click" onClick={() => openCard("staff")} title={`Open Campus Staff page for ${c.name}`}>
          <GpStat noCount={noCount} label="Campus staff" value={cStaff} sub={isSupabaseConfigured() ? "School Admin, Accountants & Teachers" : "School Admin, Accountants & Teachers · CRUD"} />
        </button>
        <button type="button" className="sg-stat-click" onClick={() => openCard("fees")} title="Open Campus Fee Revenue page">
          <GpStat noCount={noCount} label={`${curMonYear()} fee revenue`} value={usd(v.fees.collected)} sub={`${cvRate(v)}% of ${usd(v.fees.billed)} billed · open fees`} />
        </button>
        <button type="button" className="sg-stat-click" onClick={() => openCard("expenses")} title="Open Campus Expenses page">
          <GpStat noCount={noCount} label={`${curMonYear()} expenses`} value={usd(decExp)} sub={`Running ${usd(decOp)} · One-time ${usd(decCap)}`} />
        </button>
        <button type="button" className="sg-stat-click" onClick={() => openCard("attendance")} title="Open Attendance, Diary & Online Classes">
          <GpStat noCount={noCount} label="Attendance & online" value={v.att.term != null ? v.att.term + "%" : "—"} sub="Term avg · daily diary & Zoom/Meet logs" />
        </button>
        <button type="button" className="sg-stat-click" onClick={() => openCard("results")} title="Open Results, PTMs & Complaints">
          <GpStat noCount={noCount} label="Results & open issues" value={termAvg === null ? "—" : termAvg + "%"} sub={`${cvOpen(v)} open issue${cvOpen(v) === 1 ? "" : "s"} · test reports & PTMs`} />
        </button>
      </div>
      <div className="grid-2 mb sa-top">
        <div className="card">
          <div className="card-head">
            <div>
              <h3>
                <span className="h-ic t-green">
                  <Icon name="chart" size={15} />
                </span>
                {c.name} — Revenue vs. Expenses (PKR)
              </h3>
              <p>Campus-specific monthly fee revenue vs. expenses</p>
            </div>
            <div className="ch-legend">
              <span>
                <i style={{ background: SER.a }} />
                Revenue
              </span>
              <span>
                <i style={{ background: SER.b }} />
                Expenses
              </span>
            </div>
          </div>
          <div className="card-body">
            {![...revData, ...expData].some(Boolean) ? (
              <p className="sm muted" style={{ padding: "60px 0", textAlign: "center" }}>No figures recorded yet.</p>
            ) : (
            <Chart
              svg={colChart({
                h: 195,
                labels: revLabels,
                series: [
                  { name: "Revenue", color: SER.a, data: revData },
                  { name: "Expenses", color: SER.b, data: expData },
                ],
                fmt: usd,
                tickFmt: kTick,
                tips: (idx) => tipAttr(live ? `${c.name} · ${revLabels[idx]}` : `${c.name} · ${revLabels[idx]} 2026`, [[SER.a, "Revenue", usd(revData[idx]!)], [SER.b, "Expenses", usd(expData[idx]!)], ["", "Net", usd(revData[idx]! - expData[idx]!)]]),
                aria: `${c.name} revenue vs expenses`,
              })}
            />
            )}
          </div>
        </div>
        <div className="card">
          <div className="card-head">
            <div>
              <h3>
                <span className="h-ic t-blue">
                  <Icon name="activity" size={15} />
                </span>
                {c.name} — Attendance And Performance
              </h3>
              <p>Weekly attendance trend vs. 90% target · {item.noData ? "No data yet" : `Score: ${item.score}/100`}</p>
            </div>
          </div>
          <div className="card-body">
            {wkPts.length > 1 ? (
              <Chart
                id="gp-ln-perf"
                svg={lineChart("gp-ln-perf", { pts: wkPts, h: 195, min: live ? Math.min(60, Math.floor(Math.min(...wkPts.map((x) => x.v)) / 10) * 10) : 60, max: 100, fmt: (x) => x + "%", tickFmt: (x) => Math.round(x) + "%", target: 90, targetLabel: "Target", aria: `${c.name} weekly attendance trend` })}
              />
            ) : (
              <div className="empty-row">Not enough attendance yet. The trend appears after two weeks of marking.</div>
            )}
          </div>
        </div>
      </div>
      {overlays}
    </>
  );

  function quickRole(s: ExecutiveStaffMember, role: StaffRoleLabel) {
    if (!guard()) return;
    updateStaffMember(s.id, { role });
    designToast("Staff role updated.", "ok", `${s.name} is now ${role} at ${c.name}.`);
  }
}

/* ================= GP_BODY sections ================= */

function StudentsBody({ c, v }: { c: GpCampus; v: CampusView; noCount: boolean }) {
  const { ui, setUi, staff } = useExecutive();
  const baseAtt = v.att.term != null ? v.att.term : 90;
  const baseAcad = v.results.length ? Math.round(avgOf(v.results.map((r) => r.avg))) : 78;
  const baseFee = v.fees.billed ? cvRate(v) : 85;
  const teachers = staff.filter((s) => s.campus_id === c.id && s.role === "Teacher");
  const L = c.code.slice(0, 1);
  // Design non-live campus branch (the app has no per-class data in the executive store).
  const clsList = [
    { name: `Class One-${L}`, teacher: teachers[0]?.name ?? "Assigned Teacher", cap: 25, count: Math.max(1, Math.ceil(v.students / 2)), att: Math.round(baseAtt), acad: baseAcad, fee: baseFee },
    { name: `Prep-${L}`, teacher: teachers[1]?.name ?? "Assigned Teacher", cap: 25, count: Math.max(1, Math.floor(v.students / 2)), att: Math.max(74, Math.round(baseAtt - 4)), acad: Math.max(64, baseAcad - 6), fee: Math.max(50, baseFee - 10) },
  ];
  const stuList = [
    { id: `${c.code}-101`, name: "Ayaan Tariq", cls: clsList[0]!.name, guardian: "Tariq Mahmood", att: 95, score: 86, feeSt: "Paid", risk: false },
    { id: `${c.code}-102`, name: "Zara Siddiqui", cls: clsList[0]!.name, guardian: "Salman Siddiqui", att: 81, score: 67, feeSt: "Overdue", risk: true },
    { id: `${c.code}-103`, name: "Hamza Raza", cls: clsList[1]!.name, guardian: "Raza Ahmed", att: 91, score: 79, feeSt: "Due", risk: false },
  ];
  const fCls = ui.gpStuCls, fStand = ui.gpStuStand, q = ui.gpStuQ.trim().toLowerCase();
  const fc = clsList.filter((cl) => fCls === "all" || cl.name === fCls);
  const fs = stuList.filter(
    (s) => (fCls === "all" || s.cls === fCls) && (fStand === "all" || (fStand === "risk" ? s.risk : !s.risk)) && (!q || `${s.name} ${s.id} ${s.guardian} ${s.cls}`.toLowerCase().includes(q))
  );
  return (
    <>
      <div className="card mb">
        <div className="card-head" style={{ flexWrap: "wrap", gap: 10 }}>
          <div>
            <h3>
              <span className="h-ic t-navy">
                <Icon name="grid" size={15} />
              </span>
              Class Progress — {c.name}
            </h3>
            <p>Click any class to filter its students · Term: {ui.gpTerm || "First Term"}</p>
          </div>
          <span className="sm muted">{pf(`${fc.length} of ${clsList.length} classes`)}</span>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Class And Teacher</th>
                <th>Enrolled</th>
                <th>Attendance</th>
                <th>Result Avg</th>
                <th>Fee Paid</th>
                <th>Standing</th>
                <th className="r">Focus</th>
              </tr>
            </thead>
            <tbody>
              {fc.map((cl) => {
                const low = cl.att < 88 || cl.acad < 72 || cl.fee < 75;
                return (
                  <tr key={cl.name} className="clickable" onClick={() => setUi({ gpStuCls: cl.name })}>
                    <td>
                      <div className="strong">{cl.name}</div>
                      <div className="sm muted">{cl.teacher}</div>
                    </td>
                    <td>
                      <span className="strong">{cl.count}</span> <span className="muted">/ {cl.cap}</span>
                    </td>
                    <td className="strong" style={{ color: cl.att < 88 ? "var(--red-tx)" : "var(--green-tx)" }}>
                      {cl.att}%
                    </td>
                    <td className="strong">{cl.acad}%</td>
                    <td className="strong">{cl.fee}%</td>
                    <td>
                      <span className={`pill ${low ? "st-Grace" : "st-Active"}`} style={{ height: 22, fontSize: 11 }}>
                        {low ? "Needs Support" : "On Track"}
                      </span>
                    </td>
                    <td className="r">
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          setUi({ gpStuCls: cl.name });
                        }}
                      >
                        Filter Students
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      <div className="card">
        <div className="card-head" style={{ flexWrap: "wrap", gap: 10 }}>
          <div>
            <h3>
              <span className="h-ic t-blue">
                <Icon name="users" size={15} />
              </span>
              Student Progress And Results — {c.name}
              {fCls !== "all" ? " · " + fCls : ""}
            </h3>
            <p>{pf(`Showing ${fs.length} of ${stuList.length} students (attendance, test/result avg And fee standing)`)}</p>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <input type="search" className="input" style={{ width: 165, height: 32 }} placeholder="Search student" value={ui.gpStuQ} onChange={(e) => setUi({ gpStuQ: e.target.value })} aria-label="Search students" />
            <Select className="input" style={{ width: "auto", height: 32 }} value={fCls} onChange={(e) => setUi({ gpStuCls: e.target.value })} aria-label="Filter by class">
              <option value="all">All Classes</option>
              {clsList.map((cl) => (
                <option key={cl.name} value={cl.name}>
                  {cl.name}
                </option>
              ))}
            </Select>
            <Select className="input" style={{ width: "auto", height: 32 }} value={fStand} onChange={(e) => setUi({ gpStuStand: e.target.value })} aria-label="Filter student standing">
              <option value="all">All Standings</option>
              <option value="risk">At Risk Only</option>
              <option value="ok">On Track Only</option>
            </Select>
            {fCls !== "all" || fStand !== "all" || q ? (
              <button type="button" className="btn btn-sm" onClick={() => setUi({ gpStuCls: "all", gpStuStand: "all", gpStuQ: "" })}>
                Reset
              </button>
            ) : null}
          </div>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Student And Class</th>
                <th>Attendance</th>
                <th>Result Avg</th>
                <th>Fee Status</th>
                <th>Standing</th>
              </tr>
            </thead>
            <tbody>
              {fs.length
                ? fs.map((s, idx) => (
                    <tr key={s.id}>
                      <td className="mono">{s.id}</td>
                      <td>
                        <div className="strong">
                          {s.name}{" "}
                          {idx === 0 ? (
                            <span className="pill st-Active" style={{ height: 19, fontSize: "10.5px", marginLeft: 4 }}>
                              2 Siblings
                            </span>
                          ) : null}
                        </div>
                        <div className="sm muted">
                          {s.cls} · {s.guardian}
                        </div>
                      </td>
                      <td className="strong" style={{ color: s.att < 85 ? "var(--red-tx)" : "var(--text)" }}>
                        {s.att}%
                      </td>
                      <td className="strong" style={{ color: s.score < 70 ? "var(--red-tx)" : "var(--text)" }}>
                        {s.score}%
                      </td>
                      <td>
                        <span className={`pill ${s.feeSt === "Paid" ? "st-Active" : s.feeSt === "Due" ? "st-Grace" : "st-Locked"}`} style={{ height: 22, fontSize: 11 }}>
                          {s.feeSt}
                        </span>
                      </td>
                      <td>
                        <span className={`pill ${s.risk ? "st-Locked" : "st-Active"}`} style={{ height: 22, fontSize: 11 }}>
                          {s.risk ? "At Risk" : "On Track"}
                        </span>
                      </td>
                    </tr>
                  ))
                : tblEmpty(6, "No students match the selected filters.")}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

/* ---- Supabase mode: the campus's own records (the two bodies above/below are demo data) ---- */
export interface CampusDetail {
  students: Array<{ id: string; admission_no: string; full_name: string; class_name: string; guardian_name: string; roll_no: number | null }>;
  diary: Array<{ id: string; class_name: string; subject: string; title: string; created_at: string; teacher: string }>;
  online: Array<{ id: string; class_name: string; subject: string; class_date: string; class_time: string; platform: string; attendees_count: number; status: string }>;
  tests: Array<{ id: string; class_name: string; subject: string; title: string; test_type: string | null; test_date: string; avg_score: number | null; pass_pct: number | null; total_marks: number; status: string }>;
  exams: Array<{ sid: string; cls: string; term: string; subject: string; entries: number; sum: number; passed: number }>;
  examStudents: Record<string, { name: string; roll: number | null; cls: string; active: boolean }>;
  testRows: CampusDetail["exams"];
  /** Subjects set up for each class (label "Class One-A"). */
  classSubjects?: Record<string, string[]>;
  ptms: Array<{ id: string; date: string; start: string; cls: string; teacher: string; mode: string; agenda: string; status: string; link?: string }>;
}

export function useCampusDetail(campusId: string): { data: CampusDetail | null; error: string } {
  const [state, setState] = useState<{ data: CampusDetail | null; error: string }>({ data: null, error: "" });
  useEffect(() => {
    let on = true;
    setState({ data: null, error: "" });
    fetch(`/api/executive/campus-detail?campusId=${encodeURIComponent(toDbId(campusId) ?? campusId)}`, { credentials: "same-origin" })
      .then(async (r) => {
        const j = (await r.json().catch(() => null)) as (CampusDetail & { ok?: boolean; error?: string }) | null;
        if (!r.ok || !j?.ok) throw new Error(j?.error ?? "Could not load campus records.");
        if (on) setState({ data: j, error: "" });
      })
      .catch((e: unknown) => {
        if (on) setState({ data: null, error: e instanceof Error ? e.message : "Could not load campus records." });
      });
    return () => {
      on = false;
    };
  }, [campusId]);
  return state;
}

/** School order for class names: Nursery, KG, then One to Twelve, then section. */
const CLASS_WORDS = ["playgroup", "nursery", "prep", "kg", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
export const classRank = (name: string) => {
  const words = name.toLowerCase().split(/[^a-z0-9]+/);
  const w = CLASS_WORDS.findIndex((x) => words.includes(x));
  const n = Number(words.find((x) => /^\d+$/.test(x)));
  return n ? CLASS_WORDS.indexOf("one") + n - 1 : w < 0 ? CLASS_WORDS.length : w;
};

export function LiveStudentsBody({ c, campusPick }: { c: GpCampus; campusPick?: React.ReactNode }) {
  const { ui, setUi } = useExecutive();
  const { data, error } = useCampusDetail(c.id);
  // The campus filter stays on screen in every state, or an empty campus would leave no way back.
  const only = (child: React.ReactNode) => (
    <>
      {campusPick ? (
        <div className="card mb">
          <div className="stu-bar">
            <span className="grow" />
            {campusPick}
          </div>
        </div>
      ) : null}
      {child}
    </>
  );
  if (error) return only(<EmptyState icon="alert" title="Could Not Load Students" text={error} />);
  if (!data) return only(<div className="empty-row">Loading students…</div>);
  if (!data.students.length) return only(<EmptyState icon="users" title="No Students Yet" text={`Students appear here once they are admitted at ${c.name}.`} />);
  const count = new Map<string, number>();
  for (const s of data.students) count.set(s.class_name, (count.get(s.class_name) ?? 0) + 1);
  const classes = [...count.keys()].sort((a, b) => classRank(a) - classRank(b) || a.localeCompare(b, undefined, { numeric: true }));
  const fCls = count.has(ui.gpStuCls) ? ui.gpStuCls : "all";
  const q = ui.gpStuQ.trim().toLowerCase();
  const fs = data.students.filter((s) => (fCls === "all" || s.class_name === fCls) && (!q || (String(s.roll_no) === q || `${s.full_name} ${s.guardian_name} ${s.class_name}`.toLowerCase().includes(q))));
  return (
    <>
      <div className="card">
        <div className="stu-bar">
          <input type="search" className="input stu-search" placeholder="Name or roll no." value={ui.gpStuQ} onChange={(e) => setUi({ gpStuQ: e.target.value })} aria-label="Search students" />
          <span className="sm muted">
            {fs.length} {fs.length === 1 ? "student" : "students"}
          </span>
          <span className="grow" />
          <Select className="input" style={{ width: "auto", height: 34 }} value={fCls} onChange={(e) => setUi({ gpStuCls: e.target.value })} aria-label="Filter by class">
            <option value="all">All Classes</option>
            {classes.map((cl) => (
              <option key={cl} value={cl}>
                {cl} ({count.get(cl)})
              </option>
            ))}
          </Select>
          {campusPick}
        </div>
        <div className="table-wrap">
          <table className="table stu-table">
            <thead>
              <tr>
                <th>Student</th>
                {fCls === "all" ? <th>Class</th> : null}
                <th>Guardian</th>
              </tr>
            </thead>
            <tbody>
              {fs.length
                ? fs.map((s) => (
                    <tr key={s.id}>
                      <td>
                        <Person name={s.full_name} sub={`Roll No. ${s.roll_no ?? "—"}`} />
                      </td>
                      {fCls === "all" ? <td>{s.class_name}</td> : null}
                      <td>{s.guardian_name || "—"}</td>
                    </tr>
                  ))
                : tblEmpty(fCls === "all" ? 3 : 2, "No students match your search.")}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

function LiveOnlineBody({ c }: { c: GpCampus }) {
  const { data, error } = useCampusDetail(c.id);
  if (error) return <EmptyState icon="alert" title="Could Not Load Diary And Online Classes" text={error} />;
  if (!data) return <div className="empty-row">Loading diary and online classes…</div>;
  return (
    <>
      <div className="card mb">
        <div className="card-head">
          <div>
            <h3>
              <span className="h-ic t-blue">
                <Icon name="book" size={15} />
              </span>
              Daily Diary And Homework — {c.name}
            </h3>
            <p>Diary entries posted for {fdate(getAppToday())}</p>
          </div>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Class</th>
                <th>Teacher</th>
                <th>Subject</th>
                <th>Topic / Homework</th>
              </tr>
            </thead>
            <tbody>
              {data.diary.length
                ? data.diary.map((d) => (
                    <tr key={d.id}>
                      <td className="strong">{d.class_name}</td>
                      <td>{d.teacher || "—"}</td>
                      <td>{d.subject}</td>
                      <td>{d.title}</td>
                    </tr>
                  ))
                : tblEmpty(4, "No diary entries posted today.")}
            </tbody>
          </table>
        </div>
      </div>
      <div className="card">
        <div className="card-head">
          <div>
            <h3>
              <span className="h-ic t-navy">
                <Icon name="video" size={15} />
              </span>
              Zoom / Google Meet Classes — {c.name}
            </h3>
            <p>Online classes recorded at this campus</p>
          </div>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Schedule</th>
                <th>Class And Subject</th>
                <th>Platform</th>
                <th>Attendees</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {data.online.length
                ? data.online.map((m) => (
                    <tr key={m.id}>
                      <td className="nw strong">
                        {fdate(m.class_date)} · {m.class_time}
                      </td>
                      <td>
                        <div className="strong">{m.subject}</div>
                        <div className="sm muted">{m.class_name}</div>
                      </td>
                      <td>{m.platform}</td>
                      <td className="strong">{m.attendees_count}</td>
                      <td>
                        <GpBadge t={m.status} kind={m.status === "Completed" ? "green" : "blue"} />
                      </td>
                    </tr>
                  ))
                : tblEmpty(5, "No online classes recorded yet.")}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

function OnlineBody({ c }: { c: GpCampus }) {
  const L = c.code.slice(0, 1);
  const diary = [
    { cls: `Class One-${L}`, teacher: "Ms. Sarah Ahmed", subject: "Mathematics", posted: "08:40 AM", status: "Posted" },
    { cls: `Prep-${L}`, teacher: "Mr. Usman Tariq", subject: "English Reading", posted: "09:15 AM", status: "Posted" },
    { cls: `Nursery-${L}`, teacher: "Ms. Areeba Khan", subject: "Science Activity", posted: "—", status: "Pending" },
  ];
  const meet = [
    { time: "Today · 10:00 AM", cls: `Class One-${L}`, subject: "Mathematics Revision", platform: "Zoom", joined: "22 / 24 (92%)", status: "Synced" },
    { time: "Today · 11:30 AM", cls: `Prep-${L}`, subject: "English Phonics", platform: "Google Meet", joined: "19 / 20 (95%)", status: "Synced" },
    { time: "Tomorrow · 09:00 AM", cls: `Class One-${L}`, subject: "Science Lab Prep", platform: "Zoom", joined: "Scheduled", status: "Upcoming" },
  ];
  return (
    <>
      <div className="card mb">
        <div className="card-head">
          <div>
            <h3>
              <span className="h-ic t-blue">
                <Icon name="book" size={15} />
              </span>
              Daily Diary And Homework Compliance — {c.name}
            </h3>
            <p>Live oversight of teacher daily diary submissions for {fdate(getAppToday())}</p>
          </div>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Class</th>
                <th>Teacher</th>
                <th>Topic / Homework</th>
                <th>Posted At</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {diary.map((d) => (
                <tr key={d.cls}>
                  <td className="strong">{d.cls}</td>
                  <td>{d.teacher}</td>
                  <td>{d.subject}</td>
                  <td className="mono sm">{d.posted}</td>
                  <td>
                    <GpBadge t={d.status} kind={d.status === "Posted" ? "green" : "amber"} />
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
              <span className="h-ic t-navy">
                <Icon name="video" size={15} />
              </span>
              Zoom / Google Meet Auto-Attendance — {c.name}
            </h3>
            <p>Online sessions and automatic join-log attendance verification</p>
          </div>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Schedule</th>
                <th>Class And Subject</th>
                <th>Platform</th>
                <th>Auto-Attendance</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {meet.map((m) => (
                <tr key={m.time}>
                  <td className="nw strong">{m.time}</td>
                  <td>
                    <div className="strong">{m.subject}</div>
                    <div className="sm muted">{m.cls}</div>
                  </td>
                  <td>{m.platform}</td>
                  <td className="strong">{m.joined}</td>
                  <td>
                    <GpBadge t={m.status} kind={m.status === "Synced" ? "green" : "blue"} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

/** Results, tests, PTMs and complaints of one campus (campus view and the Results page). */
export function ResultsContent({ c, v, noCount }: { c: GpCampus; v: CampusView; noCount: boolean }) {
  const { ui, setUi } = useExecutive();
  const { cfeat } = useGpCampuses();
  return (
    <>
      {cfeat(c, "exams") ? <ResultsBody c={c} v={v} /> : null}
      {cfeat(c, "testreports") ? (
        <div className="mt">
          <TestsBody v={v} noCount={noCount} />
        </div>
      ) : null}
      {cfeat(c, "ptm") ? (
        <div className="mt">
          <PtmsBody c={c} v={v} noCount={noCount} />
        </div>
      ) : null}
      {cfeat(c, "complaints") && !isSupabaseConfigured() ? (
        <div className="mt">
          <ComplaintsBody c={c} v={v} cur={ui.gpCf} onPick={(x) => setUi({ gpCf: x })} noCount={noCount} />
        </div>
      ) : null}
    </>
  );
}

function ResultsBody({ c, v }: { c: GpCampus; v: CampusView }) {
  const R = v.results.slice().sort((a, b) => b.avg - a.avg);
  if (!R.length) return <EmptyState icon="award" title="No Results Yet" text="Results appear once marks are entered for a term." />;
  const all = Math.round(avgOf(R.map((r) => r.avg)));
  return (
    <div className="grid-2 mb">
      <div className="card">
        <div className="card-head">
          <div>
            <h3>
              <span className="h-ic t-blue">
                <Icon name="award" size={15} />
              </span>
              Results By Subject
            </h3>
            <p>{v.latestTerm ? `${v.latestTerm} · class average out of 100` : "Latest term · class average out of 100"}</p>
          </div>
        </div>
        <div className="card-body">
          <div className="gp-bars">
            {R.map((r) => (
              <div key={r.subject} className="gp-bar-row" data-tip={tipHTML(r.subject, [["", "Average", r.avg + "%"], ["", "Grade", gpGrade(r.avg)]])}>
                <span className="gb-l">{r.subject}</span>
                <span className="gb-track">
                  <span className={`gb-fill ${r.avg < 70 ? "warn" : ""}`} style={{ width: `${r.avg}%` }} />
                </span>
                <b className="gb-v">{r.avg}%</b>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="card">
        <div className="card-head">
          <div>
            <h3>
              <span className="h-ic t-green">
                <Icon name="trend" size={15} />
              </span>
              Result Summary
            </h3>
            <p>
              {pf(`${R.length} subjects`)} · {c.name}
            </p>
          </div>
        </div>
        <div className="card-body">
          <div className="gp-sum">
            <div>
              <b>{all}%</b>
              <span>Overall Average</span>
            </div>
            <div>
              <b>{gpGrade(all)}</b>
              <span>Overall Grade</span>
            </div>
            <div>
              <b>{R[0]!.subject}</b>
              <span>Strongest · {R[0]!.avg}%</span>
            </div>
            <div>
              <b>{R[R.length - 1]!.subject}</b>
              <span>Needs Support · {R[R.length - 1]!.avg}%</span>
            </div>
          </div>
          {v.resultTerms?.length ? (
            <table className="table" style={{ marginTop: 12 }}>
              <thead>
                <tr><th>Term</th><th>Average</th><th>Pass Rate</th><th>Entries</th></tr>
              </thead>
              <tbody>
                {v.resultTerms.map((t) => (
                  <tr key={t.term}><td>{t.term}</td><td>{t.avg}%</td><td>{t.passPct}%</td><td>{t.entries}</td></tr>
                ))}
              </tbody>
            </table>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function AttendanceBody({ c, v, noCount }: { c: GpCampus; v: CampusView; noCount: boolean }) {
  const { staff } = useExecutive();
  const guard = useGuard();
  const [staffDate, setStaffDate] = useState(() => getAppToday());
  const cStaff = staff.filter((s) => s.campus_id === c.id);
  const { marks: staffMarks, saveDayMarks } = useStaffAttendance(staffDate, cStaff);
  const staffSum = summarizeStaffAtt(
    cStaff.map((s) => s.id),
    staffMarks
  );
  const W = v.att.weeks.filter((w) => w.pct != null) as Array<{ w: string; pct: number }>;
  const t = cvToday(v);
  return (
    <>
      <div className="stats stats-4">
        <GpStat noCount={noCount} label="Attendance today" value={t != null ? t + "%" : "—"} sub={`${v.att.present} of ${v.att.marked} students present`} />
        <GpStat noCount={noCount} label="Term attendance" value={v.att.term != null ? v.att.term + "%" : "—"} sub={isSupabaseConfigured() ? "All recorded days · target 90%" : "Since 01 Oct · target 90%"} />
        {isSupabaseConfigured() ? (
          <GpStat noCount={noCount} label="Students not marked" value={v.att.unmarked} sub={v.att.unmarked ? "No attendance mark yet today" : "All students marked today"} />
        ) : (
          <GpStat noCount={noCount} label="Sections not marked" value={v.att.secUn} sub={v.att.secUn ? "Class teachers have been reminded" : "All sections marked today"} />
        )}
        <GpStat
          noCount={noCount}
          label="Staff attendance"
          value={staffSum.ratePct !== null ? `${staffSum.ratePct}%` : "—"}
          sub={`${staffSum.present + staffSum.late} of ${staffSum.total} staff on duty · ${staffSum.leave} leave`}
        />
      </div>
      <div className="grid-2 mb gp-pair">
        <div className="card">
          <div className="card-head">
            <div>
              <h3>
                <span className="h-ic t-blue">
                  <Icon name="trend" size={15} />
                </span>
                Weekly Attendance
              </h3>
              <p>Last {W.length} weeks · dashed line = 90% target</p>
            </div>
          </div>
          <div className="card-body gp-chart">
            {W.length > 1 ? (
              <Chart
                id="gp-ln-week"
                svg={lineChart("gp-ln-week", {
                  pts: W.map((w) => ({ l: fshort(w.w), full: "Week of " + fdate(w.w), v: w.pct, name: "Attendance" })),
                  min: Math.min(80, Math.floor(Math.min(...W.map((w) => w.pct)) / 5) * 5),
                  max: 100,
                  fmt: (x) => x + "%",
                  tickFmt: (x) => Math.round(x) + "%",
                  h: 200,
                  target: 90,
                  aria: `Weekly attendance at ${c.name}`,
                })}
              />
            ) : (
              <div className="empty-row">Not enough attendance yet.</div>
            )}
          </div>
        </div>
        <div className="card">
          <div className="card-head">
            <div>
              <h3>
                <span className="h-ic t-navy">
                  <Icon name="calendar" size={15} />
                </span>
                Week By Week
              </h3>
              <p>Attendance rate for each school week</p>
            </div>
          </div>
          <div className="table-wrap">
            <table className="table compact">
              <thead>
                <tr>
                  <th>Week Of</th>
                  <th className="r">Attendance</th>
                  <th>Against Target</th>
                </tr>
              </thead>
              <tbody>
                {W.length
                  ? W.slice()
                      .reverse()
                      .slice(0, 5)
                      .map((w) => (
                        <tr key={w.w}>
                          <td className="nw">{fdate(w.w)}</td>
                          <td className="r num">
                            <span className="gp-mini">
                              <i style={{ width: `${w.pct}%` }} />
                            </span>
                            {w.pct}%
                          </td>
                          <td>{w.pct >= 90 ? <GpBadge t="On target" kind="green" /> : <GpBadge t="Below target" kind="amber" />}</td>
                        </tr>
                      ))
                  : tblEmpty(3, "No weeks recorded yet.")}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      <div className="card mb">
        <div className="card-head" style={{ flexWrap: "wrap", gap: 10 }}>
          <div>
            <h3>
              <span className="h-ic t-navy">
                <Icon name="users" size={15} />
              </span>
              Staff Attendance — {c.name}
            </h3>
            <p>
              {fdate(staffDate)} · {staffSum.present} present, {staffSum.late} late, {staffSum.leave} on leave, {staffSum.absent} absent
            </p>
          </div>
          <CalendarFilter
            type="date"
            value={staffDate}
            max={getAppToday()}
            clearable={false}
            minWidth={168}
            ariaLabel={`Staff attendance date for ${c.name}`}
            onChange={(val) => val && setStaffDate(val)}
          />
        </div>
        <div className="table-wrap">
          <table className="table compact">
            <thead>
              <tr>
                <th>Staff Member</th>
                <th>Role</th>
                <th>Assignment</th>
                <th>Status</th>
                <th>Remark</th>
              </tr>
            </thead>
            <tbody>
              {cStaff.length
                ? cStaff.map((s) => {
                    const entry = staffMarks[s.id];
                    const st = entry?.status;
                    return (
                      <tr key={s.id}>
                        <td>
                          <Person name={s.name} sub={s.email} />
                        </td>
                        <td>
                          <RoleBadge role={s.role} />
                        </td>
                        <td className="sm">{s.assignment || "—"}</td>
                        <td>
                          {isSupabaseConfigured() ? (st ? <GpBadge t={STAFF_ATT_LABEL[st]} kind={STAFF_ATT_KIND[st]} /> : <span className="sm muted">Not marked</span>) : (
                          <div className="att-btns" role="radiogroup" aria-label={`Attendance for ${s.name}`}>
                            {(["P", "A", "L", "Lv"] as StaffAttStatus[]).map((mk) => (
                              <button
                                type="button"
                                key={mk}
                                className={`${mk} ${st === mk ? "on" : ""}`}
                                aria-pressed={st === mk}
                                onClick={() => {
                                  if (!guard()) return;
                                  void saveDayMarks(staffDate, { [s.id]: { ...entry, status: mk } }, { [s.id]: c.id }).then((ok) => {
                                    if (ok) designToast("Staff attendance updated", "ok", `${s.name} marked ${STAFF_ATT_LABEL[mk]} for ${fdate(staffDate)}.`);
                                  });
                                }}
                              >
                                {STAFF_ATT_LABEL[mk]}
                              </button>
                            ))}
                          </div>
                          )}
                        </td>
                        <td className="sm muted">
                          {entry?.note ? entry.note : st ? <GpBadge t={STAFF_ATT_LABEL[st]} kind={STAFF_ATT_KIND[st]} /> : "Unmarked"}
                        </td>
                      </tr>
                    );
                  })
                : tblEmpty(5, "No staff assigned to this campus yet.")}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

function FeesBody({ c, v, noCount }: { c: GpCampus; v: CampusView; noCount: boolean }) {
  const M = v.fees.months.slice(-6), rate = cvRate(v);
  return (
    <>
      <div className="stats">
        <GpStat noCount={noCount} label={`${curMonth()} billed`} value={usd(v.fees.billed)} sub="All sections" />
        <GpStat noCount={noCount} label={`Collected in ${curMonth()}`} value={usd(v.fees.collected)} sub={`${rate}% collection rate`} />
        <GpStat noCount={noCount} label="Outstanding" value={usd(v.fees.billed - v.fees.collected)} sub={`${curMonth()} vouchers`} />
        <GpStat noCount={noCount} label="Overdue students" value={v.fees.overdue} sub="Past the due date" />
      </div>
      <div className="grid-2 mb gp-pair">
        <div className="card">
          <div className="card-head">
            <div>
              <h3>
                <span className="h-ic t-green">
                  <Icon name="wallet" size={15} />
                </span>
                Billed Vs Collected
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
          <div className="card-body gp-chart">
            {M.length ? (
              <Chart
                svg={colChart({
                  h: 200,
                  labels: M.map((x) => monthLabel(x.m)),
                  series: [
                    { name: "Billed", color: SER.b, data: M.map((x) => x.billed) },
                    { name: "Collected", color: SER.a, data: M.map((x) => x.collected) },
                  ],
                  fmt: usd,
                  tips: (j) =>
                    tipAttr(monthLabel(M[j]!.m), [[SER.b, "Billed", usd(M[j]!.billed)], [SER.a, "Collected", usd(M[j]!.collected)], ["", "Rate", pctOf(M[j]!.collected, M[j]!.billed) + "%"]]),
                  aria: `Fees billed and collected by month at ${c.name}`,
                })}
              />
            ) : (
              <div className="empty-row">No vouchers yet.</div>
            )}
          </div>
        </div>
        <div className="card">
          <div className="card-head">
            <div>
              <h3>
                <span className="h-ic t-navy">
                  <Icon name="receipt" size={15} />
                </span>
                Month By Month
              </h3>
              <p>Voucher totals and collection rate</p>
            </div>
          </div>
          <div className="table-wrap">
            <table className="table compact">
              <thead>
                <tr>
                  <th>Month</th>
                  <th className="r">Billed</th>
                  <th className="r">Collected</th>
                  <th className="r">Rate</th>
                </tr>
              </thead>
              <tbody>
                {M.length
                  ? M.slice()
                      .reverse()
                      .map((x) => (
                        <tr key={x.m}>
                          <td className="nw">{monthLabel(x.m)}</td>
                          <td className="r num nw">{usd(x.billed)}</td>
                          <td className="r num nw">{usd(x.collected)}</td>
                          <td className="r num">
                            <b>{pctOf(x.collected, x.billed)}%</b>
                          </td>
                        </tr>
                      ))
                  : tblEmpty(4, "No vouchers yet.")}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </>
  );
}

function ExpensesBody({ v, cur, onPick, noCount }: { v: CampusView; cur: string; onPick: (x: string) => void; noCount: boolean }) {
  const op = v.expenses.filter((x) => x.type === "OpEx"), cx = v.expenses.filter((x) => x.type === "CapEx");
  const s = (L: typeof op) => L.reduce((a, x) => a + x.amount, 0);
  const L = v.expenses.filter((x) => cur === "all" || x.type === cur).sort((a, b) => b.date.localeCompare(a.date));
  return (
    <>
      <div className="stats">
        <GpStat noCount={noCount} label="Running costs" value={usd(s(op))} sub={`${op.length} record${op.length === 1 ? "" : "s"} · utilities and supplies`} />
        <GpStat noCount={noCount} label="One-time purchases" value={usd(s(cx))} sub={`${cx.length} record${cx.length === 1 ? "" : "s"} · furniture, IT, equipment`} />
        <GpStat noCount={noCount} label="Total spend" value={usd(s(v.expenses))} sub="This session" />
      </div>
      <div className="card mb">
        <div className="card-head">
          <div>
            <h3>
              <span className="h-ic t-amber">
                <Icon name="briefcase" size={15} />
              </span>
              Expense Records
            </h3>
            <p>Running costs and one-time purchases are kept separate</p>
          </div>
          <Segx opts={[["all", "All"], ["OpEx", "Running costs"], ["CapEx", "One-time purchases"]]} cur={cur} onPick={onPick} />
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Type</th>
                <th>Category</th>
                <th>Item</th>
                <th className="r">Amount</th>
              </tr>
            </thead>
            <tbody>
              {L.length
                ? L.map((x, k) => (
                    <tr key={`${x.date}-${k}`}>
                      <td className="nw">{fdate(x.date)}</td>
                      <td>
                        <GpBadge t={x.type === "OpEx" ? "Running cost" : "One-time purchase"} kind={x.type === "OpEx" ? "blue" : "amber"} />
                      </td>
                      <td>{x.cat}</td>
                      <td>{x.desc}</td>
                      <td className="r num nw">{usd(x.amount)}</td>
                    </tr>
                  ))
                : tblEmpty(5, "No records for this filter.")}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

function TestsBody({ v, noCount }: { v: CampusView; noCount: boolean }) {
  const T = v.tests.slice().sort((a, b) => b.date.localeCompare(a.date));
  return (
    <>
      <div className="stats">
        <GpStat noCount={noCount} label="Tests completed" value={T.length} sub="Scored and published" />
        <GpStat noCount={noCount} label="Average test score" value={T.length ? Math.round(avgOf(T.map((t) => t.avg))) + "%" : "—"} sub="Across completed tests" />
        <GpStat noCount={noCount} label="Upcoming tests" value={v.upcoming} sub="On the master schedule" />
      </div>
      <div className="card mb">
        <div className="card-head">
          <div>
            <h3>
              <span className="h-ic t-blue">
                <Icon name="chart" size={15} />
              </span>
              Test Reports
            </h3>
            <p>Class average, highest and lowest score</p>
          </div>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Class</th>
                <th>Subject</th>
                <th>Type</th>
                <th className="r">Average</th>
                <th className="r">Highest</th>
                <th className="r">Lowest</th>
              </tr>
            </thead>
            <tbody>
              {T.length
                ? T.map((t, k) => (
                    <tr key={`${t.date}-${k}`}>
                      <td className="nw">{fdate(t.date)}</td>
                      <td>{t.cls}</td>
                      <td>{t.subject}</td>
                      <td>
                        <GpBadge t={t.kind} kind="gray" />
                      </td>
                      <td className="r num">
                        <span className="gp-mini">
                          <i style={{ width: `${t.avg}%` }} />
                        </span>
                        {t.avg}%
                      </td>
                      <td className="r num">{t.hi}%</td>
                      <td className="r num">{t.lo}%</td>
                    </tr>
                  ))
                : tblEmpty(7, "No completed tests yet.")}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

function PtmsBody({ c, v, noCount }: { c: GpCampus; v: CampusView; noCount: boolean }) {
  const L = v.ptms.slice().sort((a, b) => b.date.localeCompare(a.date)), up = L.filter((p) => p.status === "Upcoming").length;
  return (
    <>
      <div className="stats">
        <GpStat noCount={noCount} label="PTMs completed" value={L.filter((p) => p.status === "Completed").length} sub="This session" />
        <GpStat noCount={noCount} label="Upcoming PTMs" value={up} sub={up ? "Families have been invited" : "Nothing scheduled"} />
      </div>
      <div className="card mb">
        <div className="card-head">
          <div>
            <h3>
              <span className="h-ic t-navy">
                <Icon name="calendar" size={15} />
              </span>
              Parent Teacher Meetings
            </h3>
            <p>{c.name}</p>
          </div>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Meeting</th>
                <th>Class</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {L.length
                ? L.map((p, k) => (
                    <tr key={`${p.date}-${k}`}>
                      <td className="nw">{fdate(p.date)}</td>
                      <td>{p.title}</td>
                      <td>{p.cls}</td>
                      <td>
                        <GpBadge t={p.status} kind={p.status === "Upcoming" ? "blue" : p.status === "Cancelled" ? "red" : "green"} />
                      </td>
                    </tr>
                  ))
                : tblEmpty(4, "No meetings yet.")}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

function ComplaintsBody({ c, v, cur, onPick, noCount }: { c: GpCampus; v: CampusView; cur: string; onPick: (x: string) => void; noCount: boolean }) {
  const L = v.complaints.filter((x) => cur === "all" || x.status === cur).sort((a, b) => b.date.localeCompare(a.date));
  const n = (st: string) => v.complaints.filter((x) => x.status === st).length;
  return (
    <>
      <div className="stats">
        <GpStat noCount={noCount} label="Open" value={n("Open")} sub={openNote(v.complaints)} />
        <GpStat noCount={noCount} label="In review" value={n("In Review")} sub="Being handled by the campus" />
        <GpStat noCount={noCount} label="Resolved" value={n("Resolved")} sub="Closed with a reply" />
      </div>
      <div className="card mb">
        <div className="card-head">
          <div>
            <h3>
              <span className="h-ic t-red">
                <Icon name="inbox" size={15} />
              </span>
              Complaints And Feedback
            </h3>
            <p>From parents and teachers at {c.name}</p>
          </div>
          <Segx opts={[["all", "All"], ["Open", "Open"], ["In Review", "In Review"], ["Resolved", "Resolved"]]} cur={cur} onPick={onPick} />
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Ref</th>
                <th>Subject</th>
                <th>From</th>
                <th>Type</th>
                <th>Status</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody>
              {L.length
                ? L.map((x) => (
                    <tr key={x.id}>
                      <td className="mono sm nw">{issueRef(x.id)}</td>
                      <td>{x.subject}</td>
                      <td>{x.source}</td>
                      <td>{x.type}</td>
                      <td>
                        <GpBadge t={x.status} />
                      </td>
                      <td className="nw">{fdate(x.date)}</td>
                    </tr>
                  ))
                : tblEmpty(6, "Nothing here for this filter.")}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
