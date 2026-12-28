"use client";

/** Teacher Overview. App-only layout since 2026-12-28 (user): KPI cards; attendance trend beside what needs attention; schedule, test results and syllabus. No filters, list tabs or card buttons. */

import { sessionWeek } from "@/lib/config/demoDate";
import React from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/design/Icon";
import { Chart, Tween } from "@/components/design/kit";
import { CardHead } from "@/components/admin/adKit";
import { addDays, fdate, lineChart } from "@/lib/design/charts";
import { useAuth } from "@/components/auth/AuthProvider";
import { schoolDayOf } from "@/components/teacher/TeacherTimetableView";
import { useSchedule } from "@/lib/services/scheduleStore";
import { teacherDay } from "@/lib/services/schedule";
import { useTcUi, useTcView, dow, type TcOnline, type TcView } from "@/components/teacher/tcUi";
import { OcBadge, StatClick, TcHead, TcStat, WEEKDAY, fshort, greet, t12 } from "@/components/teacher/tcKit";
import { attendedCount } from "@/components/teacher/tcUi";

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
  "t-timetable": "/teacher/timetable",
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
  const v = useTcView();
  const tGo = useTGo();
  const S = useSchedule();
  const me = useAuth().session?.user.id ?? "";
  const { feat, today: TODAY, TEACHER } = v;
  const T = v.myTeach, cls = T.map((x) => x.cls), cts = T.filter((x) => x.ct).map((x) => x.cls), att = feat("attendance");
  const focus = cls;
  const focusCls = cts[0] || cls[0] || "";
  const teachesIn = (c: string, sub: string) => {
    const t = T.find((x) => x.cls === c);
    return !!t && (t.ct || t.subjects.includes(sub));
  };
  const assigned = S.classSubjects.filter((x) => x.teacherId === me);
  const allSubs = new Set(assigned.length ? assigned.map((x) => x.subject) : T.flatMap((x) => x.subjects));
  /** Every class this teacher has: their own class or a subject there. */
  const taught = [...new Set([...focus, ...assigned.map((x) => S.className(x.classId)).filter(Boolean)])];
  /** Class teachers enter marks for every subject of their class. */
  const examSubs = (x: (typeof T)[number]) => {
    const all = S.classSubjects.filter((c) => S.className(c.classId) === x.cls).map((c) => c.subject);
    return v.live && x.ct && all.length ? [...new Set(all)] : x.subjects;
  };
  const focusKids = focus.flatMap(v.studentsIn);
  const ctState = cts.filter((c) => focus.includes(c)).map((c) => {
    const r = v.registers[`${c}|${TODAY}`];
    const ids = v.studentsIn(c).map((s) => s.id);
    return { c, r, n: ids.length, p: attendedCount(r, ids) };
  });
  const unmarked = ctState.filter((x) => !x.r);
  const upTests = feat("testsched") ? v.tests.filter((t) => t.mine !== false && !t.done && focus.includes(t.cls) && teachesIn(t.cls, t.subject) && t.date >= TODAY).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)) : [];
  const ptms = feat("ptm") ? v.ptmScope.filter((p) => p.status === "Upcoming" && p.date >= TODAY).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start)) : [];
  const myOnline: TcOnline[] = feat("online") ? v.online.filter((o) => !o.cancelled && (o.teacher === TEACHER || cts.includes(o.cls)) && focus.includes(o.cls)) : [];
  const todayOnline = myOnline.filter((o) => o.date === TODAY || v.ocStatus(o) === "Live").sort((a, b) => a.start.localeCompare(b.start));
  const pendingMarks = feat("exams") ? T.filter((x) => focus.includes(x.cls)).flatMap((x) => examSubs(x).filter((sub) => (!v.live || v.subjects.includes(sub)) && !v.marks[`Mid-Term|${x.cls}|${sub}`]).map((sub) => `${x.cls} · ${sub}`)) : [];
  const pcts = focus.flatMap(v.studentsIn).map((x) => v.attSummary(x).pct).filter((x): x is number => x != null);
  const low = pcts.filter((x) => x < 90).length;
  const myFb = feat("complaints") ? v.complaints : [];
  const replied = myFb.filter((c) => c.thread.length && c.status !== "Resolved");

  type Ag = { t: string; ic: string; tone: string; b: string; d: string; pg?: string; cls?: string; done?: boolean; badge?: string; link?: string | null };
  const ag: Ag[] = [];
  todayOnline.forEach((o) => {
    const st = v.ocStatus(o);
    ag.push({ t: o.start, ic: "video", tone: st === "Live" ? "t-red" : st === "Ended" ? "t-green" : "t-blue", b: `${o.subject} online class${o.teacher !== TEACHER ? ` · ${o.teacher}` : " · You host"}`, d: `${o.cls} · ${t12(o.start)} · ${o.dur} min · ${o.platform}`, badge: st, link: st !== "Ended" ? o.link : null, pg: "t-online", done: st === "Ended" });
  });
  v.tests.filter((t) => t.mine !== false && !t.done && t.date === TODAY && focus.includes(t.cls) && teachesIn(t.cls, t.subject)).forEach((t) => ag.push({ t: t.time, ic: "clip", tone: "t-amber", b: `${t.subject} ${t.kind.toLowerCase()}`, d: `${t.cls} · ${t.title}`, pg: "t-tests" }));
  ptms.filter((p) => p.date === TODAY).forEach((p) => ag.push({ t: p.start, ic: "calendar", tone: "t-blue", b: "Parent meeting", d: p.agenda, pg: "t-ptm" }));
  const refs = S.classSubjects.map((x) => ({ id: x.id, classId: x.classId, subject: x.subject, teacherId: x.teacherId }));
  const day = schoolDayOf(TODAY);
  if (feat("timetable"))
    teacherDay(S.slots, refs, S.periods, me, day).forEach((x) => {
      const p = S.periods.find((q) => q.id === x.periodId);
      if (!p) return;
      const at = S.timeOf(p, x.classId, x.day);
      ag.push({ t: at.start, ic: "clock", tone: "t-navy", b: `${S.classSubjects.find((c) => c.id === x.classSubjectId)?.subject ?? ""} · ${S.className(x.classId)}`, d: `${t12(at.start)} – ${t12(at.end)}`, pg: "t-timetable" });
    });
  ag.sort((a, b) => a.t.localeCompare(b.t));

  const todo: Array<[string, string, string, string, string, string?]> = [];
  unmarked.forEach((x) => todo.push(["t-attendance", "check", "t-red", `Attendance not marked · ${x.c}`, `${x.n} students · Class Teacher duty`, x.c]));
  if (pendingMarks.length) todo.push(["t-marks", "award", "t-amber", `Mid-Term marks to enter (${pendingMarks.length})`, pendingMarks.join(" · ")]);
  const wkP = ptms.filter((p) => p.date <= addDays(TODAY, 7)).length;
  if (wkP) todo.push(["t-ptm", "calendar", "t-blue", `${wkP} parent meeting${wkP > 1 ? "s" : ""} this week`, "Review student notes before meeting"]);
  if (replied.length) todo.push(["t-feedback", "message", "t-blue", `${replied.length} repl${replied.length > 1 ? "ies" : "y"} from school admin`, replied.map((c) => c.subject).join(" · ")]);

  if (att && low) todo.push(["t-attendance", "users", "t-red", `${low} student${low > 1 ? "s" : ""} below 90% attendance`, "This session", focusCls]);

  const totCt = ctState.reduce((a, x) => a + x.n, 0), presCt = ctState.reduce((a, x) => a + x.p, 0);
  const attVal = v.store.loading ? "…" : !focus.length && !taught.length ? "—" : !ctState.length ? "Subject only" : unmarked.length ? "Not marked" : `${presCt}/${totCt}`;
  const attSub = v.store.loading ? "Loading your classes" : !focus.length && !taught.length ? "No classes assigned yet" : !ctState.length ? `${taught.join(", ")} · attendance is marked by the class teacher` : unmarked.length ? `${unmarked.map((x) => x.c).join(", ")} · mark before 9:00 am` : `${totCt > 0 ? Math.round((presCt / totCt) * 100) : 0}% present · ${ctState.map((x) => x.c).join(", ")}`;
  const t14 = upTests.filter((t) => t.date <= addDays(TODAY, 14)).length;
  const ss = v.sess;
  const { wk, totWk } = sessionWeek(ss.startDate, ss.endDate, TODAY);

  const nav = (pg: string) => router.push(TC_ROUTE[pg]!);

  const pts = att ? attendanceTrend(v, 10, cts.length > 1 ? "" : focusCls) : [];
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

  // Charts. One class: a bar per subject. Several: a bar per class, or the picked class's subjects.
  const many = cls.length > 1;
  const mean = (a: number[]) => Math.round(a.reduce((x, y) => x + y, 0) / a.length);
  const doneTests = v.tests.filter((t) => t.mine !== false && t.done && t.avg > 0 && focus.includes(t.cls) && teachesIn(t.cls, t.subject));
  type BarRow = { l: string; v: number };
  const scores: BarRow[] = many
    ? cls.filter((c) => doneTests.some((t) => t.cls === c)).map((c) => ({ l: c, v: mean(doneTests.filter((t) => t.cls === c).map((t) => t.avg)) }))
    : [...new Set(doneTests.map((t) => t.subject))].map((sub) => ({ l: sub, v: mean(doneTests.filter((t) => t.subject === sub).map((t) => t.avg)) }));
  const mySubs = S.classSubjects.filter((x) => x.teacherId === me);
  const sylClasses = [...new Set(mySubs.map((x) => S.className(x.classId)))];
  // A class figure is covered topics over total topics of the teacher's subjects in it.
  const classCovered = (c: string) => {
    const ids = new Set(mySubs.filter((x) => S.className(x.classId) === c).map((x) => x.id));
    const topics = S.topics.filter((t) => ids.has(t.classSubjectId));
    const done = new Set(S.progress.map((x) => x.topicId));
    return topics.length ? Math.round((topics.filter((t) => done.has(t.id)).length / topics.length) * 100) : null;
  };
  const syllabus = (sylClasses.length > 1 ? sylClasses.map((c) => ({ l: c, v: classCovered(c) })) : mySubs.map((x) => ({ l: x.subject, v: S.subjectCompletion(x.id) }))).filter((x): x is BarRow => x.v != null);
  const bars = (rows: BarRow[], href: string) => (
    <div className="tw-list">
      {rows.map((x) => (
        <div key={x.l} className="tw-it t-click-row" onClick={() => router.push(href)}>
          <span className="t-ov-name">{x.l}</span>
          <span className="tw-v">{x.v}%</span>
          <span className="bar">
            <span style={{ width: `${x.v}%` }} />
          </span>
        </div>
      ))}
    </div>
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
      <TcHead
        v={v}
        title={`${greet()}, ${v.person}`}
        sub={`Your classes and today’s work at ${v.campusName}.`}
        extra={
          <span className="greet-date">
            <Icon name="calendar" size={13} />
            {WEEKDAY[dow(TODAY)]}, {fdate(TODAY)} · Week {wk} of {totWk} · {ss.term}
          </span>
        }
      />

      <div className="stats mb">
        {att ? (
          <StatClick title="Open Daily Attendance" onClick={() => tGo("t-attendance", ctState[0] ? ctState[0].c : focusCls)}>
            <TcStat label="Today’s Attendance" value={attVal} sub={attSub} />
          </StatClick>
        ) : null}
        <StatClick title="Open Timetable" onClick={() => router.push("/teacher/timetable")}>
          <TcStat label="My Classes" value={`${taught.length} ${taught.length === 1 ? "Class" : "Classes"}`} sub={`${allSubs.size} subject${allSubs.size === 1 ? "" : "s"}${focusKids.length ? ` · ${focusKids.length} students` : ""}`} />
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

      <div className="t-ov-main t-ov-row mb">
        {att && ctState.length ? (
          <div className="card">
            <CardHead icon="trend" tone="t-green" title="Attendance Trend" />
            <div className="card-body">
              {pts.length > 1 ? (
                <Chart svg={lineChart("t-ov-att", { pts, w: 760, h: 220, min: Math.min(...pts.map((p) => p.v)) >= 80 ? 80 : 60, max: 100, fmt: (x) => `${x}%`, tickFmt: (x) => `${Math.round(x)}%`, target: 90, aria: "Daily attendance" })} />
              ) : (
                <div className="empty-row">Not enough data yet.</div>
              )}
            </div>
          </div>
        ) : null}
        <div className="card">
          <CardHead icon="flag" tone="t-amber" title="Needs Attention" />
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

      <div className="t-ov-3 t-ov-row">
        <div className="card">
          <CardHead
            icon="calendar"
            tone="t-blue"
            title="Today’s Schedule"
          />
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
            <div className="empty-row">Nothing scheduled today.</div>
          )}
        </div>
        {feat("testsched") ? (
          <div className="card">
            <CardHead icon="award" tone="t-amber" title="Test Results" />
            {scores.length ? bars(scores, "/teacher/tests") : <div className="empty-row">No completed tests yet.</div>}
          </div>
        ) : null}
        {feat("syllabus") ? (
          <div className="card">
            <CardHead icon="book" tone="t-blue" title="Syllabus Progress" />
            {syllabus.length ? bars(syllabus, "/teacher/syllabus") : <div className="empty-row">No syllabus topics added yet.</div>}
          </div>
        ) : null}
      </div>
    </>
  );
}
