"use client";

/** School Admin · Online Classes & History — exact port of design P['ad-online'] + ocRows() (view only). */

import { shortRef } from "@/lib/utils/shortRef";
import React from "react";
import { Icon } from "@/components/design/Icon";
import { SearchSelect } from "@/components/design/SearchSelect";
import { Tween } from "@/components/design/kit";
import { addDays, fdate } from "@/lib/design/charts";
import { exportPrintPDF } from "@/lib/utils/format";
import { designToast } from "@/lib/design/toasts";
import { downloadCSV } from "@/lib/utils/format";
import { AdExportBtn, AdHead, AdStat, DateWrap, Person, Segx, StatClick, dlCSV, fshort } from "@/components/admin/adKit";
import { useAdminUi, useAdminView } from "@/components/admin/adminUi";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { nowHHMM, OC_DUR, ocHost, ocStatus, ocSum, t12, toMin, to24 } from "@/components/admin/adDerive";
import type { OnlineClassLog } from "@/lib/services/adminStore";

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** Design DT(d): date tile. */
export function DT({ d, today }: { d: string; today: string }) {
  return (
    <span className={`dtile ${d === today ? "today" : ""}`}>
      <b>{d.slice(8)}</b>
      <span>{MON[+d.slice(5, 7) - 1]}</span>
    </span>
  );
}
export const PlatIc = ({ p }: { p: string }) => (
  <span className={`plat ${p === "Zoom" ? "zm" : "gm"}`}>
    <Icon name="video" size={12} />
    {p}
  </span>
);
export const OcBadge = ({ st }: { st: string }) => (
  <span className={`oc-st ${st.toLowerCase()}`}>
    {st === "Live" ? <i /> : null}
    {st}
  </span>
);

