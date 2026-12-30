"use client";

/** School Admin · Results, Tests tab: the same layout as the Exams tab (user, 2026-12-26). */

import { ResultCardBody } from "@/components/admin/ResultCardBody";
import React, { useEffect, useState } from "react";
import { Icon } from "@/components/design/Icon";
import { SearchSelect } from "@/components/design/SearchSelect";
import { DesignDrawer } from "@/components/design/kit";
import { AdBadge, AdHead, AdStat, Person, Segx, dlCSV, fshort } from "@/components/admin/adKit";
import { useAdminView } from "@/components/admin/adminUi";
import { useTests, type TsView } from "@/components/admin/TestScheduleView";
import { fdate } from "@/lib/design/charts";
import { designToast } from "@/lib/design/toasts";
import { gradeFor, passPct } from "@/lib/config/passMark";
import { printResultCards, type PrintableResultCard } from "@/lib/utils/resultCardPrint";

const PAGE_SIZE = 25;
const kindCls = (k: string) => (/exam/i.test(k) ? "k-exam" : k === "Quiz" ? "k-quiz" : k === "Practical" ? "k-prac" : "k-unit");
const r1 = (v: number | null) => (v == null ? "—" : `${Math.round(v * 10) / 10}%`);
const mean = (a: Array<number | null>) => {
  const v = a.filter((x): x is number => x != null);
  return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null;
};
const pad = (n: number) => String(n).padStart(2, "0");
const ordinal = (n: number) => `${n}${["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] ?? "th"}`;
const gradeTone = (g: string) => (g === "A+" || g === "A" || g === "B" ? "green" : g === "C" || g === "D" ? "amber" : g === "—" ? "gray" : "red");

