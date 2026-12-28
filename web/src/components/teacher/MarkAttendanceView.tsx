"use client";

/** Daily Attendance: same layout as School Admin Attendance (user, 2026-12-28): filter row, status tabs, table, save bar. */

import { isSupabaseConfigured } from "@/lib/supabase/env";
import { offDay, type CalendarEvent } from "@/lib/calendar/offDays";
import React, { useEffect, useState } from "react";
import { Icon } from "@/components/design/Icon";
import { SearchSelect } from "@/components/design/SearchSelect";
import { DateWrap } from "@/components/admin/adKit";
import { fdate } from "@/lib/design/charts";
import { designToast } from "@/lib/design/toasts";
import { TC_HEX } from "@/lib/design/tcMarkup";
import { useTcUi, useTcView, att2label, dow, nowTime, pad, type AttV } from "@/components/teacher/tcUi";
import { Person, Segx, TcHead, pf } from "@/components/teacher/tcKit";

const ATT_KEYS: AttV[] = ["P", "A", "L", "Lv"];

export function MarkAttendanceView() {
  const { ui, setUi, setExt, guard, locked, open } = useTcUi();
  const v = useTcView();
  const [pop, setPop] = useState("");
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    let on = true;
    fetch("/api/calendar", { credentials: "same-origin" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { events?: CalendarEvent[]; data?: { events?: CalendarEvent[] } } | null) => on && setEvents(j?.events ?? j?.data?.events ?? []))
      .catch(() => undefined);
    return () => {
      on = false;
    };
  }, []);
  const cls = v.writeClasses.includes(ui.att.cls) ? ui.att.cls : v.ctClasses[0] || v.writeClasses[0] || "";
  const key = `${cls}|${ui.att.date}`;
  const saved = v.registers[key];
  const d: Record<string, AttV> = ui.att.draft ?? (saved ? { ...saved } : {});
  const list = v.studentsIn(cls);
  const cnt = { P: 0, A: 0, L: 0, Lv: 0 };
  list.forEach((s) => {
    if (d[s.id]) cnt[d[s.id]!]++;
  });
  const tot = list.length, unmarked = tot - (cnt.P + cnt.A + cnt.L + cnt.Lv);
  const dirty = JSON.stringify(saved || {}) !== JSON.stringify(Object.fromEntries(list.filter((s) => d[s.id]).map((s) => [s.id, d[s.id]]))) && Object.keys(d).length > 0;
  const we = [0, 6].includes(dow(ui.att.date));
  const setDraft = (nd: Record<string, AttV> | null) => setUi((u) => ({ att: { ...u.att, cls, draft: nd } }));
  const q = (ui.attQ || "").trim().toLowerCase();
  const rowShown = (sid: string, qs: string) => (ui.attF === "all" || (d[sid] || "none") === ui.attF) && (!q || qs.includes(q));
  const shownN = list.filter((s) => rowShown(s.id, `${s.name} ${s.id} ${pad(s.roll)}`.toLowerCase())).length;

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
  const off = offDay(events, ui.att.date, cls);
  const save = () => {
    if (!guard()) return;
    if (off) return designToast(`${off.title}: attendance is not marked on this day.`, "error");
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
        sub={`${cls}: mark each student, then save.`}
        actions={
          <>
          <button type="button" className="btn" onClick={() => open({ kind: "export", k: "att" })}>
            <Icon name="download" size={14} />
            Export
          </button>
            <button type="button" className="btn btn-primary" onClick={allPresent}>
              <Icon name="tick" size={14} />
              Mark All Present
            </button>
          </>
        }
      />
      <div className="pg-filters mb">
          <div className="search">
            <Icon name="search" size={15} />
            <input type="search" placeholder="Search…" value={ui.attQ || ""} aria-label="Find a student" onChange={(e) => setUi({ attQ: e.target.value })} />
          </div>
          {v.writeClasses.length > 1 ? (
            <SearchSelect
              name="cls"
              compact
              aria-label="Class and section"
              opts={v.myTeach.filter((x) => v.writeClasses.includes(x.cls)).map((x) => [x.cls, `${x.cls} · ${x.ct ? "Class Teacher" : x.subjects.join(", ")}`] as [string, string])}
              value={cls}
              onChange={(val) => setUi((u) => ({ att: { ...u.att, cls: val, draft: null, savedAt: null } }))}
            />
          ) : null}
          <DateWrap
            type="date"
            max={v.today}
            title="Attendance date"
            ariaLabel="Attendance date"
            width={148}
            value={ui.att.date}
            label={fdate(ui.att.date)}
            onChange={(val) => setUi((u) => ({ att: { ...u.att, cls, date: !val || val > v.today ? v.today : val, draft: null, savedAt: null } }))}
          />
          {(ui.attF && ui.attF !== "all") || ui.attQ || ui.att.date !== v.today ? (
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setUi((u) => ({ attF: "all", attQ: "", att: u.att.date === v.today ? u.att : { ...u.att, date: v.today, draft: null, savedAt: null } }))}>
              <Icon name="x" size={13} />
              Reset
            </button>
          ) : null}
      </div>
      <div className="card">
        <div className="toolbar att-filter">
          <div className="seg-pills">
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
          </div>
        </div>
        {off ? (
          <div className="sm sec row" data-off-day="" style={{ padding: "10px 18px", borderBottom: "1px solid var(--border)", background: TC_HEX.weekendBg, color: TC_HEX.weekendTx }}>
            <Icon name="info" size={15} /> {off.title} ({off.type}): {cls} has no attendance on {fdate(ui.att.date)}.
          </div>
        ) : we ? (
          <div className="sm sec row" style={{ padding: "10px 18px", borderBottom: "1px solid var(--border)", background: TC_HEX.weekendBg, color: TC_HEX.weekendTx }}>
            <Icon name="info" size={15} /> {fdate(ui.att.date)} is a weekend. Attendance is normally not required.
          </div>
        ) : null}
        <div className="table-wrap">
          <table className="table t-list">
            <thead>
              <tr>
                <th style={{ width: 76 }}>Roll</th>
                <th>Student</th>
                <th>Attendance Status</th>
                <th className="r">Term attendance</th>
              </tr>
            </thead>
            <tbody id="att-body">
              {list.length ? (
                list.map((s) => {
                  const a = v.attSummary(s);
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
                      <td className="r sec">{a.pct === null ? "—" : `${a.pct}%`}</td>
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
