"use client";

/** Parent Overview. App-only layout since 2026-12-28 (user): stat cards, child pills, then the chosen child's performance. */

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/design/Icon";
import { CardHead } from "@/components/admin/adKit";
import { DesignDrawer } from "@/components/design/kit";
import { forClass, isOffType } from "@/lib/calendar/offDays";
import { KidPills } from "@/components/parent/KidPills";
import { useSchedule } from "@/lib/services/scheduleStore";
import { useSchoolNotices } from "@/lib/services/useSchoolNotices";
import { dueOn } from "@/components/accountant/acUi";
import { fdate } from "@/lib/design/charts";
import { MON, att2label, dow, pad, usePcView } from "@/components/parent/pcUi";
import { PcHead, PcStat, Segx, StatClick, WEEKDAY, fshort, money, t12 } from "@/components/parent/pcKit";
import { greet } from "@/components/executive/gpKit";

type Item = { id: string; ic: string; tone: string; title: string; note: string; href?: string; run?: () => void; end?: string };

export function ParentOverview() {
  const router = useRouter();
  const v = usePcView();
  const S = useSchedule();
  const [open, setOpen] = useState<{ title: string; sub: string; body: string } | null>(null);
  const notices = useSchoolNotices({});
  const s = v.child, att = v.feat("attendance");

  const a = v.attSummary(s), recent = v.attRecs(s), todayRec = recent.find((r) => r[0] === v.today)?.[1];
  const unpaid = v.feat("fees") ? v.challansOf(s).filter((c) => v.cBal(c) > 0).sort((x, z) => dueOn(x).localeCompare(dueOn(z))) : [];
  const due = unpaid.reduce((n, c) => n + v.cBal(c), 0), late = unpaid.some((c) => v.isOverdue(c));
  const homework = v.feat("diary") ? v.diary.filter((d) => d.cls === s.className && d.type === "Homework" && d.due && d.due >= v.today).sort((x, z) => x.due.localeCompare(z.due)) : [];
  const mine = v.feat("testsched") ? v.tests.filter((t) => t.cls === s.className) : [];
  const upTests = mine.filter((t) => !v.tsDone(t) && t.date >= v.today).sort((x, z) => x.date.localeCompare(z.date));
  const results = mine.filter((t) => t.scores?.[s.id] != null).sort((x, z) => z.date.localeCompare(x.date)).slice(0, 5);
  const avg = results.length ? Math.round(results.reduce((n, t) => n + (t.scores![s.id]! / t.marks) * 100, 0) / results.length) : null;

  const attention: Item[] = [
    ...(todayRec === "A" ? [{ id: "absent", ic: "alert", tone: "t-red", title: "Absent today", note: fdate(v.today) }] : []),
    ...(due ? [{ id: "fee", ic: "card", tone: late ? "t-red" : "t-amber", title: `${money(due)} fee ${late ? "overdue" : "to pay"}`, note: `${late ? "Was due" : "Pay by"} ${fdate(dueOn(unpaid[0]!))}`, href: "/parent/fees" }] : []),
    // Teacher notes from the last 14 days only, so they do not stay here for good.
    ...v.teacherNotes
      .filter((n) => n.studentId === v.child.id && n.type === "Needs Improvement" && Date.parse(v.today) - Date.parse(n.date) <= 14 * 864e5 && v.feat("complaints"))
      .slice(0, 2)
      .map((n) => ({ id: n.id, ic: "message", tone: "t-amber", title: `Teacher feedback: ${n.area}`, note: n.note, href: "/parent/remarks" })),
    ...homework.slice(0, 3).map((d) => ({ id: d.id, ic: "book", tone: "t-amber", title: `${d.subject} homework`, note: `By ${fshort(d.due)} · ${d.title}`, href: "/parent/diary" })),
    ...upTests.slice(0, 3).map((t) => ({ id: t.id, ic: "clip", tone: "t-blue", title: `${t.subject} test on ${fshort(t.date)}`, note: t.title, href: "/parent/tests" })),
  ];
  const marks: Item[] = results.slice(0, 3).map((t) => ({ id: t.id, ic: "award", tone: "t-green", title: t.subject, note: `${fshort(t.date)} · ${t.title}`, end: `${t.scores![s.id]} / ${t.marks}`, href: "/parent/tests" }));
  // Three rows keep the card level with its neighbours; the rest is one click away.
  if (results.length > 3) marks.push({ id: "all-results", ic: "chevR", tone: "t-blue", title: "See all results", note: `${results.length} results`, href: "/parent/tests" });
  // Upcoming meetings stay on top.
  const meetings: Item[] = (v.feat("ptm") ? v.ptms : [])
    .filter((p) => p.status === "Upcoming" && p.date >= v.today && v.ptmForKid(p, s))
    .sort((x, z) => (x.date + x.start).localeCompare(z.date + z.start))
    .slice(0, 2)
    .map((p) => ({ id: p.id, ic: "calendar", tone: "t-blue", title: "Parent meeting", note: `${fdate(p.date)} · ${t12(p.start)} · ${p.teacher}`, href: "/parent/ptm" }));
  const classes: Item[] = (v.feat("online") ? v.online : [])
    .filter((o) => o.cls === s.className && !o.cancelled && o.date >= v.today && v.ocStatus(o) !== "Ended")
    .sort((x, z) => (x.date + x.start).localeCompare(z.date + z.start))
    .slice(0, 2)
    .map((o) => ({ id: o.id, ic: "video", tone: v.ocStatus(o) === "Live" ? "t-red" : "t-blue", title: `${o.subject} online class`, note: `${o.date === v.today ? "Today" : fshort(o.date)} · ${t12(o.start)} · ${o.teacher}`, href: "/parent/online" }));

  // Announcements from the principal or campus, then the class notices and any reply to this parent.
  const calendar = (v.store.data.events?.[s.id] ?? []).filter((e) => forClass(e, s.className));
  const holidays = Object.fromEntries(calendar.filter((e) => isOffType(e.type)).map((e) => [e.date, e.title]));
  // Coming holidays, trips and other calendar entries come first, so the list limit never drops them.
  const coming: Item[] = calendar
    .filter((e) => e.date >= v.today)
    .sort((x, z) => x.date.localeCompare(z.date))
    .slice(0, 3)
    .map((e) => ({ id: e.id, ic: isOffType(e.type) ? "sun" : "calendar", tone: isOffType(e.type) ? "t-green" : "t-blue", title: e.title, note: [fdate(e.date), e.type, e.who].filter(Boolean).join(" · ") }));
  // School days come from the class timetable; Monday to Friday until one is published.
  const cls = S.classes.find((c) => c.label === s.className && c.campusId === s.campus_id) ?? S.classes.find((c) => c.label === s.className);
  const timetableDays = S.slots.filter((x) => x.classId === cls?.id).map((x) => x.day % 7);
  const schoolDays = new Set(timetableDays.length ? timetableDays : [1, 2, 3, 4, 5]);
  const announcements: Item[] = [
    ...coming,
    ...meetings,
    ...classes,
    ...notices.map((n) => ({ id: n.id, ic: "bell", tone: "t-amber", title: n.title, note: n.detail.replace(/^Announcement · /, ""), run: () => setOpen({ title: n.title, sub: n.detail, body: n.body ?? "" }) })),
    ...(v.feat("diary") ? v.diary.filter((d) => d.type === "Notice" && (d.cls === s.className || d.cls === "All")).sort((x, z) => z.date.localeCompare(x.date)).map((d) => ({ id: d.id, ic: "bell", tone: "t-blue", title: d.title, note: fdate(d.date), href: "/parent/diary" })) : []),
    ...(v.feat("complaints") ? v.complaints.filter((c) => c.thread.length && c.status !== "Resolved").map((c) => ({ id: c.id, ic: "message", tone: "t-blue", title: `School replied: ${c.subject}`, note: c.thread[0]!.by, href: "/parent/complaints" })) : []),
  ].slice(0, 6);
  // Current month only.
  const month = v.today.slice(0, 7);
  const [y, m] = month.split("-").map(Number) as [number, number];
  const nDays = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const dayMap = Object.fromEntries(recent);
  const mc = { P: 0, A: 0, L: 0, Lv: 0 };
  const off = Object.keys(holidays).filter((d) => d.startsWith(month)).length;
  recent.filter((r) => r[0].startsWith(month)).forEach((r) => mc[r[1]]++);

  const list = (icon: string, tone: string, title: string, items: Item[], none: string) => (
    <div className="card">
      <CardHead icon={icon} tone={tone} title={title} />
      {items.length ? (
        <div className="att-list">
          {items.map((x) => (
            <div key={x.id} className={`att-it${x.href || x.run ? " t-click-row" : ""}`} onClick={x.run ?? (x.href ? () => router.push(x.href!) : undefined)}>
              <span className={`h-ic ${x.tone}`}>
                <Icon name={x.ic} size={15} />
              </span>
              <div className="att-t">
                <b>{x.title}</b>
                <span>{x.note}</span>
              </div>
              {x.end ? <strong className="nw">{x.end}</strong> : null}
            </div>
          ))}
        </div>
      ) : (
        <div className="empty-row">{none}</div>
      )}
    </div>
  );

  return (
    <div className="pc-home">
      <PcHead
        v={v}
        role="Parent Portal"
        title={`${greet()}, ${v.person}`}
        sub={`${s.name} · ${s.className} · Roll ${pad(s.roll)}`}
        extra={
          <span className="greet-date">
            <Icon name="calendar" size={13} />
            {WEEKDAY[dow(v.today)]}, {fdate(v.today)}
          </span>
        }
      />

      <div className="stats mb">
        {att ? <PcStat label="Attendance Rate" value={a.pct === null ? "—" : a.pct + "%"} sub={todayRec ? `Today: ${att2label[todayRec]}` : holidays[v.today] ? "Holiday today" : "Today not marked yet"} /> : null}
        {v.feat("fees") ? (
          <StatClick title="Open Fees" onClick={() => router.push("/parent/fees")}>
            <PcStat label="Fees Due" value={due ? money(due) : "All paid"} sub={due ? `${late ? "Overdue since" : "Pay by"} ${fdate(dueOn(unpaid[0]!))}` : "Nothing to pay"} />
          </StatClick>
        ) : null}
        {v.feat("diary") ? (
          <StatClick title="Open Diary" onClick={() => router.push("/parent/diary")}>
            <PcStat label="Homework Due" value={homework.length} sub={homework[0] ? `Next: ${homework[0].subject} · ${fshort(homework[0].due)}` : "All caught up"} />
          </StatClick>
        ) : null}
        {v.feat("testsched") ? (
          <StatClick title="Open Tests" onClick={() => router.push("/parent/tests")}>
            <PcStat label="Average Score" value={avg === null ? "—" : `${avg}%`} sub={upTests[0] ? `Next test: ${upTests[0].subject} · ${fshort(upTests[0].date)}` : "No test scheduled"} />
          </StatClick>
        ) : null}
      </div>

      <KidPills v={v} />

      {att ? (
        <div className="pc-ov-row mb">
          <div className="card">
            <div className="card-head pc-att-head">
              <h3>
                Attendance · {MON[m - 1]} {y}
              </h3>
              <div className="pc-att-sum">
                {(["P", "A", "L", "Lv"] as const).map((k) => (
                  <span key={k} className={k}>
                    <i />
                    {att2label[k]} <b>{mc[k]}</b>
                  </span>
                ))}
                <span className="H">
                  <i />
                  Holiday <b>{off}</b>
                </span>
              </div>
            </div>
            <div className="card-body">
              <div className="pc-days">
                {Array.from({ length: nDays }, (_, i) => {
                  const iso = `${month}-${pad(i + 1)}`, w = dow(iso), x = dayMap[iso] as string | undefined;
                  // Weekends are left out unless the school marked that day.
                  const holiday = holidays[iso];
                  // Days outside the class timetable are left out unless something happened on them.
                  if (!schoolDays.has(w) && !x && !holiday) return null;
                  return (
                    <div key={iso} className={`pc-day ${x || ""} ${iso === v.today ? "today" : ""} ${iso > v.today ? "next" : ""} ${!x && holiday ? "H" : ""}`} title={`${fdate(iso)}${x ? " · " + att2label[x] : holiday ? " · " + holiday : ""}`}>
                      <small>{WEEKDAY[w]!.slice(0, 1)}</small>
                      <span>{i + 1}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      <div className="pc-ov-3 pc-ov-row">
        {list("flag", "t-amber", "Needs Attention", attention, "All caught up.")}
        {list("bell", "t-amber", "Announcements", announcements, "No announcements.")}
        {v.feat("testsched") ? list("award", "t-green", "Latest Results", marks, "No results yet.") : null}
      </div>

      <DesignDrawer open={open !== null} onClose={() => setOpen(null)} title={open?.title ?? ""} icon="bell" sub={open?.sub} noAutofocus>
        <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{open?.body}</p>
      </DesignDrawer>
    </div>
  );
}
