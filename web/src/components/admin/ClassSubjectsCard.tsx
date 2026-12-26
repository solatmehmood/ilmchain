"use client";

/** School Setup · Subjects and teachers per class (the class_subjects link the timetable and syllabus build on). */

import React, { useState } from "react";
import { Icon } from "@/components/design/Icon";
import { Person } from "@/components/admin/adKit";
import { DesignDrawer, Field, FormError } from "@/components/design/kit";
import { Sel } from "@/components/admin/AdminOverlays";
import { designToast } from "@/lib/design/toasts";
import { useSchedule } from "@/lib/services/scheduleStore";

export function ClassSubjectsCard({ campusSubjects }: { campusSubjects: string[] }) {
  const S = useSchedule();
  const [classId, setClassId] = useState("");
  const cid = classId || S.classes[0]?.id || "";
  const [edit, setEdit] = useState<{ id?: string; subject: string; teacherId: string } | null>(null);
  const [err, setErr] = useState("");
  const rows = S.subjectsOfClass(cid);
  const free = campusSubjects.filter((n) => !rows.some((r) => r.subject.toLowerCase() === n.toLowerCase()));
  const teacherOpts: Array<[string, string]> = [["", "Unassigned"], ...S.teachers.map((t) => [t.id, t.name] as [string, string])];

  const save = async () => {
    if (!edit) return;
    if (!edit.subject) return setErr("Choose a subject.");
    const r = await S.saveClassSubject({ classId: cid, subject: edit.subject, teacherId: edit.teacherId || null });
    if (!r.ok) return setErr(r.error ?? "Could not save.");
    designToast("Subject saved.", "ok");
    setEdit(null);
  };
  const del = async (id: string) => {
    const r = await S.removeClassSubject(id);
    if (!r.ok) return designToast(r.error ?? "Could not remove the subject.", "error");
    designToast("Subject removed from the class.", "ok");
  };

  return (
    <div className="card">
      <div className="card-head" style={{ flexWrap: "wrap", gap: 10 }}>
        <div>
          <h3>
            <span className="h-ic t-blue"><Icon name="users" size={15} /></span>
            Subject teachers
          </h3>
          <p>{rows.length} subject{rows.length === 1 ? "" : "s"} in {S.className(cid) || "this class"} · used by the timetable and syllabus</p>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <div style={{ minWidth: 200 }}>
            <Sel aria-label="Class" opts={S.classes.map((c) => [c.id, c.label] as [string, string])} value={cid} onChange={setClassId} />
          </div>
          <button type="button" className="btn btn-sm btn-primary" disabled={!cid} onClick={() => { setErr(""); setEdit({ subject: "", teacherId: "" }); }}>
            <Icon name="plus" size={14} />
            Assign subject
          </button>
        </div>
      </div>
      <div className="table-wrap">
        <table className="table su-subj-table">
          <thead><tr><th>Subject</th><th>Teacher</th><th /></tr></thead>
          <tbody>
            {rows.length ? rows.map((r) => (
              <tr key={r.id}>
                <td className="cell-title">{r.subject}</td>
                <td>{r.teacherId ? <Person name={S.teacherName(r.teacherId)} /> : <span className="muted">Unassigned</span>}</td>
                <td className="r nw">
                  <div className="row-acts">
                    <button type="button" className="icon-btn" title={`Edit ${r.subject}`} aria-label={`Edit ${r.subject}`} onClick={() => { setErr(""); setEdit({ id: r.id, subject: r.subject, teacherId: r.teacherId ?? "" }); }}>
                      <Icon name="edit" size={16} />
                    </button>
                    <button type="button" className="icon-btn danger" title={`Remove ${r.subject}`} aria-label={`Remove ${r.subject}`} onClick={() => del(r.id)}>
                      <Icon name="trash" size={16} />
                    </button>
                  </div>
                </td>
              </tr>
            )) : (
              <tr><td colSpan={3} className="muted" style={{ textAlign: "center", padding: 18 }}>No subjects assigned to this class yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>
      <DesignDrawer
        open={!!edit}
        onClose={() => setEdit(null)}
        title={edit?.id ? "Edit subject" : "Assign subject"}
        icon="book"
        sub={S.className(cid)}
        foot={<button type="button" className="btn btn-primary" onClick={save}>Save</button>}
      >
        <div className="form-grid">
          <Field label="Subject" cls="span2" hint={edit?.id ? undefined : free.length ? "Not listed? Add it under Subjects first." : "All subjects are already added to this class. Add a new one under Subjects first."}>
            {edit?.id ? (
              <input className="input" readOnly value={edit.subject} aria-label="Subject" />
            ) : (
              <Sel aria-label="Subject" opts={[["", "Choose a subject"], ...free.map((n) => [n, n] as [string, string])]} value={edit?.subject ?? ""} onChange={(x) => edit && setEdit({ ...edit, subject: x })} />
            )}
          </Field>
          <Field label="Teacher" cls="span2">
            <Sel opts={teacherOpts} value={edit?.teacherId ?? ""} onChange={(x) => edit && setEdit({ ...edit, teacherId: x })} />
          </Field>
          {err ? <FormError msg={err} /> : null}
        </div>
      </DesignDrawer>
    </div>
  );
}
