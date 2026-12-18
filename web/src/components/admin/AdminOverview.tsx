"use client";

/** School Admin Overview — exact port of design P['ad-overview'] (school-admin-locked.html). */

import { apiFetchStudentAttendance } from "@/lib/services/adminApi";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import React from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/design/Icon";
import { Chart, Tween } from "@/components/design/kit";
import { colChart, daysBetween, fdate, monthLabel, SER, tipAttr, tipHTML, usd } from "@/lib/design/charts";
import { AdHead, AdStat, CardHead, StatClick, WEEKDAY, greet, kTick } from "@/components/admin/adKit";
import { useAdminUi, useAdminView, type AdEvent } from "@/components/admin/adminUi";
import { famSuggestions, testClashDays } from "@/components/admin/adDerive";

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const CLASS_CODE: Record<string, string> = {
  Playgroup: "PG",
  Nursery: "N",
  Prep: "P",
  KG: "K",
  "Class One": "1",
  "Class Two": "2",
  "Class Three": "3",
  "Class Four": "4",
  "Class Five": "5",
  "Class Six": "6",
  "Class Seven": "7",
  "Class Eight": "8",
  "Class Nine": "9",
  "Class Ten": "10",
};
export const GRADE_KEYS = Object.keys(CLASS_CODE);
const EV_META: Record<string, [string, string]> = { Exam: ["award", "t-amber"], Event: ["users", "t-blue"], Holiday: ["sun", "t-green"], Academic: ["book", "t-navy"] };
const dow = (iso: string) => new Date(`${iso}T00:00:00`).getDay();
const gradeNum = (g: string) => {
  const idx = GRADE_KEYS.indexOf(g);
  return idx >= 0 ? idx : GRADE_KEYS.length;
};
/** Design cTotal(): billed amount of a challan. */
export const cTotal = (c: { tuition: number; activity: number; computer: number; discountAmount: number; fine: number; extraCharges?: Array<{ amount: number }> }) =>
  c.tuition + c.activity + c.computer + (c.extraCharges ?? []).reduce((a, x) => a + x.amount, 0) - c.discountAmount + c.fine;

/** Design upcomingHTML(ro): next 4 calendar events. `onDel` adds the remove button (School Setup). */
export function UpcomingList({ events, today, onDel }: { events: AdEvent[]; today: string; onDel?: (e: AdEvent) => void }) {
  const list = events.filter((e) => e.date >= today).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4);
  if (!list.length) return <div className="empty-row">Nothing scheduled. Add exams, events and holidays to the calendar.</div>;
  return (
    <>
      {list.map((e) => {
        const [, m, d] = e.date.split("-");
        const [ic, tone] = EV_META[e.type] ?? ["calendar", "t-blue"];
        const inD = daysBetween(today, e.date);
        return (
          <div className="ev" key={e.id}>
            <div className="ev-date">
              <span>{MON[+m! - 1]}</span>
              <b>{+d!}</b>
            </div>
            <div className="ev-txt">
              <div className="cell-title">{e.title}</div>
              <div className="cell-sub">
                {WEEKDAY[dow(e.date)]} · {inD === 0 ? "today" : inD === 1 ? "tomorrow" : `in ${inD} days`} · {e.who || ""}
              </div>
            </div>
            <span className={`ev-type ${tone}`}>
              <Icon name={ic} size={12} />
              {e.type}
            </span>
            {onDel ? (
              <button className="icon-btn danger ev-x" onClick={() => onDel(e)} title="Remove from calendar" aria-label={`Remove ${e.title}`}>
                <Icon name="trash" size={15} />
              </button>
            ) : null}
          </div>
        );
      })}
    </>
  );
}

