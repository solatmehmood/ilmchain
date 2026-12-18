"use client";

/** School Admin · Timetable — weekly grid per class, periods editor, clash-safe cell editor. No locked design exists: built from the shared kit. */

import React, { useEffect, useState } from "react";
import { Icon } from "@/components/design/Icon";
import { DesignDrawer, EmptyState, Field, FormError } from "@/components/design/kit";
import { TimetableGrid } from "@/components/design/TimetableGrid";
import { ClassDayList } from "@/components/schedule/ClassDayList";
import { AdHead } from "@/components/admin/adKit";
import { useAdminView } from "@/components/admin/adminUi";
import { FI, FSeg, Sel } from "@/components/admin/AdminOverlays";
import { designToast } from "@/lib/design/toasts";
import { DAYS, useSchedule } from "@/lib/services/scheduleStore";
import { effectiveTime } from "@/lib/services/schedule";
import type { TimetablePeriod } from "@/lib/types/domain";

export function TimetableView() {
  const v = useAdminView();
  const S = useSchedule();
  const [classId, setClassId] = useState("");
  const [cell, setCell] = useState<{ day: number; period: TimetablePeriod } | null>(null);
  const [periodsOpen, setPeriodsOpen] = useState(false);
  const [timingsOpen, setTimingsOpen] = useState(false);
  const [view, setView] = useState<"grid" | "days">("grid");

  useEffect(() => {
    if (!classId && S.classes.length) setClassId(S.classes[0].id);
  }, [classId, S.classes]);

  const subjects = S.subjectsOfClass(classId);
  const filled = S.slots.filter((s) => s.classId === classId).length;
  const teaching = S.periods.filter((p) => !p.isBreak).reduce((n, p) => n + DAYS.filter((d) => !S.timeOf(p, classId, d.n).skip).length, 0);

  return (
    <>
      <AdHead
        school={v.school}
        campus={v.campusName}
        title="Timetable"
        sub="Build the weekly timetable for each class, with each class's own period times. A teacher cannot be in two classes at the same time."
        actions={
          <>
            <button type="button" className="btn btn-sm" onClick={() => setTimingsOpen(true)}>
              <Icon name="sliders" size={14} />
              Class timings
            </button>{" "}
            <button type="button" className="btn btn-sm" onClick={() => setPeriodsOpen(true)}>
              <Icon name="clock" size={14} />
              Periods
            </button>
          </>
        }
      />
      <div className="card mb">
        <div className="card-head">
          <div>
            <h3>
              <span className="h-ic t-blue">
                <Icon name="calendar" size={15} />
              </span>
              {view === "days" ? "Day by day" : "Weekly grid"}
            </h3>
            <p>{filled} of {teaching} teaching cells filled for this class</p>
          </div>
          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <FSeg name="tt-view" opts={["grid", "days"]} labels={{ grid: "Week grid", days: "Day list" }} cur={view} onPick={(x) => setView(x as "grid" | "days")} />
            <div style={{ minWidth: 220 }}>
            <Sel aria-label="Class" opts={S.classes.map((c) => [c.id, c.label] as [string, string])} value={classId} onChange={setClassId} />
            </div>
          </div>
        </div>
        {!S.periods.length ? (
          <EmptyState icon="clock" title="No periods yet" text="Add the bell schedule (periods and breaks) first." />
        ) : !subjects.length ? (
          <EmptyState icon="book" title="No subjects assigned to this class" text="Assign subjects and teachers under School Setup → Subjects, then come back to fill the grid." />
        ) : view === "days" ? (
          <ClassDayList classId={classId} periods={S.periods} slots={S.slots} subjects={S.classSubjects} timeOf={S.timeOf} teacherName={S.teacherName} />
        ) : (
          <TimetableGrid periods={S.periods} slots={S.slots} subjects={S.classSubjects} classId={classId} teacherName={S.teacherName} timeOf={S.timeOf} onCell={(day, period) => setCell({ day, period })} />
        )}
      </div>
      <CellDrawer cell={cell} classId={classId} onClose={() => setCell(null)} />
      <PeriodsDrawer open={periodsOpen} onClose={() => setPeriodsOpen(false)} />
      <TimingsDrawer open={timingsOpen} onClose={() => setTimingsOpen(false)} classId={classId} />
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
      sub={cell ? `${S.className(classId)} · ${dayName} · ${cell.period.label} (${S.timeOf(cell.period, classId, cell.day).start}–${S.timeOf(cell.period, classId, cell.day).end})` : undefined}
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

/** Class timings: per-class and per-weekday period times (Friday short day, shorter periods for young classes, staggered breaks, "no period"). */
function TimingsDrawer({ open, onClose, classId }: { open: boolean; onClose: () => void; classId: string }) {
  const S = useSchedule();
  const [scopeClass, setScopeClass] = useState("");
  const [scopeDay, setScopeDay] = useState("0");
  const [rows, setRows] = useState<Record<string, { start: string; end: string; skip: boolean }>>({});
  const [copy, setCopy] = useState<string[]>([]);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const cls = scopeClass === "all" ? null : scopeClass;
  const day = Number(scopeDay) || null;

  /** What a period would use at this scope if this scope had no override of its own (the inherited time). */
  const inherited = (p: (typeof S.periods)[number]) => {
    const others = S.periodTimes.filter((t) => !(t.classId === cls && t.day === day));
    return effectiveTime(p, others, cls ?? "", day ?? 0);
  };
  const load = (c: string | null, d: number | null) => {
    const next: typeof rows = {};
    for (const p of S.periods) {
      const own = S.periodTimes.find((t) => t.periodId === p.id && t.classId === c && t.day === d);
      const base = effectiveTime(p, S.periodTimes.filter((t) => !(t.classId === c && t.day === d)), c ?? "", d ?? 0);
      next[p.id] = own ? { start: own.start, end: own.end, skip: own.skip } : { start: base.start, end: base.end, skip: base.skip };
    }
    setRows(next);
  };
  useEffect(() => {
    if (!open) return;
    setErr(""); setCopy([]); setScopeDay("0"); setScopeClass(classId || "all");
    load(classId || null, null);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const pick = (c: string, d: string) => { setScopeClass(c); setScopeDay(d); setCopy([]); setErr(""); load(c === "all" ? null : c, Number(d) || null); };

  const save = async (reset = false) => {
    const out: { periodId: string; start: string; end: string; skip: boolean }[] = [];
    if (!reset) {
      for (const p of S.periods) {
        const r = rows[p.id]; if (!r) continue;
        const base = inherited(p);
        if (!r.skip && !(r.end > r.start)) return setErr(`${p.label || `P${p.position}`}: end time must be after start time.`);
        if (r.skip !== base.skip || (!r.skip && (r.start !== base.start || r.end !== base.end))) out.push({ periodId: p.id, start: r.start, end: r.end, skip: r.skip });
      }
    }
    setBusy(true);
    const res = await S.savePeriodTimes({ classId: cls, day, rows: out, copyToClassIds: cls ? copy : [] });
    setBusy(false);
    if (!res.ok) return setErr(res.error ?? "Could not save.");
    designToast(reset ? "Timings reset to the campus schedule." : "Class timings saved.", "ok");
    if (reset) load(cls, day); else onClose();
  };
  const scopeLabel = `${cls ? S.className(cls) : "All classes"} · ${day ? DAYS.find((d) => d.n === day)?.long : "every day"}`;
  return (
    <DesignDrawer
      open={open}
      onClose={onClose}
      title="Class timings"
      icon="clock"
      sub="Set when each period runs for a class or a weekday, for example a shorter Friday or an early break for the youngest classes."
      foot={
        <>
          <button type="button" className="btn" onClick={() => save(true)} disabled={busy}>Reset to campus schedule</button>
          <button type="button" className="btn btn-primary" onClick={() => save(false)} disabled={busy}>Save timings</button>
        </>
      }
    >
      <div className="form-grid">
        <Field label="Class">
          <Sel aria-label="Timings class" opts={[["all", "All classes"], ...S.classes.map((c) => [c.id, c.label] as [string, string])]} value={scopeClass || "all"} onChange={(v) => pick(v, scopeDay)} />
        </Field>
        <Field label="Day">
          <Sel aria-label="Timings day" opts={[["0", "Every day"], ...DAYS.map((d) => [String(d.n), d.long] as [string, string])]} value={scopeDay} onChange={(v) => pick(scopeClass || "all", v)} />
        </Field>
      </div>
      <p className="muted sm" style={{ margin: "4px 0 10px" }}>
        Editing: <strong>{scopeLabel}</strong>. A class and day setting beats a class setting, which beats a day setting, which beats the campus schedule. Rows you leave unchanged follow that order.
      </p>
      <table className="table" aria-label="Period times">
        <thead><tr><th>Period</th><th>Starts</th><th>Ends</th><th>No period</th></tr></thead>
        <tbody>
          {S.periods.map((p) => {
            const r = rows[p.id] ?? { start: p.start, end: p.end, skip: false };
            const set = (patch: Partial<typeof r>) => setRows({ ...rows, [p.id]: { ...r, ...patch } });
            return (
              <tr key={p.id} data-period={p.id}>
                <td>{p.label || `P${p.position}`}{p.isBreak ? <span className="muted sm"> · break</span> : null}</td>
                <td><input type="time" aria-label={`${p.label} starts`} value={r.start} disabled={r.skip} onChange={(e) => set({ start: e.target.value })} className="inp" /></td>
                <td><input type="time" aria-label={`${p.label} ends`} value={r.end} disabled={r.skip} onChange={(e) => set({ end: e.target.value })} className="inp" /></td>
                <td><input type="checkbox" aria-label={`${p.label} no period`} checked={r.skip} onChange={(e) => set({ skip: e.target.checked })} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {cls ? (
        <>
          <div className="form-section">Copy these times to other classes</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            {S.classes.filter((c) => c.id !== cls).map((c) => (
              <label key={c.id} className="row" style={{ gap: 6 }}>
                <input type="checkbox" checked={copy.includes(c.id)} onChange={(e) => setCopy(e.target.checked ? [...copy, c.id] : copy.filter((x) => x !== c.id))} /> {c.label}
              </label>
            ))}
          </div>
        </>
      ) : null}
      {err ? <FormError msg={err} /> : null}
    </DesignDrawer>
  );
}
