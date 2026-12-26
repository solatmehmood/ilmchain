"use client";

import React, { useState } from "react";
import { Icon } from "@/components/design/Icon";
import { SCHEDULE_TERM } from "@/lib/services/scheduleSeed";
import { useSchedule } from "@/lib/services/scheduleStore";

/** Executive overview · syllabus completion per campus (covered topics over all topics), read-only. */
export function SyllabusProgressCard({ campuses }: { campuses: Array<{ id: string; name: string }> }) {
  const S = useSchedule();
  const [all, setAll] = useState(false);
  const rows = campuses.map((c) => {
    const classes = S.classes.filter((k) => k.campusId === c.id);
    return { ...c, classes: classes.length, pct: S.coverage(classes.map((k) => k.id), SCHEDULE_TERM) };
  });
  const overall = S.coverage(S.classes.filter((k) => campuses.some((c) => c.id === k.campusId)).map((k) => k.id), SCHEDULE_TERM);
  // Many campuses: only the 5 furthest behind until Show All is pressed (owner, 2026-12-25).
  const long = rows.length > 5;
  const behind = [...rows].sort((a, b) => (a.pct ?? 101) - (b.pct ?? 101));
  const shown = !long ? rows : all ? behind : behind.slice(0, 5);
  return (
    <div className="card mb">
      <div className="card-head">
        <div>
          <h3><span className="h-ic t-blue"><Icon name="book" size={15} /></span>Syllabus progress</h3>
          <p>{SCHEDULE_TERM} · {overall === null ? "No syllabus entered yet" : `${overall}% covered across campuses`}</p>
        </div>
      </div>
      <div style={{ padding: "4px 18px 14px" }}>
        {long ? (
          <div className="row" style={{ justifyContent: "space-between", gap: 10, flexWrap: "wrap", padding: "8px 0" }}>
            <span className="sm muted">{all ? "Furthest behind first" : "5 campuses furthest behind"}</span>
            <button type="button" className="btn btn-sm" onClick={() => setAll(!all)}>
              {all ? "Show Less" : `Show All ${rows.length} Campuses`}
            </button>
          </div>
        ) : null}
        {shown.map((r) => (
          <div key={r.id} style={{ padding: "8px 0" }}>
            <div className="row" style={{ justifyContent: "space-between", marginBottom: 4 }}>
              <span className="cell-title">{r.name}</span>
              <span className="sm muted num">{r.pct === null ? "—" : `${r.pct}%`}</span>
            </div>
            <div role="progressbar" aria-valuenow={r.pct ?? 0} aria-valuemin={0} aria-valuemax={100} aria-label={`${r.name} syllabus covered`} style={{ height: 6, borderRadius: 999, background: "var(--fill)", overflow: "hidden" }}>
              <div style={{ height: "100%", width: `${r.pct ?? 0}%`, background: "var(--emerald)", borderRadius: 999 }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
