"use client";

/** School Admin · Syllabus — units and topics per class subject, with completion per subject, class and campus. */

import React, { useEffect, useState } from "react";
import { Icon } from "@/components/design/Icon";
import { AdHead, AdStat } from "@/components/admin/adKit";
import { useAdminView } from "@/components/admin/adminUi";
import { Sel } from "@/components/admin/AdminOverlays";
import { SyllabusPanel } from "@/components/schedule/SyllabusPanel";
import { SCHEDULE_TERM } from "@/lib/services/scheduleSeed";
import { useSchedule } from "@/lib/services/scheduleStore";

const TERMS = ["Term 1", "Term 2", "Term 3"];
const pct = (n: number | null) => (n === null ? "—" : `${n}%`);

export function SyllabusView() {
  const v = useAdminView();
  const S = useSchedule();
  const [classId, setClassId] = useState("");
  const [term, setTerm] = useState(SCHEDULE_TERM);
  useEffect(() => { if (!classId && S.classes.length) setClassId(S.classes[0].id); }, [classId, S.classes]);
  const subjects = S.subjectsOfClass(classId);

  return (
    <>
      <AdHead school={v.school} campus={v.campusName} title="Syllabus" sub="Units and topics for every class subject. Teachers tick topics as they are covered; progress rolls up here." />
      <div className="stats mb">
        <AdStat label="Campus syllabus covered" value={pct(S.campusCompletion(term))} sub={term} noCount />
        <AdStat label="This class covered" value={pct(S.classCompletion(classId, term))} sub={S.className(classId)} noCount />
        <AdStat label="Subjects in this class" value={subjects.length} sub={subjects.length ? subjects.map((s) => s.subject).join(" · ") : "Assign subjects in School Setup"} noCount />
      </div>
      <div className="card mb">
        <div className="card-head">
          <div>
            <h3><span className="h-ic t-blue"><Icon name="book" size={15} /></span>Class syllabus</h3>
            <p>Choose a class and term.</p>
          </div>
          <div className="row" style={{ gap: 8 }}>
            <div style={{ minWidth: 200 }}><Sel aria-label="Class" opts={S.classes.map((c) => [c.id, c.label] as [string, string])} value={classId} onChange={setClassId} /></div>
            <div style={{ minWidth: 130 }}><Sel aria-label="Term" opts={TERMS} value={term} onChange={setTerm} /></div>
          </div>
        </div>
      </div>
      <SyllabusPanel subjects={subjects} term={term} canEdit={() => true} canTick={() => true} />
    </>
  );
}
