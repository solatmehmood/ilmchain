"use client";

/** Teacher · Syllabus — tick topics covered and author topics for the subjects assigned to me. */

import React, { useEffect, useState } from "react";
import { Icon } from "@/components/design/Icon";
import { Sel } from "@/components/admin/AdminOverlays";
import { TcHead } from "@/components/teacher/tcKit";
import { useTcView } from "@/components/teacher/tcUi";
import { useAuth } from "@/components/auth/AuthProvider";
import { SyllabusPanel } from "@/components/schedule/SyllabusPanel";
import { SCHEDULE_TERM } from "@/lib/services/scheduleSeed";
import { useSchedule } from "@/lib/services/scheduleStore";

const TERMS = ["Term 1", "Term 2", "Term 3"];

export function TeacherSyllabusView() {
  const v = useTcView();
  const S = useSchedule();
  const me = useAuth().session?.user.id ?? "";
  const mine = S.classSubjects.filter((s) => s.teacherId === me);
  const classIds = [...new Set(mine.map((s) => s.classId))];
  const [classId, setClassId] = useState("");
  const [term, setTerm] = useState(SCHEDULE_TERM);
  useEffect(() => { if ((!classId || !classIds.includes(classId)) && classIds.length) setClassId(classIds[0]); }, [classId, classIds.join(",")]); // eslint-disable-line react-hooks/exhaustive-deps
  const subjects = mine.filter((s) => s.classId === classId);

  return (
    <>
      <TcHead v={v} title="Syllabus" sub="Tick topics as you cover them; the school and parents see the progress." />
      {!mine.length ? (
        <div className="card"><div className="muted" style={{ padding: 24, textAlign: "center" }}>No subjects are assigned to you yet. Ask your school admin to assign them in School Setup.</div></div>
      ) : (
        <>
          <div className="card mb">
            <div className="card-head">
              <div><h3><span className="h-ic t-blue"><Icon name="book" size={15} /></span>My classes</h3><p>{mine.length} subject{mine.length === 1 ? "" : "s"} across {classIds.length} class{classIds.length === 1 ? "" : "es"}</p></div>
              <div className="row" style={{ gap: 8 }}>
                <div style={{ minWidth: 200 }}><Sel aria-label="Class" opts={classIds.map((id) => [id, S.className(id)] as [string, string])} value={classId} onChange={setClassId} /></div>
                <div style={{ minWidth: 130 }}><Sel aria-label="Term" opts={TERMS} value={term} onChange={setTerm} /></div>
              </div>
            </div>
          </div>
          <SyllabusPanel subjects={subjects} term={term} canEdit={() => true} canTick={() => true} />
        </>
      )}
    </>
  );
}
