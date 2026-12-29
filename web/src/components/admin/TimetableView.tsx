"use client";

/** School Admin · Timetable — each class has its own day (lessons, breaks, times, week), clash-safe. No locked design exists: built from the shared kit. */

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Icon } from "@/components/design/Icon";
import { DesignDrawer, EmptyState, Field, FormError } from "@/components/design/kit";
import { WeekBoard } from "@/components/schedule/WeekBoard";
import { AdHead } from "@/components/admin/adKit";
import { useAdminView } from "@/components/admin/adminUi";
import { FI, FSeg, Sel } from "@/components/admin/AdminOverlays";
import { designToast } from "@/lib/design/toasts";
import { DAYS, useSchedule, type ClassDayRow } from "@/lib/services/scheduleStore";

export function TimetableView() {
  const v = useAdminView();
  const S = useSchedule();
  const [classId, setClassId] = useState("");
  const [editing, setEditing] = useState(false);
  const [sheet, setSheet] = useState<"class" | "day">("class");
  const [day, setDay] = useState("1");

  const order = v.classes.map((c) => v.classLabel(c));
  const classes = [...S.classes].sort((a, b) => order.indexOf(a.label) - order.indexOf(b.label));
  const open = classes.find((c) => c.id === classId) ?? classes[0];
  const teacher = open ? v.classes.find((c) => v.classLabel(c) === open.label)?.teacher : "";

  /** A class's week: its days, hours and filled lessons, all from its own times. A class is set up once it has own times or a lesson. */
  const info = (id: string) => {
    const set = S.slots.some((s) => s.classId === id) || S.periodTimes.some((t) => t.classId === id && t.day === null);
    const on = (d: number) => (set ? S.periods.map((p) => ({ p, t: S.timeOf(p, id, d) })).filter((r) => !r.t.skip) : []);
    const week = DAYS.filter((d) => on(d.n).length).map((d) => d.n);
    const total = week.reduce((n, d) => n + on(d).filter((r) => !r.p.isBreak).length, 0);
    const filled = S.slots.filter((s) => s.classId === id).length;
    const hours = (d: number) => { const r = on(d); return r.length ? `${r.map((x) => x.t.start).sort()[0]}–${r.map((x) => x.t.end).sort().at(-1)}` : "—"; };
    return { set, week, total, filled, hours };
  };

  const subjects = open ? S.subjectsOfClass(open.id) : [];
  const here = open ? info(open.id) : null;

  return (
    <>
      <AdHead
        school={v.school}
        campus={v.campusName}
        title="Timetable"
        sub="Each class has its own week."
      />
      <div className="mb" style={{ display: "flex", gap: 12, justifyContent: "space-between", alignItems: "center", flexWrap: "wrap" }}>
        <FSeg name="tt-sheet" opts={["class", "day"]} labels={{ class: "Class Week", day: "All Classes By Day" }} cur={sheet} onPick={(x) => setSheet(x as "class" | "day")} />
        {sheet === "day" ? (
          <div style={{ minWidth: 180 }}>
            <Sel aria-label="Day" opts={DAYS.map((d) => [String(d.n), d.long] as [string, string])} value={day} onChange={setDay} />
          </div>
        ) : null}
      </div>
      {sheet === "class" ? (
        <div className="wk-picker mb" role="tablist" aria-label="Class">
          {classes.map((c) => {
            const x = info(c.id);
            return (
              <button type="button" role="tab" aria-selected={c.id === open?.id} key={c.id} className={c.id === open?.id ? "on" : ""} onClick={() => setClassId(c.id)}>
                <i className={!x.filled ? "" : x.filled < x.total ? "part" : "full"} />
                {c.label}
              </button>
            );
          })}
        </div>
      ) : null}
      <div className="card mb">
        {!S.loaded ? (
          <div className="empty-row">Loading…</div>
        ) : sheet === "day" ? (
          <DaySheet classes={classes.filter((c) => info(c.id).week.includes(Number(day)))} day={Number(day)} onPick={(id) => { setClassId(id); setSheet("class"); }} />
        ) : !open ? (
          <div className="empty-row">Add classes under School Setup first.</div>
        ) : (
          <>
            <div className="card-head">
              <div>
                <h3>
                  <span className="h-ic t-blue">
                    <Icon name="calendar" size={15} />
                  </span>
                  {open.label}
                </h3>
                <p>{`${teacher ? `Class teacher: ${teacher} · ` : ""}${here!.set ? `${here!.filled} of ${here!.total} lessons added` : "Timetable not added yet"}`}</p>
              </div>
              {subjects.length && here!.set ? (
                <button type="button" className="btn btn-sm btn-primary" onClick={() => setEditing(true)}>
                  <Icon name="clock" size={14} />
                  Edit Timetable
                </button>
              ) : null}
            </div>
            {!subjects.length ? (
              <>
                <EmptyState icon="book" title="No subjects in this class" text="Add this class's subjects and teachers, then set their times." />
                <div style={{ textAlign: "center", paddingBottom: 24 }}>
                  <Link className="btn btn-primary" href="/admin/setup?tab=subjects">Add Subjects</Link>
                </div>
              </>
            ) : !here!.set ? (
              <>
                <EmptyState icon="clock" title="No timetable yet" text="Set this class's subjects, times and breaks." />
                <div style={{ textAlign: "center", paddingBottom: 24 }}>
                  <button type="button" className="btn btn-primary" onClick={() => setEditing(true)}>Add Timetable</button>
                </div>
              </>
            ) : (
              <WeekBoard classId={open.id} periods={S.periods} slots={S.slots} subjects={S.classSubjects} timeOf={S.timeOf} teacherName={S.teacherName} days={here!.week} today={v.today} />
            )}
          </>
        )}
      </div>
      <ClassEditor open={editing && !!open} classId={open?.id ?? ""} onClose={() => setEditing(false)} />
    </>
  );
}

