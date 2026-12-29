"use client";

/** Parent · Timetable — the selected child's week (read-only). */

import { ParentTabs } from "@/components/parent/ParentTabs";
import React from "react";
import { KidPills } from "@/components/parent/KidPills";
import { Icon } from "@/components/design/Icon";
import { LessonWeek } from "@/components/schedule/LessonWeek";
import { PcHead } from "@/components/parent/pcKit";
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
  // Today's homework and tests sit under the week.
  const week = S.slots.some((x) => x.classId === cls?.id && x.day === 6) ? [1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5];
  const lessons = !published
    ? []
    : week.flatMap((day) =>
        periods.flatMap((p) => {
          const time = S.timeOf(p, cls!.id, day);
          if (time.skip) return [];
          if (p.isBreak) return [{ day, time, title: p.label || "Break", colorKey: "" }];
          const slot = S.slots.find((x) => x.classId === cls!.id && x.day === day && x.periodId === p.id);
          const cs = slot ? S.classSubjects.find((x) => x.id === slot.classSubjectId) : undefined;
          return cs ? [{ day, time, title: cs.subject, sub: cs.teacherName ?? S.teacherName(cs.teacherId), colorKey: cs.subject }] : [];
        })
      );
  const homework = v.diary.filter((d) => d.cls === k.className && (d.date === v.today || d.due === v.today));
  const tests = v.tests.filter((t) => t.cls === k.className && t.date === v.today);
  return (
    <div className="pc-home pc-list">
      <PcHead v={v} title="Timetable" sub={v.kids.length > 1 ? undefined : `${k.name} · ${k.className}`} />
      <ParentTabs />
      <KidPills v={v} />
      <div className="card mb">
        {!S.loaded ? (
          <div className="muted" style={{ padding: 28, textAlign: "center" }}>Loading…</div>
        ) : lessons.some((l) => l.colorKey) ? (
          <LessonWeek label="Weekly timetable" lessons={lessons} days={week} today={v.today} />
        ) : (
          <div className="muted" style={{ padding: 28, textAlign: "center" }}>The timetable for {k.className} has not been published yet.</div>
        )}
      </div>
      {tests.length || homework.length ? (
        <div className="card mb" data-today="">
          <div className="card-head"><div><h3><span className="h-ic t-blue"><Icon name="book" size={15} /></span>Today&apos;s Work</h3></div></div>
          <ul className="pc-today">
            {tests.map((t) => (
              <li key={t.id}>
                <i>Test</i>
                <b>{[t.subject, t.title].filter(Boolean).join(" · ")}</b>
                <span className="num">{t.time}</span>
              </li>
            ))}
            {homework.map((d) => (
              <li key={d.id}>
                <i>{d.due === v.today ? "Due today" : d.type === "Diary" ? "Class Diary" : d.type}</i>
                <b>{[d.subject, d.title].filter(Boolean).join(" · ")}</b>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
