"use client";

/** Parent · Timetable — the selected child's week (read-only). */

import React from "react";
import { Icon } from "@/components/design/Icon";
import { WeekBoard } from "@/components/schedule/WeekBoard";
import { ChildBar, PcHead } from "@/components/parent/pcKit";
import { usePcView } from "@/components/parent/pcUi";
import { useSchedule } from "@/lib/services/scheduleStore";

export function ParentTimetableView() {
  const v = usePcView();
  const S = useSchedule();
  const k = v.child;
  // Same class name can exist on two campuses: prefer the child's own campus, and only that campus's periods.
  const cls = S.classes.find((c) => c.label === k.className && c.campusId === k.campus_id) ?? S.classes.find((c) => c.label === k.className);
  const periods = S.periods.filter((p) => !p.campusId || p.campusId === cls?.campusId);
  const published = !!cls && periods.length > 0 && S.slots.some((s) => s.classId === cls.id);
  // Today: lessons, home time, and the class's homework and tests.
  const dow = new Date(`${v.today}T00:00:00`).getDay();
  const onToday = published && dow > 0 ? periods.filter((p) => S.slots.some((x) => x.classId === cls!.id && x.day === dow && x.periodId === p.id) && !S.timeOf(p, cls!.id, dow).skip) : [];
  const week = S.slots.some((x) => x.classId === cls?.id && x.day === 6) ? [1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5];
  const homework = v.diary.filter((d) => d.cls === k.className && (d.date === v.today || d.due === v.today));
  const tests = v.tests.filter((t) => t.cls === k.className && t.date === v.today);
  return (
    <>
      <PcHead v={v} title="Timetable" sub={`${k.name} · ${k.className}`} />
      <ChildBar v={v} page="p-timetable" />
      <div className="card mb">
        <div className="card-head"><div><h3><span className="h-ic t-blue"><Icon name="calendar" size={15} /></span>{k.className} · This Week</h3><p>{!S.loaded || !published ? `${k.name.split(" ")[0]}'s week` : onToday.length ? `${k.name.split(" ")[0]} has ${onToday.length} lesson${onToday.length === 1 ? "" : "s"} today.` : `No lessons for ${k.name.split(" ")[0]} today.`}</p></div></div>
        {!S.loaded ? (
          <div className="muted" style={{ padding: 24, textAlign: "center" }}>Loading…</div>
        ) : cls && published ? (
          <WeekBoard classId={cls.id} periods={periods} slots={S.slots} subjects={S.classSubjects} timeOf={S.timeOf} teacherName={S.teacherName} days={week} today={v.today} />
        ) : (
          <div className="muted" style={{ padding: 24, textAlign: "center" }}>The timetable for {k.className} has not been published yet.</div>
        )}
      </div>
      {tests.length || homework.length ? (
        <div className="card mb" data-today="">
          <div className="card-head"><div><h3><span className="h-ic t-blue"><Icon name="book" size={15} /></span>Today&apos;s Work</h3></div></div>
          <ul style={{ listStyle: "none", margin: 0, padding: "14px 16px", display: "grid", gap: 8 }}>
            {tests.map((t) => <li key={t.id}><strong>Test:</strong> {t.subject} · {t.title} <span className="muted sm num">{t.time}</span></li>)}
            {homework.map((d) => <li key={d.id}><strong>{d.due === v.today ? "Due today" : d.type}:</strong> {d.subject} · {d.title}</li>)}
          </ul>
        </div>
      ) : null}
    </>
  );
}
