"use client";

/* App-only (owner, 2026-12-25): the teacher enters each student's marks for one test. */

import React, { useEffect, useState } from "react";
import { DesignDrawer } from "@/components/design/kit";
import { Icon } from "@/components/design/Icon";
import { designToast } from "@/lib/design/toasts";

interface Student { id: string; roll: number | null; name: string; obtained: number | null }
interface Data { totalMarks: number; students: Student[] }

export function TestMarksDrawer({ testId, title, sub, onClose, onSaved }: { testId: string | null; title: string; sub: string; onClose: () => void; onSaved?: () => void }) {
  const [data, setData] = useState<Data | null>(null);
  const [vals, setVals] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!testId) return;
    let on = true;
    setData(null);
    setError("");
    fetch(`/api/teacher/test-marks?testId=${encodeURIComponent(testId)}`, { credentials: "same-origin" })
      .then(async (r) => {
        const j = (await r.json().catch(() => null)) as (Data & { ok?: boolean; error?: string }) | null;
        if (!r.ok || !j?.ok) throw new Error(j?.error ?? "Could not load the marks.");
        if (!on) return;
        setData(j);
        setVals(Object.fromEntries(j.students.map((s) => [s.id, s.obtained == null ? "" : String(s.obtained)])));
      })
      .catch((e: unknown) => on && setError(e instanceof Error ? e.message : "Could not load the marks."));
    return () => {
      on = false;
    };
  }, [testId]);

  const save = async () => {
    if (!data || busy) return;
    const marks = data.students.map((s) => ({ studentId: s.id, obtained: (vals[s.id] ?? "").trim() === "" ? null : Number(vals[s.id]) }));
    if (marks.some((m) => m.obtained !== null && !(m.obtained >= 0 && m.obtained <= data.totalMarks))) return setError(`Marks must be between 0 and ${data.totalMarks}.`);
    setBusy(true);
    setError("");
    const r = await fetch("/api/teacher/test-marks", { method: "PUT", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ testId, marks }) }).catch(() => null);
    const j = (await r?.json().catch(() => null)) as { ok?: boolean; error?: string; saved?: number } | null;
    setBusy(false);
    if (!r?.ok || !j?.ok) return setError(j?.error ?? "Could not save the marks.");
    designToast("Marks saved", "ok", `${title} · ${j.saved} student${j.saved === 1 ? "" : "s"}`);
    onSaved?.();
    onClose();
  };

  return (
    <DesignDrawer
      open={Boolean(testId)}
      onClose={onClose}
      title={title}
      sub={data ? `${sub} · out of ${data.totalMarks}` : sub}
      noAutofocus
      foot={
        <button type="button" className="btn btn-primary" onClick={() => void save()} disabled={!data || busy}>
          <Icon name="check" size={15} />
          Save Marks
        </button>
      }
    >
      {error ? <p className="form-err show">{error}</p> : null}
      {!data ? (
        error ? null : <div className="empty-row">Loading marks…</div>
      ) : (
        <table className="table" data-no-paginate="true">
          <thead>
            <tr>
              <th>Student</th>
              <th className="r">Marks</th>
            </tr>
          </thead>
          <tbody>
            {data.students.map((s) => (
              <tr key={s.id}>
                <td>
                  <b>{s.name}</b>
                  <div className="muted">Roll No. {s.roll ?? "—"}</div>
                </td>
                <td className="r num">
                  <input className="input" type="number" min={0} max={data.totalMarks} step="0.5" style={{ width: 90, height: 34 }} value={vals[s.id] ?? ""} onChange={(e) => setVals((v) => ({ ...v, [s.id]: e.target.value }))} aria-label={`Marks of ${s.name}`} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </DesignDrawer>
  );
}
