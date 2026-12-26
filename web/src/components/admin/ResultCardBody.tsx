"use client";

/** Body of the result card drawer, shared by the Tests and Exams tabs of Results. */

import React from "react";
import { AdBadge, Person } from "@/components/admin/adKit";
import { passPct } from "@/lib/config/passMark";

export interface ResultRow {
  key: string;
  title: string;
  sub?: string;
  obtained: number | null;
  total: number;
  grade: string;
}

export function ResultCardBody({ name, meta, passed, incomplete, figures, rows }: {
  name: string;
  meta: string;
  passed: boolean | null;
  incomplete?: boolean;
  figures: Array<[label: string, value: string]>;
  rows: ResultRow[];
}) {
  return (
    <>
      <div className="rcd-who">
        <Person name={name} sub={meta} />
        <AdBadge t={passed === null ? (incomplete ? "Incomplete" : "Pending") : passed ? "Passed" : "Needs Support"} kind={passed === null ? "gray" : passed ? "green" : "red"} />
      </div>
      <dl className="rcd-figs">
        {figures.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <ul className="rcd-list">
        {rows.map((r) => {
          const pct = r.obtained === null || !r.total ? null : (r.obtained / r.total) * 100;
          return (
            <li key={r.key} className={pct !== null && pct < passPct() ? "low" : ""}>
              <div className="rcd-name">
                <b>{r.title}</b>
                {r.sub ? <span>{r.sub}</span> : null}
              </div>
              <div className="rcd-mark">
                <b>{r.obtained === null ? "Pending" : `${r.obtained} / ${r.total}`}</b>
                {pct !== null ? <span>{`${Math.round(pct)}% · ${r.grade}`}</span> : null}
              </div>
              <i className="rcd-bar">
                <i style={{ width: `${Math.min(100, pct ?? 0)}%` }} />
              </i>
            </li>
          );
        })}
      </ul>
    </>
  );
}
