"use client";

/** School Admin · Timetable — weekly grid per class, periods editor, clash-safe cell editor. No locked design exists: built from the shared kit. */

import React, { useEffect, useState } from "react";
import { Icon } from "@/components/design/Icon";
import { DesignDrawer, EmptyState, Field, FormError } from "@/components/design/kit";
import { TimetableGrid } from "@/components/design/TimetableGrid";
import { AdHead } from "@/components/admin/adKit";
import { useAdminView } from "@/components/admin/adminUi";
import { FI, Sel } from "@/components/admin/AdminOverlays";
import { designToast } from "@/lib/design/toasts";
import { useSchedule } from "@/lib/services/scheduleStore";
import type { TimetablePeriod } from "@/lib/types/domain";

export function TimetableView() {
  const v = useAdminView();
  const S = useSchedule();
  const [classId, setClassId] = useState("");
  const [cell, setCell] = useState<{ day: number; period: TimetablePeriod } | null>(null);
  const [periodsOpen, setPeriodsOpen] = useState(false);

  useEffect(() => {
    if (!classId && S.classes.length) setClassId(S.classes[0].id);
  }, [classId, S.classes]);

  const subjects = S.subjectsOfClass(classId);
  const filled = S.slots.filter((s) => s.classId === classId).length;
  const teaching = S.periods.filter((p) => !p.isBreak).length * 6;

  return (
    <>
      <AdHead
        school={v.school}
        campus={v.campusName}
        title="Timetable"
        sub="Build the weekly timetable for each class. A teacher cannot be placed in two classes in the same period."
        actions={
          <button type="button" className="btn btn-sm" onClick={() => setPeriodsOpen(true)}>
            <Icon name="clock" size={14} />
            Periods
          </button>
        }
      />
      <div className="card mb">
        <div className="card-head">
          <div>
            <h3>
              <span className="h-ic t-blue">
                <Icon name="calendar" size={15} />
              </span>
              Weekly grid
            </h3>
            <p>{filled} of {teaching} teaching cells filled for this class</p>
          </div>
          <div style={{ minWidth: 220 }}>
            <Sel aria-label="Class" opts={S.classes.map((c) => [c.id, c.label] as [string, string])} value={classId} onChange={setClassId} />
          </div>
        </div>
        {!S.periods.length ? (
          <EmptyState icon="clock" title="No periods yet" text="Add the bell schedule (periods and breaks) first." />
        ) : !subjects.length ? (
          <EmptyState icon="book" title="No subjects assigned to this class" text="Assign subjects and teachers under School Setup → Subjects, then come back to fill the grid." />
        ) : (
          <TimetableGrid periods={S.periods} slots={S.slots} subjects={S.classSubjects} classId={classId} teacherName={S.teacherName} onCell={(day, period) => setCell({ day, period })} />
        )}
      </div>
      <CellDrawer cell={cell} classId={classId} onClose={() => setCell(null)} />
      <PeriodsDrawer open={periodsOpen} onClose={() => setPeriodsOpen(false)} />
    </>
  );
}

function CellDrawer({ cell, classId, onClose }: { cell: { day: number; period: TimetablePeriod } | null; classId: string; onClose: () => void }) {
  const S = useSchedule();
  const subjects = S.subjectsOfClass(classId);
  const current = cell ? S.slots.find((s) => s.classId === classId && s.day === cell.day && s.periodId === cell.period.id) : undefined;
  const [subjectId, setSubjectId] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { setSubjectId(current?.classSubjectId ?? subjects[0]?.id ?? ""); setErr(""); }, [cell, current?.classSubjectId]); // eslint-disable-line react-hooks/exhaustive-deps
  const dayName = cell ? ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][cell.day] : "";
  const save = async () => {
    if (!cell || !subjectId) return setErr("Choose a subject.");
    setBusy(true);
    const e = await S.placeSlot({ classId, day: cell.day, periodId: cell.period.id, classSubjectId: subjectId });
    setBusy(false);
    if (e) return setErr(e);
    designToast("Timetable updated.", "ok");
    onClose();
  };
  const clear = async () => {
    if (!cell) return;
    setBusy(true);
    const r = await S.removeSlot(classId, cell.day, cell.period.id);
    setBusy(false);
    if (!r.ok) return setErr(r.error ?? "Could not clear the cell.");
    designToast("Cell cleared.", "ok");
    onClose();
  };
  return (
    <DesignDrawer
      open={!!cell}
      onClose={onClose}
      title="Set period"
      icon="calendar"
      sub={cell ? `${S.className(classId)} · ${dayName} · ${cell.period.label} (${cell.period.start}–${cell.period.end})` : undefined}
      foot={
        <>
          {current ? <button type="button" className="btn" onClick={clear} disabled={busy}>Clear cell</button> : null}
          <button type="button" className="btn btn-primary" onClick={save} disabled={busy}>Save</button>
        </>
      }
    >
      <div className="form-grid">
        <Field label="Subject and teacher" req cls="span2">
          <Sel opts={subjects.map((s) => [s.id, `${s.subject} · ${S.teacherName(s.teacherId)}`] as [string, string])} value={subjectId} onChange={setSubjectId} />
        </Field>
        {err ? <FormError msg={err} /> : null}
      </div>
    </DesignDrawer>
  );
}

function PeriodsDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const S = useSchedule();
  const [f, setF] = useState({ id: "", position: "1", label: "", start: "08:00", end: "08:40", isBreak: false });
  const [err, setErr] = useState("");
  useEffect(() => { if (open) { setErr(""); setF({ id: "", position: String((S.periods.at(-1)?.position ?? 0) + 1), label: "", start: S.periods.at(-1)?.end ?? "08:00", end: "", isBreak: false }); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = async () => {
    const r = await S.savePeriod({ id: f.id || undefined, position: Number(f.position), label: f.label.trim(), start: f.start, end: f.end, isBreak: f.isBreak });
    if (!r.ok) return setErr(r.error ?? "Could not save.");
    designToast("Period saved.", "ok");
    setErr("");
    setF({ id: "", position: String(Number(f.position) + 1), label: "", start: f.end, end: "", isBreak: false });
  };
  const del = async (id: string) => {
    const r = await S.removePeriod(id);
    if (!r.ok) return setErr(r.error ?? "Could not delete.");
    designToast("Period removed.", "ok");
  };
  return (
    <DesignDrawer open={open} onClose={onClose} title="Periods and breaks" icon="clock" sub="The bell schedule used by every class on this campus.">
      <table className="table">
        <thead><tr><th>#</th><th>Label</th><th>Time</th><th /></tr></thead>
        <tbody>
          {S.periods.map((p) => (
            <tr key={p.id}>
              <td className="num">{p.position}</td>
              <td>{p.label}{p.isBreak ? <span className="muted sm"> · break</span> : null}</td>
              <td className="num">{p.start}–{p.end}</td>
              <td style={{ textAlign: "right" }}>
                <button type="button" className="btn btn-sm" onClick={() => setF({ id: p.id, position: String(p.position), label: p.label, start: p.start, end: p.end, isBreak: p.isBreak })}>Edit</button>{" "}
                <button type="button" className="btn btn-sm" onClick={() => del(p.id)} aria-label={`Delete ${p.label}`}><Icon name="trash" size={13} /></button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="form-section">{f.id ? "Edit period" : "Add period"}</div>
      <div className="form-grid">
        <FI label="Position" name="position" req type="number" min={1} max={20} value={f.position} onChange={(e) => setF({ ...f, position: e.target.value })} />
        <FI label="Label" name="label" type="text" placeholder="e.g. P1 or Break" value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} />
        <FI label="Starts" name="start" req type="time" value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} />
        <FI label="Ends" name="end" req type="time" value={f.end} onChange={(e) => setF({ ...f, end: e.target.value })} />
        <Field label="Break (no classes)" cls="span2">
          <label className="row" style={{ gap: 8 }}><input type="checkbox" checked={f.isBreak} onChange={(e) => setF({ ...f, isBreak: e.target.checked })} /> This period is a break</label>
        </Field>
        {err ? <FormError msg={err} /> : null}
        <div className="span2"><button type="button" className="btn btn-primary" onClick={save}>{f.id ? "Save changes" : "Add period"}</button></div>
      </div>
    </DesignDrawer>
  );
}
