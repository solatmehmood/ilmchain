"use client";

/* App-only (owner, 2026-12-25, database mode): one campus's results, split into Exams, Tests and Meetings. */

import { Select } from "@/components/design/Select";
import React, { createContext, useContext, useState } from "react";
import { useGpCampuses } from "@/lib/services/executiveStore";
import { avgOf, gpGrade, type GpCampus } from "@/lib/services/executiveCampus";
import { Segx } from "@/components/super-admin/AddSchoolDrawer";
import { DesignDrawer, EmptyState } from "@/components/design/kit";
import { GpBadge, GpStat } from "@/components/executive/gpKit";
import { classRank, useCampusDetail, type CampusDetail } from "@/components/executive/CampusSelectorView";
import { SER, colChart, donutChart, fdate } from "@/lib/design/charts";
import { FitChart } from "@/components/executive/FinanceSummaryView";

const TERMS = ["First Term", "Mid-Term", "Final Term"];
type Row = CampusDetail["exams"][number];

/** Average, pass rate and entries over a set of mark groups. */
function sumUp(rows: Row[]) {
  const entries = rows.reduce((n, r) => n + r.entries, 0);
  return {
    entries,
    avg: entries ? Math.round(rows.reduce((n, r) => n + r.sum, 0) / entries) : 0,
    pass: entries ? Math.round((rows.reduce((n, r) => n + r.passed, 0) / entries) * 100) : 0,
  };
}

const groupBy = (rows: Row[], key: (r: Row) => string) => {
  const m = new Map<string, Row[]>();
  for (const r of rows) m.set(key(r), [...(m.get(key(r)) ?? []), r]);
  return [...m.entries()];
};

const byClass = (a: string, b: string) => classRank(a) - classRank(b) || a.localeCompare(b);

/** The same select every School Owner filter uses. */
function Pick({ label, value, onPick, all, opts }: { label: string; value: string; onPick: (v: string) => void; all?: string; opts: string[] }) {
  return (
    <Select className="input" style={{ width: "auto", height: 34 }} value={value} onChange={(e) => onPick(e.target.value)} aria-label={label}>
      {all ? <option value="all">{all}</option> : null}
      {opts.map((o) => (
        <option key={o} value={o}>
          {o}
        </option>
      ))}
    </Select>
  );
}

/** The campus filter, kept last in the bar as on every other page. */
const CampusPick = createContext<React.ReactNode>(null);

/** Tabs on the left, filters on the right: the same bar as Attendance. */
function Bar({ tabs, children }: { tabs: React.ReactNode; children?: React.ReactNode }) {
  const campus = useContext(CampusPick);
  return (
    <div className="card mb">
      <div className="cf-bar" style={{ borderBottom: 0 }}>
        {tabs}
        <span className="grow" />
        {children}
        {campus}
      </div>
    </div>
  );
}

/** A table card with the same heading style on every tab. */
function Listing({ title, sub, head, children }: { title: string; sub: string; head: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="card mb">
      <div className="card-head">
        <div>
          <h3>{title}</h3>
          <p>{sub}</p>
        </div>
      </div>
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>{head}</tr>
          </thead>
          <tbody>{children}</tbody>
        </table>
      </div>
    </div>
  );
}

const none = (cols: number, text: string) => (
  <tr>
    <td colSpan={cols} className="empty-row">
      {text}
    </td>
  </tr>
);

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** Columns a student can have: exam terms in school order, test types by name. */
const groupsOf = (rows: Row[]) => [...new Set(rows.map((r) => r.term))].sort((a, b) => TERMS.indexOf(a) - TERMS.indexOf(b) || a.localeCompare(b));

