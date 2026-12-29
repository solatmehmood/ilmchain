"use client";

/** Parent · Syllabus — what the child's class has covered and what is pending (read-only). */

import { ParentTabs } from "@/components/parent/ParentTabs";
import React, { useState } from "react";
import { KidPills } from "@/components/parent/KidPills";
import { PcHead } from "@/components/parent/pcKit";
import { usePcView } from "@/components/parent/pcUi";
import { SyllabusPanel } from "@/components/schedule/SyllabusPanel";
import { useSchedule } from "@/lib/services/scheduleStore";

export function ParentSyllabusView() {
  const v = usePcView();
  const S = useSchedule();
  const k = v.child;
  const cls = S.classes.find((c) => c.label === k.className);
  const subjects = cls ? S.subjectsOfClass(cls.id) : [];
  const upcoming = v.tests.filter((t) => t.cls === k.className && t.date >= v.today).map((t) => t.topics);
  return (
    <div className="pc-home pc-list">
      <PcHead v={v} title="Syllabus" sub={v.kids.length > 1 ? undefined : `${k.name} · ${k.className}`} />
      <ParentTabs />
      <SyllabusPanel subjects={subjects} canEdit={() => false} canTick={() => false} upcomingTopics={upcoming} plain toolbar={<KidPills v={v} />} />
    </div>
  );
}