/** Saved marks per test: `{ testId: { studentId: obtained } }`. Demo tests have none. */
function useTestMarks(ids: string[]) {
  const [marks, setMarks] = useState<Record<string, Record<string, number>>>({});
  const key = ids.join(",");
  useEffect(() => {
    let live = true;
    ids.forEach((id) => {
      fetch(`/api/teacher/test-marks?testId=${encodeURIComponent(id)}`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (!live || !d?.students) return;
          const rows = (d.students as Array<{ id: string; obtained: number | null }>).filter((m) => m.obtained !== null);
          setMarks((all) => ({ ...all, [id]: Object.fromEntries(rows.map((m) => [m.id, m.obtained!])) }));
        })
        .catch(() => {});
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return marks;
}

export function TestReportsView({ tabs, testId }: { tabs?: React.ReactNode; testId?: string | null } = {}) {
  const v = useAdminView();
  const T = useTests();
  const [view, setView] = useState("results");
  const [cls, setCls] = useState("all");
  const [test, setTest] = useState("all");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [viewId, setViewId] = useState<string | null>(null);

  // Arriving from a test's "Open test report": filter to that test once the data has it.
  const wanted = testId ? T.find((x) => x.id === testId) : undefined;
  const wantedClass = wanted?.className;
  useEffect(() => {
    if (!wantedClass || !testId) return;
    setView("results");
    setCls(wantedClass);
    setTest(testId);
  }, [testId, wantedClass]);

  // A test dated in the future cannot have results yet, so it stays out of the reports.
  const done = T.filter((t) => t.done && t.date <= v.today).sort((a, b) => b.date.localeCompare(a.date));
  const inScope = done.filter((t) => (cls === "all" || t.className === cls));
  const tests = inScope.filter((t) => test === "all" || t.id === test);
  const marks = useTestMarks(done.map((t) => t.id));
  const testName = (t: TsView) => `${t.subject} ${t.kind.toLowerCase()} · ${fshort(t.date)}`;

  const all = v.students.map((s) => {
    const papers = tests.filter((t) => t.className === s.className).map((t) => ({ t, got: marks[t.id]?.[s.dbId ?? s.id] ?? null }));
    const sat = papers.filter((p) => p.got !== null);
    const obtained = sat.reduce((a, p) => a + p.got!, 0), total = sat.reduce((a, p) => a + p.t.totalMarks, 0);
    const pct = total ? Math.round((obtained / total) * 1000) / 10 : null;
    const passed = pct === null ? null : pct >= passPct() && sat.every((p) => (p.got! / p.t.totalMarks) * 100 >= passPct());
    return { s, papers, sat: sat.length, obtained, total, pct, grade: pct === null ? "—" : gradeFor(pct), passed };
  });
  type Row = (typeof all)[number];
  const ranked = (r: Row) => all.filter((x) => x.s.className === r.s.className && x.pct !== null);
  const position = (r: Row) => (r.pct === null ? "—" : `${ordinal(ranked(r).filter((x) => x.pct! > r.pct!).length + 1)} / ${ranked(r).length}`);
  const classes = new Set(tests.map((t) => t.className));
  const needle = q.trim().toLowerCase();
  const rows = all
    .filter((r) => (cls === "all" ? classes.has(r.s.className) : r.s.className === cls))
    .filter((r) => !needle || `${r.s.name} ${r.s.id} ${pad(r.s.roll)}`.toLowerCase().includes(needle))
    .sort((a, b) => a.s.className.localeCompare(b.s.className) || a.s.roll - b.s.roll);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const at = Math.min(page, pages);
  const pageRows = rows.slice((at - 1) * PAGE_SIZE, at * PAGE_SIZE);

  const evaluated = rows.filter((r) => r.pct !== null);
  // Without saved marks (demo data) the class figures come from each test's own average and pass rate.
  const avg = mean(evaluated.map((r) => r.pct)) ?? mean(tests.map((t) => t.avg));
  const passRate = evaluated.length ? (evaluated.filter((r) => r.passed).length / evaluated.length) * 100 : mean(tests.map((t) => t.passPct ?? null));

  const card = (r: Row): PrintableResultCard => ({
    schoolName: v.school,
    campusName: v.campusName,
    campusAddress: v.profile.address,
    campusPhone: v.profile.phone,
    logoUrl: v.profile.logo,
    sessionName: v.sess.name,
    term: "Tests",
    issuedDate: fdate(v.today),
    studentName: r.s.name,
    admissionNo: r.s.id,
    className: r.s.className,
    rollNo: pad(r.s.roll),
    guardianName: r.s.guardianName,
    classTeacher: v.classes.find((c) => v.classLabel(c) === r.s.className)?.teacher || undefined,
    subjects: r.papers.map((p) => ({ subject: testName(p.t), obtained: p.got, total: p.t.totalMarks, grade: p.got === null ? "—" : gradeFor((p.got / p.t.totalMarks) * 100), remark: "" })),
    totalObtained: r.obtained,
    totalMax: r.total,
    percentage: r.pct,
    overallGrade: r.grade,
    overallRemark: r.pct === null ? "Awaiting test marks" : "",
    passed: r.passed,
    positionLabel: position(r),
  });
  const print = (list: Row[]) => {
    if (!list.length) return designToast("No students to print.", "warn");
    if (!printResultCards(list.map(card), "Test Result Cards")) designToast("Pop-up blocked — allow pop-ups to print result cards.", "warn");
  };
  const exportCSV = () => {
    dlCSV(`test-results-${cls === "all" ? "all-classes" : cls}.csv`, [
      ["Roll", "Admission No.", "Student", "Class", "Tests", "Obtained", "Total", "Percentage", "Grade", "Position", "Result"],
      ...rows.map((r) => [pad(r.s.roll), r.s.id, r.s.name, r.s.className, `${r.sat}/${r.papers.length}`, r.total ? r.obtained : "", r.total || "", r1(r.pct), r.grade, position(r), r.passed === null ? "Pending" : r.passed ? "Passed" : "Needs Improvement"]),
    ]);
  };

  const viewed = viewId ? all.find((r) => r.s.id === viewId) : undefined;
  const reset = () => {
    setPage(1);
  };

  return (
    <>
      <AdHead
        school={v.school}
        campus={v.campusName}
        title="Results"
        sub="Test marks, progress and result cards."
        actions={
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <button type="button" className="btn" onClick={exportCSV}>
              <Icon name="download" size={14} />
              Export
            </button>
            <button type="button" className="btn btn-primary" disabled={!rows.length} onClick={() => print(rows)}>
              <Icon name="printer" size={14} />
              Bulk Print Cards ({rows.length})
            </button>
          </div>
        }
      />
      {tabs}
      <div className="pg-filters mb">
        <SearchSelect compact opts={[["all", "All classes"], ...v.classLabels.map((c): [string, string] => [c, c])]} value={cls} onChange={(x) => { setCls(x); setTest("all"); reset(); }} aria-label="Filter by class" />
        <SearchSelect compact opts={[["all", "All tests"], ...inScope.map((t): [string, string] => [t.id, cls === "all" ? `${testName(t)} · ${t.className}` : testName(t)])]} value={test} onChange={(x) => { setTest(x); reset(); }} aria-label="Filter by test" />
        {view === "results" ? (
          <>
            <div className="search">
              <Icon name="search" size={15} />
              <input type="search" placeholder="Search student…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} aria-label="Search student" />
            </div>
          </>
        ) : null}
      </div>
      <div className="stats mb">
        <AdStat label="Students evaluated" value={`${evaluated.length} / ${rows.length}`} sub="With test marks entered" />
        <AdStat label="Class average" value={r1(avg)} sub={cls === "all" ? "Across all campus classes" : `Average in ${cls}`} />
        <AdStat label="Pass rate" value={passRate == null ? "—" : `${Math.round(passRate * 10) / 10}%`} sub={`${passPct()}% minimum per test`} />
      </div>
      <div className="pg-tabs">
        <Segx
          cur={view}
          onPick={setView}
          opts={[
            ["results", "Student Results", rows.length],
            ["progress", "Test Progress", tests.length],
          ]}
        />
      </div>

      {view === "results" ? (
        <div className="card">
          <div className="table-wrap">
            <table className="table res-table" data-paginated="true">
              <thead>
                <tr>
                  <th style={{ width: 60 }}>Roll</th>
                  <th>Student</th>
                  <th>Class</th>
                  <th className="r">Tests</th>
                  <th className="r">Marks</th>
                  <th className="r">Percentage</th>
                  <th>Grade</th>
                  <th>Position</th>
                  <th>Result</th>
                  <th className="r">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pageRows.length ? (
                  pageRows.map((r) => (
                    <tr key={r.s.id}>
                      <td className="mono">{pad(r.s.roll)}</td>
                      <td>
                        <Person name={r.s.name} sub={r.s.id} />
                      </td>
                      <td className="sm">{r.s.className}</td>
                      <td className="r mono">{r.sat}/{r.papers.length}</td>
                      <td className="r mono">{r.total ? `${r.obtained}/${r.total}` : "—"}</td>
                      <td className="r mono">{r1(r.pct)}</td>
                      <td>
                        <AdBadge t={r.grade} kind={gradeTone(r.grade)} />
                      </td>
                      <td className="sm">{position(r)}</td>
                      <td>
                        <AdBadge t={r.passed === null ? "Pending" : r.passed ? "Passed" : "Needs Support"} kind={r.passed === null ? "gray" : r.passed ? "green" : "red"} />
                      </td>
                      <td className="r">
                        <span className="row" style={{ gap: 6, justifyContent: "flex-end" }}>
                          <button type="button" className="btn btn-sm btn-ghost" title="View result card" aria-label={`View result card for ${r.s.name}`} onClick={() => setViewId(r.s.id)}>
                            <Icon name="eye" size={14} />
                          </button>
                        </span>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={10}>
                      <div className="empty-row">{done.length ? "No students match this filter." : "No completed tests yet."}</div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="card-foot">
            <span className="sm muted">{rows.length ? `Showing ${(at - 1) * PAGE_SIZE + 1}–${Math.min(at * PAGE_SIZE, rows.length)} of ${rows.length} students` : "0 students"}</span>
            {pages > 1 ? (
              <span className="row" style={{ gap: 6 }}>
                <button type="button" className="btn btn-sm" disabled={at <= 1} onClick={() => setPage(at - 1)}>
                  Prev
                </button>
                <span className="sm muted">
                  Page {at} of {pages}
                </span>
                <button type="button" className="btn btn-sm" disabled={at >= pages} onClick={() => setPage(at + 1)}>
                  Next
                </button>
              </span>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="card">
          <div className="table-wrap">
            <table className="table res-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Class</th>
                  <th>Subject</th>
                  <th>Type</th>
                  <th className="r">Students Marked</th>
                  <th className="r">Class Avg</th>
                  <th className="r">Pass Rate</th>
                  <th className="r">Actions</th>
                </tr>
              </thead>
              <tbody>
                {tests.length ? (
                  tests.map((t) => {
                    const size = v.students.filter((s) => s.className === t.className).length;
                    return (
                      <tr key={t.id}>
                        <td>{fdate(t.date)}</td>
                        <td>{t.className}</td>
                        <td>
                          <div className="cell-title">{t.subject}</div>
                          <div className="cell-sub">{t.title}</div>
                        </td>
                        <td>
                          <span className={`kind ${kindCls(t.kind)}`}>{t.kind}</span>
                        </td>
                        <td className="r mono">{marks[t.id] ? `${Object.keys(marks[t.id]!).length}/${size}` : "—"}</td>
                        <td className="r mono">{r1(t.avg)}</td>
                        <td className="r mono">{t.passPct == null ? "—" : `${t.passPct}%`}</td>
                        <td className="r">
                          <span className="row" style={{ gap: 6, justifyContent: "flex-end" }}>
                            <button type="button" className="btn btn-sm btn-ghost" title="View results" aria-label={`View results of ${testName(t)}`} onClick={() => { setCls(t.className); setTest(t.id); setView("results"); reset(); }}>
                              <Icon name="eye" size={14} />
                            </button>
                          </span>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={8}>
                      <div className="empty-row">No completed tests yet.</div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {viewed ? (
        <DesignDrawer
          open
          onClose={() => setViewId(null)}
          title="Student Test Card"
          icon="award"
          sub={`${viewed.sat} of ${viewed.papers.length} tests marked`}
          foot={
            <>
              <button type="button" className="btn" onClick={() => setViewId(null)}>
                <Icon name="x" size={15} />
                Close
              </button>
              <button type="button" className="btn btn-primary" onClick={() => print([viewed])}>
                <Icon name="printer" size={15} />
                Print Result Card
              </button>
            </>
          }
        >
          <ResultCardBody
            name={viewed.s.name}
            meta={`${viewed.s.id} · ${viewed.s.className} · Roll ${pad(viewed.s.roll)}`}
            passed={viewed.passed}
            figures={[
              ["Marks", viewed.total ? `${viewed.obtained} / ${viewed.total}` : "—"],
              ["Percentage", r1(viewed.pct)],
              ["Grade", viewed.grade],
              ["Position", position(viewed)],
            ]}
            rows={viewed.papers.map((p) => ({ key: p.t.id, title: p.t.subject, sub: `${p.t.kind} · ${fdate(p.t.date)}`, obtained: p.got, total: p.t.totalMarks, grade: p.got === null ? "—" : gradeFor((p.got / p.t.totalMarks) * 100) }))}
          />
        </DesignDrawer>
      ) : null}
    </>
  );
}
