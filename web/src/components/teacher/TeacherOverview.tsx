"use client";

/** Exact port of design P['t-overview'] (final definition, teacher-locked.html ~8857). */

import { sessionWeek } from "@/lib/config/demoDate";
import React from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/design/Icon";
import { SearchSelect } from "@/components/design/SearchSelect";
import { Chart, Tween } from "@/components/design/kit";
import { addDays, daysBetween, fdate, lineChart } from "@/lib/design/charts";
import { useTcUi, useTcView, dow, type TcOnline, type TcView } from "@/components/teacher/tcUi";
import { DT, OcBadge, Person, StatClick, TcBadge, TcStat, WEEKDAY, fshort, greet, kindCls, ptmKids, t12 } from "@/components/teacher/tcKit";
import { nowHM, attendedCount } from "@/components/teacher/tcUi";

/** Route of each design teacher page id. */
export const TC_ROUTE: Record<string, string> = {
  "t-overview": "/teacher",
  "t-attendance": "/teacher/attendance",
  "t-diary": "/teacher/diary",
  "t-online": "/teacher/online",
  "t-tests": "/teacher/tests",
  "t-marks": "/teacher/exams",
  "t-feedback": "/teacher/feedback",
  "t-ptm": "/teacher/ptm",
  "t-guides": "/teacher/guides",
};

/** Design A['t-go']: preselect the class on Attendance / Marks, then navigate. */
export function useTGo() {
  const router = useRouter();
  const { setUi } = useTcUi();
  const v = useTcView();
  return (pg: string, cls?: string) => {
    if (cls && pg === "t-attendance") setUi((u) => ({ att: { ...u.att, cls, draft: null } }));
    if (cls && pg === "t-marks") setUi((u) => ({ marks: { ...u.marks, cls, subject: v.mySubjects(cls)[0] ?? "", draft: null } }));
    router.push(TC_ROUTE[pg] ?? "/teacher");
  };
}

/** Design isClash(t). */
const isClash = (v: TcView, t: TcView["tests"][number]) => !t.done && v.tests.filter((x) => !x.done && x.cls === t.cls && x.date === t.date).length > 1;

/** Design attendanceTrend(n, cls) over the attendance registers. */
function attendanceTrend(v: TcView, n: number, cls: string) {
  const byDate: Record<string, { p: number; t: number }> = {};
  Object.entries(v.registers).forEach(([k, rec]) => {
    const [c, d] = k.split("|");
    if (cls && c !== cls) return;
    const o = (byDate[d!] ||= { p: 0, t: 0 });
    Object.values(rec).forEach((x) => {
      o.t++;
      if (x === "P" || x === "L") o.p++;
    });
  });
  return Object.keys(byDate)
    .sort()
    .slice(-n)
    .map((d) => ({ l: fshort(d), full: `${WEEKDAY[dow(d)]}, ${fdate(d)}`, v: Math.round((byDate[d]!.p / byDate[d]!.t) * 1000) / 10, name: "Present or late", extra: [["", "Students marked", `${byDate[d]!.p} / ${byDate[d]!.t}`]] as Array<[string, string, string]> }));
}

