"use client";

/** Parent · Timetable — the selected child's week (read-only). */

import React from "react";
import { Icon } from "@/components/design/Icon";
import { TimetableGrid } from "@/components/design/TimetableGrid";
import { ChildBar, PcHead } from "@/components/parent/pcKit";
import { usePcView } from "@/components/parent/pcUi";
import { schoolDayOf } from "@/components/teacher/TeacherTimetableView";
import { useSchedule } from "@/lib/services/scheduleStore";

export function ParentTimetableView() {
  const v = usePcView();
  const S = useSchedule();
  const k = v.child;
  const cls = S.classes.find((c) => c.label === k.className);
  const subjects = cls ? S.subjectsOfClass(cls.id) : [];
  return (
    <>
      <PcHead v={v} title="Timetable" sub={`${k.name} · ${k.className}`} />
      <ChildBar v={v} page="p-timetable" />
      <div className="card mb">
        <div className="card-head"><div><h3><span className="h-ic t-blue"><Icon name="calendar" size={15} /></span>This week</h3><p>Periods, subjects and teachers for {k.name.split(" ")[0]}.</p></div></div>
        {cls && S.periods.length && subjects.length ? (
          <TimetableGrid periods={S.periods} slots={S.slots} subjects={S.classSubjects} classId={cls.id} teacherName={S.teacherName} todayDay={schoolDayOf(v.today)} />
        ) : (
          <div className="muted" style={{ padding: 24, textAlign: "center" }}>The timetable for {k.className} has not been published yet.</div>
        )}
      </div>
    </>
  );
}
