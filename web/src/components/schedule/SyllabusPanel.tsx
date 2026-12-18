"use client";

/** Syllabus tree shared by Admin (edit), Teacher (edit + tick own subjects) and Parent (read-only).
 *  Per class subject: completion bar, units, topics with covered date. Drawers use the shared DesignDrawer. */

import React, { useState } from "react";
import { Icon } from "@/components/design/Icon";
import { ConfirmPopup } from "@/components/design/ConfirmPopup";
import { DesignDrawer, Field, FormError } from "@/components/design/kit";
import { FI } from "@/components/admin/AdminOverlays";
import { designToast } from "@/lib/design/toasts";
import { getAppToday } from "@/lib/config/demoDate";
import { useSchedule } from "@/lib/services/scheduleStore";
import type { ClassSubject, SyllabusTopic } from "@/lib/types/domain";

export function SyllabusPanel({ subjects, term, canEdit, canTick, upcomingTopics }: {
  subjects: ClassSubject[];
  term: string;
  /** May add/edit/delete topics of this subject. */
  canEdit: (s: ClassSubject) => boolean;
  /** May tick topics of this subject as covered. */
  canTick: (s: ClassSubject) => boolean;
  /** Parent view: text of upcoming tests' topics; matching topic titles get an "In upcoming test" badge. */
  upcomingTopics?: string[];
}) {
  const S = useSchedule();
  const [topic, setTopic] = useState<{ cs: ClassSubject; t?: SyllabusTopic } | null>(null);
  const [tick, setTick] = useState<{ t: SyllabusTopic; date: string; note: string } | null>(null);
  const [del, setDel] = useState<SyllabusTopic | null>(null);
  const [f, setF] = useState({ unit: "", title: "" });
  const [err, setErr] = useState("");
  const done = new Map(S.progress.map((p) => [p.topicId, p]));
  const today = getAppToday();

  const openTopic = (cs: ClassSubject, t?: SyllabusTopic) => {
    const last = S.topics.filter((x) => x.classSubjectId === cs.id && x.term === term).at(-1);
    setErr(""); setF({ unit: t?.unit ?? last?.unit ?? "", title: t?.title ?? "" });
    setTopic({ cs, t });
  };
  const saveTopic = async () => {
    if (!topic) return;
    const pos = topic.t?.position ?? Math.max(0, ...S.topics.filter((x) => x.classSubjectId === topic.cs.id && x.term === term).map((x) => x.position)) + 1;
    const r = await S.saveTopic({ id: topic.t?.id, classSubjectId: topic.cs.id, term, unit: f.unit.trim(), title: f.title, position: pos });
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

  if (!subjects.length) return <div className="card"><div className="muted" style={{ padding: 18, textAlign: "center" }}>No subjects assigned to this class yet.</div></div>;

  return (
    <>
      {subjects.map((cs) => {
        const topics = S.topics.filter((t) => t.classSubjectId === cs.id && t.term === term).sort((a, b) => a.position - b.position);
        const pct = S.subjectCompletion(cs.id, term);
        const units = [...new Set(topics.map((t) => t.unit))];
        return (
          <div className="card mb" key={cs.id}>
            <div className="card-head">
              <div>
                <h3>{cs.subject}</h3>
                <p>{S.teacherName(cs.teacherId)} · {pct === null ? "No topics yet" : `${pct}% covered`}</p>
              </div>
              {canEdit(cs) ? (
                <button type="button" className="btn btn-sm" onClick={() => openTopic(cs)}>
                  <Icon name="plus" size={14} />
                  Add topic
                </button>
              ) : null}
            </div>
            <div style={{ padding: "0 18px 4px" }}>
              <div role="progressbar" aria-valuenow={pct ?? 0} aria-valuemin={0} aria-valuemax={100} aria-label={`${cs.subject} syllabus covered`} style={{ height: 6, borderRadius: 999, background: "var(--fill)", overflow: "hidden" }}>
                <div style={{ height: "100%", width: `${pct ?? 0}%`, background: "var(--emerald)", borderRadius: 999 }} />
              </div>
            </div>
            {topics.length ? units.map((u) => (
              <div key={u || "none"} style={{ padding: "10px 18px" }}>
                {u ? <div className="sm muted" style={{ fontWeight: 600, marginBottom: 6 }}>{u}</div> : null}
                {topics.filter((t) => t.unit === u).map((t) => {
                  const p = done.get(t.id);
                  return (
                    <div key={t.id} className="row" style={{ gap: 10, padding: "6px 0", alignItems: "center" }}>
                      <input type="checkbox" checked={!!p} disabled={!canTick(cs)} aria-label={`${t.title} covered`} onChange={() => (p ? void untick(t) : (setErr(""), setTick({ t, date: today, note: "" })))} />
                      <span style={{ flex: 1, textDecoration: p ? "line-through" : undefined, color: p ? "var(--muted)" : undefined }}>{t.title}</span>
                      {!p && upcomingTopics?.some((x) => x.toLowerCase().includes(t.title.toLowerCase())) ? <span className="chip">In upcoming test</span> : null}
                      {p ? <span className="sm muted num">{p.coveredOn}</span> : null}
                      {canEdit(cs) ? (
                        <>
                          <button type="button" className="btn btn-sm" aria-label={`Edit ${t.title}`} onClick={() => openTopic(cs, t)}><Icon name="edit" size={13} /></button>
                          <button type="button" className="btn btn-sm" aria-label={`Delete ${t.title}`} onClick={() => setDel(t)}><Icon name="trash" size={13} /></button>
                        </>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )) : <div className="muted" style={{ padding: "12px 18px" }}>No topics for {term} yet.</div>}
          </div>
        );
      })}

      <DesignDrawer open={!!topic} onClose={() => setTopic(null)} title={topic?.t ? "Edit topic" : "Add topic"} icon="book" sub={topic ? `${topic.cs.subject} · ${term}` : undefined}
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
