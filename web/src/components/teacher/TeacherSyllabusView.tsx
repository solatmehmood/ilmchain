"use client";

/** Teacher · Syllabus — tick topics covered and author topics for the subjects assigned to me. */

import React, { useEffect, useState } from "react";
import { Segx, TcHead } from "@/components/teacher/tcKit";
import { useTcView } from "@/components/teacher/tcUi";
import { useAuth } from "@/components/auth/AuthProvider";
import { SyllabusPanel } from "@/components/schedule/SyllabusPanel";
import { useSchedule } from "@/lib/services/scheduleStore";

export function TeacherSyllabusView() {
  const v = useTcView();
  const S = useSchedule();
  const me = useAuth().session?.user.id ?? "";
  const mine = S.classSubjects.filter((s) => s.teacherId === me);
  const classIds = [...new Set(mine.map((s) => s.classId))];
  const [classId, setClassId] = useState("");
  useEffect(() => { if ((!classId || !classIds.includes(classId)) && classIds.length) setClassId(classIds[0]); }, [classId, classIds.join(",")]); // eslint-disable-line react-hooks/exhaustive-deps
  const subjects = mine.filter((s) => s.classId === classId);

  return (
    <>
      <TcHead v={v} title="Syllabus" sub="Tick topics as you cover them; the school and parents see the progress." />
      {!mine.length ? (
        <div className="card"><div className="muted" style={{ padding: 24, textAlign: "center" }}>No subjects are assigned to you yet. Ask your school admin to assign them in School Setup.</div></div>
      ) : (
        <>
          <SyllabusPanel subjects={subjects} canEdit={() => true} canTick={() => true} plain showNotes toolbar={
            classIds.length > 1 ? (
              <div className="seg-pills mb">
                <Segx cur={classId} onPick={setClassId} opts={classIds.map((id) => [id, S.className(id)] as [string, string])} />
              </div>
            ) : null
          } />
        </>
      )}
    </>
  );
}
