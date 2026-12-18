"use client";

/**
 * School Admin · Test Reports — exact port of design P['ad-test-reports'] + trByTest / trBySubject / trByStudent.
 * App tests hold only class-level results (avgScore, passPct); per-student scores are not in the store,
 * so student cells use the design's "no score" branch ("—").
 */

import { gradeFor, passPct } from "@/lib/config/passMark";
import React from "react";
import { Icon } from "@/components/design/Icon";
import { SearchSelect } from "@/components/design/SearchSelect";
import { Chart, Tween } from "@/components/design/kit";
import { SER, colChart, fdate, lineChart, tipAttr } from "@/lib/design/charts";
import { exportPrintPDF } from "@/lib/utils/format";
import { avatarTone, initials } from "@/lib/design/markup";
import { AdHead, AdStat, CardHead, Person, Segx, StatClick, WEEKDAY, dlCSV, fshort } from "@/components/admin/adKit";
import { useAdminUi, useAdminView } from "@/components/admin/adminUi";
import { useTests, type TsView } from "@/components/admin/TestScheduleView";

const dow = (iso: string) => new Date(`${iso}T00:00:00`).getDay();
const kindCls = (k: string) => (/exam/i.test(k) ? "k-exam" : k === "Quiz" ? "k-quiz" : k === "Practical" ? "k-prac" : "k-unit");
const trGrade = gradeFor;
const r1 = (v: number | null) => (v == null ? "—" : `${Math.round(v * 10) / 10}%`);
const mean = (a: Array<number | null>) => {
  const v = a.filter((x): x is number => x != null);
  return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null;
};
const pad = (n: number) => String(n).padStart(2, "0");
const BOX: React.CSSProperties = { padding: "10px 12px", border: "1px solid var(--border)", borderRadius: 10, textAlign: "center", background: "var(--fill-2)" };
const SBOX: React.CSSProperties = { padding: "8px 14px", border: "1px solid var(--border)", borderRadius: 10, textAlign: "center", background: "var(--fill-2)" };

const passedOf = (t: TsView, n: number) => (t.passPct != null ? Math.round((t.passPct / 100) * n) : 0);

