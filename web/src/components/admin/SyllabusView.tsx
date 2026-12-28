"use client";

/** School Admin · Syllabus — units and topics per class subject, with completion per subject, class and campus. */

import React, { useEffect, useState } from "react";
import { AdHead } from "@/components/admin/adKit";
import { useAdminView } from "@/components/admin/adminUi";
import { Sel } from "@/components/admin/AdminOverlays";
import { SyllabusPanel } from "@/components/schedule/SyllabusPanel";
import { useSchedule } from "@/lib/services/scheduleStore";

export function SyllabusView() {
  const v = useAdminView();
  const S = useSchedule();
  const [classId, setClassId] = useState("");
  useEffect(() => { if (!classId && S.classes.length) setClassId(S.classes[0].id); }, [classId, S.classes]);
  const subjects = S.subjectsOfClass(classId);

  return (
    <>
      <AdHead school={v.school} campus={v.campusName} title="Syllabus" sub="Teachers mark topics as they cover them." />
      <SyllabusPanel campusPct={S.campusCompletion()} subjects={subjects} canEdit={() => true} canTick={() => false} showNotes toolbar={
        <div className="pg-filters mb">
          <div><Sel aria-label="Class" opts={S.classes.map((c) => [c.id, c.label] as [string, string])} value={classId} onChange={setClassId} /></div>
        </div>
      } />
    </>
  );
}