export function AdminOverview() {
  const router = useRouter();
  const { open } = useAdminUi();
  const v = useAdminView();
  const { sess, today, students: S, staff, classes, feat } = v;
  const go = (p: string) => router.push(p);

  // Today's register (Supabase mode): admission no. -> present or late.
  const [marks, setMarks] = React.useState<Record<string, boolean>>({});
  React.useEffect(() => {
    if (!isSupabaseConfigured()) return;
    let alive = true;
    apiFetchStudentAttendance(today)
      .then((rows) => {
        if (alive) setMarks(Object.fromEntries(rows.map((r) => [r.admissionNo, r.status !== "Absent"])));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [today]);
  const section = (label: string) => {
    const m = S.filter((s) => s.className === label && s.id in marks);
    return { marked: m.length, pct: m.length ? Math.round((m.filter((s) => marks[s.id]).length / m.length) * 100) : null };
  };
  const todays = S.filter((s) => s.id in marks);
  const todayPct = todays.length ? `${Math.round((todays.filter((s) => marks[s.id]).length / todays.length) * 100)}%` : "—";

  const wk = Math.floor(daysBetween(sess.startDate, today) / 7) + 1;
  const totWk = Math.ceil(daysBetween(sess.startDate, sess.endDate) / 7);
  const activeStaff = isSupabaseConfigured() ? staff.filter((s) => s.status !== "Inactive") : staff;
  const teachers = activeStaff.filter((s) => s.role === "Teacher").length;
  const seats = classes.reduce((a, c) => a + (c.capacity || 0), 0);
  const cls = v.classLabels;

  const stats: React.ReactNode[] = [
    <StatClick key="stu" title="Open Students & Admissions" onClick={() => go("/admin/students")}>
      <AdStat label="Students enrolled" value={<Tween k="ad-stu" val={S.length} />} sub={`${cls.length} sections · ${Math.round((S.length / Math.max(1, seats)) * 100)}% of ${seats} seats`} />
    </StatClick>,
    <StatClick key="staff" title="Open School Setup & Staff" onClick={() => go("/admin/setup")}>
      <AdStat label="Staff" value={<Tween k="ad-staff" val={activeStaff.length} />} sub={`${teachers} teachers · ${activeStaff.length - teachers} admin & accounts`} />
    </StatClick>,
  ];
  if (feat("attendance"))
    stats.push(
      <StatClick key="att" title="Open Attendance & School Reports" onClick={() => go("/admin/reports")}>
        <AdStat label="Attendance today" value={todayPct} sub={`${v.classLabels.filter((c) => section(c).marked > 0).length}/${cls.length} sections marked`} />
      </StatClick>
    );
  if (feat("fees")) {
    const curMonth = today.slice(0, 7);
    const dec = v.challans.filter((c) => c.month === curMonth);
    const billed = dec.reduce((a, c) => a + cTotal(c), 0), got = dec.reduce((a, c) => a + Math.min(c.paid, cTotal(c)), 0);
    stats.push(
      <StatClick key="fee" title="Open Fee & School Reports" onClick={() => go("/admin/reports")}>
        <AdStat label={`${monthLabel(curMonth).split(" ")[0]} fee collection`} value={usd(got)} sub={`${billed ? Math.round((got / billed) * 100) : 0}% of ${usd(billed)} billed`} />
      </StatClick>
    );
  }
  if (feat("expenses")) {
    const m = v.expenses.filter((x) => x.date.startsWith(today.slice(0, 7)));
    stats.push(
      <StatClick key="exp" title="Open Expenses & Assets" onClick={() => go("/admin/expenses")}>
        <AdStat label="Spend this month" value={usd(m.reduce((a, x) => a + x.amountPKR, 0))} sub={`${m.length} records · ${monthLabel(today.slice(0, 7))}`} />
      </StatClick>
    );
  }
  const C = v.issues, openN = C.filter((c) => c.status === "Open").length;
  if (feat("complaints"))
    stats.push(
      <StatClick key="cmp" title="Open Complaints & Feedback" onClick={() => go("/admin/complaints")}>
        <AdStat label="Open complaints & feedback" value={<Tween k="ad-open" val={C.filter((c) => c.status !== "Resolved").length} />} sub={`${openN} awaiting first response`} />
      </StatClick>
    );

  const sorted = classes.slice().sort((a, b) => gradeNum(a.grade) - gradeNum(b.grade) || a.section.localeCompare(b.section));
  const cl = sorted.map(v.classLabel);
  const enr = cl.map((k) => S.filter((s) => s.className === k).length);
  const cap = sorted.map((c) => c.capacity || 28);
  const startMonth = sess.startDate.slice(0, 7);
  const newAdm = cl.map((k) => S.filter((s) => s.className === k && s.admittedMonth >= startMonth).length);

  const enrolCard = (
    <div className="card">
      <div className="card-head">
        <div>
          <h3>
            <span className="h-ic t-blue">
              <Icon name="grid" size={15} />
            </span>
            Enrolment by section
          </h3>
          <p>Students vs. seat capacity · {sess.name}</p>
        </div>
        <div className="ch-legend">
          <span>
            <i style={{ background: SER.a }} />
            Returning
          </span>
          <span>
            <i style={{ background: SER.b }} />
            New
          </span>
        </div>
      </div>
      <div className="card-body">
        <div className="cap-rows">
          {sorted.map((c, i) => {
            const ret = enr[i]! - newAdm[i]!;
            const tipVal = tipHTML(cl[i]!, [
              [SER.a, "Returning", String(ret)],
              [SER.b, "New this session", String(newAdm[i])],
              ["", "Seats", `${enr[i]} / ${cap[i]}`],
              ["", "Seats free", String(Math.max(0, cap[i]! - enr[i]!))],
            ]);
            return (
              <div className="cap-row" key={c.id} data-tip={tipVal}>
                <div className="cap-top">
                  <span className="cls-ic">
                    {CLASS_CODE[c.grade] || c.grade.slice(0, 2).toUpperCase()}
                    {c.section}
                  </span>
                  <b>{cl[i]}</b>
                  <span className="cap-n">
                    <strong>{enr[i]}</strong> / {cap[i]}
                  </span>
                </div>
                <div className="cap-bar">
                  <span style={{ width: `${(ret / cap[i]!) * 100}%`, background: SER.a }} />
                  <span style={{ width: `${(newAdm[i]! / cap[i]!) * 100}%`, background: SER.b }} />
                </div>
                <div className="cap-sub">
                  {newAdm[i]} new · {Math.max(0, cap[i]! - enr[i]!)} seats free
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );

  let rightChart: React.ReactNode;
  if (feat("expenses")) {
    // App expenses are operating costs (OpEx); asset purchases carry no date, so CapEx per month is 0.
    const months = [...new Set(v.expenses.map((x) => x.date.slice(0, 7)))].sort();
    const op = months.map((m) => v.expenses.filter((x) => x.date.startsWith(m)).reduce((a, x) => a + x.amountPKR, 0));
    const cx = months.map(() => 0);
    rightChart = (
      <div className="card">
        <CardHead
          icon="receipt"
          tone="t-amber"
          title="Spending by month"
          sub="Running costs and one-time purchases · PKR"
          right={
            <div className="ch-legend">
              <span>
                <i style={{ background: SER.a }} />
                Running costs
              </span>
              <span>
                <i style={{ background: SER.b }} />
                One-time purchases
              </span>
            </div>
          }
        />
        <div className="card-body">
          <Chart
            svg={colChart({
              labels: months.map((m) => MON[+m.slice(5) - 1]!),
              series: [
                { name: "Running costs", color: SER.a, data: op },
                { name: "One-time purchases", color: SER.b, data: cx },
              ],
              stacked: true,
              // With no expenses the value axis would round to 0, 0, 1, 1, 1.
              ...(op.some(Boolean) || cx.some(Boolean) ? { tickFmt: kTick } : { int: true, tickFmt: (n: number) => String(n) }),
              fmt: usd,
              tips: (i) => tipAttr(monthLabel(months[i]!), [[SER.a, "Running costs", usd(op[i]!)], [SER.b, "One-time purchases", usd(cx[i]!)], ["", "Total", usd(op[i]! + cx[i]!)]]),
              aria: "Expenses by month, operating and capital stacked",
            })}
          />
        </div>
      </div>
    );
  } else {
    rightChart = (
      <div className="card">
        <CardHead icon="check" tone="t-green" title="Today’s attendance by section" sub={`${fdate(today)} · present or late`} />
        <div className="card-body">
          {cls.map((c) => (
            <div className="ins-row" key={c}>
              <span className="ins-l">{c}</span>
              <span className="bar">
                <span style={{ width: section(c).pct === null ? 0 : `${section(c).pct}%` }} />
              </span>
              <span className="ins-v">
                {section(c).pct === null ? <span className="badge b-amber">Not marked</span> : `${section(c).pct}%`}
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Design attentionItems() on app data.
  const att: Array<{ pg: string; ic: string; tone: string; t: string; d: string }> = [];
  if (feat("complaints") && openN)
    att.push({ pg: "/admin/complaints", ic: "inbox", tone: "t-red", t: `${openN} complaint${openN > 1 ? "s" : ""} or feedback awaiting a reply`, d: "Parents and teachers are waiting for a first response" });
  if (feat("fees")) {
    const od = v.challans.filter((c) => c.status === "Overdue");
    const n = new Set(od.map((c) => c.student_id)).size;
    if (n) att.push({ pg: "/admin/students", ic: "wallet", tone: "t-red", t: `${n} student${n > 1 ? "s" : ""} with overdue fees`, d: `${usd(od.reduce((a, c) => a + Math.max(0, cTotal(c) - c.paid), 0))} outstanding` });
  }
  if (feat("testsched")) {
    const c = testClashDays(v.tests).length;
    if (c) att.push({ pg: "/admin/test-schedule", ic: "clip", tone: "t-amber", t: `${c} test clash${c > 1 ? "es" : ""} to resolve`, d: "Same class has two tests on one day" });
  }
  if (feat("siblings")) {
    const g = famSuggestions(S).length;
    if (g) att.push({ pg: "/admin/siblings", ic: "link", tone: "t-amber", t: `${g} possible sibling link${g > 1 ? "s" : ""}`, d: "Same guardian on separate student records" });
  }
  const nt = classes.filter((c) => !c.teacher || c.teacher === "Unassigned").length;
  if (nt) att.push({ pg: "/admin/setup", ic: "grid", tone: "t-amber", t: `${nt} section${nt > 1 ? "s" : ""} without a class teacher`, d: "Assign a teacher in School Setup" });

  return (
    <>
      <AdHead
        school={v.school}
        campus={v.campusName}
        title={`${greet()}, ${v.greetName}`}
        sub={`Everything happening at ${v.campusName}, at a glance.`}
        extra={
          <span className="greet-date">
            <Icon name="calendar" size={13} />
            {WEEKDAY[dow(today)]}, {fdate(today)} · Week {wk} of {totWk} · {sess.term}
          </span>
        }
        actions={
          <>
            <button className="btn" onClick={() => go("/admin/setup")}>
              <Icon name="building" size={14} />
              School Setup
            </button>
            <button type="button" className="btn btn-primary" onClick={() => open({ kind: "add-student" })}>
              <Icon name="user-plus" size={14} />
              Admit Student
            </button>
          </>
        }
      />
      <div className="stats ad-kpi-grid mb">{stats}</div>
      <div className="grid-2 mb">
        {enrolCard}
        {rightChart}
      </div>
      <div className="grid-2">
        <div className="card">
          <CardHead
            icon="alert"
            tone="t-amber"
            title="Needs attention today"
            sub={att.length ? `${att.length} operational item${att.length === 1 ? "" : "s"} to review` : "All campus operations are on track"}
          />
          <div className="att-list">
            {att.length ? (
              att.map((a) => (
                <div className="att-it" key={a.t}>
                  <span className={`h-ic ${a.tone}`}>
                    <Icon name={a.ic} size={15} />
                  </span>
                  <div className="att-t">
                    <b>{a.t}</b>
                    <span>{a.d}</span>
                  </div>
                  <button type="button" className="btn btn-sm" onClick={() => go(a.pg)}>
                    Open
                  </button>
                </div>
              ))
            ) : (
              <div className="empty-row">
                <Icon name="check-circle" size={18} />
                <div className="mt-s">Everything is caught up for today.</div>
              </div>
            )}
          </div>
        </div>
        <div className="card">
          <CardHead
            icon="calendar"
            tone="t-blue"
            title="Upcoming school calendar"
            sub="Next exams, PTMs, and campus events"
            right={
              <button type="button" className="btn btn-sm" onClick={() => go("/admin/setup")}>
                Manage
              </button>
            }
          />
          <div>
            <UpcomingList events={v.events} today={today} />
          </div>
        </div>
      </div>
    </>
  );
}
