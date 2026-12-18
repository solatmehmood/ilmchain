"use client";

/** School Setup · Subjects and teachers per class (the class_subjects link the timetable and syllabus build on). */

import React, { useState } from "react";
import { Icon } from "@/components/design/Icon";
import { DesignDrawer, Field, FormError } from "@/components/design/kit";
import { FI, Sel } from "@/components/admin/AdminOverlays";
import { designToast } from "@/lib/design/toasts";
import { useSchedule } from "@/lib/services/scheduleStore";

export function ClassSubjectsCard() {
  const S = useSchedule();
  const [classId, setClassId] = useState("");
  const cid = classId || S.classes[0]?.id || "";
  const [edit, setEdit] = useState<{ id?: string; subject: string; teacherId: string } | null>(null);
  const [err, setErr] = useState("");
  const rows = S.subjectsOfClass(cid);
  const teacherOpts: Array<[string, string]> = [["", "Unassigned"], ...S.teachers.map((t) => [t.id, t.name] as [string, string])];

  const save = async () => {
    if (!edit) return;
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
    <div className="card mb">
      <div className="card-head">
        <div>
          <h3>
            <span className="h-ic t-blue"><Icon name="book" size={15} /></span>
            Subjects and teachers
          </h3>
          <p>Who teaches what in each class. Used by the timetable and syllabus.</p>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <div style={{ minWidth: 200 }}>
            <Sel aria-label="Class" opts={S.classes.map((c) => [c.id, c.label] as [string, string])} value={cid} onChange={setClassId} />
          </div>
          <button type="button" className="btn btn-sm btn-primary" disabled={!cid} onClick={() => { setErr(""); setEdit({ subject: "", teacherId: "" }); }}>
            <Icon name="plus" size={14} />
            Add subject
          </button>
        </div>
      </div>
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>Subject</th><th>Teacher</th><th /></tr></thead>
          <tbody>
            {rows.length ? rows.map((r) => (
              <tr key={r.id}>
                <td>{r.subject}</td>
                <td>{S.teacherName(r.teacherId)}</td>
                <td style={{ textAlign: "right" }}>
                  <button type="button" className="btn btn-sm" onClick={() => { setErr(""); setEdit({ id: r.id, subject: r.subject, teacherId: r.teacherId ?? "" }); }}>Edit</button>{" "}
                  <button type="button" className="btn btn-sm" aria-label={`Remove ${r.subject}`} onClick={() => del(r.id)}><Icon name="trash" size={13} /></button>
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
        title={edit?.id ? "Edit subject" : "Add subject"}
        icon="book"
        sub={S.className(cid)}
        foot={<button type="button" className="btn btn-primary" onClick={save}>Save</button>}
      >
        <div className="form-grid">
          <FI label="Subject" name="subject" req cls="span2" type="text" maxLength={60} placeholder="e.g. Mathematics" readOnly={!!edit?.id} value={edit?.subject ?? ""} onChange={(e) => edit && setEdit({ ...edit, subject: e.target.value })} />
          <Field label="Teacher" cls="span2">
            <Sel opts={teacherOpts} value={edit?.teacherId ?? ""} onChange={(x) => edit && setEdit({ ...edit, teacherId: x })} />
          </Field>
          {err ? <FormError msg={err} /> : null}
        </div>
      </DesignDrawer>
    </div>
  );
}
