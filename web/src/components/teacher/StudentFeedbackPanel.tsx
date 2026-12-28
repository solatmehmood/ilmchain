"use client";

/** Teacher · Feedback · About Students: a note about one child that only that child's parents read (app-only, user 2026-12-28). */

import React, { useCallback, useEffect, useState } from "react";
import { CharCount, DesignDrawer, Field, FormError } from "@/components/design/kit";
import { Icon } from "@/components/design/Icon";
import { Detail } from "@/components/design/Detail";
import { CancelBtn, Sel } from "@/components/admin/AdminOverlays";
import { TcBadge, TcHead } from "@/components/teacher/tcKit";
import { useTcView } from "@/components/teacher/tcUi";
import { designToast } from "@/lib/design/toasts";
import { fdate } from "@/lib/design/charts";
import { SF_AREAS, SF_MAX, SF_TYPES, type StudentFeedback } from "@/lib/config/studentFeedback";

interface Kid { id: string; name: string; className: string }
const EMPTY = { studentId: "", type: SF_TYPES[0] as string, area: SF_AREAS[0] as string, note: "" };

export function StudentFeedbackPanel({ tabs }: { tabs: React.ReactNode }) {
  const v = useTcView();
  const [students, setStudents] = useState<Kid[]>([]);
  const [notes, setNotes] = useState<StudentFeedback[] | null>(null);
  const [failed, setFailed] = useState("");
  const [adding, setAdding] = useState(false);
  const [f, setF] = useState(EMPTY);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const up = (x: Partial<typeof EMPTY>) => { setErr(""); setF((y) => ({ ...y, ...x })); };
  const [viewId, setViewId] = useState("");
  const view = notes?.find((n) => n.id === viewId);
  const kid = students.find((s) => s.id === f.studentId);

  const load = useCallback(async () => {
    const res = await fetch("/api/teacher/student-feedback", { cache: "no-store" });
    const body = await res.json().catch(() => null);
    if (!res.ok || !body?.ok) return setFailed(body?.error ?? "Could not load feedback.");
    const data = body.data ?? body;
    setFailed("");
    setStudents(data.students ?? []);
    setNotes(data.notes ?? []);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const save = async () => {
    if (busy) return;
    if (!f.studentId) return setErr("Choose a student.");
    if (!f.note.trim()) return setErr("Write the details.");
    if (f.note.trim().length > SF_MAX) return setErr(`Details must be ${SF_MAX} characters or fewer.`);
    setBusy(true);
    setErr("");
    const res = await fetch("/api/teacher/student-feedback", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(f) });
    const body = await res.json().catch(() => null);
    setBusy(false);
    if (!res.ok || !body?.ok) return setErr(body?.error ?? "Could not save.");
    setAdding(false);
    designToast("Feedback sent to the parents.", "ok");
    await load();
  };

  return (
    <>
      <TcHead
        v={v}
        title="Feedback"
        sub="Tell parents how their child is doing."
        actions={
          <button type="button" className="btn btn-primary" onClick={() => { setF(EMPTY); setErr(""); setAdding(true); }}>
            <Icon name="plus" size={14} />
            Add Student Feedback
          </button>
        }
      />
      {tabs}
      <div className="card">
        <div className="table-wrap">
          <table className="table t-list">
            <thead>
              <tr>
                <th>Student</th>
                <th>Details</th>
                <th>Date</th>
                <th>Type</th>
              </tr>
            </thead>
            <tbody>
              {notes?.length ? (
                notes.map((n) => (
                  <tr key={n.id} className="click" title="Click for details" onClick={() => setViewId(n.id)}>
                    <td>
                      <div className="strong">{n.student}</div>
                      <div className="t-diary-snip">{n.className}</div>
                    </td>
                    <td>
                      <div className="strong">{n.area}</div>
                      <div className="t-diary-snip">{n.note}</div>
                    </td>
                    <td className="nw">{fdate(n.date)}</td>
                    <td className="nw">
                      <TcBadge t={n.type} kind={n.type === "Appreciation" ? "green" : "amber"} />
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={4}>
                    <div className="empty-row">{failed || (notes ? "You have not written about any student yet." : "Loading…")}</div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      <DesignDrawer
        open={adding}
        onClose={() => setAdding(false)}
        title="Student feedback"
        icon="message"
        sub="Only this child’s parents will see it."
        foot={
          <>
            <CancelBtn onClick={() => setAdding(false)} />
            <button className="btn btn-primary" type="submit" form="sf-form">
              <Icon name="send" size={14} />
              Send
            </button>
          </>
        }
      >
        <form id="sf-form" className="pc-tv" noValidate onSubmit={(e) => (e.preventDefault(), void save())}>
          <div className="pc-tv-hero">
            <span>Feedback for</span>
            <b>{kid ? kid.name : "Choose a student"}</b>
            <p>{kid ? kid.className : `${students.length} student${students.length === 1 ? "" : "s"} in your classes`}</p>
          </div>
          <div className="pc-tv-box form-grid">
            <Field label="Student" req cls="span2">
              <Sel name="studentId" opts={[["", "Search by name"], ...students.map((s): [string, string] => [s.id, `${s.name} · ${s.className}`])]} value={f.studentId} onChange={(x) => up({ studentId: x })} />
            </Field>
            <Field label="Type" req>
              <Sel name="type" opts={[...SF_TYPES]} value={f.type} onChange={(x) => up({ type: x })} />
            </Field>
            <Field label="About" req>
              <Sel name="area" opts={[...SF_AREAS]} value={f.area} onChange={(x) => up({ area: x })} />
            </Field>
          </div>
          <div className="pc-tv-box form-grid">
            <Field label="Details" req cls="span2">
              <textarea name="note" rows={6} placeholder={f.type === "Appreciation" ? "What did the child do well?" : "What should the parents help with?"} value={f.note} onChange={(e) => up({ note: e.target.value })} />
            </Field>
            <CharCount value={f.note} max={SF_MAX} />
          </div>
          <FormError msg={err} />
        </form>
      </DesignDrawer>
      <DesignDrawer open={!!view} onClose={() => setViewId("")} title={view ? `${view.area} · ${view.student}` : ""} icon="message" sub={view?.className}>
        {view ? <Detail label="Sent to parents" big={view.type} facts={[["About", view.area], ["Date", fdate(view.date)]]} rows={[["Details", view.note]]} /> : null}
      </DesignDrawer>
    </>
  );
}
