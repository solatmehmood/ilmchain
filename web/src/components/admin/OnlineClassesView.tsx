"use client";

/** School Admin · Online Classes & History — exact port of design P['ad-online'] + ocRows() (view only). */

import { shortRef } from "@/lib/utils/shortRef";
import React from "react";
import { Icon } from "@/components/design/Icon";
import { SearchSelect } from "@/components/design/SearchSelect";
import { Tween } from "@/components/design/kit";
import { addDays, fdate } from "@/lib/design/charts";
import { designToast } from "@/lib/design/toasts";
import { downloadCSV } from "@/lib/utils/format";
import { AdHead, AdStat, Person, Segx, StatClick, fshort } from "@/components/admin/adKit";
import { useAdminUi, useAdminView } from "@/components/admin/adminUi";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { nowHHMM, ocDur, ocHost, ocStatus, ocSum, t12, toMin, to24 } from "@/components/admin/adDerive";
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
  const ui = { ocView: U.ocView || "all", ocCls: U.ocCls || "all", ocTeacher: U.ocTeacher || "all", ocQ: U.ocQ || "" };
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
    if (ui.ocTeacher !== "all" && o.teacher !== ui.ocTeacher) return false;
    return !q || `${o.id} ${shortRef(o.id)} ${o.className} ${o.subject} ${o.teacher} ${o.date}`.toLowerCase().includes(q);
  }).sort((a, b) => {
    if (ui.ocView === "all" || ui.ocView === "today") {
      const dr = rank(a) - rank(b);
      if (dr) return dr;
    }
    return ui.ocView === "past" ? (b.date + start(b)).localeCompare(a.date + start(a)) : (a.date + start(a)).localeCompare(b.date + start(b));
  });
  const teachers = [...new Set(OC.map((o) => o.teacher))].sort();
  const hasFilter = ui.ocView !== "all" || ui.ocCls !== "all" || ui.ocTeacher !== "all" || !!q;
  const cardFilter = (view: string) => {
    setUi({ ocView: view, ocCls: "all", ocTeacher: "all", ocQ: "" });
  };

  const exportCSV = () => {
    downloadCSV(`ilmchain-online-classes-history-${today}.csv`, [
      ["Session ID", "Date", "Start Time", "Duration (min)", "Class", "Subject", "Host Teacher", "Platform", "Status", "Attendance"],
      ...list.map((o) => {
        const S = ocSum(o, today, size(o.className));
        return [o.id, o.date, t12(start(o)), ocDur(o), o.className, o.subject, o.teacher, o.platform, S.st, S.st === "Scheduled" ? "—" : `${S.st === "Ended" ? S.marked : S.joined}/${S.total} (${S.pct}%)`];
      }),
    ]);
    designToast(`Online classes history exported (${list.length} sessions).`, "ok");
  };
  return (
    <>
      <AdHead
        school={v.school}
        campus={v.campusName}
        title="Online Classes And History"
        sub="Teachers schedule classes; you can view them here."
        actions={
          <>
            <button type="button" className="btn btn-sm" onClick={exportCSV}>
              <Icon name="download" size={14} />
              Export
            </button>
          </>
        }
      />
      <div className="pg-tabs">
        <Segx
          cur={ui.ocView}
          onPick={(x) => setUi({ ocView: x })}
          opts={[
            ["all", "All"],
            ["today", `Today (${todayL.length})`],
            ["live", `Live (${live.length})`],
            ["upcoming", `Scheduled (${sched.length})`],
            ["past", `History (${pastCount})`],
          ]}
        />
        <span className="sm muted">
          {list.length} session{list.length === 1 ? "" : "s"}
        </span>
      </div>
      <div className="pg-filters mb">
        <div className="search">
          <Icon name="search" size={15} />
          <input type="search" placeholder="Search…" value={ui.ocQ} onChange={(e) => setUi({ ocQ: e.target.value })} aria-label="Search online classes" />
        </div>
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
        {hasFilter ? (
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => cardFilter("all")}>
            <Icon name="x" size={13} />
            Reset
          </button>
        ) : null}
      </div>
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
        <div className="on-live">
          {live.map((o) => {
            const S = ocSum(o, today, size(o.className)), el = Math.max(1, toMin(nowHHMM()) - toMin(start(o)));
            return (
              <div className="card on-card" key={o.id}>
                <div className="on-top">
                  <span>
                    <OcBadge st="Live" />
                    <PlatIc p={o.platform} />
                  </span>
                  <span className="sm muted num">{t12(start(o))} · {el} / {ocDur(o)} min</span>
                </div>
                <div>
                  <h4>{o.subject} · {o.className}</h4>
                  <div>{o.teacher}</div>
                </div>
                <span className="on-bar" aria-hidden="true"><i style={{ width: `${Math.min(100, Math.round((el / ocDur(o)) * 100))}%` }} /></span>
                <div className="on-foot">
                  <span className="sm muted"><b>{S.joined}/{S.total}</b> students joined</span>
                  <button type="button" className="btn btn-sm" onClick={() => open({ kind: "online", id: o.id })}>
                    <Icon name="eye" size={13} />
                    Monitor
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : null}
      <div className="card">
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>When</th>
                <th>Class</th>
                <th>Teacher</th>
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
                            <div className="cell-sub">{ocDur(o)} min</div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="cell-title">{o.subject}</div>
                        <div className="cell-sub">{o.className}</div>
                      </td>
                      <td>
                        <Person name={o.teacher} sub={S.st === "Live" ? <span className={`hs ${h.k}`}>{h.t}</span> : null} />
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
