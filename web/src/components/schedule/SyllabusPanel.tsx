"use client";

/** Syllabus tree shared by Admin (edit), Teacher (edit + tick own subjects) and Parent (read-only).
 *  One progress row per subject; click it for its chapters and topics. Drawers use the shared DesignDrawer. */

import React, { useState } from "react";
import { Icon } from "@/components/design/Icon";
import { ConfirmPopup } from "@/components/design/ConfirmPopup";
import { DesignDrawer, Field, FormError } from "@/components/design/kit";
import { AdStat } from "@/components/admin/adKit";
import { FI } from "@/components/admin/AdminOverlays";
import { designToast } from "@/lib/design/toasts";
import { getAppToday } from "@/lib/config/demoDate";
import { fdate } from "@/lib/design/charts";
import { SCHEDULE_TERM } from "@/lib/services/scheduleSeed";
import { useSchedule } from "@/lib/services/scheduleStore";
import type { ClassSubject, SyllabusTopic } from "@/lib/types/domain";

export function SyllabusPanel({ subjects, canEdit, canTick, upcomingTopics, campusPct, plain, toolbar, showNotes }: {
  subjects: ClassSubject[];
  /** May add/edit/delete topics of this subject. */
  canEdit: (s: ClassSubject) => boolean;
  /** May tick topics of this subject as covered. */
  canTick: (s: ClassSubject) => boolean;
  /** Parent view: text of upcoming tests' topics; matching topic titles get an "In upcoming test" badge. */
  upcomingTopics?: string[];
  /** Admin view: whole-campus completion, shown beside the class figure. */
  campusPct?: number | null;
  /** Teacher view: calmer subject list. */
  plain?: boolean;
  /** Filter row shown between the progress cards and the subject list. */
  toolbar?: React.ReactNode;
  /** Staff only: the note typed when a topic was marked covered. */
  showNotes?: boolean;
}) {
  const S = useSchedule();
  const [topic, setTopic] = useState<{ cs: ClassSubject; t?: SyllabusTopic } | null>(null);
  const [tick, setTick] = useState<{ t: SyllabusTopic; date: string; note: string } | null>(null);
  const [del, setDel] = useState<SyllabusTopic | null>(null);
  const [off, setOff] = useState<SyllabusTopic | null>(null);
  const [f, setF] = useState({ unit: "", title: "" });
  const [err, setErr] = useState("");
  const done = new Map(S.progress.map((p) => [p.topicId, p]));
  const today = getAppToday();
  /** The open subject row; "" when all are closed. */
  const [picked, setPicked] = useState("");
  /** Edit and delete icons stay hidden until asked for. */
  const [editing, setEditing] = useState(false);
  const termTopics = S.topics.filter((t) => subjects.some((x) => x.id === t.classSubjectId));
  const allDone = termTopics.filter((t) => done.has(t.id)).length;
  const allLeft = termTopics.length - allDone;

  const openTopic = (cs: ClassSubject, t?: SyllabusTopic) => {
    const last = S.topics.filter((x) => x.classSubjectId === cs.id).at(-1);
    setErr(""); setF({ unit: t?.unit ?? last?.unit ?? "", title: t?.title ?? "" });
    setTopic({ cs, t });
  };
  const saveTopic = async () => {
    if (!topic) return;
    const pos = topic.t?.position ?? Math.max(0, ...S.topics.filter((x) => x.classSubjectId === topic.cs.id).map((x) => x.position)) + 1;
    const r = await S.saveTopic({ id: topic.t?.id, classSubjectId: topic.cs.id, term: topic.t?.term ?? SCHEDULE_TERM, unit: f.unit.trim(), title: f.title, position: pos });
    if (!r.ok) return setErr(r.error ?? "Could not save.");
    designToast(topic.t ? "Topic updated." : "Topic added.", "ok");
    setTopic(null);
  };
  const saveTick = async () => {
    if (!tick) return;
    const r = await S.markTopic(tick.t.id, tick.date, tick.note.trim() || undefined);
    if (!r.ok) return setErr(r.error ?? "Could not save.");
    designToast("Marked as covered.", "ok");
    setTick(null);
  };
  const untick = async (t: SyllabusTopic) => {
    const r = await S.unmarkTopic(t.id);
    designToast(r.ok ? "Marked as not covered." : r.error ?? "Could not update.", r.ok ? "ok" : "error");
  };

  if (!subjects.length) return <>{toolbar}<div className="card"><div className="muted" style={{ padding: 18, textAlign: "center" }}>No subjects assigned to this class yet.</div></div></>;

  return (
    <>
      <div className="stats mb sy-stats">
        <AdStat label="Syllabus covered" value={allDone + allLeft ? `${Math.round((allDone / (allDone + allLeft)) * 100)}%` : "—"} sub="all subjects" noCount />
        <AdStat label="Topics covered" value={allDone} sub={`of ${allDone + allLeft} topics`} noCount />
        <AdStat label="Topics pending" value={allLeft} sub={allLeft ? "still to be taught" : "nothing left"} noCount />
        {campusPct === undefined ? (
          <AdStat label="Subjects" value={subjects.length} sub="in this class" noCount />
        ) : (
          <AdStat label="Whole campus" value={campusPct === null ? "—" : `${campusPct}%`} sub="all classes" noCount />
        )}
      </div>

      {toolbar}

      <div className={plain ? "card mb sy-acc sy-plain" : "card mb sy-acc"}>
        {subjects.map((cs) => {
          const topics = S.topics.filter((t) => t.classSubjectId === cs.id).sort((a, b) => a.position - b.position);
          const covered = topics.filter((t) => done.has(t.id)).length;
          const pct = topics.length ? Math.round((covered / topics.length) * 100) : 0;
          const chapters = [...new Set(topics.map((t) => t.unit))];
          const open = cs.id === picked;
          return (
            <div key={cs.id} className={open ? "sy-item open" : "sy-item"}>
              <button type="button" className="sy-row" aria-expanded={open} onClick={() => setPicked(open ? "" : cs.id)}>
                <span className="sy-name"><b>{cs.subject}</b><small>{S.teacherName(cs.teacherId)}</small></span>
                <span className="sy-bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${cs.subject} syllabus covered`}><i style={{ width: `${pct}%` }} /></span>
                <span className="sy-count num">{topics.length ? `${covered} of ${topics.length} topics` : "No topics"}</span>
                <span className="sy-pct num">{topics.length ? `${pct}%` : "—"}</span>
                <span className="sy-chev" aria-hidden="true" />
              </button>
              {open ? (
                <div className="sy-body">
                  {canEdit(cs) ? (
                    <div className="sy-foot">
                      <button type="button" className="btn btn-sm" onClick={() => openTopic(cs)}>
                        <Icon name="plus" size={14} />
                        Add Topic
                      </button>
                      {topics.length ? (
                        <button type="button" className="btn btn-sm" aria-pressed={editing} onClick={() => setEditing(!editing)}>
                          <Icon name={editing ? "check" : "edit"} size={14} />
                          {editing ? "Done" : "Edit Topics"}
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                  {topics.length ? <div className="sy-grid">{chapters.map((u, i) => {
                    const list = topics.filter((t) => t.unit === u);
                    const n = list.filter((t) => done.has(t.id)).length;
                    return (
                      <details className="sy-chapter" name={`sy-${cs.id}`} key={u || "none"}>
                        <summary className="sy-chead">
                          <span className="sy-no num">{i + 1}</span>
                          <h4>{u || "General"}</h4>
                          <span className="sy-mini" aria-hidden="true"><i style={{ width: `${Math.round((n / list.length) * 100)}%` }} /></span>
                          <small className={n === list.length ? "num done" : n ? "num part" : "num none"}>{n === list.length ? "Completed" : n ? `${n} of ${list.length} covered` : "Not started"}</small>
                        </summary>
                        <ul>
                          {list.map((t, k) => {
                            const p = done.get(t.id);
                            return (
                              <li key={t.id} className={p ? "done" : ""}>
                                {plain && canTick(cs) ? (
                                  <button type="button" className="sy-check" role="checkbox" aria-checked={!!p} title={p ? "Covered. Click to undo" : "Mark covered"} aria-label={`${t.title} covered`} onClick={() => (p ? setOff(t) : (setErr(""), setTick({ t, date: today, note: "" })))}>
                                    {p ? <Icon name="tick" size={13} /> : null}
                                  </button>
                                ) : null}
                                <span className="sy-idx num">{i + 1}.{k + 1}</span>
                                <span className="sy-title">{t.title}{showNotes && p?.note ? <small className="sy-note">{p.note}</small> : null}</span>
                                {!p && upcomingTopics?.some((x) => x.toLowerCase().includes(t.title.toLowerCase())) ? <span className="chip">In upcoming test</span> : null}
                                {editing && canEdit(cs) ? (
                                  <span className="sy-acts">
                                    <button type="button" aria-label={`Edit ${t.title}`} onClick={() => openTopic(cs, t)}><Icon name="edit" size={14} /></button>
                                    <button type="button" aria-label={`Delete ${t.title}`} onClick={() => setDel(t)}><Icon name="trash" size={14} /></button>
                                  </span>
                                ) : null}
                                {!plain && canTick(cs) ? (
                                  <button type="button" className="sy-tick" aria-label={p ? `Mark ${t.title} not covered` : `Mark ${t.title} covered`} onClick={() => (p ? void untick(t) : (setErr(""), setTick({ t, date: today, note: "" })))}>
                                    {p ? "Undo" : "Mark Covered"}
                                  </button>
                                ) : null}
                                <span className="sy-when num">{p ? fdate(p.coveredOn) : "Pending"}</span>
                              </li>
                            );
                          })}
                        </ul>
                      </details>
                    );
                  })}</div> : <div className="empty-row">No topics yet.</div>}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>

      <DesignDrawer open={!!topic} onClose={() => setTopic(null)} title={topic?.t ? "Edit topic" : "Add topic"} icon="book" sub={topic?.cs.subject}
        foot={<button type="button" className="btn btn-primary" onClick={saveTopic}>Save</button>}>
        <div className="form-grid">
          <FI label="Unit" name="unit" cls="span2" type="text" maxLength={100} placeholder="e.g. Unit 1 · Numbers" value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })} />
          <FI label="Topic" name="title" req cls="span2" type="text" maxLength={200} placeholder="e.g. Place value" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
          {err ? <FormError msg={err} /> : null}
        </div>
      </DesignDrawer>

      <DesignDrawer open={!!tick} onClose={() => setTick(null)} title="Mark as covered" icon="check" sub={tick?.t.title}
        foot={<button type="button" className="btn btn-primary" onClick={saveTick}>Save</button>}>
        <div className="form-grid">
          <FI label="Covered on" name="date" req type="date" max={today} value={tick?.date ?? ""} onChange={(e) => tick && setTick({ ...tick, date: e.target.value })} />
          <Field label="Note" cls="span2"><textarea className="input" rows={3} maxLength={300} value={tick?.note ?? ""} onChange={(e) => tick && setTick({ ...tick, note: e.target.value })} placeholder="Optional" /></Field>
          {err ? <FormError msg={err} /> : null}
        </div>
      </DesignDrawer>

      <ConfirmPopup
        open={!!off}
        onClose={() => setOff(null)}
        title="Mark not covered"
        heading="Mark this topic as not covered?"
        description="Its covered date and note will be removed."
        confirmLabel="Not covered"
        onConfirm={() => { if (off) void untick(off); setOff(null); }}
      />
      <ConfirmPopup
        open={!!del}
        onClose={() => setDel(null)}
        title="Delete topic"
        heading="Delete this topic?"
        description={del && done.has(del.id) ? "It is marked as covered; that record will be removed too." : "This removes it from the syllabus."}
        tone="danger"
        confirmLabel="Delete"
        onConfirm={async () => { if (del) { const r = await S.removeTopic(del.id); designToast(r.ok ? "Topic deleted." : r.error ?? "Could not delete.", r.ok ? "ok" : "error"); setDel(null); } }}
      />
    </>
  );
}
