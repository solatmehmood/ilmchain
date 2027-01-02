"use client";

/** School Admin Overview. App-only layout since 2026-12-26 (owner): KPI cards and charts; upcoming events run in the top ticker. */

import { dueOn } from "@/components/accountant/acUi";
import { sessionWeek } from "@/lib/config/demoDate";
import { apiFetchStudentAttendance } from "@/lib/services/adminApi";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import React from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/design/Icon";
import { Chart, Tween } from "@/components/design/kit";
import { colChart, daysBetween, donutChart, fdate, monthLabel, SER, tipAttr, usd } from "@/lib/design/charts";
import { AdHead, AdStat, CardHead, StatClick, WEEKDAY, greet, kTick } from "@/components/admin/adKit";
import { owedNow } from "@/components/accountant/acUi";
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
/** "2026-12" back `n` months, oldest first. */
const lastMonths = (ym: string, n: number) => {
  const [y, m] = ym.split("-").map(Number);
  return Array.from({ length: n }, (_, i) => new Date(Date.UTC(y!, m! - n + i, 1)).toISOString().slice(0, 7));
};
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
                {WEEKDAY[dow(e.date)]} · {inD === 0 ? "today" : inD === 1 ? "tomorrow" : `in ${inD} days`} · {e.classes?.length ? e.classes.join(", ") : e.who || ""}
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
  const [marks, setMarks] = React.useState<Record<string, "Present" | "Absent" | "Late">>({});
  React.useEffect(() => {
    if (!isSupabaseConfigured()) return;
    let alive = true;
    apiFetchStudentAttendance(today)
      .then((rows) => {
        if (alive) setMarks(Object.fromEntries(rows.map((r) => [r.admissionNo, r.status])));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [today]);
  // Supabase mode loads only recent challans up front; the trend needs six months.
  const { ensureChallansSince, challanEpoch } = v;
  const trendMonths = lastMonths(today.slice(0, 7), 6);
  const trendFrom = trendMonths[0]!;
  React.useEffect(() => {
    void ensureChallansSince(trendFrom);
  }, [trendFrom, ensureChallansSince, challanEpoch]);
  const section = (label: string) => {
    const m = S.filter((s) => s.className === label && s.id in marks);
    return { marked: m.length, pct: m.length ? Math.round((m.filter((s) => marks[s.id] !== "Absent").length / m.length) * 100) : null };
  };
  const todays = S.filter((s) => s.id in marks);
  const todayPct = todays.length ? `${Math.round((todays.filter((s) => marks[s.id] !== "Absent").length / todays.length) * 100)}%` : "—";

  const { wk, totWk } = sessionWeek(sess.startDate, sess.endDate, today);
  const activeStaff = isSupabaseConfigured() ? staff.filter((s) => s.status !== "Inactive") : staff;
  const teachers = activeStaff.filter((s) => s.role === "Teacher").length;
  const seats = classes.reduce((a, c) => a + (c.capacity || 0), 0);
  const cls = v.classLabels;

  const stats: React.ReactNode[] = [
    <StatClick key="stu" title="Open Students & Admissions" onClick={() => go("/admin/students")}>
      <AdStat label="Students enrolled" value={<Tween k="ad-stu" val={S.length} />} sub={`${cls.length} sections · ${Math.round((S.length / Math.max(1, seats)) * 100)}% of ${seats} seats`} />
    </StatClick>,
    <StatClick key="staff" title="Open Staff" onClick={() => go("/admin/staff")}>
      <AdStat label="Staff" value={<Tween k="ad-staff" val={activeStaff.length} />} sub={`${teachers} teachers · ${activeStaff.length - teachers} admin & accounts`} />
    </StatClick>,
  ];
  if (feat("attendance"))
    stats.push(
      <StatClick key="att" title="Open Attendance" onClick={() => go("/admin/attendance")}>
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
  const C = v.issues, openN = C.filter((c) => c.status === "Open").length;
  // An Open message can already carry a reply; only the others are awaiting one.
  const unrepliedN = C.filter((c) => c.status === "Open" && !c.response).length;
  const sorted = classes.slice().sort((a, b) => gradeNum(a.grade) - gradeNum(b.grade) || a.section.localeCompare(b.section));
  const cl = sorted.map(v.classLabel);
  const enr = cl.map((k) => S.filter((s) => s.className === k).length);
  const cap = sorted.map((c) => c.capacity || 28);
  const startMonth = sess.startDate.slice(0, 7);
  const newAdm = cl.map((k) => S.filter((s) => s.className === k && s.admittedMonth >= startMonth).length);

  const chartCard = (icon: string, tone: string, title: string, sub: string, body: React.ReactNode, right?: React.ReactNode) => (
    <div className="card">
      <CardHead icon={icon} tone={tone} title={title} sub={sub} right={right} />
      <div className="card-body">{body}</div>
    </div>
  );
  const legend = (a: string, b: string) => (
    <div className="ch-legend">
      <span>
        <i style={{ background: SER.a }} />
        {a}
      </span>
      <span>
        <i style={{ background: SER.b }} />
        {b}
      </span>
    </div>
  );
  const donut = (segs: Array<{ name: string; value: number; color: string }>, center: string | number, sub: string, aria: string, empty: string) =>
    segs.some((x) => x.value) ? <div dangerouslySetInnerHTML={{ __html: donutChart(segs, center, sub, aria) }} /> : <div className="empty-row">{empty}</div>;

  const enrolCard = chartCard(
    "grid",
    "t-blue",
    "Enrolment by section",
    `Returning and new students · ${sess.name}`,
    <Chart
      svg={colChart({
        labels: sorted.map((c) => `${CLASS_CODE[c.grade] || c.grade.slice(0, 2).toUpperCase()}${c.section}`),
        series: [
          { name: "Returning", color: SER.a, data: enr.map((n, i) => n - newAdm[i]!) },
          { name: "New", color: SER.b, data: newAdm },
        ],
        stacked: true,
        int: true,
        tickFmt: (n: number) => String(n),
        fmt: (n: number) => String(n),
        tips: (i) =>
          tipAttr(cl[i]!, [
            [SER.a, "Returning", String(enr[i]! - newAdm[i]!)],
            [SER.b, "New this session", String(newAdm[i])],
            ["", "Seats", `${enr[i]} / ${cap[i]}`],
          ]),
        aria: "Students by section",
      })}
    />,
    legend("Returning", "New")
  );

  let feeTrend: React.ReactNode = null, feeStatus: React.ReactNode = null;
  if (feat("fees")) {
    const sum = trendMonths.map((m) => {
      const list = v.challans.filter((c) => c.month === m);
      const billed = list.reduce((a, c) => a + cTotal(c), 0), got = list.reduce((a, c) => a + Math.min(c.paid, cTotal(c)), 0);
      return { billed, got, due: Math.max(0, billed - got) };
    });
    const first = Math.max(0, sum.findIndex((x) => x.billed));
    const shown = sum.slice(first), mos = trendMonths.slice(first);
    feeTrend = chartCard(
      "wallet",
      "t-green",
      "Fee collection",
      "Last 6 months · PKR",
      <Chart
        svg={colChart({
          w: 760,
          labels: mos.map((m) => MON[+m.slice(5) - 1]!),
          series: [
            { name: "Collected", color: SER.a, data: shown.map((x) => x.got) },
            { name: "Outstanding", color: SER.b, data: shown.map((x) => x.due) },
          ],
          stacked: true,
          ...(shown.some((x) => x.billed) ? { tickFmt: kTick } : { int: true, tickFmt: (n: number) => String(n) }),
          fmt: usd,
          tips: (i) => tipAttr(monthLabel(mos[i]!), [[SER.a, "Collected", usd(shown[i]!.got)], [SER.b, "Outstanding", usd(shown[i]!.due)], ["", "Billed", usd(shown[i]!.billed)]]),
          aria: "Fees collected and outstanding by month",
        })}
      />,
      legend("Collected", "Outstanding")
    );
    const now = v.challans.filter((c) => c.month === today.slice(0, 7));
    const paid = now.filter((c) => c.paid >= cTotal(c)).length;
    const od = now.filter((c) => c.paid < cTotal(c) && dueOn(c) < today).length;
    const part = now.filter((c) => c.paid > 0 && c.paid < cTotal(c) && dueOn(c) >= today).length;
    feeStatus = chartCard(
      "card",
      "t-blue",
      "Fee challans",
      monthLabel(today.slice(0, 7)),
      donut(
        [
          { name: "Paid", value: paid, color: "var(--green)" },
          { name: "Partly paid", value: part, color: "var(--amber)" },
          { name: "Not paid", value: now.length - paid - part - od, color: "var(--border-2)" },
          { name: "Overdue", value: od, color: "var(--red)" },
        ],
        now.length,
        "challans",
        "Fee challans by status",
        "No challans issued this month."
      )
    );
  }

  const attendanceCard = feat("attendance")
    ? chartCard(
        "check",
        "t-green",
        "Attendance today",
        fdate(today),
        donut(
          todays.length
            ? [
                { name: "Present", value: todays.filter((s) => marks[s.id] === "Present").length, color: "var(--green)" },
                { name: "Late", value: todays.filter((s) => marks[s.id] === "Late").length, color: "var(--amber)" },
                { name: "Absent", value: todays.filter((s) => marks[s.id] === "Absent").length, color: "var(--red)" },
                { name: "Not marked", value: S.length - todays.length, color: "var(--border)" },
              ]
            : [],
          todayPct,
          "present",
          "Student attendance today",
          "Attendance is not marked yet today."
        )
      )
    : null;
  const genderCard = chartCard(
    "users",
    "t-navy",
    "Students",
    "By gender",
    donut(
      [
        { name: "Boys", value: S.filter((s) => s.gender === "Male").length, color: "var(--ic-chart-a)" },
        { name: "Girls", value: S.filter((s) => s.gender === "Female").length, color: "var(--ic-chart-b)" },
        { name: "Not set", value: S.filter((s) => s.gender !== "Male" && s.gender !== "Female").length, color: "var(--border)" },
      ],
      S.length,
      "students",
      "Students by gender",
      "No students yet."
    )
  );
  const complaintCard = feat("complaints")
    ? chartCard(
        "inbox",
        "t-amber",
        "Complaints",
        "Complaints and feedback by status",
        donut(
          [
            { name: "Open", value: openN, color: "var(--red)" },
            { name: "In progress", value: C.filter((c) => c.status !== "Open" && c.status !== "Resolved").length, color: "var(--amber)" },
            { name: "Resolved", value: C.filter((c) => c.status === "Resolved").length, color: "var(--green)" },
          ],
          C.length,
          "total",
          "Complaints by status",
          "No complaints or feedback yet."
        )
      )
    : null;

  let spendCard: React.ReactNode = null;
  if (feat("expenses")) {
    // App expenses are operating costs (OpEx); asset purchases carry no date, so CapEx per month is 0.
    const months = [...new Set(v.expenses.map((x) => x.date.slice(0, 7)))].sort();
    const op = months.map((m) => v.expenses.filter((x) => x.date.startsWith(m)).reduce((a, x) => a + x.amountPKR, 0));
    const cx = months.map(() => 0);
    spendCard = (
      <div className="card">
        <CardHead
          icon="receipt"
          tone="t-amber"
          title="Spending by month"
          sub={`This month ${usd(v.expenses.filter((x) => x.date.startsWith(today.slice(0, 7))).reduce((a, x) => a + x.amountPKR, 0))}`}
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
  }

  // Design attentionItems() on app data.
  const att: Array<{ pg: string; ic: string; tone: string; t: string; d: string }> = [];
  if (feat("complaints") && openN)
    att.push({ pg: "/admin/complaints", ic: "inbox", tone: "t-red", t: unrepliedN ? `${unrepliedN} complaint${unrepliedN > 1 ? "s" : ""} or feedback awaiting a reply` : `${openN} open complaint${openN > 1 ? "s" : ""} or feedback`, d: unrepliedN ? "Parents and teachers are waiting for a first response" : "Replied, not yet resolved" });
  if (feat("fees")) {
    // Students with overdue fees: current students only, as on the Students page this item opens. Money totals keep every challan.
    const activeIds = new Set(S.map((x) => x.id));
    const od = v.challans.filter((c) => activeIds.has(c.student_id) && c.paid < cTotal(c) && dueOn(c) < today);
    const n = new Set(od.map((c) => c.student_id)).size;
    if (n) att.push({ pg: "/admin/students", ic: "wallet", tone: "t-red", t: `${n} student${n > 1 ? "s" : ""} with overdue fees`, d: `${usd(od.reduce((a, c) => a + owedNow(c, v.lateFinePKR, today), 0))} outstanding` });
  }
  if (feat("testsched")) {
    const c = testClashDays(v.tests).length;
    if (c) att.push({ pg: "/admin/test-schedule", ic: "clip", tone: "t-amber", t: `${c} test clash${c > 1 ? "es" : ""} to resolve`, d: "Same class has two tests at the same time" });
  }
  if (feat("siblings")) {
    const g = famSuggestions(S).length;
    if (g) att.push({ pg: "/admin/siblings", ic: "link", tone: "t-amber", t: `${g} possible sibling link${g > 1 ? "s" : ""}`, d: "Same guardian on separate student records" });
  }
  const nt = classes.filter((c) => !c.teacher || c.teacher === "Unassigned").length;
  if (nt) att.push({ pg: "/admin/setup?tab=classes", ic: "grid", tone: "t-amber", t: `${nt} section${nt > 1 ? "s" : ""} without a class teacher`, d: "Assign a teacher in School Setup" });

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
              Add Student
            </button>
          </>
        }
      />
      <div className="stats ad-kpi-4 mb">{stats}</div>
      <div className="ad-ov-main mb">
        {feeTrend}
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
      </div>
      <div className="ad-ov-donuts mb">
        {feeStatus}
        {attendanceCard}
        {genderCard}
        {complaintCard}
      </div>
      <div className="grid-2 ad-ov-charts">
        {enrolCard}
        {spendCard}
      </div>
    </>
  );
}
