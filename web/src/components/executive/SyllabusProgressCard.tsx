"use client";

import React from "react";
import { Icon } from "@/components/design/Icon";
import { SCHEDULE_TERM } from "@/lib/services/scheduleSeed";
import { rollup } from "@/lib/services/schedule";
import { useSchedule } from "@/lib/services/scheduleStore";

/** Executive overview · syllabus completion per campus (unweighted mean of its classes), read-only. */
export function SyllabusProgressCard({ campuses }: { campuses: Array<{ id: string; name: string }> }) {
  const S = useSchedule();
  const rows = campuses.map((c) => {
    const classes = S.classes.filter((k) => k.campusId === c.id);
    return { ...c, classes: classes.length, pct: rollup(classes.map((k) => S.classCompletion(k.id, SCHEDULE_TERM))) };
  });
  const overall = rollup(rows.map((r) => r.pct));
  return (
    <div className="card mb">
      <div className="card-head">
        <div>
          <h3><span className="h-ic t-blue"><Icon name="book" size={15} /></span>Syllabus progress</h3>
          <p>{SCHEDULE_TERM} · {overall === null ? "No syllabus entered yet" : `${overall}% covered across campuses`}</p>
        </div>
      </div>
      <div style={{ padding: "4px 18px 14px" }}>
        {rows.map((r) => (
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
