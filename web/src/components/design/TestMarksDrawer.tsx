"use client";

/* App-only (owner, 2026-12-25): the teacher enters each student's marks for one test. */

import React, { useEffect, useState } from "react";
import { DesignDrawer } from "@/components/design/kit";
import { Icon } from "@/components/design/Icon";
import { designToast } from "@/lib/design/toasts";
import { passPct } from "@/lib/config/passMark";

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

  const entered = data ? data.students.filter((s) => (vals[s.id] ?? "").trim() !== "").map((s) => Number(vals[s.id])) : [];
  const avg = entered.length && data ? Math.round((entered.reduce((a, b) => a + b, 0) / entered.length / data.totalMarks) * 100) : null;

  return (
    <DesignDrawer
      open={Boolean(testId)}
      onClose={onClose}
      title={title}
      sub={sub}
      noAutofocus
      foot={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" onClick={() => void save()} disabled={!data || busy}>
            <Icon name="check" size={15} />
            Save Marks
          </button>
        </>
      }
    >
      {error ? <p className="form-err show">{error}</p> : null}
      {!data ? (
        error ? null : <div className="empty-row">Loading marks…</div>
      ) : (
        <>
          <div className="mk-sum">
            <div>
              <b className="num">{entered.length}/{data.students.length}</b>
              <span>Entered</span>
            </div>
            <div>
              <b className="num">{avg === null ? "—" : `${avg}%`}</b>
              <span>Class average</span>
            </div>
            <div>
              <b className="num">{data.totalMarks}</b>
              <span>Total marks</span>
            </div>
          </div>
          <ul className="mk-list">
            {data.students.map((s) => {
              const raw = (vals[s.id] ?? "").trim();
              const pct = raw === "" ? null : Math.floor((Number(raw) / data.totalMarks) * 100);
              const bad = raw !== "" && !(Number(raw) >= 0 && Number(raw) <= data.totalMarks);
              return (
                <li key={s.id}>
                  <span className="mk-roll num">{s.roll ?? "—"}</span>
                  <span className="mk-name">{s.name}</span>
                  <span className={bad || (pct !== null && pct < passPct()) ? "mk-pct low num" : "mk-pct num"}>{bad ? "Invalid" : pct === null ? "" : `${pct}%`}</span>
                  <input
                    className={bad ? "mk-in bad num" : "mk-in num"}
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={data.totalMarks}
                    step="0.5"
                    placeholder="—"
                    value={vals[s.id] ?? ""}
                    onChange={(e) => setVals((v) => ({ ...v, [s.id]: e.target.value }))}
                    onKeyDown={(e) => {
                      // Enter moves to the next student.
                      if (e.key !== "Enter") return;
                      e.preventDefault();
                      e.currentTarget.closest("li")?.nextElementSibling?.querySelector("input")?.focus();
                    }}
                    aria-label={`Marks of ${s.name}`}
                  />
                </li>
              );
            })}
          </ul>
        </>
      )}
    </DesignDrawer>
  );
}