export function OnlineClassesView() {
  const { open, ui: U, setUi } = useAdminUi();
  const v = useAdminView();
  const { onlineClasses: OC, today, students } = v;
  const ui = { ocView: U.ocView || (isSupabaseConfigured() ? "all" : "today"), ocCls: U.ocCls || "all", ocPlat: U.ocPlat || "all", ocTeacher: U.ocTeacher || "all", ocDate: U.ocDate || "", ocQ: U.ocQ || "" };
  const size = (cls: string) => students.filter((s) => s.className === cls).length;
  const st = (o: OnlineClassLog) => ocStatus(o, today);
  const start = (o: OnlineClassLog) => to24(o.time);

  const live = OC.filter((o) => st(o) === "Live");
  const sched = OC.filter((o) => st(o) === "Scheduled");
  const todayL = OC.filter((o) => o.date === today);
  const wk = OC.filter((o) => o.date >= addDays(today, -6) && st(o) === "Ended");
  const wkS = wk.map((o) => ocSum(o, today, size(o.className)));
  const att = wkS.reduce((a, x) => a + x.marked, 0), tot = wkS.reduce((a, x) => a + x.total, 0);
  const pastCount = OC.filter((o) => st(o) === "Ended").length;

  const q = ui.ocQ.trim().toLowerCase();
  const rank = (o: OnlineClassLog) => (st(o) === "Live" ? 0 : st(o) === "Scheduled" ? 1 : 2);
  const list = OC.filter((o) => {
    const s = st(o);
    if (ui.ocView === "live" && s !== "Live") return false;
    if (ui.ocView === "today" && o.date !== today) return false;
    if (ui.ocView === "upcoming" && s !== "Scheduled") return false;
    if (ui.ocView === "past" && s !== "Ended") return false;
    if (ui.ocCls !== "all" && o.className !== ui.ocCls) return false;
    if (ui.ocPlat !== "all" && o.platform !== ui.ocPlat) return false;
    if (ui.ocTeacher !== "all" && o.teacher !== ui.ocTeacher) return false;
    if (ui.ocDate && o.date !== ui.ocDate) return false;
    return !q || `${o.id} ${shortRef(o.id)} ${o.className} ${o.subject} ${o.teacher} ${o.date}`.toLowerCase().includes(q);
  }).sort((a, b) => {
    if (ui.ocView === "all" || ui.ocView === "today") {
      const dr = rank(a) - rank(b);
      if (dr) return dr;
    }
    return ui.ocView === "past" ? (b.date + start(b)).localeCompare(a.date + start(a)) : (a.date + start(a)).localeCompare(b.date + start(b));
  });
  const teachers = [...new Set(OC.map((o) => o.teacher))].sort();
  const hasFilter = ui.ocView !== "all" || ui.ocCls !== "all" || ui.ocPlat !== "all" || ui.ocTeacher !== "all" || !!ui.ocDate || !!q;
  const cardFilter = (view: string) => {
    setUi({ ocView: view, ocCls: "all", ocPlat: "all", ocTeacher: "all", ocDate: "", ocQ: "" });
  };

  const rows = () => list.map((o) => { const S = ocSum(o, today, size(o.className)), h = ocHost(o, today); return [o.id, o.date, t12(start(o)), o.className, o.subject, o.teacher, o.platform, S.st, h.t, `${S.st === "Ended" ? S.marked : S.joined}/${S.total}`]; });
  const exportCSV = () => {
    downloadCSV(`ilmchain-online-classes-history-${ui.ocDate || today}.csv`, [
      ["Session ID", "Date", "Start Time", "Duration (min)", "Class", "Subject", "Host Teacher", "Platform", "Status", "Attendance"],
      ...list.map((o) => {
        const S = ocSum(o, today, size(o.className));
        return [o.id, o.date, t12(start(o)), OC_DUR, o.className, o.subject, o.teacher, o.platform, S.st, S.st === "Scheduled" ? "—" : `${S.st === "Ended" ? S.marked : S.joined}/${S.total} (${S.pct}%)`];
      }),
    ]);
    designToast(`Online classes history exported (${list.length} sessions).`, "ok");
  };
  const exportPDF = () =>
    exportPrintPDF("Online Classes Report", `${list.length} sessions`, ["ID", "Date", "Time", "Class", "Subject", "Host Teacher", "Platform", "Status", "Attendance"], rows().map((r) => [shortRef(String(r[0])), fdate(String(r[1])), r[2]!, r[3]!, r[4]!, r[5]!, r[6]!, r[7]!, r[9]!]));
  const exportAll = () =>
    dlCSV("online-classes-today.csv", [
      ["ID", "Date", "Start", "Minutes", "Class", "Subject", "Host", "Platform", "Status", "Host status", "Joined / marked present", "Students"],
      ...todayL.map((o) => { const S = ocSum(o, today, size(o.className)); return [o.id, o.date, start(o), OC_DUR, o.className, o.subject, o.teacher, o.platform, S.st, ocHost(o, today).t, S.st === "Ended" ? S.marked : S.joined, S.total]; }),
    ]);

  return (
    <>
      <AdHead
        school={v.school}
        campus={v.campusName}
        title="Online Classes And History"
        sub="Monitor live, scheduled, and past online classes — filter by date, teacher, class, or platform."
        actions={
          <>
            {isSupabaseConfigured() ? null : <AdExportBtn onClick={exportAll} />}
            <button type="button" className="btn btn-sm" onClick={exportCSV}>
              <Icon name="download" size={14} />
              CSV
            </button>
            <button type="button" className="btn btn-sm" onClick={exportPDF}>
              <Icon name="file" size={14} />
              PDF
            </button>
            <span className="chip" style={{ gap: 5 }}>
              <Icon name="eye" size={13} />
              View only · scheduled by Teachers
            </span>
          </>
        }
      />
      <div className="stats mb">
        <StatClick title="Show live classes" onClick={() => cardFilter("live")}>
          <AdStat label="Live now" value={<Tween k="oc-live" val={live.length} />} sub={live.length ? live.map((o) => o.className).join(" · ") : "No class in session"} />
        </StatClick>
        <StatClick title="Show scheduled classes" onClick={() => cardFilter("upcoming")}>
          <AdStat label="Scheduled" value={<Tween k="oc-sched" val={sched.length} />} sub={sched.length ? `Next: ${fshort(sched[0]!.date)} · ${t12(start(sched[0]!))}` : "None upcoming"} />
        </StatClick>
        <StatClick title="Show completed class history" onClick={() => cardFilter("past")}>
          <AdStat label="Class history" value={<Tween k="oc-past" val={pastCount} />} sub={`${todayL.length} session${todayL.length === 1 ? "" : "s"} today · full archive`} />
        </StatClick>
        <StatClick title="Show completed classes" onClick={() => cardFilter("past")}>
          <AdStat label={isSupabaseConfigured() ? "Attendance (7d)" : "Auto-attendance (7d)"} value={tot ? `${Math.round((att / tot) * 100)}%` : "—"} sub={`${att} of ${tot} seats ${isSupabaseConfigured() ? "counted" : "marked present"}`} />
        </StatClick>
      </div>
      {live.length ? (
        <>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", margin: "0 0 10px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span className="oc-st live">
                <i />
                Live Now
              </span>
              <span className="sm muted">
                {live.length} active session{live.length === 1 ? "" : "s"} in progress
              </span>
            </div>
          </div>
          <div className="grid-2 mb">
            {live.map((o) => {
              const S = ocSum(o, today, size(o.className)), h = ocHost(o, today), el = Math.max(1, toMin(nowHHMM()) - toMin(start(o))), pct = Math.min(100, Math.round((el / OC_DUR) * 100));
              const accent = "var(--emerald)";
              return (
                <div className="card" key={o.id} style={{ borderLeft: `4px solid ${accent}`, padding: "16px 18px", display: "flex", flexDirection: "column", gap: 12 }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <span className="oc-st live">
                        <i />
                        Live
                      </span>
                      <PlatIc p={o.platform} />
                    </div>
                    <span className="sm muted num">
                      {t12(start(o))} · {el} / {OC_DUR} min
                    </span>
                  </div>
                  <div>
                    <div style={{ fontSize: "15.5px", fontWeight: 700, color: "var(--text)" }}>
                      {o.subject} <span style={{ fontWeight: 500, color: "var(--muted)" }}>· {o.className}</span>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 6, flexWrap: "wrap" }}>
                      <span className="sm" style={{ color: "var(--text-2)", fontWeight: 600 }}>
                        {o.teacher}
                      </span>
                      <span className={`hs ${h.k}`}>{h.t}</span>
                      <span className="sm muted">{h.d}</span>
                    </div>
                  </div>
                  <div>
                    <div style={{ height: 5, borderRadius: 999, background: "var(--fill)", overflow: "hidden", marginBottom: 8 }}>
                      <div style={{ height: "100%", width: `${pct}%`, background: accent, borderRadius: 999 }} />
                    </div>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                      <span className="sm muted">
                        <strong style={{ color: "var(--text)" }}>
                          {S.joined}/{S.total}
                        </strong>{" "}
                        students joined
                      </span>
                      <div style={{ display: "flex", gap: 6 }}>
                        <button type="button" className="btn btn-sm" onClick={() => open({ kind: "online", id: o.id })}>
                          <Icon name="eye" size={13} />
                          Monitor
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      ) : null}
      <div className="card">
        <div className="toolbar" style={{ flexWrap: "wrap", gap: 8 }}>
          <Segx
            cur={ui.ocView === "today" ? "all" : ui.ocView}
            onPick={(x) => setUi({ ocView: x })}
            opts={[
              ["all", "All"],
              ["live", `Live (${live.length})`],
              ["upcoming", `Scheduled (${sched.length})`],
              ["past", `History (${pastCount})`],
            ]}
          />
          <SearchSelect
            name="cls"
            compact
            opts={[["all", "All classes"], ...v.classLabels]}
            value={ui.ocCls}
            onChange={(val) => setUi({ ocCls: val })}
            aria-label="Filter by class"
          />
          <SearchSelect
            compact
            opts={[["all", "All teachers"], ...teachers]}
            value={ui.ocTeacher}
            onChange={(val) => setUi({ ocTeacher: val })}
            aria-label="Filter by teacher"
          />
          <DateWrap type="date" title="Filter by exact date" ariaLabel="Filter by exact class date" width={148} value={ui.ocDate} label={ui.ocDate ? fdate(ui.ocDate) : "Select Date"} onChange={(x) => setUi({ ocDate: x })} />
          <SearchSelect
            name="plat"
            compact
            opts={[
              ["all", "All platforms"],
              ["Zoom", "Zoom"],
              ["Google Meet", "Google Meet"],
            ]}
            value={ui.ocPlat}
            onChange={(val) => setUi({ ocPlat: val })}
            aria-label="Filter by platform"
          />
          <div className="search">
            <Icon name="search" size={15} />
            <input type="search" placeholder="Search classes…" value={ui.ocQ} onChange={(e) => setUi({ ocQ: e.target.value })} aria-label="Search online classes" />
          </div>
          {hasFilter ? (
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => cardFilter("all")}>
              <Icon name="x" size={13} />
              Reset
            </button>
          ) : null}
          <span className="grow" />
          <span className="sm muted" id="oc-count">
            {list.length} session{list.length === 1 ? "" : "s"}
          </span>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>When</th>
                <th>Subject And Class</th>
                <th>Host Teacher</th>
                <th>Platform</th>
                <th>Status</th>
                <th>Attendance</th>
                <th>View</th>
              </tr>
            </thead>
            <tbody id="oc-body">
              {list.length ? (
                list.map((o) => {
                  const S = ocSum(o, today, size(o.className)), h = ocHost(o, today);
                  return (
                    <tr className="click" key={o.id} onClick={() => open({ kind: "online", id: o.id })}>
                      <td className="nw">
                        <div className="row" style={{ gap: 10, flexWrap: "nowrap" }}>
                          <DT d={o.date} today={today} />
                          <div>
                            <div className="strong">{t12(start(o))}</div>
                            <div className="cell-sub">
                              {OC_DUR} min · {shortRef(o.id)}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="cell-title">{o.subject}</div>
                        <div className="cell-sub">{o.className}</div>
                      </td>
                      <td>
                        <Person
                          name={o.teacher}
                          sub={
                            <>
                              <span className={`hs ${h.k}`}>{h.t}</span> {h.d}
                            </>
                          }
                        />
                      </td>
                      <td>
                        <PlatIc p={o.platform} />
                      </td>
                      <td>
                        <OcBadge st={S.st} />
                      </td>
                      <td className="nw">
                        {S.st === "Scheduled" ? (
                          <span className="muted">—</span>
                        ) : (
                          <>
                            <div className="oc-att">
                              <b>{S.st === "Ended" ? S.marked : S.joined}</b>/{S.total}
                              <span className="bar">
                                <span style={{ width: `${S.pct}%` }} />
                              </span>
                            </div>
                            <div className="cell-sub">{S.st === "Ended" ? (isSupabaseConfigured() ? "counted" : "auto-marked present") : "joined so far"}</div>
                          </>
                        )}
                      </td>
                      <td className="r">
                        <button
                          className="icon-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            open({ kind: "online", id: o.id });
                          }}
                          title="Open session"
                          aria-label={`Open ${o.subject} session`}
                        >
                          <Icon name="eye" size={16} />
                        </button>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={7}>
                    <div className="empty-row">No online classes match these filters.</div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="oc-note">
          <Icon name="info" size={14} />
          {isSupabaseConfigured() ? "Attendance counts are the totals stored for each class. Per-student join times are not recorded." : "Attendance is recorded automatically from Zoom / Meet join logs when a student attends at least 50% of the class."}
        </div>
      </div>
    </>
  );
}