export function TeacherOverview() {
  const router = useRouter();
  const { ui, setUi } = useTcUi();
  const v = useTcView();
  const tGo = useTGo();
  const { feat, today: TODAY, TEACHER } = v;
  const T = v.myTeach, cls = T.map((x) => x.cls), cts = T.filter((x) => x.ct).map((x) => x.cls), att = feat("attendance");
  const tCls = ui.tCls !== "all" && !cls.includes(ui.tCls) ? "all" : ui.tCls;
  const focus = tCls === "all" ? cls : [tCls];
  const focusCls = tCls === "all" ? cts[0] || cls[0] || "" : tCls;
  const availSubs = [...new Set(T.filter((x) => focus.includes(x.cls)).flatMap((x) => x.subjects))];
  const subF = !ui.tSub || (ui.tSub !== "all" && !availSubs.includes(ui.tSub)) ? "all" : ui.tSub;
  const matchSub = (sub: string) => subF === "all" || !sub || sub === subF;
  const teachesIn = (c: string, sub: string) => {
    const t = T.find((x) => x.cls === c);
    return !!t && (t.ct || t.subjects.includes(sub));
  };
  const focusKids = focus.flatMap(v.studentsIn);
  const ctState = cts.filter((c) => focus.includes(c)).map((c) => {
    const r = v.registers[`${c}|${TODAY}`];
    const ids = v.studentsIn(c).map((s) => s.id);
    return { c, r, n: ids.length, p: attendedCount(r, ids) };
  });
  const unmarked = ctState.filter((x) => !x.r);
  const upTests = feat("testsched") ? v.tests.filter((t) => !t.done && focus.includes(t.cls) && teachesIn(t.cls, t.subject) && matchSub(t.subject) && t.date >= TODAY).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)) : [];
  const ptms = feat("ptm") ? v.ptmScope.filter((p) => p.status === "Upcoming" && p.date >= TODAY && (tCls === "all" || p.cls === tCls || p.cls === "All classes")).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start)) : [];
  const myOnline: TcOnline[] = feat("online") ? v.online.filter((o) => !o.cancelled && (o.teacher === TEACHER || cts.includes(o.cls)) && focus.includes(o.cls) && matchSub(o.subject)) : [];
  const upOnline = myOnline.filter((o) => v.ocStatus(o) !== "Ended").sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  const todayOnline = myOnline.filter((o) => o.date === TODAY || v.ocStatus(o) === "Live").sort((a, b) => a.start.localeCompare(b.start));
  const pendingMarks = feat("exams") ? T.filter((x) => focus.includes(x.cls)).flatMap((x) => x.subjects.filter((sub) => matchSub(sub) && (!v.live || v.subjects.includes(sub)) && !v.marks[`Mid-Term|${x.cls}|${sub}`]).map((sub) => `${x.cls} · ${sub}`)) : [];
  const diary = feat("diary") ? v.diary.filter((e) => (e.by === TEACHER || (focus.includes(e.cls) && e.type === "Homework")) && (tCls === "all" || e.cls === tCls || e.cls === "All") && matchSub(e.subject)).slice(0, 6) : [];
  const hwDue = feat("diary") ? v.diary.filter((e) => focus.includes(e.cls) && e.type === "Homework" && matchSub(e.subject) && e.due && e.due >= TODAY) : [];
  const watch = focus
    .flatMap((c) => v.studentsIn(c))
    .map((s) => ({ s, a: v.attSummary(s) }))
    .filter((x) => x.a.pct != null && x.a.pct < 90)
    .sort((a, b) => a.a.pct! - b.a.pct!)
    .slice(0, 5);
  const myFb = feat("complaints") ? v.complaints : [];
  const replied = myFb.filter((c) => c.thread.length && c.status !== "Resolved");

  type Ag = { t: string; ic: string; tone: string; b: string; d: string; pg?: string; cls?: string; done?: boolean; badge?: string; link?: string | null };
  const ag: Ag[] = [];
  if (att) ctState.forEach((x) => ag.push({ t: "08:00", ic: "check", tone: x.r ? "t-green" : "t-amber", b: x.r ? `Attendance saved · ${x.p}/${x.n} present` : "Mark today’s attendance", d: `${x.c} · Class Teacher`, pg: "t-attendance", cls: x.c, done: !!x.r }));
  todayOnline.forEach((o) => {
    const st = v.ocStatus(o);
    ag.push({ t: o.start, ic: "video", tone: st === "Live" ? "t-red" : st === "Ended" ? "t-green" : "t-blue", b: `${o.subject} online class${o.teacher !== TEACHER ? ` · ${o.teacher}` : " · You host"}`, d: `${o.cls} · ${t12(o.start)} · ${o.dur} min · ${o.platform}`, badge: st, link: st !== "Ended" ? o.link : null, pg: "t-online", done: st === "Ended" });
  });
  v.tests.filter((t) => !t.done && t.date === TODAY && focus.includes(t.cls) && teachesIn(t.cls, t.subject) && matchSub(t.subject)).forEach((t) => ag.push({ t: t.time, ic: "clip", tone: "t-amber", b: `${t.subject} ${t.kind.toLowerCase()}`, d: `${t.cls} · ${t.title}`, pg: "t-tests" }));
  ptms.filter((p) => p.date === TODAY).forEach((p) => ag.push({ t: p.start, ic: "calendar", tone: "t-blue", b: "Parent meeting", d: p.agenda, pg: "t-ptm" }));
  ag.sort((a, b) => a.t.localeCompare(b.t));

  const todo: Array<[string, string, string, string, string, string?]> = [];
  unmarked.forEach((x) => todo.push(["t-attendance", "check", "t-red", `Attendance not marked · ${x.c}`, `${x.n} students · Class Teacher duty`, x.c]));
  if (pendingMarks.length) todo.push(["t-marks", "award", "t-amber", `Mid-Term marks to enter (${pendingMarks.length})`, pendingMarks.join(" · ")]);
  const wkP = ptms.filter((p) => p.date <= addDays(TODAY, 7)).length;
  if (wkP) todo.push(["t-ptm", "calendar", "t-blue", `${wkP} parent meeting${wkP > 1 ? "s" : ""} this week`, "Review student notes before meeting"]);
  if (replied.length) todo.push(["t-feedback", "message", "t-blue", `${replied.length} repl${replied.length > 1 ? "ies" : "y"} from school admin`, replied.map((c) => c.subject).join(" · ")]);

  const totCt = ctState.reduce((a, x) => a + x.n, 0), presCt = ctState.reduce((a, x) => a + x.p, 0);
  const attVal = v.store.loading ? "…" : !focus.length ? "—" : !ctState.length ? "Subject only" : unmarked.length ? "Pending" : `${presCt}/${totCt}`;
  const attSub = v.store.loading ? "Loading your classes" : !focus.length ? "No classes assigned yet" : !ctState.length ? `${focus.join(", ")} · attendance is marked by the class teacher` : unmarked.length ? `${unmarked.map((x) => x.c).join(", ")} · due before 9:00 am` : `${totCt > 0 ? Math.round((presCt / totCt) * 100) : 0}% present · ${ctState.map((x) => x.c).join(", ")}`;
  const t14 = upTests.filter((t) => t.date <= addDays(TODAY, 14)).length;
  const ss = v.sess;
  const { wk, totWk } = sessionWeek(ss.startDate, ss.endDate, TODAY);

  const tabs: Array<{ id: string; label: string; count: number; pg: string; link: string }> = [];
  if (feat("testsched")) tabs.push({ id: "tests", label: "Upcoming Tests And Exams", count: upTests.length, pg: "t-tests", link: "All Tests And Exams" });
  if (feat("online")) tabs.push({ id: "online", label: "Online Classes", count: upOnline.length, pg: "t-online", link: "All Online" });
  if (feat("ptm")) tabs.push({ id: "ptm", label: "Parent Meetings", count: ptms.length, pg: "t-ptm", link: "All PTMs" });
  if (feat("diary")) tabs.push({ id: "diary", label: "Diary & Homework", count: diary.length, pg: "t-diary", link: "Open Diary" });
  const tTab = !ui.tTab || !tabs.some((t) => t.id === ui.tTab) ? (tabs[0] ? tabs[0].id : "tests") : ui.tTab;
  const activeTabObj = tabs.find((t) => t.id === tTab) || tabs[0];
  const nav = (pg: string) => router.push(TC_ROUTE[pg]!);
  const inD = (d: string) => daysBetween(TODAY, d);

  let tabBody: React.ReactNode = null;
  if (tTab === "tests") {
    tabBody = upTests.length ? (
      <div className="tl-list">
        {upTests.slice(0, 6).map((t) => (
          <div key={t.id} className="tl-it t-click-row" title="Open Tests And Exams" onClick={() => nav("t-tests")}>
            <DT d={t.date} today={TODAY} />
            <div className="tl-b">
              <b>
                {t.cls} · {t.subject} {t.kind.toLowerCase()}
              </b>
              <small>
                {t.title} · {t12(t.time)} · {t.marks} marks{t.teacher !== TEACHER ? ` · ${t.teacher}` : ""}
              </small>
            </div>
            {isClash(v, t) ? <span className="badge b-red">Clash</span> : <span className={`kind ${kindCls(t.kind)}`}>{inD(t.date) === 0 ? "Today" : `In ${inD(t.date)}d`}</span>}
          </div>
        ))}
      </div>
    ) : (
      <div className="empty-row">No upcoming tests for the selected filter.</div>
    );
  } else if (tTab === "online") {
    tabBody = upOnline.length ? (
      <div className="tl-list">
        {upOnline.slice(0, 6).map((o) => (
          <div key={o.id} className="tl-it t-click-row" title="Open Online Classes" onClick={() => nav("t-online")}>
            <DT d={o.date} today={TODAY} />
            <div className="tl-b">
              <b>
                {o.subject} · {o.cls}
              </b>
              <small>
                {t12(o.start)} · {o.dur} min · {o.platform}
                {o.teacher !== TEACHER ? ` · ${o.teacher}` : " · You host"}
              </small>
            </div>
            <OcBadge st={v.ocStatus(o)} />
            {o.link ? (
              <a className="btn btn-sm" href={o.link} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>
                <Icon name="video" size={13} />
                Join
              </a>
            ) : null}
          </div>
        ))}
      </div>
    ) : (
      <div className="empty-row">No upcoming online classes for the selected filter.</div>
    );
  } else if (tTab === "ptm") {
    tabBody = ptms.length ? (
      <div className="tl-list">
        {ptms.slice(0, 6).map((p) => (
          <div key={p.id} className="tl-it t-click-row" title="Open Parent Meetings" onClick={() => nav("t-ptm")}>
            <DT d={p.date} today={TODAY} />
            <div className="tl-b">
              <b>{p.agenda}</b>
              <small>
                {p.cls} · {t12(p.start)} – {t12(p.end)} · {p.mode === "Online" ? "Online" : p.venue}
                {ptmKids(v, p).length ? " · " + ptmKids(v, p).map((k) => k.name.split(" ")[0]).join(", ") : ""}
              </small>
            </div>
            <span className="chip">{p.mode === "Online" ? "Online" : "In-person"}</span>
          </div>
        ))}
      </div>
    ) : (
      <div className="empty-row">No upcoming parent meetings for the selected filter.</div>
    );
  } else if (tTab === "diary") {
    tabBody = diary.length ? (
      <div className="tl-list">
        {diary.map((e) => (
          <div key={e.id} className="tl-it t-click-row" title="Open Daily Diary & Notices" onClick={() => nav("t-diary")}>
            <DT d={e.date} today={TODAY} />
            <div className="tl-b">
              <b>{e.title}</b>
              <small>
                {e.cls === "All" ? "All classes" : e.cls} · {e.type}
                {e.subject ? ` · ${e.subject}` : ""}
                {e.due ? ` · due ${fshort(e.due)}` : ""}
              </small>
            </div>
            <TcBadge t={e.type} />
          </div>
        ))}
      </div>
    ) : (
      <div className="empty-row">No diary posts for the selected filter.</div>
    );
  }

  const pts = att ? attendanceTrend(v, 20, focusCls) : [];
  const hasFilter = tCls !== "all" || subF !== "all";
  const Open = ({ pg, c }: { pg: string; c?: string }) => (
    <button
      type="button"
      className="btn btn-sm"
      onClick={(e) => {
        e.stopPropagation();
        tGo(pg, c);
      }}
    >
      Open
    </button>
  );

  // Nothing below is true until the school's data has arrived: show no counts, names or "all caught up" before that.
  if (v.store.loading)
    return (
      <>
        <div className="page-head">
          <div>
            <h1>
              {greet()}, {v.person}
            </h1>
            <p>Loading your classes…</p>
          </div>
        </div>
        <div className="card">
          <div className="empty-row">Loading…</div>
        </div>
      </>
    );

  return (
    <>
      <div className="page-head">
        <div>
          <div className="crumbs">
            {v.school}
            <span>/</span>
            {v.campusName}
            <span>/</span>Teacher
          </div>
          <h1>
            {greet()}, {v.person}
          </h1>
          <p>Your classes, daily schedule, attendance, and upcoming work at {v.campusName}, at a glance.</p>
          <span className="greet-date">
            <Icon name="calendar" size={13} />
            {WEEKDAY[dow(TODAY)]}, {fdate(TODAY)} · Week {wk} of {totWk} · {ss.term}
          </span>
        </div>
      </div>

      <div className="stats mb">
        {att ? (
          <StatClick title="Open Daily Attendance" onClick={() => tGo("t-attendance", ctState[0] ? ctState[0].c : focusCls)}>
            <TcStat label="Today’s Attendance" value={attVal} sub={attSub} />
          </StatClick>
        ) : null}
        <StatClick title="Show all assigned classes" onClick={() => setUi({ tCls: "all", tSub: "all" })}>
          <TcStat label="My Classes" value={`${focus.length} ${focus.length === 1 ? "Class" : "Classes"}`} sub={`${availSubs.length} subject${availSubs.length === 1 ? "" : "s"} · ${focusKids.length} students`} />
        </StatClick>
        {feat("testsched") ? (
          <StatClick title="Open Tests And Exams" onClick={() => nav("t-tests")}>
            <TcStat label="Upcoming Tests" value={<Tween k="t-up" val={t14} />} sub={upTests[0] ? `Next: ${upTests[0].cls} ${upTests[0].subject} · ${fshort(upTests[0].date)}` : "None in next 14 days"} />
          </StatClick>
        ) : null}
        {feat("ptm") ? (
          <StatClick title="Open Parent Meetings" onClick={() => nav("t-ptm")}>
            <TcStat label="Parent Meetings" value={<Tween k="t-pm" val={ptms.length} />} sub={ptms[0] ? `Next on ${fshort(ptms[0].date)} · ${ptms[0].cls}` : "None scheduled"} />
          </StatClick>
        ) : null}
      </div>

      <div className="t-ov-bar">
        <div className="t-ov-filters">
          <SearchSelect
            compact
            aria-label="Filter by class"
            opts={[
              ["all", `All My Classes (${cls.length})`],
              ...T.map((x) => [x.cls, `${x.cls}${x.ct ? " (Class Teacher)" : ""}`] as [string, string]),
            ]}
            value={tCls}
            onChange={(val) => setUi({ tCls: val, tSub: "all" })}
          />
          <SearchSelect
            compact
            aria-label="Filter by subject"
            opts={[["all", `All Subjects (${availSubs.length})`], ...availSubs]}
            value={subF}
            onChange={(val) => setUi({ tSub: val })}
          />
          {hasFilter ? (
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setUi({ tCls: "all", tSub: "all" })}>
              Reset
            </button>
          ) : null}
        </div>
        <span className="t-ov-scope">
          <Icon name="users" size={13} /> {focus.length} class{focus.length === 1 ? "" : "es"} · {focusKids.length} students{hwDue.length ? ` · ${hwDue.length} open homework` : ""}
        </span>
      </div>

      <div className="t-eq-row t-ov-row">
        <div className="card">
          <div className="card-head">
            <div>
              <h3>
                <span className="h-ic t-blue">
                  <Icon name="video" size={15} />
                </span>
                Today’s Online Classes And Agenda
              </h3>
              <p>Online classes, attendance {v.live ? "and" : "And"} tests for today · {t12(nowHM())}</p>
            </div>
            {feat("online") ? (
              <button type="button" className="btn btn-sm" onClick={() => nav("t-online")}>
                Online Classes
              </button>
            ) : null}
          </div>
          {ag.length ? (
            <div className="tday">
              {ag.map((x, i) => (
                <div key={`${x.t}-${x.b}-${i}`} className={`td-it t-click-row ${x.done ? "done" : ""}`} title={`Open ${x.pg || "item"}`} onClick={x.pg ? () => tGo(x.pg!, x.cls) : undefined}>
                  <span className="td-t">{t12(x.t)}</span>
                  <span className="td-line">
                    <i className={x.tone} />
                  </span>
                  <div className="td-b">
                    <b>{x.b}</b>
                    <small>{x.d}</small>
                  </div>
                  {x.badge ? <OcBadge st={x.badge} /> : null}
                  {x.link ? (
                    <a className="btn btn-sm" href={x.link} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>
                      <Icon name="video" size={13} />
                      Join
                    </a>
                  ) : x.pg && !x.done ? (
                    <Open pg={x.pg} c={x.cls} />
                  ) : null}
                </div>
              ))}
            </div>
          ) : (
            <div className="empty-row">Nothing scheduled today for this filter.</div>
          )}
        </div>
        <div className="card">
          <div className="card-head">
            <div>
              <h3>
                <span className="h-ic t-amber">
                  <Icon name="flag" size={15} />
                </span>
                To Do And Priorities
              </h3>
              <p>{todo.length ? `${todo.length} item${todo.length === 1 ? "" : "s"} waiting for your action` : "All caught up for today"}</p>
            </div>
          </div>
          {todo.length ? (
            <div className="att-list">
              {todo.map(([pg, ic, tone, t, d, c]) => (
                <div key={t} className="att-it t-click-row" title="Open" onClick={() => tGo(pg, c)}>
                  <span className={`h-ic ${tone}`}>
                    <Icon name={ic} size={15} />
                  </span>
                  <div className="att-t">
                    <b>{t}</b>
                    <span>{d}</span>
                  </div>
                  <Open pg={pg} c={c} />
                </div>
              ))}
            </div>
          ) : (
            <div className="empty-row">
              <Icon name="check-circle" size={18} />
              <div className="mt-s">All caught up.</div>
            </div>
          )}
        </div>
      </div>

      {att ? (
        <div className="t-eq-row t-ov-row">
          <div className="card">
            <div className="card-head">
              <div>
                <h3>
                  <span className="h-ic t-green">
                    <Icon name="trend" size={15} />
                  </span>
                  {focusCls} Attendance Trend
                </h3>
                <p>Last {pts.length} school days · dashed line = 90% target</p>
              </div>
              <button type="button" className="btn btn-sm" onClick={() => tGo("t-attendance", focusCls)}>
                Daily Attendance
              </button>
            </div>
            <div className="card-body">
              {pts.length > 1 ? (
                <Chart svg={lineChart("t-ov-att", { pts, min: Math.min(...pts.map((p) => p.v)) >= 80 ? 80 : 60, max: 100, fmt: (x) => `${x}%`, tickFmt: (x) => `${Math.round(x)}%`, target: 90, aria: `${focusCls} daily attendance` })} />
              ) : (
                <div className="empty-row">Not enough data yet.</div>
              )}
            </div>
          </div>
          <div className="card">
            <div className="card-head">
              <div>
                <h3>
                  <span className="h-ic t-red">
                    <Icon name="users" size={15} />
                  </span>
                  Low Attendance Students
                </h3>
                <p>Students below 90% attendance · {tCls === "all" ? "All your classes" : tCls}</p>
              </div>
              <button type="button" className="btn btn-sm" onClick={() => tGo("t-attendance", focusCls)}>
                Attendance
              </button>
            </div>
            {watch.length ? (
              <div className="tw-list">
                {watch.map(({ s, a }) => (
                  <div key={s.id} className="tw-it t-click-row" title={`Open ${s.cls} Attendance`} onClick={() => tGo("t-attendance", s.cls)}>
                    <Person name={s.name} sub={`${s.cls} · ${a.A} absent · ${a.L} late`} />
                    <span className={`tw-v ${a.pct! < 85 ? "lo" : ""}`}>{a.pct}%</span>
                    <span className={`bar ${a.pct! < 85 ? "warn" : ""}`}>
                      <span style={{ width: `${a.pct}%` }} />
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="empty-row">
                <Icon name="check-circle" size={18} />
                <div className="mt-s">Every student is above 90%.</div>
              </div>
            )}
          </div>
        </div>
      ) : null}

      {tabs.length ? (
        <div className="card">
          <div className="card-head" style={{ paddingBottom: 8, borderBottom: 0 }}>
            <div>
              <h3>
                <span className="h-ic t-navy">
                  <Icon name="clip" size={15} />
                </span>
                Upcoming And Recent Activity
              </h3>
              <p>
                Filtered by {tCls === "all" ? "all your classes" : tCls}
                {subF !== "all" ? " · " + subF : ""}
              </p>
            </div>
            {activeTabObj ? (
              <button type="button" className="btn btn-sm" onClick={() => nav(activeTabObj.pg)}>
                {activeTabObj.link}
              </button>
            ) : null}
          </div>
          <div className="t-ov-tabs" role="tablist">
            {tabs.map((t) => (
              <button key={t.id} type="button" role="tab" aria-selected={tTab === t.id} className={`t-ov-tab ${tTab === t.id ? "on" : ""}`} onClick={() => setUi({ tTab: t.id })}>
                {t.label}
                <span className="t-cnt">{t.count}</span>
              </button>
            ))}
          </div>
          {tabBody}
        </div>
      ) : null}
    </>
  );
}
