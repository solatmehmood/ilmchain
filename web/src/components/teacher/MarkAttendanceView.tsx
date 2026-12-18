"use client";

/** Exact port of design P['t-attendance'] (teacher-locked.html ~6137) + A['att-*'] / A['t-att-*'] handlers. */

import React, { useState } from "react";
import { Icon } from "@/components/design/Icon";
import { SearchSelect } from "@/components/design/SearchSelect";
import { CalendarFilter } from "@/components/design/kit";
import { fdate } from "@/lib/design/charts";
import { designToast } from "@/lib/design/toasts";
import { TC_HEX } from "@/lib/design/tcMarkup";
import { useTcUi, useTcView, att2label, dow, nowTime, pad, type AttV } from "@/components/teacher/tcUi";
import { Person, Segx, StatClick, TcBadge, TcHead, TcStat, fshort, pf, tcPDF } from "@/components/teacher/tcKit";

const ATT_KEYS: AttV[] = ["P", "A", "L", "Lv"];

export function MarkAttendanceView() {
  const { ui, setUi, setExt, guard, locked, open } = useTcUi();
  const v = useTcView();
  const [pop, setPop] = useState("");
  const cls = v.writeClasses.includes(ui.att.cls) ? ui.att.cls : v.ctClasses[0] || v.writeClasses[0] || "";
  const key = `${cls}|${ui.att.date}`;
  const saved = v.registers[key];
  const d: Record<string, AttV> = ui.att.draft ?? (saved ? { ...saved } : {});
  const list = v.studentsIn(cls);
  const cnt = { P: 0, A: 0, L: 0, Lv: 0 };
  list.forEach((s) => {
    if (d[s.id]) cnt[d[s.id]!]++;
  });
  const tot = list.length, marked = cnt.P + cnt.A + cnt.L + cnt.Lv, unmarked = tot - marked;
  const pctPresent = tot ? Math.round(((cnt.P + cnt.L) / tot) * 100) : 0;
  const w = (n: number) => (tot ? ((n / tot) * 100).toFixed(1) : 0);
  const dirty = JSON.stringify(saved || {}) !== JSON.stringify(Object.fromEntries(list.filter((s) => d[s.id]).map((s) => [s.id, d[s.id]]))) && Object.keys(d).length > 0;
  const we = [0, 6].includes(dow(ui.att.date));
  const statusLabel = unmarked ? `${unmarked} Left` : saved && !dirty ? "Saved" : "Ready to Save";
  const statusSub = `${marked}/${tot} marked · ${fshort(ui.att.date)}`;
  const setDraft = (nd: Record<string, AttV> | null) => setUi((u) => ({ att: { ...u.att, cls, draft: nd } }));
  const q = (ui.attQ || "").trim().toLowerCase();
  const rowShown = (sid: string, qs: string) => (ui.attF === "all" || (d[sid] || "none") === ui.attF) && (!q || qs.includes(q));
  const shownN = list.filter((s) => rowShown(s.id, `${s.name} ${s.id} ${pad(s.roll)}`.toLowerCase())).length;

  const attPdf = () => {
    const rows = list.map((s) => {
      const a = v.attSummary(s);
      return [pad(s.roll), s.name, s.id, d[s.id] ? att2label[d[s.id]!]! : "Unmarked", a.pct === null ? "—" : `${a.pct}%`];
    });
    tcPDF(v, `Daily Attendance · ${cls}`, `${fdate(ui.att.date)} · Present ${cnt.P}, Absent ${cnt.A}, Late ${cnt.L}, Leave ${cnt.Lv}`, ["Roll", "Student", "ID", "Status", "Term Attendance"], rows);
  };
  const allPresent = () => {
    if (!guard()) return;
    const nd = { ...d };
    list.forEach((s) => (nd[s.id] = "P"));
    setDraft(nd);
  };
  const setOne = (sid: string, val: AttV) => {
    if (!guard()) return;
    setDraft({ ...d, [sid]: val });
    setPop(`${sid}|${val}`);
  };
  const save = () => {
    if (!guard()) return;
    const missing = list.filter((s) => !d[s.id]);
    if (!list.length) return designToast("No students in this section.", "info");
    if (missing.length) return designToast(`Mark all students before saving — ${missing.length} still unmarked.`, "error");
    const rec = Object.fromEntries(list.map((s) => [s.id, d[s.id]!])) as Record<string, AttV>;
    setExt((e) => ({ ...e, att: { ...e.att, [key]: rec } }));
    list.forEach((s) => {
      const sv = v.toStoreAtt[rec[s.id]!];
      if (sv) v.store.setStudentAttendance(s.id, sv, ui.att.date);
    });
    setUi((u) => ({ att: { ...u.att, cls, draft: null, savedAt: nowTime() } }));
    const abs = list.filter((s) => d[s.id] === "A").length;
    designToast(pf(`Attendance saved for ${cls} · ${fdate(ui.att.date)}.${abs && !v.live ? ` ${abs} parent${abs > 1 ? "s" : ""} notified of absence.` : ""}`));
  };

  if (v.live && !v.writeClasses.length)
    return (
      <>
        <TcHead v={v} title="Daily Attendance" sub="Daily attendance is marked by the class teacher." />
        <div className="card">
          {v.store.loading ? (
            <div className="card-body" aria-busy="true" aria-label="Loading">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="sk-line" style={{ width: `${95 - i * 12}%` }} />
              ))}
            </div>
          ) : (
            <div className="empty-row">You are not the class teacher of any class. Ask the School Admin if this is wrong.</div>
          )}
        </div>
      </>
    );

  return (
    <>
      <TcHead
        v={v}
        title="Daily Attendance"
        sub={v.live ? `Mark daily attendance for ${cls}.` : `Mark daily attendance for ${cls} — parents are notified automatically on absences.`}
        actions={
          <>
            <button type="button" className="btn" onClick={() => open({ kind: "export", k: "att" })}>
              <Icon name="download" size={14} />
              Export CSV
            </button>
            <button type="button" className="btn" onClick={attPdf}>
              <Icon name="file" size={14} />
              Export PDF
            </button>
            <button type="button" className="btn btn-primary" onClick={allPresent}>
              <Icon name="tick" size={14} />
              Mark All Present
            </button>
          </>
        }
      />
      <div className="stats mb">
        <StatClick title="Filter Present students" onClick={() => setUi({ attF: ui.attF === "P" ? "all" : "P" })}>
          <TcStat label="Present" value={`${v.live ? cnt.P + cnt.L : cnt.P} / ${tot}`} sub={v.live ? `${pctPresent}% attended · late counts as attended` : `${pctPresent}% attendance rate`} />
        </StatClick>
        <StatClick title="Filter Absent students" onClick={() => setUi({ attF: ui.attF === "A" ? "all" : "A" })}>
          <TcStat label="Absent" value={cnt.A} sub={cnt.A ? (v.live ? "Marked absent" : `${cnt.A} parent alert${cnt.A > 1 ? "s" : ""} on save`) : "Zero absences today"} />
        </StatClick>
        <StatClick title="Filter Late students" onClick={() => setUi({ attF: ui.attF === "L" ? "all" : "L" })}>
          <TcStat label="Late & Leave" value={cnt.L + cnt.Lv} sub={`${cnt.L} late · ${cnt.Lv} on leave`} />
        </StatClick>
        <StatClick
          title="Filter unmarked or show all"
          onClick={() => {
            const val = unmarked ? "none" : "all";
            setUi({ attF: ui.attF === val ? "all" : val });
          }}
        >
          <TcStat label="Marking Status" value={statusLabel} sub={statusSub} />
        </StatClick>
      </div>
      <div className="card">
        <div className="t-att-prog">
          <div className="t-att-prog-top">
            <span className="t-att-prog-title">
              <Icon name="users" size={15} /> {cls} · {fdate(ui.att.date)}{" "}
              {saved && !dirty ? <TcBadge t="Saved" kind="green" /> : dirty ? <TcBadge t="Unsaved Changes" kind="amber" /> : <TcBadge t="Draft" kind="gray" />}
            </span>
            <span className="t-att-prog-meta">
              <span>
                <b style={{ color: TC_HEX.present }}>{cnt.P}</b> Present
              </span>
              <span>
                <b style={{ color: TC_HEX.absent }}>{cnt.A}</b> Absent
              </span>
              <span>
                <b style={{ color: TC_HEX.late }}>{cnt.L}</b> Late
              </span>
              <span>
                <b style={{ color: TC_HEX.leave }}>{cnt.Lv}</b> Leave
              </span>
              {unmarked ? (
                <span>
                  <b>{unmarked}</b> Unmarked
                </span>
              ) : null}
            </span>
          </div>
          <div className="t-att-track" aria-label="Attendance distribution bar">
            <span className="t-att-seg p" style={{ width: `${w(cnt.P)}%` }} />
            <span className="t-att-seg l" style={{ width: `${w(cnt.L)}%` }} />
            <span className="t-att-seg lv" style={{ width: `${w(cnt.Lv)}%` }} />
            <span className="t-att-seg a" style={{ width: `${w(cnt.A)}%` }} />
          </div>
        </div>
        <div className="t-att-tb1">
          <SearchSelect
            name="cls"
            compact
            aria-label="Class and section"
            opts={v.myTeach.filter((x) => v.writeClasses.includes(x.cls)).map((x) => [x.cls, `${x.cls} · ${x.ct ? "Class Teacher" : x.subjects.join(", ")}`] as [string, string])}
            value={cls}
            onChange={(val) => setUi((u) => ({ att: { ...u.att, cls: val, draft: null, savedAt: null } }))}
          />
          <CalendarFilter
            type="date"
            value={ui.att.date}
            max={v.today}
            clearable={false}
            ariaLabel="Attendance date"
            minWidth={168}
            onChange={(val) => {
              if (!val) return;
              setUi((u) => ({ att: { ...u.att, cls, date: val > v.today ? v.today : val, draft: null, savedAt: null } }));
            }}
          />
          <div className="search">
            <Icon name="search" size={15} />
            <input type="search" placeholder="Search student name, roll or ID…" value={ui.attQ || ""} aria-label="Find a student" onChange={(e) => setUi({ attQ: e.target.value })} />
          </div>
          <span className="grow" />
          {(ui.attF && ui.attF !== "all") || ui.attQ ? (
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setUi({ attF: "all", attQ: "" })}>
              <Icon name="x" size={13} />
              Reset
            </button>
          ) : null}
        </div>
        <div className="t-att-tb2">
          <Segx
            opts={[
              ["all", `All (${tot})`],
              ["P", `Present (${cnt.P})`],
              ["A", `Absent (${cnt.A})`],
              ["L", `Late (${cnt.L})`],
              ["Lv", `Leave (${cnt.Lv})`],
              ["none", `Unmarked (${unmarked})`],
            ]}
            cur={ui.attF}
            onPick={(x) => setUi({ attF: x })}
          />
          <span className="sm muted">
            {marked} of {tot} students marked
          </span>
        </div>
        {we ? (
          <div className="sm sec row" style={{ padding: "10px 18px", borderBottom: "1px solid var(--border)", background: TC_HEX.weekendBg, color: TC_HEX.weekendTx }}>
            <Icon name="info" size={15} /> {fdate(ui.att.date)} is a weekend. Attendance is normally not required.
          </div>
        ) : null}
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th style={{ width: 76 }}>Roll</th>
                <th>Student</th>
                <th>Attendance Status</th>
                <th style={{ width: 170 }}>Term Attendance</th>
              </tr>
            </thead>
            <tbody id="att-body">
              {list.length ? (
                list.map((s) => {
                  const a = v.attSummary(s);
                  const pCls = a.pct === null ? "" : a.pct >= 90 ? "hi" : a.pct >= 80 ? "mid" : "lo";
                  const barCol = (a.pct ?? 0) >= 90 ? TC_HEX.barHi : (a.pct ?? 0) >= 80 ? TC_HEX.barMid : TC_HEX.barLo;
                  const qs = `${s.name} ${s.id} ${pad(s.roll)}`.toLowerCase();
                  return (
                    <tr key={s.id} data-sid={s.id} data-st={d[s.id] || "none"} data-q={qs} hidden={!rowShown(s.id, qs)}>
                      <td className="mono strong">{pad(s.roll)}</td>
                      <td>
                        <Person name={s.name} sub={s.id} />
                      </td>
                      <td>
                        <div className="att-btns" role="radiogroup" aria-label={`Status for ${s.name}`}>
                          {ATT_KEYS.map((k) => (
                            <button
                              key={k}
                              type="button"
                              className={`${k} ${d[s.id] === k ? "on" : ""}${pop === `${s.id}|${k}` ? " pop" : ""}`}
                              aria-pressed={d[s.id] === k}
                              data-write={locked ? "" : undefined}
                              onClick={() => setOne(s.id, k)}
                            >
                              {att2label[k]}
                            </button>
                          ))}
                        </div>
                      </td>
                      <td>
                        {a.pct === null ? (
                          <span className="muted">—</span>
                        ) : (
                          <div className="t-att-pct">
                            <span className="t-att-mini">
                              <span style={{ width: `${a.pct}%`, background: barCol }} />
                            </span>
                            <span className={`t-att-pill ${pCls}`}>{a.pct}%</span>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={4}>
                    <div className="empty-row">No students in this section yet.</div>
                  </td>
                </tr>
              )}
              <tr id="att-none" hidden={shownN > 0 || !list.length}>
                <td colSpan={4}>
                  <div className="empty-row">No students match this filter.</div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div className="card-foot">
          {saved && !dirty ? (
            <span className="saved-note">
              <Icon name="tick" size={16} /> Attendance saved for {cls} · {fdate(ui.att.date)}
              {ui.att.savedAt ? ` at ${ui.att.savedAt}` : ""}
              {cnt.A && !v.live ? ` · ${cnt.A} absence alert${cnt.A > 1 ? "s" : ""} sent to parents` : ""}
            </span>
          ) : dirty ? (
            <span className="dirty-note">
              <Icon name="clock" size={16} /> Unsaved changes{unmarked ? ` · ${unmarked} student${unmarked > 1 ? "s" : ""} still unmarked` : ""}
            </span>
          ) : (
            <span className="muted">Not yet marked for {fdate(ui.att.date)}.</span>
          )}
          <span className="row">
            {dirty ? (
              <button type="button" className="btn" onClick={() => setDraft(null)}>
                <Icon name="undo" size={15} />
                Discard
              </button>
            ) : null}
            <button type="button" className="btn btn-primary" onClick={save}>
              <Icon name="save" size={15} />
              Save Attendance
            </button>
          </span>
        </div>
      </div>
    </>
  );
}
