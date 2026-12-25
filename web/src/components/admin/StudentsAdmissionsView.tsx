"use client";

/** School Admin · Students & Admissions — exact port of design P['ad-students'] + filterBar(), classSummary(), studentBodyHTML(). */

import { isSupabaseConfigured } from "@/lib/supabase/env";
import { ParentLoginButton } from "@/components/admin/ParentLogins";
import React, { useEffect, useMemo, useState } from "react";
import { Upload } from "lucide-react";
import { Icon } from "@/components/design/Icon";
import { SearchSelect } from "@/components/design/SearchSelect";
import { DEFAULT_PAGE_SIZE } from "@/components/design/TablePagination";
import { Tween } from "@/components/design/kit";
import { fdate, monthLabel, usd } from "@/lib/design/charts";
import { exportPrintPDF } from "@/lib/utils/format";
import { designToast } from "@/lib/design/toasts";
import { initials, avatarTone } from "@/lib/design/markup";
import { downloadCSV } from "@/lib/utils/format";
import { AdBadge, AdExportBtn, AdHead, AdStat, DateWrap, Person, Segx, StatClick, dlCSV } from "@/components/admin/adKit";
import { useAdminUi, useAdminView } from "@/components/admin/adminUi";
import { CLASS_CODE, cTotal } from "@/components/admin/AdminOverview";
import type { AdminStudent } from "@/lib/services/adminStore";
import type { FeeChallan } from "@/lib/types/domain";

const pad = (n: number) => String(n).padStart(2, "0");
/** App challan status → design cStatus (Unpaid = Due). */
export const cStatus = (c: FeeChallan) => (c.status === "Unpaid" ? "Due" : c.status);
export const cBal = (c: FeeChallan) => Math.max(0, cTotal(c) - c.paid);
/** App students carry no gender; the design formula counts "Female" only. */
const genderOf = (s: AdminStudent) => (s as AdminStudent & { gender?: string }).gender ?? "";
const scholarship = (s: AdminStudent) => (s.concessionType && s.concessionType !== "None" ? s.concessionType : s.discount !== "None" ? s.discount.replace(/\s*\d+%$/, "") : "None");

const STU_KEYS = ["stuGender", "stuFee", "stuAdm", "stuSch", "stuAtt"] as const;
const PAGE_SIZE = DEFAULT_PAGE_SIZE;
const NO_CHALLANS: never[] = [];

