"use client";

/** Parent · Syllabus — what the child's class has covered and what is pending (read-only). */

import React, { useState } from "react";
import { Icon } from "@/components/design/Icon";
import { Sel } from "@/components/admin/AdminOverlays";
import { ChildBar, PcHead } from "@/components/parent/pcKit";
import { usePcView } from "@/components/parent/pcUi";
import { SyllabusPanel } from "@/components/schedule/SyllabusPanel";
import { SCHEDULE_TERM } from "@/lib/services/scheduleSeed";
import { useSchedule } from "@/lib/services/scheduleStore";

const TERMS = ["Term 1", "Term 2", "Term 3"];

export function ParentSyllabusView() {
  const v = usePcView();
  const S = useSchedule();
  const k = v.child;
  const [term, setTerm] = useState(SCHEDULE_TERM);
  const cls = S.classes.find((c) => c.label === k.className);
  const subjects = cls ? S.subjectsOfClass(cls.id) : [];
  const upcoming = v.tests.filter((t) => t.cls === k.className && t.date >= v.today).map((t) => t.topics);
  return (
    <>
      <PcHead v={v} title="Syllabus" sub={`${k.name} · ${k.className}`} />
      <ChildBar v={v} page="p-syllabus" />
      <div className="card mb">
        <div className="card-head">
          <div><h3><span className="h-ic t-blue"><Icon name="book" size={15} /></span>Syllabus progress</h3><p>{cls ? `${S.classCompletion(cls.id, term) ?? "—"}${S.classCompletion(cls.id, term) === null ? "" : "%"} covered in ${term}` : "Not published yet"}</p></div>
          <div style={{ minWidth: 130 }}><Sel aria-label="Term" opts={TERMS} value={term} onChange={setTerm} /></div>
        </div>
      </div>
      <SyllabusPanel subjects={subjects} term={term} canEdit={() => false} canTick={() => false} upcomingTopics={upcoming} />
    </>
  );
}
