"use client";

/** School Admin · Syllabus — units and topics per class subject, with completion per subject, class and campus. */

import React, { useEffect, useState } from "react";
import { AdHead } from "@/components/admin/adKit";
import { useAdminView } from "@/components/admin/adminUi";
import { FSeg, Sel } from "@/components/admin/AdminOverlays";
import { SyllabusPanel } from "@/components/schedule/SyllabusPanel";
import { SCHEDULE_TERM } from "@/lib/services/scheduleSeed";
import { useSchedule } from "@/lib/services/scheduleStore";

const TERMS = ["Term 1", "Term 2", "Term 3"];

export function SyllabusView() {
  const v = useAdminView();
  const S = useSchedule();
  const [classId, setClassId] = useState("");
  const [term, setTerm] = useState(SCHEDULE_TERM);
  useEffect(() => { if (!classId && S.classes.length) setClassId(S.classes[0].id); }, [classId, S.classes]);
  const subjects = S.subjectsOfClass(classId);

  return (
    <>
      <AdHead school={v.school} campus={v.campusName} title="Syllabus" sub="Teachers mark topics as they cover them." />
      <div className="pg-tabs">
        <div><FSeg name="sy-term" opts={TERMS} cur={term} onPick={setTerm} /></div>
      </div>
      <div className="pg-filters mb">
        <div><Sel aria-label="Class" opts={S.classes.map((c) => [c.id, c.label] as [string, string])} value={classId} onChange={setClassId} /></div>
      </div>
      <SyllabusPanel campusPct={S.campusCompletion(term)} subjects={subjects} term={term} canEdit={() => true} canTick={() => false} />
    </>
  );
}