export function StudentsAdmissionsView() {
  const { open, ui: U, setUi } = useAdminUi();
  const v = useAdminView();
  const { students: S, classes, challans, sess, today, feat } = v;
  const ready = v.dataStatus === "ready";
  const notReady = v.dataStatus === "loading" ? "Loading…" : "Could not load";
  const ui = {
    stuCls: U.stuCls || "all", stuGender: U.stuGender || "all", stuFee: U.stuFee || "all", stuAdm: U.stuAdm || "all", stuSch: U.stuSch || "all",
    stuAtt: U.stuAtt || "all", stuMonth: U.stuMonth || "", stuQ: U.stuQ || "", stuView: U.stuView || "list",
  };
  const startMo = sess.startDate.slice(0, 7);
  const thisMonth = today.slice(0, 7);
  // One pass over the challans (newest month first per student) instead of a scan per student per call.
  const chByStudent = useMemo(() => {
    const m = new Map<string, typeof challans>();
    challans.forEach((c) => {
      const a = m.get(c.student_id);
      if (a) a.push(c);
      else m.set(c.student_id, [c]);
    });
    m.forEach((a) => a.sort((x, y) => y.month.localeCompare(x.month)));
    return m;
  }, [challans]);
  const chOf = (s: AdminStudent) => chByStudent.get(s.id) ?? NO_CHALLANS;
  // Overdue = unpaid balance past its due date (the database never stores an "Overdue" status).
  const isOd = (c: FeeChallan) => cBal(c) > 0 && c.dueDate < today;
  const overdue = (s: AdminStudent) => chOf(s).some(isOd);
  const feeState = (s: AdminStudent) => (overdue(s) ? "Overdue" : chOf(s)[0] ? cStatus(chOf(s)[0]!) : "—");
  const pct = (s: AdminStudent) => (typeof s.attendancePct === "number" ? s.attendancePct : null);

  const studentList = (o: { ignoreSearch?: boolean; ignoreClass?: boolean } = {}) => {
    const q = (o.ignoreSearch ? "" : ui.stuQ).trim().toLowerCase();
    return S.filter(
      (s) =>
        (o.ignoreClass || ui.stuCls === "all" || s.className === ui.stuCls) &&
        (ui.stuGender === "all" || genderOf(s) === ui.stuGender) &&
        (ui.stuAdm === "all" || (ui.stuAdm === "month" ? s.admittedMonth.startsWith(thisMonth) : s.admittedMonth >= startMo)) &&
        (!ui.stuMonth || s.admittedMonth.startsWith(ui.stuMonth)) &&
        (ui.stuSch === "all" || scholarship(s) !== "None") &&
        (ui.stuFee === "all" || feeState(s) === ui.stuFee) &&
        (ui.stuAtt === "all" ||
          (() => {
            const p = pct(s);
            return p !== null && (ui.stuAtt === "low" ? p < 85 : ui.stuAtt === "mid" ? p >= 85 && p < 95 : p >= 95);
          })()) &&
        (!q || `${s.name} ${s.id} ${s.guardianName} ${s.guardianPhone}`.toLowerCase().includes(q))
    ).sort((a, b) => a.className.localeCompare(b.className) || a.roll - b.roll);
  };
  const activeFilters = STU_KEYS.filter((k) => ui[k] !== "all").length + (ui.stuCls !== "all" ? 1 : 0) + (ui.stuMonth ? 1 : 0) + (ui.stuQ.trim() ? 1 : 0);

  const list = studentList(), scope = studentList({ ignoreSearch: true });
  const [page, setPage] = useState(1);
  useEffect(() => {
    setPage(1);
  }, [ui.stuCls, ui.stuGender, ui.stuFee, ui.stuAdm, ui.stuSch, ui.stuAtt, ui.stuMonth, ui.stuQ]);
  const totalPages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * PAGE_SIZE;
  const pageList = list.slice(startIdx, startIdx + PAGE_SIZE);
  const pageNums = (() => {
    const pages: Array<number | "…"> = [];
    for (let p = 1; p <= totalPages; p++) {
      if (p === 1 || p === totalPages || Math.abs(p - safePage) <= 1) {
        pages.push(p);
      } else if (pages[pages.length - 1] !== "…") {
        pages.push("…");
      }
    }
    return pages;
  })();
  const pcts = scope.map(pct).filter((x): x is number => x !== null);
  const avg = pcts.length ? Math.round((pcts.reduce((a, b) => a + b, 0) / pcts.length) * 10) / 10 : 0;
  const scopeLbl = ui.stuCls === "all" ? `${classes.length} sections` : ui.stuCls;
  const activeMo = ui.stuMonth || thisMonth;
  const enrolledInMo = scope.filter((s) => s.admittedMonth.startsWith(activeMo)).length;
  const newSess = scope.filter((s) => s.admittedMonth >= startMo).length;
  const odAmt = (arr: AdminStudent[]) => {
    const ids = new Set(arr.map((s) => s.id));
    return challans.filter((c) => isOd(c) && ids.has(c.student_id)).reduce((a, c) => a + cBal(c), 0);
  };

  const cardFilter = (mode: string) => {
    const p: Record<string, string> = { stuFee: "all", stuAdm: "all", stuAtt: "all" };
    if (mode === "month") {
      if (!ui.stuMonth) p.stuAdm = "month";
    } else if (mode === "low-att") p.stuAtt = "low";
    else if (mode === "overdue") p.stuFee = "Overdue";
    setUi(p);
    setTimeout(() => document.getElementById("stu-list-card")?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
  };

  const exportRows = () => list.map((s) => [s.id, s.name, s.className, genderOf(s), s.admittedOn ? fdate(s.admittedOn) : s.admittedMonth, s.guardianName, s.guardianPhone, scholarship(s), feeState(s), pct(s) === null ? "" : `${pct(s)}%`]);
  const exportCSV = () => {
    downloadCSV(`ilmchain-students-report-${ui.stuMonth || thisMonth}.csv`, [
      ["Student ID", "Name", "Class", "Gender", "Admitted On", "Guardian", "Phone", "Concession", "Fee Status", "Attendance %"],
      ...exportRows(),
    ]);
    designToast(`Student report exported (${list.length} students).`, "ok");
  };
  const exportPDF = () =>
    exportPrintPDF(
      "Students And Admissions Report",
      `${list.length} students · ${ui.stuCls === "all" ? "All classes" : ui.stuCls}${ui.stuMonth ? ` · ${monthLabel(ui.stuMonth)}` : ""}`,
      ["Student ID", "Name", "Class", "Gender", "Admitted", "Guardian", "Phone", "Fee Status", "Attendance"],
      list.map((s) => [s.id, s.name, s.className, genderOf(s), s.admittedOn ? fdate(s.admittedOn) : s.admittedMonth, s.guardianName, s.guardianPhone, feeState(s), pct(s) === null ? "—" : `${pct(s)}%`])
    );
  // Design EXPORTS.students (Export modal: filtered vs all). App CSV policy applies.
  const exportModal = () => open({ kind: "export-students" });
  void dlCSV;

  // filterBar()
  const counts = Object.fromEntries(v.classLabels.map((k) => [k, studentList({ ignoreClass: true }).filter((s) => s.className === k).length]));
  const allN = studentList({ ignoreClass: true }).length;
  const fsel = (k: (typeof STU_KEYS)[number], lbl: string, ic: string, opts: Array<[string, string]>) => (
    <div className={`fb-sel ${ui[k] !== "all" ? "on" : ""}`}>
      <Icon name={ic} size={14} />
      <span className="sr-only">{lbl}</span>
      <SearchSelect
        name={k}
        compact
        opts={opts}
        value={ui[k]}
        onChange={(val) => setUi({ [k]: val })}
        aria-label={lbl}
      />
    </div>
  );

  // classSummary()
  const summaryRow = (key: string | null, sub: React.ReactNode, arr: AdminStudent[], cap: number) => {
    const ps = arr.map(pct).filter((x): x is number => x !== null);
    const a = ps.length ? Math.round((ps.reduce((x, y) => x + y, 0) / ps.length) * 10) / 10 : null;
    const low = ps.filter((x) => x < 85).length, od = arr.filter(overdue), amt = odAmt(arr);
    const girls = arr.filter((s) => genderOf(s) === "Female").length;
    const boys = arr.filter((s) => genderOf(s) === "Male").length;
    const nw = arr.filter((s) => s.admittedMonth >= startMo).length, sch = arr.filter((s) => scholarship(s) !== "None").length;
    const fill = cap ? Math.min(100, (arr.length / cap) * 100) : 0;
    return (
      <tr
        key={key ?? "all"}
        className={`${key ? "clickable" : ""} ${key && ui.stuCls === key ? "sel" : ""} ${key ? "" : "cs-total"}`}
        onClick={key ? () => setUi({ stuCls: ui.stuCls === key ? "all" : key }) : undefined}
      >
        <td>{sub}</td>
        <td className="r">
          <div className="cap">
            <span className="nw">
              <strong>{arr.length}</strong>
              <span className="muted"> / {cap}</span>
            </span>
            <span className={`bar ${fill >= 90 ? "warn" : ""}`}>
              <span style={{ width: `${fill}%` }} />
            </span>
          </div>
        </td>
        <td className="r">
          {nw ? (
            <span className="pill-n g">
              <Icon name="user-plus" size={11} />
              {nw}
            </span>
          ) : (
            <span className="muted">0</span>
          )}
        </td>
        <td className="r nw">
          {girls + boys > 0 ? (
            <span className="gb">
              <span title="Girls">♀ {girls}</span>
              <span title="Boys">♂ {boys}</span>
            </span>
          ) : (
            <span className="muted">—</span>
          )}
        </td>
        {feat("attendance") ? (
          <>
            <td className="r">
              <div className="att-cell">
                <strong>{a === null ? "—" : `${a}%`}</strong>
                <span className={`bar ${a !== null && a >= 90 ? "ok" : a !== null && a >= 85 ? "" : "warn"}`}>
                  <span style={{ width: `${a || 0}%` }} />
                </span>
              </div>
            </td>
            <td className="r">{low ? <span className="pill-n r">{low}</span> : <span className="muted">0</span>}</td>
          </>
        ) : null}
        {feat("fees") ? (
          <td className="r nw">
            {od.length ? (
              <>
                <span className="pill-n r">{od.length}</span> <span className="sm sec">{usd(amt)}</span>
              </>
            ) : (
              <span className="muted">None</span>
            )}
          </td>
        ) : null}
        <td className="r">
          {sch ? (
            <span className="pill-n a">
              <Icon name="award" size={11} />
              {sch}
            </span>
          ) : (
            <span className="muted">0</span>
          )}
        </td>
      </tr>
    );
  };
  const sumList = studentList({ ignoreSearch: true, ignoreClass: true });
  const totalCap = classes.reduce((a, c) => a + (c.capacity || 28), 0);
  const filtersApplied = activeFilters && (ui.stuGender !== "all" || ui.stuFee !== "all" || ui.stuAdm !== "all" || ui.stuSch !== "all" || ui.stuAtt !== "all");

  const cols = 5 + (feat("fees") ? 1 : 0) + (feat("attendance") ? 1 : 0);
  const attBar = (p: number | null) => `bar ${p !== null && p >= 90 ? "ok" : p !== null && p >= 80 ? "" : "warn"}`;

  return (
    <>
      <AdHead
        school={v.school}
        campus={v.campusName}
        title="Students And Admissions"
        sub="Every enrolled student, monthly admissions, class-wise breakdown, attendance, fee standing, and exportable reports."
        actions={
          <>
            {isSupabaseConfigured() ? null : <AdExportBtn onClick={exportModal} />}
            <button type="button" className="btn" onClick={exportCSV}>
              <Icon name="download" size={14} />
              CSV
            </button>
            <button type="button" className="btn" onClick={exportPDF}>
              <Icon name="file" size={14} />
              PDF
            </button>
            <ParentLoginButton refresh={S.length} />
            <button type="button" className="btn" data-write="" onClick={() => open({ kind: "import-students" })}>
              <Upload size={14} className="ic" />
              Import CSV
            </button>
            <button type="button" className="btn btn-primary" data-write="" onClick={() => open({ kind: "add-student" })}>
              <Icon name="user-plus" size={15} />
              Add Student
            </button>
          </>
        }
      />
      <div className="card filterbar mb">
        <div className="fb-row">
          <span className="fb-title">
            <Icon name="sliders" size={15} />
            Filters {activeFilters ? <span className="pill-n b">{activeFilters}</span> : null}
          </span>
          <div className={`fb-sel ${ui.stuCls !== "all" ? "on" : ""}`}>
            <Icon name="layers" size={14} />
            <span className="sr-only">Class</span>
            <SearchSelect
              name="stuCls"
              compact
              opts={[
                ["all", `All classes (${allN})`],
                ...v.classLabels.map((k) => [k, `${k} (${counts[k] ?? 0})`] as [string, string]),
              ]}
              value={ui.stuCls}
              onChange={(val) => setUi({ stuCls: val })}
              aria-label="Class"
            />
          </div>
          {fsel("stuGender", "Gender", "users", [["all", "All genders"], ["Female", "Girls"], ["Male", "Boys"]])}
          {feat("fees") ? fsel("stuFee", "Fee status", "wallet", [["all", "Any fee status"], ["Paid", "Paid"], ["Partial", "Partial"], ["Due", "Due"], ["Overdue", "Overdue"]]) : null}
          {feat("attendance") ? fsel("stuAtt", "Attendance", "check", [["all", "Any attendance"], ["low", "Below 85%"], ["mid", "85–95%"], ["high", "95% and above"]]) : null}
          {fsel("stuAdm", "Admission", "user-plus", [["all", "All admissions"], ["month", `Enrolled this month (${monthLabel(thisMonth)})`], ["new", "New this session"]])}
          <DateWrap
            type="month"
            title="Filter by specific admission month"
            ariaLabel="Filter by admission month"
            width={148}
            value={ui.stuMonth}
            label={ui.stuMonth ? monthLabel(ui.stuMonth) : "Select Month"}
            onChange={(x) => setUi(x ? { stuMonth: x, stuAdm: "all" } : { stuMonth: "" })}
          />
          {fsel("stuSch", "Concession", "award", [["all", "Any concession"], ["yes", "With concession"]])}
          <span className="grow" />
          {activeFilters ? (
            <button
              className="btn btn-sm btn-ghost"
              onClick={() => setUi({ stuCls: "all", stuGender: "all", stuFee: "all", stuAdm: "all", stuSch: "all", stuAtt: "all", stuMonth: "", stuQ: "" })}
            >
              <Icon name="x" size={14} />
              Clear filters
            </button>
          ) : null}
        </div>
      </div>
      <div className="stats">
        <StatClick title="Show all enrolled students" onClick={() => cardFilter("all")}>
          <AdStat label="Students enrolled" value={ready ? <Tween k="st-n" val={scope.length} /> : "—"} sub={ready ? (activeFilters ? `${scopeLbl} · filtered` : scopeLbl) : notReady} />
        </StatClick>
        <StatClick title={`Filter students enrolled in ${monthLabel(activeMo)}`} onClick={() => cardFilter("month")}>
          <AdStat label={`Enrolled (${monthLabel(activeMo)})`} value={ready ? <Tween k="st-new" val={enrolledInMo} /> : "—"} sub={ready ? `${newSess} new this session · click to filter` : notReady} />
        </StatClick>
        {feat("attendance") ? (
          <StatClick title="Filter students with attendance below 85%" onClick={() => cardFilter("low-att")}>
            <AdStat label="Average attendance" value={ready ? `${avg}%` : "—"} sub={ready ? `${pcts.filter((x) => x < 85).length} below 85% · click to filter` : notReady} />
          </StatClick>
        ) : null}
        {feat("fees") ? (
          <StatClick title="Filter students with overdue fees" onClick={() => cardFilter("overdue")}>
            <AdStat label="Overdue fees" value={ready ? <Tween k="st-od" val={scope.filter(overdue).length} /> : "—"} sub={ready ? `${usd(odAmt(scope))} outstanding` : notReady} />
          </StatClick>
        ) : null}
      </div>
      <div className="card mb">
        <div className="card-head">
          <div>
            <h3>
              <span className="h-ic t-blue">
                <Icon name="grid" size={15} />
              </span>
              Class-wise summary
            </h3>
            <p>
              Enrolment, admissions, attendance and fees for every class
              {filtersApplied ? (
                <>
                  {" "}
                  · <strong>filters applied</strong>
                </>
              ) : null}{" "}
              · click a class to filter
            </p>
          </div>
        </div>
        <div className="table-wrap">
          <table className="table cs-table">
            <thead>
              <tr>
                <th>Class</th>
                <th className="r">Enrolled</th>
                <th className="r">New</th>
                <th className="r">Girls / Boys</th>
                {feat("attendance") ? (
                  <>
                    <th className="r">Avg attendance</th>
                    <th className="r">Below 85%</th>
                  </>
                ) : null}
                {feat("fees") ? <th className="r">Overdue fees</th> : null}
                <th className="r">Concessions</th>
              </tr>
            </thead>
            <tbody>
              {classes.map((c) => {
                const k = v.classLabel(c);
                return summaryRow(
                  k,
                  <div className="person">
                    <span className="cls-ic">
                      {CLASS_CODE[c.grade] || ""}
                      {c.section}
                    </span>
                    <div>
                      <div className="cell-title">{k}</div>
                      <div className="cell-sub">{c.teacher}</div>
                    </div>
                  </div>,
                  sumList.filter((s) => s.className === k),
                  c.capacity || 28
                );
              })}
            </tbody>
            <tfoot>
              {summaryRow(
                null,
                <div className="person">
                  <span className="cls-ic all">
                    <Icon name="layers" size={14} />
                  </span>
                  <div>
                    <div className="cell-title">All classes</div>
                    <div className="cell-sub">{classes.length} sections</div>
                  </div>
                </div>,
                sumList,
                totalCap
              )}
            </tfoot>
          </table>
        </div>
      </div>
      <div className="card mb" id="stu-list-card">
        <div className="toolbar">
          <div className="search">
            <Icon name="search" size={15} />
            <input type="search" placeholder="Search student…" value={ui.stuQ} onChange={(e) => setUi({ stuQ: e.target.value })} aria-label="Search students" />
          </div>
          <span className="grow" />
          <span className="sm muted" id="stu-count">
            {list.length
              ? `Showing ${startIdx + 1}–${Math.min(startIdx + PAGE_SIZE, list.length)} of ${list.length} students`
              : `0 of ${S.length} students`}
          </span>
          <Segx
            cur={ui.stuView}
            onPick={(x) => setUi({ stuView: x })}
            opts={[
              ["list", <><Icon name="list" size={14} />List</>],
              ["cards", <><Icon name="grid" size={14} />Cards</>],
            ]}
          />
        </div>
        {ui.stuView === "cards" ? (
          <div className="stu-grid" id="stu-body">
            {pageList.length ? (
              pageList.map((s, i) => {
                const ch = chOf(s)[0], p = pct(s), ini = initials(s.name);
                return (
                  <button className="stu-card" key={s.id} style={{ ["--k" as string]: Math.min(i, 14) }} onClick={() => open({ kind: "student", id: s.id })}>
                    <span className="avatar lg" data-tone={avatarTone(ini)}>
                      {ini}
                    </span>
                    <span className="sc-name">{s.name}</span>
                    <span className="sc-id mono">{s.id}</span>
                    <span className="sc-tags">
                      <span className="chip">
                        <Icon name="grid" size={11} />
                        {s.className}
                      </span>
                      {feat("fees") && ch ? <AdBadge t={cStatus(ch)} /> : null}
                    </span>
                    {feat("attendance") ? (
                      <>
                        <span className="sc-att">
                          <span>Attendance</span>
                          <b>{p === null ? "—" : `${p}%`}</b>
                        </span>
                        <span className={attBar(p)}>
                          <span style={{ width: `${p || 0}%` }} />
                        </span>
                      </>
                    ) : null}
                    <span className="sc-g">
                      <Icon name="user" size={12} />
                      {s.guardianName}
                    </span>
                  </button>
                );
              })
            ) : (
              <div className="empty-row" style={{ gridColumn: "1/-1" }}>
                {ready ? "No students match these filters." : notReady}
              </div>
            )}
          </div>
        ) : (
          <div className="table-wrap">
            <table className="table" data-paginated="true">
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Class</th>
                  <th>Guardian</th>
                  <th>Concession</th>
                  {feat("fees") ? <th>Fee status</th> : null}
                  {feat("attendance") ? <th className="r">Attendance</th> : null}
                  <th></th>
                </tr>
              </thead>
              <tbody id="stu-body">
                {pageList.length ? (
                  pageList.map((s) => {
                    const ch = chOf(s)[0], p = pct(s), sch = scholarship(s);
                    return (
                      <tr className="clickable" key={s.id} onClick={() => open({ kind: "student", id: s.id })}>
                        <td>
                          <Person name={s.name} sub={`${s.id} · Roll ${pad(s.roll)}`} />
                        </td>
                        <td className="nw">
                          <span className="chip">
                            <Icon name="grid" size={11} />
                            &nbsp;{s.className}
                          </span>
                        </td>
                        <td>
                          <div className="nw">{s.guardianName}</div>
                          <div className="cell-sub nw">
                            <Icon name="phone" size={12} />
                            {s.guardianPhone}
                          </div>
                        </td>
                        <td>
                          {sch !== "None" ? (
                            <span className="tag capex">
                              <Icon name="award" size={12} />
                              &nbsp;{sch}
                            </span>
                          ) : (
                            <span className="muted">—</span>
                          )}
                        </td>
                        {feat("fees") ? <td>{ch ? <AdBadge t={feeState(s)} /> : <span className="muted">—</span>}</td> : null}
                        {feat("attendance") ? (
                          <td className="r">
                            <div className="att-cell">
                              <span>{p === null ? "—" : `${p}%`}</span>
                              <span className={attBar(p)}>
                                <span style={{ width: `${p || 0}%` }} />
                              </span>
                            </div>
                          </td>
                        ) : null}
                        <td className="r">
                          <span className="muted">
                            <Icon name="chevR" size={16} />
                          </span>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={cols}>
                      <div className="empty-row">{ready ? "No students match these filters." : notReady}</div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
        {totalPages > 1 ? (
          <div className="card-foot" style={{ flexWrap: "wrap", gap: 10 }}>
            <span className="sm muted">
              Page {safePage} of {totalPages} · {PAGE_SIZE} per page
            </span>
            <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
              <button
                type="button"
                className="btn btn-sm"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </button>
              {pageNums.map((p, idx) =>
                p === "…" ? (
                  <span key={`e-${idx}`} className="sm muted" style={{ padding: "0 4px" }}>
                    …
                  </span>
                ) : (
                  <button
                    key={p}
                    type="button"
                    className={`btn btn-sm${p === safePage ? " btn-primary" : ""}`}
                    aria-current={p === safePage ? "page" : undefined}
                    onClick={() => setPage(p)}
                  >
                    {p}
                  </button>
                )
              )}
              <button
                type="button"
                className="btn btn-sm"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </>
  );
}
