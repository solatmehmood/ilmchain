"use client";

/** Exact port of design P['t-marks'] (teacher-locked.html ~6302, final definition) + A['marks-*'] / IN.mark handlers. */

import React from "react";
import { Icon } from "@/components/design/Icon";
import { designToast } from "@/lib/design/toasts";
import { TC_HEX } from "@/lib/design/tcMarkup";
import { useTcUi, useTcView, EXAM_TERMS, SUBJECTS, TEST_SUBJ, gradeKind, pad, type MarkCell } from "@/components/teacher/tcUi";
import { Person, TcBadge, TcExportBtn, TcHead, pf, rowCalc, tcCSV, tcPDF, validP, validW } from "@/components/teacher/tcKit";

/** Design TEST_TEACH: who teaches each subject of a class (class-teacher view of the other subjects). */
const TEST_TEACH: Record<string, Record<string, string>> = {};

export function ExamMarksView() {
  const { ui, setUi, setExt, guard, locked, open } = useTcUi();
  const v = useTcView();
  const cls = v.myClasses.includes(ui.marks.cls) ? ui.marks.cls : v.myClasses[0] ?? "";
  const subject = v.mySubjects(cls).includes(ui.marks.subject) ? ui.marks.subject : v.mySubjects(cls)[0] ?? "";
  const term = ui.marks.term;
  const key = `${term}|${cls}|${subject}`;
  const mine = v.myTeach.find((x) => x.cls === cls) || { subjects: [] as string[], ct: false };
  const myPending = v.myTeach.flatMap((x) => (x.subjects.length ? x.subjects : []).filter((sub) => !v.marks[`${term}|${x.cls}|${sub}`]).map((sub) => [x.cls, sub] as [string, string]));
  const others = mine.ct ? (TEST_SUBJ[cls] || SUBJECTS).filter((sub) => !mine.subjects.includes(sub)) : [];
  const d: Record<string, MarkCell> = ui.marks.draft ?? JSON.parse(JSON.stringify(v.marks[key] || {}));
  const list = v.studentsIn(cls);
  const dis = locked;
  const setSheet = (patch: Partial<typeof ui.marks>) => setUi((u) => ({ marks: { ...u.marks, cls, subject, ...patch, draft: null, dirty: false } }));

  const totals = list.map((s) => rowCalc(d[s.id])).filter(Boolean).map((x) => x!.t);
  const avg = totals.length ? totals.reduce((a, b) => a + b, 0) / totals.length : 0;

  const onMark = (sid: string, k: "w" | "p", val: string) => {
    const nd = { ...d, [sid]: { ...(d[sid] || { w: "", p: "" }), [k]: val === "" ? "" : +val } };
    setUi((u) => ({ marks: { ...u.marks, cls, subject, draft: nd, dirty: true } }));
  };
  const save = () => {
    if (!guard()) return;
    const bad = list.filter((s) => d[s.id] && (!validW(d[s.id]!.w) || !validP(d[s.id]!.p)));
    if (bad.length) return designToast(pf(`Fix out-of-range marks for ${bad.length} student${bad.length > 1 ? "s" : ""} (written ≤ 70, practical ≤ 30).`), "error");
    const clean: Record<string, { w: number; p: number }> = {};
    list.forEach((s) => {
      const m = d[s.id];
      if (m && m.w !== "" && m.w != null && m.p !== "" && m.p != null) clean[s.id] = { w: +m.w, p: +m.p };
    });
    if (!Object.keys(clean).length) return designToast("Enter marks for at least one student before saving.", "error");
    setExt((e) => ({ ...e, marks: { ...e.marks, [key]: clean } }));
    v.store.saveMarks(term, cls, subject, Object.fromEntries(Object.entries(clean).map(([id, m]) => [id, m.w + m.p])));
    setUi((u) => ({ marks: { ...u.marks, cls, subject, draft: null, dirty: false } }));
    designToast(pf(`${subject} marks saved for ${Object.keys(clean).length} students · ${term}.`));
  };
  const csv = () => {
    const rows: Array<Array<string | number>> = [["Roll", "Student ID", "Student Name", "Term", "Class", "Subject", "Written / 70", "Practical / 30", "Total / 100", "Grade"]];
    list.forEach((s) => {
      const m = d[s.id] || {}, r = rowCalc(m);
      rows.push([pad(s.roll), s.id, s.name, term, cls, subject, m.w ?? "", m.p ?? "", r ? r.t : "", r ? r.g : "Pending"]);
    });
    tcCSV(`exam-marks-${cls.toLowerCase().replace(/\s+/g, "-")}-${subject.toLowerCase().replace(/\s+/g, "-")}.csv`, rows, "Exam Marks CSV downloaded.");
  };
  const pdf = () => {
    const rows = list.map((s) => {
      const m = d[s.id] || {}, r = rowCalc(m);
      return [pad(s.roll), s.name, s.id, m.w ?? "—", m.p ?? "—", r ? r.t : "—", r ? r.g : "Pending"];
    });
    tcPDF(v, `Exam Marks · ${cls} · ${subject}`, `${term} · ${list.length} students`, ["Roll", "Student", "ID", "Written / 70", "Practical / 30", "Total / 100", "Grade"], rows);
  };

  return (
    <>
      <TcHead
        v={v}
        title="Exam Marks"
        sub="Enter written and practical marks. Totals and grades are calculated automatically."
        actions={
          <>
            <TcExportBtn onClick={() => open({ kind: "export", k: "marks" })} />
            <button type="button" className="btn btn-sm" onClick={csv}>
              <Icon name="download" size={14} />
              Export CSV
            </button>
            <button type="button" className="btn btn-sm btn-primary" onClick={pdf}>
              <Icon name="file" size={14} />
              Export PDF
            </button>
          </>
        }
      />
      <div className="card">
        <div className="toolbar">
          <select name="term" aria-label="Term" value={term} onChange={(e) => setSheet({ term: e.target.value })}>
            {EXAM_TERMS.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <select name="cls" aria-label="Class" value={cls} onChange={(e) => setSheet({ cls: e.target.value })}>
            {v.myTeach.map((x) => (
              <option key={x.cls} value={x.cls}>
                {x.cls}
                {x.ct ? " · Class Teacher" : ""}
              </option>
            ))}
          </select>
          <select name="subject" aria-label="Subject" value={subject} onChange={(e) => setSheet({ subject: e.target.value })}>
            {v.mySubjects(cls).map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <span className="grow" />
          {myPending.length ? (
            <span className="row sm muted">
              Pending {term}:{" "}
              {myPending.map(([c, sub], i) => (
                <React.Fragment key={`${c}|${sub}`}>
                  {i ? " " : null}
                  <button type="button" className="chip" onClick={() => setSheet({ cls: c, subject: sub })}>
                    {c} · {sub}
                  </button>
                </React.Fragment>
              ))}
            </span>
          ) : (
            <span className="sm muted">
              <Icon name="check" size={13} /> All your {term} marks are entered
            </span>
          )}
        </div>
        {others.length ? (
          <div className="ct-note">
            <Icon name="users" size={14} />
            <span>As class teacher of {cls}, you can track the other subjects:</span>
            {others.map((sub) => {
              const done = !!v.marks[`${term}|${cls}|${sub}`], who = (TEST_TEACH[cls] || {})[sub] || "";
              return (
                <span key={sub} className={`ct-sub ${done ? "ok" : ""}`} title={who}>
                  <Icon name={done ? "check" : "clock"} size={12} />
                  {sub}
                  {who ? ` · ${who.replace(/^(Mr\.|Ms\.)\s*/, "")}` : ""}
                </span>
              );
            })}
          </div>
        ) : null}
        <div className="sm sec row" style={{ padding: "10px 18px", borderBottom: "1px solid var(--border)", background: TC_HEX.noteBg }}>
          <Icon name="info" size={15} /> Written out of 70 · Practical / oral out of 30 · Grades: A+ ≥ 90, A ≥ 80, B ≥ 70, C ≥ 60, D ≥ 50, F below 50
        </div>
        <div className="table-wrap">
          <table className="table t-marks-tbl">
            <thead>
              <tr>
                <th>Roll</th>
                <th>Student</th>
                <th>Written / 70</th>
                <th>Practical / 30</th>
                <th>Total / 100</th>
                <th>Grade</th>
              </tr>
            </thead>
            <tbody>
              {list.length ? (
                list.map((s) => {
                  const m = d[s.id] || {};
                  const r = ui.marks.dirty && !(validW(m.w) && validP(m.p)) ? null : rowCalc(m);
                  return (
                    <tr key={s.id}>
                      <td className="mono strong">{pad(s.roll)}</td>
                      <td>
                        <Person name={s.name} sub={s.id} />
                      </td>
                      <td>
                        <input className={`marks-in ${validW(m.w) ? "" : "invalid"}`} type="number" min={0} max={70} step={1} value={m.w ?? ""} aria-label={`Written marks for ${s.name}`} disabled={dis} onChange={(e) => onMark(s.id, "w", e.target.value)} />
                      </td>
                      <td>
                        <input className={`marks-in ${validP(m.p) ? "" : "invalid"}`} type="number" min={0} max={30} step={1} value={m.p ?? ""} aria-label={`Practical marks for ${s.name}`} disabled={dis} onChange={(e) => onMark(s.id, "p", e.target.value)} />
                      </td>
                      <td className="strong num" id={`mt-${s.id}`}>
                        {r ? r.t : <span className="muted">—</span>}
                      </td>
                      <td id={`mg-${s.id}`}>{r ? <TcBadge t={r.g} kind={gradeKind(r.g)} /> : <span className="muted">—</span>}</td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={6}>
                    <div className="empty-row">No students in this class.</div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="card-foot">
          <span id="marks-stats" className="row" style={{ gap: 20 }}>
            {totals.length ? (
              <span className="row" style={{ gap: 20 }}>
                <span>
                  Entered{" "}
                  <strong>
                    {totals.length}/{list.length}
                  </strong>
                </span>
                <span>
                  Class average <strong>{avg.toFixed(1)}</strong>
                </span>
                <span>
                  Highest <strong>{Math.max(...totals)}</strong>
                </span>
                <span>
                  Pass rate (≥ 50) <strong>{Math.round((totals.filter((t) => t >= 50).length / totals.length) * 100)}%</strong>
                </span>
              </span>
            ) : (
              <>
                <span className="muted">No marks entered yet.</span>
                <span />
              </>
            )}
          </span>
          <span className="row">
            <span id="marks-dirty" className="dirty-note" hidden={!ui.marks.dirty}>
              <Icon name="clock" size={15} /> Unsaved changes
            </span>
            <button type="button" className="btn btn-primary" onClick={save}>
              <Icon name="save" size={15} />
              Save Marks
            </button>
          </span>
        </div>
      </div>
    </>
  );
}
