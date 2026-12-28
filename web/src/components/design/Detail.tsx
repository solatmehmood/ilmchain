"use client";

import React from "react";

/** One detail layout for every detail drawer (Parent and Teacher) (user, 2026-12-28): big fact on top, two small boxes, then a list. */
type Row = [string, React.ReactNode];
export function Detail({ label, big, note, facts, rows, children }: { label: string; big: React.ReactNode; note?: React.ReactNode; facts: Row[]; rows: Row[]; children?: React.ReactNode }) {
  const shown = rows.filter(([, x]) => x);
  return (
    <div className="pc-tv">
      <div className="pc-tv-hero">
        <span>{label}</span>
        <b>{big}</b>
        {note}
      </div>
      <div className="pc-tv-facts">
        {facts.map(([l, x]) => (
          <div key={l}>
            <span>{l}</span>
            <b>{x}</b>
          </div>
        ))}
      </div>
      <dl className="pc-tv-list">
        {shown.map(([l, x]) => (
          <div key={l}>
            <dt>{l}</dt>
            <dd>{x}</dd>
          </div>
        ))}
      </dl>
      {children}
    </div>
  );
}