const hhmm = (n: number) => `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));

/** One class's own day: a row for every lesson and break with its own start and end time. */
function ClassEditor({ open, classId, onClose }: { open: boolean; classId: string; onClose: () => void }) {
  const v = useAdminView();
  const S = useSchedule();
  type Row = ClassDayRow & { was: string };
  const [rows, setRows] = useState<Row[]>([]);
  const [saturday, setSaturday] = useState(false);
  const [fridayEnd, setFridayEnd] = useState("");
  const [fill, setFill] = useState({ start: "08:00", length: "40" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const subjects = S.subjectsOfClass(classId);
  const [mode, setMode] = useState<"week" | "day">("week");
  const [oneDay, setOneDay] = useState(1);
  /** One-day changes not yet saved: period id to subject id ("" = no lesson). */
  const [picks, setPicks] = useState<Record<string, string>>({});
  const classDays = DAYS.filter((d) => S.periods.some((p) => !S.timeOf(p, classId, d.n).skip));
  const isSet = S.slots.some((s) => s.classId === classId) || S.periodTimes.some((t) => t.classId === classId && t.day === null);
  const slotOn = (periodId: string) => S.slots.find((s) => s.classId === classId && s.day === oneDay && s.periodId === periodId)?.classSubjectId ?? "";
  const dayLessons = S.periods
    .map((p) => ({ p, t: S.timeOf(p, classId, oneDay) }))
    .filter((x) => !x.t.skip && !x.p.isBreak)
    .sort((a, b) => a.t.start.localeCompare(b.t.start));

  const saveDay = async () => {
    setBusy(true);
    for (const [periodId, subjectId] of Object.entries(picks)) {
      if (subjectId === slotOn(periodId)) continue;
      const e = subjectId
        ? await S.placeSlot({ classId, day: oneDay, periodId, classSubjectId: subjectId })
        : await S.removeSlot(classId, oneDay, periodId).then((x) => (x.ok ? null : x.error ?? "Could not save."));
      if (e) { setBusy(false); return setErr(e); }
    }
    setBusy(false);
    designToast("Timetable saved.", "ok");
    onClose();
  };

  /** One row per subject, one after another, with a break in the middle. */
  const starter = (start: string, length: number) => {
    let at = mins(start);
    const out: Row[] = [];
    const add = (r: Omit<Row, "start" | "end" | "was">, len: number) => { out.push({ ...r, start: hhmm(at), end: hhmm(at + len), was: "" }); at += len; };
    subjects.forEach((s, i) => {
      if (i === Math.ceil(subjects.length / 2) && i > 0) add({ label: "Break", isBreak: true, subjectId: "" }, 20);
      add({ label: "", isBreak: false, subjectId: s.id }, length);
    });
    return out;
  };

  useEffect(() => {
    if (!open) return;
    setErr("");
    setMode("week");
    setPicks({});
    const set = S.slots.some((s) => s.classId === classId) || S.periodTimes.some((t) => t.classId === classId && t.day === null);
    const sat = set ? S.periods.some((p) => !S.timeOf(p, classId, 6).skip) : /saturday/i.test(v.sess.days);
    setSaturday(sat);
    const saved: Row[] = !set ? [] : S.periods
      .map((p) => ({ p, t: S.timeOf(p, classId, 1) }))
      .filter((r) => !r.t.skip)
      .sort((a, b) => a.t.start.localeCompare(b.t.start))
      .map(({ p, t }) => {
        const tally = new Map<string, number>();
        for (const s of S.slots) if (s.classId === classId && s.periodId === p.id) tally.set(s.classSubjectId, (tally.get(s.classSubjectId) ?? 0) + 1);
        const subjectId = [...tally].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
        return { periodId: p.id, label: p.isBreak ? p.label : "", isBreak: p.isBreak, start: t.start, end: t.end, subjectId, was: subjectId };
      });
    setRows(saved.length ? saved : starter("08:00", 40));
    const off = saved.filter((r) => r.periodId && S.timeOf(S.periods.find((p) => p.id === r.periodId)!, classId, 5).skip);
    setFridayEnd(off.length ? saved.filter((r) => !off.includes(r)).map((r) => r.end).sort().at(-1) ?? "" : "");
    setFill({ start: saved[0]?.start ?? "08:00", length: "40" });
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  // Saving is several requests: warn before a reload or tab close leaves the class half saved.
  useEffect(() => {
    if (!busy) return;
    const hold = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", hold);
    return () => window.removeEventListener("beforeunload", hold);
  }, [busy]);

  const set = (i: number, patch: Partial<Row>) => setRows(rows.map((r, n) => (n === i ? { ...r, ...patch } : r)));
  const add = (isBreak: boolean) => {
    const from = rows.map((r) => r.end).sort().at(-1) ?? fill.start;
    setRows([...rows, { label: isBreak ? "Break" : "", isBreak, subjectId: "", was: "", start: from, end: hhmm(Math.min(mins(from) + (isBreak ? 20 : Number(fill.length) || 40), 22 * 60)) }]);
  };
  /** Keeps the order and break lengths; lessons get the chosen length, one after another. */
  const retime = () => {
    let at = mins(fill.start);
    const len = Number(fill.length);
    if (!fill.start || !(len >= 10)) return setErr("Enter a start time and at least 10 minutes.");
    setRows(rows.map((r) => { const d = r.isBreak ? mins(r.end) - mins(r.start) : len; const out = { ...r, start: hhmm(at), end: hhmm(at + d) }; at += d; return out; }));
    setErr("");
  };

  const save = async () => {
    const sorted = [...rows].sort((a, b) => a.start.localeCompare(b.start));
    if (!sorted.some((r) => !r.isBreak)) return setErr("Add at least one lesson.");
    for (let i = 0; i < sorted.length; i++) {
      const r = sorted[i];
      if (!r.start || !(r.end > r.start) || r.end >= "23:00") return setErr(`Row ${i + 1}: end time must be after start time, before 23:00.`);
      if (i && r.start < sorted[i - 1].end) return setErr(`Row ${i + 1} starts before the one above it ends.`);
      if (r.isBreak && !r.label.trim()) return setErr(`Row ${i + 1}: give the break a name.`);
      if (!r.isBreak && !r.subjectId) return setErr(`Row ${i + 1}: choose a subject.`);
    }
    setBusy(true);
    const e = await S.saveClassTimetable({ classId, saturday, fridayEnd, rows: sorted.map(({ was: _w, ...r }) => ({ ...r, label: r.label.trim() })), changed: sorted.map((r) => r.subjectId !== r.was) });
    setBusy(false);
    if (e) return setErr(e);
    designToast("Timetable saved.", "ok");
    onClose();
  };

  return (
    <DesignDrawer
      open={open}
      onClose={onClose}
      title={`${S.className(classId)} Timetable`}
      icon="clock"
      sub="Only this class changes."
      foot={<button type="button" className="btn btn-primary" onClick={mode === "day" ? saveDay : save} disabled={busy}>{busy ? "Saving…" : "Save Timetable"}</button>}
    >
      {isSet ? (
        <div className="mb">
          <FSeg name="tt-mode" opts={["week", "day"]} labels={{ week: "Whole Week", day: "One Day" }} cur={mode} onPick={(x) => { setMode(x as "week" | "day"); setErr(""); }} />
        </div>
      ) : null}
      {mode === "day" ? (
        <>
          <Field label="Day">
            <Sel aria-label="Day to change" opts={classDays.map((d) => [String(d.n), d.long] as [string, string])} value={String(oneDay)} onChange={(x) => { setOneDay(Number(x)); setPicks({}); setErr(""); }} />
          </Field>
          <div className="tt-rows" id="tt-one">
            {dayLessons.map(({ p, t }) => (
              <div className="tt-one" key={p.id}>
                <span className="num">{t.start} – {t.end}</span>
                <Sel aria-label={`Subject at ${t.start}`} opts={[["", "No lesson"], ...subjects.map((s) => [s.id, `${s.subject} · ${S.teacherName(s.teacherId)}`] as [string, string])]} value={picks[p.id] ?? slotOn(p.id)} onChange={(x) => setPicks({ ...picks, [p.id]: x })} />
              </div>
            ))}
          </div>
        </>
      ) : (
        <>
      <div className="form-section">School days</div>
      <FSeg name="tt-week" opts={["5", "6"]} labels={{ "5": "Monday to Friday", "6": "Monday to Saturday" }} cur={saturday ? "6" : "5"} onPick={(x) => setSaturday(x === "6")} />
      <div className="form-grid tt-fill">
        <FI label="Starts at" name="fstart" type="time" value={fill.start} onChange={(e) => setFill({ ...fill, start: e.target.value })} />
        <FI label="Lesson minutes" name="flength" type="number" min={10} max={120} value={fill.length} onChange={(e) => setFill({ ...fill, length: e.target.value })} />
        <div className="field"><span className="lbl">&nbsp;</span><button type="button" className="btn" onClick={retime}>Fill Times</button></div>
        <FI label="Friday ends at (optional)" name="ffri" type="time" value={fridayEnd} onChange={(e) => setFridayEnd(e.target.value)} />
      </div>
      <div className="tt-rows" id="tt-rows">
        {rows.map((r, i) => (
          <div className="tt-row" key={i} data-row={i}>
            {r.isBreak ? (
              <input className="input" aria-label={`Row ${i + 1} break name`} value={r.label} onChange={(e) => set(i, { label: e.target.value, periodId: undefined })} />
            ) : (
              <Sel aria-label={`Row ${i + 1} subject`} opts={[["", "Choose subject"], ...subjects.map((s) => [s.id, `${s.subject} · ${S.teacherName(s.teacherId)}`] as [string, string])]} value={r.subjectId} onChange={(x) => set(i, { subjectId: x })} />
            )}
            <input className="input" type="time" aria-label={`Row ${i + 1} starts`} value={r.start} onChange={(e) => set(i, { start: e.target.value })} />
            <input className="input" type="time" aria-label={`Row ${i + 1} ends`} value={r.end} onChange={(e) => set(i, { end: e.target.value })} />
            <button type="button" className="btn btn-sm" aria-label={`Remove row ${i + 1}`} onClick={() => setRows(rows.filter((_, n) => n !== i))}><Icon name="trash" size={13} /></button>
          </div>
        ))}
      </div>
      <div style={{ display: "flex", gap: 10, marginTop: 12 }}>
        <button type="button" className="btn btn-sm" onClick={() => add(false)}>Add Lesson</button>
        <button type="button" className="btn btn-sm" onClick={() => add(true)}>Add Break</button>
      </div>
        </>
      )}
      {err ? <FormError msg={err} /> : null}
    </DesignDrawer>
  );
}

/** One weekday for the whole campus: each class's own lessons and breaks in time order. */
function DaySheet({ classes, day, onPick }: { classes: { id: string; label: string }[]; day: number; onPick: (id: string) => void }) {
  const S = useSchedule();
  if (!classes.length) return <div className="empty-row">No class has a timetable on this day.</div>;
  return (
    <div className="table-wrap">
      <table className="table tt-cls tt-sheet" aria-label="Day sheet">
        <thead><tr><th>Class</th><th>Day</th></tr></thead>
        <tbody>
          {classes.map((c) => {
            const list = S.periods.map((p) => ({ p, t: S.timeOf(p, c.id, day) })).filter((r) => !r.t.skip).sort((a, b) => a.t.start.localeCompare(b.t.start));
            return (
              <tr key={c.id} data-class={c.label}>
                <td><button type="button" className="att-link" onClick={() => onPick(c.id)}>{c.label}</button></td>
                <td>
                  <div className="tt-line">
                    {list.map(({ p, t }) => {
                      const slot = S.slots.find((x) => x.classId === c.id && x.day === day && x.periodId === p.id);
                      const cs = slot ? S.classSubjects.find((x) => x.id === slot.classSubjectId) : undefined;
                      return (
                        <div key={p.id} className={p.isBreak ? "tt-chip brk" : "tt-chip"}>
                          <b>{p.isBreak ? p.label || "Break" : cs?.subject ?? "Free"}</b>
                          <span className="num">{t.start}–{t.end}</span>
                          {cs ? <span>{cs.teacherName ?? S.teacherName(cs.teacherId)}</span> : null}
                        </div>
                      );
                    })}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