/** One student's marks: every subject across every term or test type. */
function StudentDrawer({ sid, student, rows, onClose, expected }: { sid: string | null; student?: { name: string; roll: number | null }; rows: Row[]; onClose: () => void; expected: string[] }) {
  const terms = groupsOf(rows);
  const subjects = [...new Set(rows.map((r) => r.subject))].sort();
  return (
    <DesignDrawer open={Boolean(sid)} onClose={onClose} title={student?.name ?? "Student"} icon="award" sub={student ? `Roll No. ${student.roll ?? "—"} · ${rows[0]?.cls ?? ""} · marks in %` : undefined} noAutofocus>
      <table className="table" data-no-paginate="true">
        <thead>
          <tr>
            <th>Subject</th>
            {terms.map((t) => (
              <th key={t} className="r">{t}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {subjects.map((n) => (
            <tr key={n}>
              <td>{n}</td>
              {terms.map((t) => {
                const m = rows.filter((r) => r.term === t && r.subject === n);
                return (
                  <td key={t} className="r num">{m.length ? sumUp(m).avg : "—"}</td>
                );
              })}
            </tr>
          ))}
          <tr>
            <td>
              <b>Average</b>
            </td>
            {terms.map((t) => {
              const a = sumUp(rows.filter((r) => r.term === t)).avg;
              return (
                <td key={t} className="r num">
                  <b>
                    {a}%{expected.every((n) => rows.some((r) => r.term === t && r.subject === n)) ? ` · ${gpGrade(a)}` : ""}
                  </b>
                </td>
              );
            })}
          </tr>
        </tbody>
      </table>
    </DesignDrawer>
  );
}

interface BoardProps {
  rows: Row[];
  students: CampusDetail["examStudents"];
  tabs: React.ReactNode;
  /** "Term" for exams, "Type" for tests. */
  by: "Term" | "Type";
  cls: string;
  setCls: (v: string) => void;
  picked: string;
  setPicked: (v: string) => void;
  classes: string[];
  groups: string[];
  empty: React.ReactNode;
  /** Exams only: each class's subjects, to spot a part-marked student. */
  classSubjects?: Record<string, string[]>;
}

/** Cards, class table and student results for one term or test type. */
function Board({ rows, students, tabs, by, cls, setCls, picked, setPicked, classes, groups, empty, classSubjects }: BoardProps) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const inClass = rows.filter((r) => cls === "all" || r.cls === cls);
  const term = groups.includes(picked) ? picked : groups[groups.length - 1] ?? "";
  const now = inClass.filter((r) => r.term === term);
  const filters = groups.length ? (
    <Bar tabs={tabs}>
      <Pick label="Filter by class" value={cls} onPick={setCls} all="All Classes" opts={classes} />
      <Pick label={`Filter by ${by.toLowerCase()}`} value={term} onPick={setPicked} opts={groups} />
    </Bar>
  ) : (
    <Bar tabs={tabs} />
  );
  if (!now.length)
    return (
      <>
        {filters}
        {empty}
      </>
    );
  const total = sumUp(now);
  const subjects = groupBy(now, (r) => r.subject).map(([subject, l]) => ({ subject, ...sumUp(l) })).sort((a, b) => b.avg - a.avg);
  const low = subjects[subjects.length - 1]!;
  const perClass = groupBy(now, (r) => r.cls).sort((a, b) => byClass(a[0], b[0])).map(([name, l]) => ({ name, ...sumUp(l) }));
  const bars = cls === "all" ? perClass : groupBy(now, (r) => r.subject).map(([name, l]) => ({ name, ...sumUp(l) })).sort((a, b) => a.name.localeCompare(b.name));
  const subjectNames = [...new Set(now.map((r) => r.subject))].sort();
  // One student's subjects side by side, best overall first. A failed subject means a failed result.
  const perStudent = groupBy(now, (r) => r.sid)
    .map(([sid, l]) => ({ sid, name: students[sid]?.name, roll: students[sid]?.roll, cls: l[0]!.cls, by: new Map(groupBy(l, (r) => r.subject).map(([n, x]) => [n, sumUp(x).avg])), ...sumUp(l), failed: groupBy(l, (r) => r.subject).filter(([, x]) => x.every((r) => !r.passed)).length }))
    .sort((a, b) => b.avg - a.avg || (a.name ?? "").localeCompare(b.name ?? ""));
  // As in School Admin: marks for only some of the class's subjects give no grade or pass yet.
  const expected = (name: string) => classSubjects?.[name] ?? [...new Set(now.filter((r) => r.cls === name).map((r) => r.subject))];
  const incomplete = new Set(by === "Term" ? perStudent.filter((s) => expected(s.cls).some((n) => !s.by.has(n))).map((s) => s.sid) : []);
  const complete = perStudent.filter((s) => !incomplete.has(s.sid));
  const passedAll = complete.filter((s) => !s.failed).length;
  const needle = query.trim().toLowerCase();
  // A chosen class lists all its students, also those with no mark yet.
  const marked = new Set(perStudent.map((s) => s.sid));
  const unmarked =
    cls === "all"
      ? []
      : Object.entries(students)
          .filter(([sid, x]) => x.cls === cls && x.active && !marked.has(sid))
          .map(([sid, x]) => ({ sid, name: x.name, roll: x.roll }))
          .sort((a, b) => a.name.localeCompare(b.name));
  const matches = (s: { name?: string; roll?: number | null }) => !needle || String(s.roll) === needle || (s.name ?? "").toLowerCase().includes(needle);
  const found = perStudent.filter(matches);
  const missing = unmarked.filter(matches);
  return (
    <>
      {filters}
      <div className="stats stats-4">
        <GpStat noCount label="Overall average" value={`${total.avg}%`} sub={`Grade ${gpGrade(total.avg)}`} />
        <GpStat noCount label="Pass rate" value={complete.length ? `${Math.round((passedAll / complete.length) * 100)}%` : "—"} sub={`${passedAll} of ${complete.length} students passed every subject`} />
        <GpStat noCount label="Strongest subject" value={subjects[0]!.subject} sub={`${subjects[0]!.avg}% average`} />
        <GpStat noCount label="Needs support" value={subjects.length > 1 ? low.subject : "—"} sub={subjects.length > 1 ? `${low.avg}% average` : "Only one subject here"} />
      </div>
      <ChartPair>
        <ChartCard title={cls === "all" ? "Average By Class" : "Average By Subject"} sub={`${cls === "all" ? term : `${cls} · ${term}`} · out of 100`}>
          <FitChart
            count={bars.length}
            make={(w) =>
              colChart({
                w,
                h: 200,
                labels: bars.map((x) => x.name.replace(/^Class /, "")),
                series: [{ name: "Average", color: SER.a, data: bars.map((x) => x.avg) }],
                valueLabels: (i) => `${bars[i]!.avg}%`,
                fmt: (n) => `${n}%`,
                tickFmt: (n) => `${n}%`,
                aria: cls === "all" ? "Average by class" : "Average by subject",
              })
            }
          />
        </ChartCard>
        <ChartCard title="Students By Grade" sub={`${cls === "all" ? term : `${cls} · ${term}`} · each student's average`}>
          <Donut html={donutChart(GRADES.map(([g, color]) => ({ name: `Grade ${g}`, color, value: complete.filter((x) => gpGrade(x.avg) === g).length })), complete.length, "students", "Students by grade")} />
        </ChartCard>
      </ChartPair>
      <div className="card mb">
        <div className="card-head">
          <div>
            <h3>Student Results</h3>
            <p>
              {cls === "all" ? "All classes" : cls} · {term} · {count(found.length + missing.length, "student")} · marks in %
            </p>
          </div>
        </div>
        <div className="cf-bar">
          <input className="input cf-search" type="search" placeholder="Name or roll no." value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search student" />
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Student</th>
                {cls === "all" ? <th>Class</th> : null}
                {subjectNames.map((n) => (
                  <th key={n} className="r">{n}</th>
                ))}
                <th className="r">Average</th>
                <th>Grade</th>
                <th>Result</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {found.map((s) => (
                <tr key={s.sid}>
                  <td>
                    <b>{s.name ?? "—"}</b>
                    <div className="muted">Roll No. {s.roll ?? "—"}</div>
                  </td>
                  {cls === "all" ? <td>{s.cls}</td> : null}
                  {subjectNames.map((n) => (
                    <td key={n} className="r num">{s.by.get(n) ?? "—"}</td>
                  ))}
                  <td className="r num">{s.avg}%</td>
                  <td>{incomplete.has(s.sid) ? "—" : gpGrade(s.avg)}</td>
                  <td>
                    {incomplete.has(s.sid) ? <GpBadge t="Incomplete" kind="gray" /> : <GpBadge t={s.failed ? `Failed in ${s.failed}` : "Passed"} kind={s.failed ? "red" : "green"} />}
                  </td>
                  <td>
                    <button type="button" className="btn btn-sm" onClick={() => setOpen(s.sid)}>
                      View
                    </button>
                  </td>
                </tr>
              ))}
              {missing.map((s) => (
                <tr key={s.sid}>
                  <td>
                    <b>{s.name}</b>
                    <div className="muted">Roll No. {s.roll ?? "—"}</div>
                  </td>
                  {subjectNames.map((n) => (
                    <td key={n} className="r num">—</td>
                  ))}
                  <td className="r num">—</td>
                  <td>—</td>
                  <td>
                    <GpBadge t="Not marked" kind="gray" />
                  </td>
                  <td />
                </tr>
              ))}
              {found.length || missing.length ? null : none(subjectNames.length + (cls === "all" ? 6 : 5), "No student matches this search.")}
            </tbody>
          </table>
        </div>
      </div>
      <StudentDrawer sid={open} student={open ? students[open] : undefined} rows={rows.filter((r) => r.sid === open)} onClose={() => setOpen(null)} expected={by === "Term" && open ? classSubjects?.[students[open]?.cls ?? ""] ?? [] : []} />
    </>
  );
}

/** Two chart cards side by side, same height. */
function ChartPair({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid-2 mb" style={{ alignItems: "stretch" }}>
      {children}
    </div>
  );
}

function ChartCard({ title, sub, children }: { title: string; sub: string; children: React.ReactNode }) {
  return (
    <div className="card">
      <div className="card-head">
        <div>
          <h3>{title}</h3>
          <p>{sub}</p>
        </div>
      </div>
      <div className="card-body">{children}</div>
    </div>
  );
}

const GRADES: Array<[string, string]> = [["A+", "var(--navy)"], ["A", "var(--green)"], ["B", "var(--blue)"], ["C", "var(--amber)"], ["D", "var(--muted)"], ["E", "var(--red)"]];

/** Not the kit's <Chart>: its `.chart svg` rule stretches a pie to the card width. */
const Donut = ({ html }: { html: string }) => <div dangerouslySetInnerHTML={{ __html: html }} />;

function Exams({ rows, students, tabs, classSubjects }: { rows: Row[]; students: CampusDetail["examStudents"]; tabs: React.ReactNode; classSubjects?: Record<string, string[]> }) {
  const [cls, setCls] = useState("all");
  const [picked, setPicked] = useState("");
  const groups = groupsOf(rows.filter((r) => cls === "all" || r.cls === cls));
  return (
    <Board rows={rows} students={students} tabs={tabs} by="Term" classSubjects={classSubjects} cls={cls} setCls={setCls} picked={picked} setPicked={setPicked} classes={[...new Set(rows.map((r) => r.cls))].sort(byClass)} groups={groups}
      empty={<EmptyState icon="award" title="No Results Yet" text="Results appear once marks are entered for a term." />} />
  );
}

function Tests({ data, tabs }: { data: CampusDetail; tabs: React.ReactNode }) {
  const [cls, setCls] = useState("all");
  const [picked, setPicked] = useState("");
  const kind = (t: CampusDetail["tests"][number]) => t.test_type || "Test";
  const all = data.tests;
  if (!all.length)
    return (
      <>
        <Bar tabs={tabs} />
        <EmptyState icon="chart" title="No Tests Yet" text="Tests appear once teachers schedule them." />
      </>
    );
  // Types are the ones tests were created with; those with marks come last so the page opens on results.
  const inClass = all.filter((t) => cls === "all" || t.class_name === cls);
  const marked = new Set(data.testRows.filter((r) => cls === "all" || r.cls === cls).map((r) => r.term));
  const groups = [...new Set(inClass.map(kind))].sort((a, b) => Number(marked.has(a)) - Number(marked.has(b)) || a.localeCompare(b));
  const type = groups.includes(picked) ? picked : groups[groups.length - 1] ?? "";
  return (
    <Board rows={data.testRows} students={data.examStudents} tabs={tabs} by="Type" cls={cls} setCls={setCls} picked={type} setPicked={setPicked} classes={[...new Set(all.map((t) => t.class_name))].sort(byClass)} groups={groups}
      empty={<EmptyState icon="chart" title="No Marks Yet" text="Results appear once the teacher enters marks for these tests." />} />
  );
}

function Meetings({ rows, tabs }: { rows: CampusDetail["ptms"]; tabs: React.ReactNode }) {
  const [cls, setCls] = useState("all");
  const [status, setStatus] = useState("all");
  if (!rows.length)
    return (
      <>
        <Bar tabs={tabs} />
        <EmptyState icon="calendar" title="No Meetings Yet" text="Parent meetings appear once the campus schedules them." />
      </>
    );
  const list = rows.filter((p) => (cls === "all" || p.cls === cls) && (status === "all" || p.status === status)).sort((a, b) => b.date.localeCompare(a.date));
  const n = (st: string) => list.filter((p) => p.status === st).length;
  return (
    <>
      <Bar tabs={tabs}>
        <Pick label="Filter by class" value={cls} onPick={setCls} all="All Classes" opts={[...new Set(rows.map((p) => p.cls))].filter((x) => x !== "All classes").sort(byClass)} />
        <Pick label="Filter by status" value={status} onPick={setStatus} all="All Statuses" opts={[...new Set(rows.map((p) => p.status))]} />
      </Bar>
      <div className="stats stats-4">
        <GpStat noCount label="Total meetings" value={list.length} sub="This session" />
        <GpStat noCount label="PTMs completed" value={n("Completed")} sub="Already held" />
        <GpStat noCount label="Upcoming PTMs" value={n("Upcoming")} sub="Not yet held" />
        <GpStat noCount label="Cancelled" value={n("Cancelled")} sub="Not held" />
      </div>
      <Listing
        title="Parent Meetings"
        sub={count(list.length, "meeting")}
        head={
          <>
            <th>Date</th>
            <th>Meeting</th>
            <th>Class</th>
            <th>Teacher</th>
            <th>Venue</th>
            <th>Status</th>
          </>
        }
      >
        {list.map((p) => (
          <tr key={p.id}>
            <td className="nw">{p.date ? fdate(p.date) : "—"}</td>
            <td>{p.agenda || "Parent meeting"}</td>
            <td>{p.cls}</td>
            <td>{p.teacher || "—"}</td>
            <td>
              {p.mode === "Online" && /^https?:\/\//i.test(p.link ?? "") ? (
                <a className="btn btn-sm" href={p.link} target="_blank" rel="noopener noreferrer">
                  Join
                </a>
              ) : (
                p.mode || "—"
              )}
            </td>
            <td>
              <GpBadge t={p.status} kind={p.status === "Upcoming" ? "blue" : p.status === "Cancelled" ? "red" : "green"} />
            </td>
          </tr>
        ))}
        {list.length ? null : none(6, "No meetings match these filters.")}
      </Listing>
    </>
  );
}

export function CampusResultsView({ c, campusPick }: { c: GpCampus; campusPick: React.ReactNode }) {
  const { cfeat } = useGpCampuses();
  const { data, error } = useCampusDetail(c.id);
  const tabs = ([["exams", "Exams", "exams"], ["tests", "Tests", "testreports"], ["ptm", "Meetings", "ptm"]] as const).filter((t) => cfeat(c, t[2]));
  const [picked, setPicked] = useState<string>("exams");
  const tab = tabs.some((t) => t[0] === picked) ? picked : tabs[0]?.[0];
  const bar = tabs.length > 1 ? <Segx opts={tabs.map((t) => [t[0], t[1]] as [string, React.ReactNode])} cur={tab!} onPick={setPicked} /> : null;
  return (
    <CampusPick.Provider value={campusPick}>
      {error ? (
        <>
          <Bar tabs={bar} />
          <EmptyState icon="alert" title="Could Not Load Records" text={error} />
        </>
      ) : !data ? (
        <div className="empty-row">Loading…</div>
      ) : tab === "exams" ? (
        <Exams rows={data.exams} students={data.examStudents} classSubjects={data.classSubjects} tabs={bar} />
      ) : tab === "tests" ? (
        <Tests data={data} tabs={bar} />
      ) : tab === "ptm" ? (
        <Meetings rows={data.ptms} tabs={bar} />
      ) : null}
    </CampusPick.Provider>
  );
}