export function TestReportsView() {
  const { ui: U, setUi } = useAdminUi();
  const v = useAdminView();
  const T = useTests();
  const ui = { trTab: U.trTab || "test", trCls: U.trCls || (v.classLabels.includes("Class One-A") ? "Class One-A" : v.classLabels[0] ?? ""), trSub: U.trSub || "all", trTest: U.trTest || "", trStu: U.trStu || "" };
  // A test dated in the future cannot have results yet, so it stays out of the reports.
  const done = T.filter((t) => t.done && t.date <= v.today);
  const tests = done.filter((t) => t.className === ui.trCls && (ui.trSub === "all" || t.subject === ui.trSub)).sort((a, b) => a.date.localeCompare(b.date));
  const kids = v.students.filter((s) => s.className === ui.trCls);
  const avg = mean(tests.map((t) => t.avg));
  // Same count as the "Passed x/y" box of a test (rounded head count), summed over the tests that have a pass rate.
  const rated = tests.filter((x) => x.passPct != null);
  const passAll = rated.length && kids.length ? (rated.reduce((a, x) => a + passedOf(x, kids.length), 0) / (rated.length * kids.length)) * 100 : null;
  const subs = [...new Set(tests.map((t) => t.subject))];
  const subAvg = subs.map((s) => [s, mean(tests.filter((t) => t.subject === s).map((t) => t.avg)) ?? 0] as [string, number]).sort((a, b) => b[1] - a[1]);
  const t = tests.find((x) => x.id === ui.trTest) ?? tests[tests.length - 1];
  const k = kids.find((x) => x.id === ui.trStu) ?? kids[0];
  const allSubs = [...new Set(done.map((x) => x.subject))];

  const exportCSV = () =>
    dlCSV(`test-report-${ui.trCls}.csv`, [
      ["Student", "Admission no.", ...tests.map((x) => `${x.date} ${x.subject} ${x.kind} (/${x.totalMarks})`), "Average %"],
      ...kids.map((s) => [s.name, s.id, ...tests.map(() => "—"), "—"]),
    ]);
  const exportPDF = () =>
    exportPrintPDF(
      "Test Report",
      `${ui.trCls} · ${tests.length} marked tests`,
      ["Date", "Subject", "Type", "Title", "Marks", "Class avg", "Pass rate"],
      tests.map((x) => [fdate(x.date), x.subject, x.kind, x.title, x.totalMarks, r1(x.avg), x.passPct != null ? `${x.passPct}%` : "—"])
    );

  let body: React.ReactNode;
  if (!tests.length || !t)
    body = (
      <div className="card">
        <div className="empty-row">
          {ui.trCls ? (
            <>
              No marked tests for {ui.trCls}
              {ui.trSub !== "all" ? ` in ${ui.trSub}` : ""} yet.
            </>
          ) : (
            "No classes yet. Add a class in School Setup, then marked tests will show here."
          )}
        </div>
      </div>
    );
  else if (ui.trTab === "test") body = <ByTest tests={tests} t={t} kids={kids} onPick={(id) => setUi({ trTest: id })} onStu={(id) => setUi({ trTab: "student", trStu: id })} />;
  else if (ui.trTab === "subject") body = <BySubject tests={tests} subAvg={subAvg} done={done} classes={v.classLabels} trCls={ui.trCls} />;
  else body = k ? <ByStudent tests={tests} k={k} kids={kids} onStu={(id) => setUi({ trStu: id })} /> : null;

  return (
    <>
      <AdHead
        school={v.school}
        campus={v.campusName}
        title="Test Reports"
        sub="Test-by-test and subject-wise scores, class averages, and student performance trends."
        actions={
          <>
            <button className="btn" onClick={exportCSV}>
              <Icon name="download" size={15} />
              Export CSV
            </button>
            <button type="button" className="btn" onClick={exportPDF}>
              <Icon name="file" size={15} />
              Export PDF
            </button>
          </>
        }
      />
      <div className="card mb">
        <div className="toolbar" style={{ flexWrap: "wrap", gap: 10 }}>
          <Segx
            cur={ui.trTab}
            onPick={(x) => setUi({ trTab: x })}
            opts={[
              ["test", <><Icon name="clip" size={13} />By test</>],
              ["subject", <><Icon name="layers" size={13} />By subject</>],
              ["student", <><Icon name="trend" size={13} />Student trend</>],
            ]}
          />
          <SearchSelect
            name="cls"
            compact
            opts={v.classLabels}
            value={ui.trCls}
            onChange={(val) => setUi({ trCls: val, trTest: "", trStu: "" })}
            aria-label="Class"
          />
          <SearchSelect
            name="sub"
            compact
            opts={[["all", "All subjects"], ...allSubs]}
            value={ui.trSub}
            onChange={(val) => setUi({ trSub: val, trTest: "" })}
            aria-label="Subject"
          />
          <span className="grow" />
          <span className="sm muted">
            {tests.length} marked test{tests.length === 1 ? "" : "s"} · {kids.length} students
          </span>
        </div>
      </div>
      <div className="stats mb">
        <StatClick onClick={() => setUi({ trTab: "test" })}>
          <AdStat label="Tests marked" value={<Tween k="tr-n" val={tests.length} />} sub={`${ui.trCls}${ui.trSub !== "all" ? ` · ${ui.trSub}` : ""}`} />
        </StatClick>
        <StatClick onClick={() => setUi({ trTab: "subject" })}>
          <AdStat label="Class average" value={r1(avg)} sub={avg != null ? `Grade ${trGrade(avg)} overall` : "—"} />
        </StatClick>
        <StatClick onClick={() => setUi({ trTab: "test" })}>
          <AdStat label="Pass rate" value={passAll != null ? `${Math.round(passAll)}%` : "—"} sub={`Scores of ${passPct()}% or more`} />
        </StatClick>
        <StatClick onClick={() => setUi({ trTab: "subject" })}>
          <AdStat
            label="Strongest subject"
            value={subAvg[0] ? subAvg[0][0] : "—"}
            sub={subAvg[0] ? `Average ${r1(subAvg[0][1])}${subAvg.length > 1 ? ` · weakest ${subAvg[subAvg.length - 1]![0]}` : ""}` : "—"}
          />
        </StatClick>
      </div>
      {body}
    </>
  );
}

