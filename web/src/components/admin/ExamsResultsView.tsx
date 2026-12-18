"use client";

/**
 * School Admin · Exams & Result Cards — track term exam completion across classes,
 * inspect student results & class rankings, and print individual or bulk result cards.
 */

import React, { useEffect, useMemo, useState } from "react";
import { Icon } from "@/components/design/Icon";
import { SearchSelect } from "@/components/design/SearchSelect";
import { DEFAULT_PAGE_SIZE } from "@/components/design/TablePagination";
import { DesignDrawer } from "@/components/design/kit";
import { fdate } from "@/lib/design/charts";
import { designToast } from "@/lib/design/toasts";
import { downloadCSV } from "@/lib/utils/format";
import { printResultCards, type PrintableResultCard } from "@/lib/utils/resultCardPrint";
import { AdBadge, AdHead, AdStat, Person, Segx } from "@/components/admin/adKit";
import { useAdminView } from "@/components/admin/adminUi";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { gradeFor, passPct } from "@/lib/config/passMark";
import { apiFetchExamMarks, type AdminExamMarkRow } from "@/lib/services/adminApi";

const DEFAULT_TERMS = ["First Term", "Mid-Term", "Final Term"];
const PAGE_SIZE = DEFAULT_PAGE_SIZE;
const pad = (n: number) => String(n).padStart(2, "0");

const computeGrade = gradeFor;

const GRADE_REMARK: Record<string, string> = {
  "A+": "Outstanding performance",
  A: "Very good work",
  B: "Good steady progress",
  C: "Satisfactory — room to grow",
  D: "Needs extra practice",
  F: "Requires academic support",
};

function gradeKind(g: string): string {
  if (g === "A+" || g === "A") return "green";
  if (g === "B") return "blue";
  if (g === "C" || g === "D") return "amber";
  if (g === "F") return "red";
  return "gray";
}

function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
}

/** Deterministic demo exam marks when running in local preview mode (non-Supabase). */
function buildDemoMarks(
  term: string,
  students: Array<{ id: string; name: string; className: string }>,
  subjects: string[]
): AdminExamMarkRow[] {
  if (term === "Final Term") return [];
  const subList = subjects.slice(0, 6);
  const rows: AdminExamMarkRow[] = [];
  const termOffset = term === "First Term" ? 3 : 0;
  students.forEach((stu, si) => {
    const subCount = term === "Mid-Term" ? Math.max(1, subList.length - 1) : subList.length;
    for (let j = 0; j < subCount; j++) {
      const sub = subList[j]!;
      const hash = ((si + 1) * 37 + (j + 1) * 19 + termOffset * 11) % 52;
      const obtained = Math.min(98, Math.max(42, 46 + hash));
      const grade = computeGrade(obtained);
      rows.push({
        id: `demo-${term}-${stu.id}-${sub}`,
        studentId: stu.id,
        admissionNo: stu.id,
        studentName: stu.name,
        className: stu.className,
        term,
        subject: sub,
        obtained,
        total: 100,
        grade,
        remark: GRADE_REMARK[grade] || "",
        updatedAt: "",
      });
    }
  });
  return rows;
}

interface StudentExamSummary {
  student: ReturnType<typeof useAdminView>["students"][number];
  subjects: Array<{ subject: string; obtained: number | null; total: number; grade: string; remark: string }>;
  markedCount: number;
  totalObtained: number;
  totalMax: number;
  pct: number | null;
  grade: string;
  passed: boolean | null;
  position: number | null;
  classEvaluatedCount: number;
}