function ByTest({ tests, t, kids, onPick, onStu }: { tests: TsView[]; t: TsView; kids: ReturnType<typeof useAdminView>["students"]; onPick: (id: string) => void; onStu: (id: string) => void }) {
  const bins: Array<[string, number, number]> = [["<50", 0, 50], ["50–59", 50, 60], ["60–69", 60, 70], ["70–79", 70, 80], ["80–89", 80, 90], ["90+", 90, 101]];
  const cnt = bins.map(() => 0);
  const passed = passedOf(t, kids.length);
  return (
    <>
      <div className="card mb">
        <div className="card-head" style={{ flexWrap: "wrap", gap: 10 }}>
          <div>
            <h3>
              <span className="h-ic t-blue">
                <Icon name="clip" size={15} />
              </span>
              Select marked test
            </h3>
            <p>Click any test below to view its score distribution and student ranking</p>
          </div>
          <span className="sm muted">
            {tests.length} test{tests.length === 1 ? "" : "s"} · newest first
          </span>
        </div>
        <div className="card-body" style={{ padding: "12px 16px" }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(220px,1fr))", gap: 10 }}>
            {tests
              .slice()
              .reverse()
              .map((x) => {
                const a = Math.round(x.avg), on = x.id === t.id;
                return (
                  <button
                    type="button"
                    key={x.id}
                    onClick={() => onPick(x.id)}
                    style={{
                      textAlign: "left", padding: "11px 13px", borderRadius: 10, border: `1.5px solid ${on ? "var(--navy)" : "var(--border)"}`,
                      background: on ? "var(--blue-bg)" : "var(--surface)", cursor: "pointer", display: "flex", flexDirection: "column", gap: 5, transition: "border-color .15s,background .15s",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, width: "100%" }}>
                      <span className={`kind ${kindCls(x.kind)}`}>{x.kind}</span>
                      <span className="strong num" style={{ fontSize: 13, color: a >= 80 ? "var(--emerald)" : a < 60 ? "var(--rose)" : "var(--navy)" }}>
                        {a}% avg
                      </span>
                    </div>
                    <div className="strong" style={{ fontSize: "13.5px", color: "var(--text)" }}>
                      {x.subject}
                    </div>
                    <div className="sm muted" style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {x.title} · {fshort(x.date)}
                    </div>
                  </button>
                );
              })}
          </div>
        </div>
      </div>
      <div className="grid-2">
        <div className="card">
          <CardHead icon="award" tone="t-navy" title={`${t.subject} · ${t.title}`} sub={`${t.kind} · ${WEEKDAY[dow(t.date)]}, ${fdate(t.date)} · out of ${t.totalMarks} · ${t.teacher}`} />
          <div className="card-body">
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4,minmax(0,1fr))", gap: 10, marginBottom: 16 }}>
              <div style={BOX}>
                <div className="strong num" style={{ fontSize: 16, color: "var(--navy)" }}>
                  {r1(t.avg)}
                </div>
                <div className="sm muted">Class avg</div>
              </div>
              <div style={BOX}>
                <div className="strong num" style={{ fontSize: 16, color: "var(--emerald)" }}>
                  —
                </div>
                <div className="sm muted">Highest</div>
              </div>
              <div style={BOX}>
                <div className="strong num" style={{ fontSize: 16, color: "var(--rose)" }}>
                  —
                </div>
                <div className="sm muted">Lowest</div>
              </div>
              <div style={BOX}>
                <div className="strong num" style={{ fontSize: 16, color: "var(--text)" }}>
                  {passed}/{kids.length}
                </div>
                <div className="sm muted">Passed</div>
              </div>
            </div>
            <Chart
              svg={colChart({
                labels: bins.map((b) => b[0]),
                series: [{ name: "Students", color: SER.a, data: cnt }],
                h: 190,
                int: true,
                tickFmt: (x) => String(Math.round(x)),
                tips: (i) => tipAttr(`Scored ${bins[i]![0]}%`, [[SER.a, "Students", String(cnt[i])]]),
                valueLabels: (i) => (cnt[i] ? String(cnt[i]) : ""),
                aria: "Score distribution",
              })}
            />
          </div>
        </div>
        <div className="card">
          <CardHead icon="list" tone="t-amber" title="Student results ranking" sub="Click any student to open their performance trend" />
          <div className="table-wrap">
            <table className="table compact">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Student</th>
                  <th>Score</th>
                  <th>%</th>
                  <th>Grade</th>
                  <th>vs Avg</th>
                </tr>
              </thead>
              <tbody>
                {kids.map((s) => (
                  <tr className="click" key={s.id} onClick={() => onStu(s.id)}>
                    <td className="num muted">—</td>
                    <td>
                      <Person name={s.name} sub={`Roll ${pad(s.roll)}`} />
                    </td>
                    <td className="num">
                      <span className="muted">—</span>
                    </td>
                    <td className="num">—</td>
                    <td>—</td>
                    <td className="num">—</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </>
  );
}

function BySubject({ tests, subAvg, done, classes, trCls }: { tests: TsView[]; subAvg: Array<[string, number]>; done: TsView[]; classes: string[]; trCls: string }) {
  const pts = tests.map((t) => ({ l: fshort(t.date), full: `${t.subject} · ${t.title} · ${fdate(t.date)}`, v: Math.round(t.avg * 10) / 10, name: "Class average" }));
  const subs = [...new Set(done.map((t) => t.subject))];
  const cell = (c: string, s: string) => mean(done.filter((t) => t.className === c && t.subject === s).map((t) => t.avg));
  return (
    <>
      <div className="grid-2 mb">
        <div className="card">
          <CardHead icon="layers" tone="t-blue" title="Subject averages" sub={`${trCls} · all marked tests`} />
          <div className="card-body">
            <Chart
              svg={colChart({
                labels: subAvg.map((s) => s[0].replace("Computer Science", "Computer").replace("Social Studies", "Social St.")),
                series: [{ name: "Average", color: SER.a, data: subAvg.map((s) => Math.round(s[1])) }],
                h: 220,
                fmt: (x) => `${x}%`,
                tickFmt: (x) => `${Math.round(x)}%`,
                tips: (i) => tipAttr(subAvg[i]![0], [[SER.a, "Class average", r1(subAvg[i]![1])], ["", "Tests", String(tests.filter((t) => t.subject === subAvg[i]![0]).length)]]),
                valueLabels: (i) => `${Math.round(subAvg[i]![1])}%`,
                aria: "Average score by subject",
              })}
            />
          </div>
        </div>
        <div className="card">
          <CardHead icon="trend" tone="t-navy" title="Class average over time" sub="Each point is one test" />
          <div className="card-body">
            {pts.length > 1 ? (
              <Chart
                svg={lineChart("tr-avg", {
                  pts,
                  min: Math.min(50, Math.floor(Math.min(...pts.map((p) => p.v)) / 10) * 10),
                  max: 100,
                  fmt: (x) => `${x}%`,
                  tickFmt: (x) => `${Math.round(x)}%`,
                  target: 70,
                  targetLabel: "Goal",
                  aria: "Class average by test",
                })}
              />
            ) : (
              <div className="empty-row">Needs at least two tests.</div>
            )}
          </div>
        </div>
      </div>
      <div className="card">
        <CardHead icon="grid" tone="t-amber" title="Subject × class comparison" sub="Average score in every marked test · all classes" />
        <div className="table-wrap">
          <table className="table heat">
            <thead>
              <tr>
                <th>Subject</th>
                {classes.map((c) => (
                  <th key={c}>{c}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {subs.map((s) => (
                <tr key={s}>
                  <td className="strong">{s}</td>
                  {classes.map((c) => {
                    const x = cell(c, s);
                    return (
                      <td className="num" key={c}>
                        <span className="heat-c" style={{ ["--h" as string]: x == null ? 0 : Math.max(0, (x - 50) / 50) }}>
                          {r1(x)}
                        </span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

function ByStudent({ tests, k, kids, onStu }: { tests: TsView[]; k: ReturnType<typeof useAdminView>["students"][number]; kids: ReturnType<typeof useAdminView>["students"]; onStu: (id: string) => void }) {
  const cls = mean(tests.map((t) => t.avg));
  const subs = [...new Set(tests.map((t) => t.subject))].map((s) => [s, mean(tests.filter((t) => t.subject === s).map((t) => t.avg))] as [string, number | null]);
  const sibs = k.familyId ? kids.filter((x) => x.familyId === k.familyId && x.id !== k.id) : [];
  const ini = initials(k.name);
  return (
    <>
      <div className="card mb" style={{ padding: "18px 20px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
          <span className="avatar lg" data-tone={avatarTone(ini)}>
            {ini}
          </span>
          <div>
            <div style={{ fontSize: 16, fontWeight: 700, color: "var(--text)" }}>{k.name}</div>
            <div className="sm muted">
              {k.id} · {k.className} · Roll {pad(k.roll)}
              {sibs.length ? ` · sibling of ${sibs.map((x) => x.name.split(" ")[0]).join(", ")}` : ""}
            </div>
          </div>
          <SearchSelect
            name="stu"
            compact
            opts={kids.map((s) => [s.id, s.name] as [string, string])}
            value={k.id}
            onChange={onStu}
            aria-label="Choose student"
          />
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <div style={{ ...SBOX, minWidth: 105 }}>
            <div className="strong num" style={{ fontSize: "15.5px", color: "var(--navy)" }}>
              —
            </div>
            <div className="sm muted">Avg · Grade —</div>
          </div>
          <div style={{ ...SBOX, minWidth: 95 }}>
            <div className="strong num" style={{ fontSize: "15.5px", color: "var(--text)" }}>
              #— / {kids.length}
            </div>
            <div className="sm muted">Class rank</div>
          </div>
          <div style={{ ...SBOX, minWidth: 105 }}>
            <div className="strong num" style={{ fontSize: "15.5px", color: "var(--rose)" }}>
              —
            </div>
            <div className="sm muted">vs Class avg</div>
          </div>
        </div>
      </div>
      <div className="grid-2">
        <div className="card">
          <CardHead icon="trend" tone="t-blue" title="Score trend" sub={`Percentage in each test · class average ${r1(cls)}`} />
          <div className="card-body">
            <div className="empty-row">Needs at least two tests.</div>
          </div>
        </div>
        <div className="card">
          <CardHead icon="layers" tone="t-amber" title="By subject" sub="Student average vs class average" />
          <div className="card-body tr-subs">
            {subs.map(([s, c]) => (
              <div className="trs-row" key={s}>
                <span className="trs-n">{s}</span>
                <span className="trs-bar">
                  <span className="me" style={{ width: "0%" }} />
                  <i className="cl" style={{ left: `${c ?? 0}%` }} title={`Class average ${r1(c)}`} />
                </span>
                <span className="trs-v">—</span>
              </div>
            ))}
            <div className="trs-leg">
              <span>
                <i className="me" />
                {k.name.split(" ")[0]}
              </span>
              <span>
                <i className="cl" />
                Class average
              </span>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