export function ExamsResultsView() {
  const v = useAdminView();
  const backend = isSupabaseConfigured();

  const [tab, setTab] = useState<"results" | "tracking">("results");
  const [term, setTerm] = useState(DEFAULT_TERMS[0]!);
  const [cls, setCls] = useState("all");
  const [statusF, setStatusF] = useState("all");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [viewStudentId, setViewStudentId] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [dbMarks, setDbMarks] = useState<AdminExamMarkRow[]>([]);

  useEffect(() => {
    setPage(1);
    setSelectedIds([]);
  }, [term, cls, statusF, q]);

  useEffect(() => {
    if (!backend) return;
    let alive = true;
    setLoading(true);
    apiFetchExamMarks(term)
      .then((rows) => {
        if (alive) setDbMarks(rows);
      })
      .catch((err) => {
        if (!alive) return;
        setDbMarks([]);
        designToast(err instanceof Error ? `Could not load exam marks. ${err.message}` : "Could not load exam marks.", "error");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [backend, term]);

  const activeSubjects = useMemo(
    () => (v.subjects.length ? v.subjects : ["English", "Mathematics", "Science", "Urdu", "Islamiat", "Computer"]),
    [v.subjects]
  );

  const termMarks = useMemo(() => {
    if (backend) return dbMarks;
    return buildDemoMarks(term, v.students, activeSubjects);
  }, [backend, dbMarks, term, v.students, activeSubjects]);

  const termOptions = useMemo(() => {
    const set = new Set<string>(DEFAULT_TERMS);
    termMarks.forEach((m) => {
      if (m.term) set.add(m.term);
    });
    return Array.from(set);
  }, [termMarks]);

  // Build per-student results + per-class rankings
  const { allSummaries, classProgress } = useMemo(() => {
    const byStudent = new Map<string, Map<string, AdminExamMarkRow>>();
    const subjectsByClass = new Map<string, Set<string>>();

    for (const m of termMarks) {
      const key = m.admissionNo || m.studentId;
      let sMap = byStudent.get(key);
      if (!sMap) {
        sMap = new Map();
        byStudent.set(key, sMap);
      }
      sMap.set(m.subject, m);
      if (m.className) {
        let cs = subjectsByClass.get(m.className);
        if (!cs) {
          cs = new Set();
          subjectsByClass.set(m.className, cs);
        }
        cs.add(m.subject);
      }
    }

    const raw: StudentExamSummary[] = v.students.map((stu) => {
      const sMap = byStudent.get(stu.id) ?? (stu.dbId ? byStudent.get(stu.dbId) : undefined);
      const classSubs = Array.from(
        new Set([...activeSubjects, ...(sMap ? Array.from(sMap.keys()) : [])])
      );
      let totalObtained = 0;
      let totalMax = 0;
      let markedCount = 0;
      let failedAny = false;

      const subjects = classSubs.map((sub) => {
        const rec = sMap?.get(sub);
        if (rec) {
          markedCount++;
          totalObtained += rec.obtained;
          totalMax += rec.total;
          const spct = rec.total > 0 ? (rec.obtained / rec.total) * 100 : 0;
          if (spct < passPct()) failedAny = true;
          const g = isSupabaseConfigured() ? computeGrade(spct) : rec.grade || computeGrade(spct);
          return {
            subject: sub,
            obtained: rec.obtained,
            total: rec.total,
            grade: g,
            remark: rec.remark || GRADE_REMARK[g] || "",
          };
        }
        return { subject: sub, obtained: null, total: 100, grade: "—", remark: "" };
      });

      const pct = totalMax > 0 ? Math.round((totalObtained / totalMax) * 1000) / 10 : null;
      const grade = pct !== null ? computeGrade(pct) : "—";
      const passed = pct !== null ? pct >= passPct() && !failedAny : null;

      return {
        student: stu,
        subjects,
        markedCount,
        totalObtained,
        totalMax,
        pct,
        grade,
        passed,
        position: null,
        classEvaluatedCount: 0,
      };
    });

    // Compute class positions (dense ranking by percentage descending)
    const byClass = new Map<string, StudentExamSummary[]>();
    for (const item of raw) {
      const arr = byClass.get(item.student.className) ?? [];
      arr.push(item);
      byClass.set(item.student.className, arr);
    }

    for (const arr of byClass.values()) {
      const evaluated = arr.filter((x) => x.pct !== null).sort((a, b) => (b.pct ?? 0) - (a.pct ?? 0));
      let rank = 0;
      let prevPct: number | null = null;
      evaluated.forEach((item, idx) => {
        if (item.pct !== prevPct) {
          rank = idx + 1;
          prevPct = item.pct;
        }
        item.position = rank;
        item.classEvaluatedCount = evaluated.length;
      });
    }

    const progress = v.classes.map((c) => {
      const label = v.classLabel(c);
      const stuRows = byClass.get(label) ?? [];
      const evalRows = stuRows.filter((x) => x.pct !== null);
      const markedSubSet = new Set<string>();
      stuRows.forEach((r) => {
        r.subjects.forEach((sub) => {
          if (sub.obtained !== null) markedSubSet.add(sub.subject);
        });
      });
      const avgPct =
        evalRows.length > 0
          ? Math.round((evalRows.reduce((a, b) => a + (b.pct ?? 0), 0) / evalRows.length) * 10) / 10
          : null;
      const passedCount = evalRows.filter((x) => x.passed === true).length;
      const passRate = evalRows.length > 0 ? Math.round((passedCount / evalRows.length) * 1000) / 10 : null;
      const status: "Complete" | "In Progress" | "Not Started" =
        markedSubSet.size === 0
          ? "Not Started"
          : markedSubSet.size >= activeSubjects.length
            ? "Complete"
            : "In Progress";

      return {
        classLabel: label,
        teacher: c.teacher || "—",
        studentCount: stuRows.length,
        evaluatedCount: evalRows.length,
        markedSubjects: markedSubSet.size,
        totalSubjects: activeSubjects.length,
        avgPct,
        passRate,
        status,
      };
    });

    return { allSummaries: raw, classProgress: progress };
  }, [termMarks, v.students, v.classes, v.classLabel, activeSubjects]);

  // Filtered student rows
  const filtered = useMemo(() => {
    const qq = q.trim().toLowerCase();
    return allSummaries
      .filter((item) => {
        if (cls !== "all" && item.student.className !== cls) return false;
        if (statusF === "passed" && item.passed !== true) return false;
        if (statusF === "failed" && item.passed !== false) return false;
        if (statusF === "pending" && item.pct !== null) return false;
        if (
          qq &&
          !`${item.student.name} ${item.student.id} ${item.student.className} ${pad(item.student.roll)}`
            .toLowerCase()
            .includes(qq)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.student.className.localeCompare(b.student.className) || a.student.roll - b.student.roll);
  }, [allSummaries, cls, statusF, q]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  // KPIs
  const evaluatedRows = filtered.filter((r) => r.pct !== null);
  const avgScore =
    evaluatedRows.length > 0
      ? Math.round((evaluatedRows.reduce((a, b) => a + (b.pct ?? 0), 0) / evaluatedRows.length) * 10) / 10
      : null;
  const passRate =
    evaluatedRows.length > 0
      ? Math.round((evaluatedRows.filter((r) => r.passed === true).length / evaluatedRows.length) * 1000) / 10
      : null;
  const totalClassSheets = classProgress.reduce((a, c) => a + c.totalSubjects, 0);
  const markedClassSheets = classProgress.reduce((a, c) => a + Math.min(c.markedSubjects, c.totalSubjects), 0);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const allPageSelected = pageRows.length > 0 && pageRows.every((r) => selectedSet.has(r.student.id));

  const toggleOne = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const togglePage = () => {
    const pageIds = pageRows.map((r) => r.student.id);
    if (allPageSelected) {
      setSelectedIds((prev) => prev.filter((id) => !pageIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...pageIds])));
    }
  };

  const toPrintableCard = (item: StudentExamSummary): PrintableResultCard => {
    const clsObj = v.classes.find((c) => v.classLabel(c) === item.student.className);
    return {
      schoolName: v.school,
      campusName: v.campusName,
      campusAddress: v.profile.address,
      campusPhone: v.profile.phone,
      logoUrl: v.profile.logo,
      sessionName: v.sess.name,
      term,
      issuedDate: fdate(v.today),
      studentName: item.student.name,
      admissionNo: item.student.id,
      className: item.student.className,
      rollNo: pad(item.student.roll),
      guardianName: item.student.guardianName,
      classTeacher: clsObj?.teacher || undefined,
      subjects: item.subjects,
      totalObtained: item.totalObtained,
      totalMax: item.totalMax,
      percentage: item.pct,
      overallGrade: item.grade,
      overallRemark: item.grade !== "—" ? GRADE_REMARK[item.grade] || "" : "Awaiting exam marks",
      passed: item.passed,
      positionLabel:
        item.position != null ? `${ordinal(item.position)} of ${item.classEvaluatedCount}` : "—",
    };
  };

  const handlePrintCards = (items: StudentExamSummary[], title?: string) => {
    if (!items.length) {
      designToast("No students to print.", "warn");
      return;
    }
    const ok = printResultCards(items.map(toPrintableCard), title);
    if (!ok) {
      designToast("Pop-up blocked — allow pop-ups to print result cards.", "warn");
    }
  };

  const handleBulkPrint = () => {
    const targets = selectedIds.length
      ? filtered.filter((r) => selectedSet.has(r.student.id))
      : filtered;
    const label = selectedIds.length
      ? `Result Cards — ${term} (${targets.length} Selected)`
      : `Result Cards — ${term} · ${cls === "all" ? "All Classes" : cls}`;
    handlePrintCards(targets, label);
  };

  const exportCsv = () => {
    downloadCSV(`ilmchain-exam-results-${term.toLowerCase().replace(/\s+/g, "-")}.csv`, [
      ["Term", "Roll", "Admission No.", "Student", "Class", "Subjects Marked", "Obtained", "Total", "Percentage", "Grade", "Position", "Result"],
      ...filtered.map((r) => [
        term,
        pad(r.student.roll),
        r.student.id,
        r.student.name,
        r.student.className,
        `${r.markedCount}/${r.subjects.length}`,
        r.totalMax ? String(r.totalObtained) : "",
        r.totalMax ? String(r.totalMax) : "",
        r.pct !== null ? `${r.pct}%` : "—",
        r.grade,
        r.position != null ? `${ordinal(r.position)} of ${r.classEvaluatedCount}` : "—",
        r.passed === true ? "Passed" : r.passed === false ? "Needs Improvement" : "Pending",
      ]),
    ]);
    designToast("Exam results exported", "ok", `${filtered.length} student rows · ${term}`);
  };

  const viewedItem = viewStudentId ? allSummaries.find((x) => x.student.id === viewStudentId) ?? null : null;

  return (
    <>
      <AdHead
        school={v.school}
        campus={v.campusName}
        title="Exams & Result Cards"
        sub={`Track ${term} marking progress across classes, inspect student results, and print individual or bulk result cards.`}
        actions={
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <Segx
              cur={tab}
              onPick={(x) => setTab(x as "results" | "tracking")}
              opts={[
                ["results", "Student Results", filtered.length],
                ["tracking", "Exam Progress", classProgress.length],
              ]}
            />
            <button type="button" className="btn" onClick={exportCsv}>
              <Icon name="download" size={14} />
              Export CSV
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={filtered.length === 0}
              onClick={handleBulkPrint}
            >
              <Icon name="printer" size={14} />
              {selectedIds.length
                ? `Print Selected (${selectedIds.length})`
                : `Bulk Print Cards (${filtered.length})`}
            </button>
          </div>
        }
      />

      <div className="stats stats-4">
        <AdStat
          label="Students evaluated"
          value={`${evaluatedRows.length} / ${filtered.length}`}
          sub={`With ${term} marks entered`}
        />
        <AdStat
          label="Class average"
          value={avgScore !== null ? `${avgScore}%` : "—"}
          sub={cls === "all" ? "Across all campus classes" : `Average in ${cls}`}
        />
        <AdStat
          label="Pass rate"
          value={passRate !== null ? `${passRate}%` : "—"}
          sub={`${passPct()}% minimum per subject`}
        />
        <AdStat
          label="Tests marked"
          value={`${markedClassSheets} / ${totalClassSheets}`}
          sub="Class-subject sheets submitted"
        />
      </div>

      {tab === "results" ? (
        <div className="card">
          <div className="toolbar" style={{ flexWrap: "wrap", gap: 8 }}>
            <SearchSelect
              compact
              opts={termOptions}
              value={term}
              onChange={setTerm}
              aria-label="Exam term"
            />
            <SearchSelect
              compact
              opts={[["all", "All classes"], ...v.classLabels.map((c): [string, string] => [c, c])]}
              value={cls}
              onChange={setCls}
              aria-label="Filter by class"
            />
            <SearchSelect
              compact
              opts={[
                ["all", "All results"],
                ["passed", "Passed"],
                ["failed", "Needs improvement"],
                ["pending", "Pending"],
              ]}
              value={statusF}
              onChange={setStatusF}
              aria-label="Filter by result status"
            />
            <div className="search">
              <Icon name="search" size={15} />
              <input
                type="search"
                placeholder="Search student…"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                aria-label="Search student"
              />
            </div>
            <span className="grow" />
            {selectedIds.length > 0 ? (
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => setSelectedIds([])}>
                Clear selection ({selectedIds.length})
              </button>
            ) : null}
            {loading ? <span className="sm muted">Loading {term}…</span> : null}
          </div>

          <div className="table-wrap">
            <table className="table" data-paginated="true">
              <thead>
                <tr>
                  <th style={{ width: 38 }}>
                    <input
                      type="checkbox"
                      checked={allPageSelected}
                      onChange={togglePage}
                      aria-label="Select all students on this page"
                    />
                  </th>
                  <th style={{ width: 60 }}>Roll</th>
                  <th>Student</th>
                  <th>Class</th>
                  <th className="r">Subjects</th>
                  <th className="r">Marks</th>
                  <th className="r">Percentage</th>
                  <th>Grade</th>
                  <th>Position</th>
                  <th>Result</th>
                  <th className="r">Actions</th>
                </tr>
              </thead>
              <tbody>
                {!v.students.length ? (
                  <tr>
                    <td colSpan={11}>
                      <div className="empty-row">{v.dataStatus === "ready" ? "No students enrolled in this campus yet." : v.dataStatus === "loading" ? "Loading…" : "Could not load students."}</div>
                    </td>
                  </tr>
                ) : pageRows.length ? (
                  pageRows.map((item) => {
                    const s = item.student;
                    const checked = selectedSet.has(s.id);
                    return (
                      <tr key={s.id}>
                        <td>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleOne(s.id)}
                            aria-label={`Select ${s.name}`}
                          />
                        </td>
                        <td className="mono">{pad(s.roll)}</td>
                        <td>
                          <Person name={s.name} sub={s.id} />
                        </td>
                        <td className="sm">{s.className}</td>
                        <td className="r mono">
                          {item.markedCount}/{item.subjects.length}
                        </td>
                        <td className="r mono">
                          {item.totalMax ? `${item.totalObtained}/${item.totalMax}` : "—"}
                        </td>
                        <td className="r mono">
                          {item.pct !== null ? `${item.pct.toFixed(1)}%` : "—"}
                        </td>
                        <td>
                          <AdBadge t={item.grade} kind={gradeKind(item.grade)} />
                        </td>
                        <td className="sm">
                          {item.position != null ? `${ordinal(item.position)} / ${item.classEvaluatedCount}` : "—"}
                        </td>
                        <td>
                          {item.passed === true ? (
                            <AdBadge t="Passed" kind="green" />
                          ) : item.passed === false ? (
                            <AdBadge t="Needs Support" kind="red" />
                          ) : (
                            <AdBadge t="Pending" kind="gray" />
                          )}
                        </td>
                        <td className="r">
                          <span className="row" style={{ gap: 6, justifyContent: "flex-end" }}>
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => setViewStudentId(s.id)}
                            >
                              View Card
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm btn-ghost"
                              title="Print result card"
                              aria-label={`Print result card for ${s.name}`}
                              onClick={() => handlePrintCards([item])}
                            >
                              <Icon name="printer" size={14} />
                            </button>
                          </span>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={11}>
                      <div className="empty-row">No students match this filter.</div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="card-foot">
            <span className="sm muted">
              {filtered.length
                ? `Showing ${(safePage - 1) * PAGE_SIZE + 1}–${Math.min(safePage * PAGE_SIZE, filtered.length)} of ${filtered.length} students · ${term}`
                : `0 students · ${term}`}
            </span>
            {totalPages > 1 ? (
              <span className="row" style={{ gap: 6 }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Prev
                </button>
                <span className="sm muted">
                  Page {safePage} of {totalPages}
                </span>
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Next
                </button>
              </span>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="card">
          <div className="toolbar" style={{ flexWrap: "wrap", gap: 8 }}>
            <SearchSelect
              compact
              opts={termOptions}
              value={term}
              onChange={setTerm}
              aria-label="Exam term"
            />
            <span className="sm muted">
              Track subject mark submission per class for {term} and bulk-print complete class result cards.
            </span>
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Class &amp; Section</th>
                  <th>Class Teacher</th>
                  <th className="r">Students</th>
                  <th className="r">Subjects Marked</th>
                  <th>Status</th>
                  <th className="r">Class Avg</th>
                  <th className="r">Pass Rate</th>
                  <th className="r">Actions</th>
                </tr>
              </thead>
              <tbody>
                {!classProgress.length ? (
                  <tr>
                    <td colSpan={8}>
                      <div className="empty-row">No classes configured yet.</div>
                    </td>
                  </tr>
                ) : (
                  classProgress.map((cp) => {
                    const clsStudents = allSummaries.filter((x) => x.student.className === cp.classLabel);
                    return (
                      <tr key={cp.classLabel}>
                        <td className="strong">{cp.classLabel}</td>
                        <td className="sm">{cp.teacher}</td>
                        <td className="r mono">
                          {cp.evaluatedCount}/{cp.studentCount}
                        </td>
                        <td className="r mono">
                          {cp.markedSubjects}/{cp.totalSubjects}
                        </td>
                        <td>
                          <AdBadge
                            t={cp.status}
                            kind={cp.status === "Complete" ? "green" : cp.status === "In Progress" ? "amber" : "gray"}
                          />
                        </td>
                        <td className="r mono">{cp.avgPct !== null ? `${cp.avgPct}%` : "—"}</td>
                        <td className="r mono">{cp.passRate !== null ? `${cp.passRate}%` : "—"}</td>
                        <td className="r">
                          <span className="row" style={{ gap: 6, justifyContent: "flex-end" }}>
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => {
                                setCls(cp.classLabel);
                                setTab("results");
                              }}
                            >
                              View Results
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm btn-primary"
                              disabled={clsStudents.length === 0}
                              onClick={() =>
                                handlePrintCards(clsStudents, `Result Cards — ${term} · ${cp.classLabel}`)
                              }
                            >
                              <Icon name="printer" size={13} />
                              Print Class ({clsStudents.length})
                            </button>
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {viewedItem ? (
        <DesignDrawer
          open={!!viewedItem}
          onClose={() => setViewStudentId(null)}
          title="Student Result Card"
          icon="award"
          sub={`${viewedItem.student.name} · ${viewedItem.student.id} · ${viewedItem.student.className} · ${term}`}
          foot={
            <>
              <button type="button" className="btn" onClick={() => setViewStudentId(null)}>
                <Icon name="x" size={15} />
                Close
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => handlePrintCards([viewedItem])}
              >
                <Icon name="printer" size={15} />
                Print Result Card
              </button>
            </>
          }
        >
          <div className="stats stats-4" style={{ gridTemplateColumns: "repeat(2, 1fr)", marginBottom: 16 }}>
            <AdStat
              label="Total marks"
              value={viewedItem.totalMax ? `${viewedItem.totalObtained} / ${viewedItem.totalMax}` : "—"}
              sub={`${viewedItem.markedCount} of ${viewedItem.subjects.length} subjects`}
              noCount
            />
            <AdStat
              label="Percentage"
              value={viewedItem.pct !== null ? `${viewedItem.pct.toFixed(1)}%` : "—"}
              sub={viewedItem.grade !== "—" ? `Grade ${viewedItem.grade}` : "Pending"}
              noCount
            />
            <AdStat
              label="Class position"
              value={
                viewedItem.position != null
                  ? `${ordinal(viewedItem.position)} of ${viewedItem.classEvaluatedCount}`
                  : "—"
              }
              sub={viewedItem.student.className}
              noCount
            />
            <AdStat
              label="Overall grade"
              value={viewedItem.passed === true ? "Passed" : viewedItem.passed === false ? "Needs Support" : "Pending"}
              sub={viewedItem.grade !== "—" ? GRADE_REMARK[viewedItem.grade] : "Awaiting marks"}
              noCount
            />
          </div>

          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Subject</th>
                  <th className="r">Marks</th>
                  <th className="r">%</th>
                  <th>Grade</th>
                  <th>Remark</th>
                </tr>
              </thead>
              <tbody>
                {viewedItem.subjects.map((sub) => {
                  const spct =
                    sub.obtained != null && sub.total > 0
                      ? `${Math.round((sub.obtained / sub.total) * 1000) / 10}%`
                      : "—";
                  return (
                    <tr key={sub.subject}>
                      <td className="strong">{sub.subject}</td>
                      <td className="r mono">
                        {sub.obtained != null ? `${sub.obtained} / ${sub.total}` : "—"}
                      </td>
                      <td className="r mono">{spct}</td>
                      <td>
                        <AdBadge t={sub.grade} kind={gradeKind(sub.grade)} />
                      </td>
                      <td className="sm sec">{sub.remark || (sub.obtained == null ? "Pending" : "—")}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </DesignDrawer>
      ) : null}
    </>
  );
}
