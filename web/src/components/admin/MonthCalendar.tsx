"use client";

/** School Setup: one month of the school calendar. A day opens the add form; the month's entries can be removed below. */

import React, { useState } from "react";
import { Icon } from "@/components/design/Icon";
import { useAdminUi, useAdminView, type AdEvent } from "@/components/admin/adminUi";
import { isOffType } from "@/lib/calendar/offDays";
import { fdate } from "@/lib/design/charts";

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const pad = (n: number) => String(n).padStart(2, "0");

export function MonthCalendar({ onDel }: { onDel: (e: AdEvent) => void }) {
  const { open } = useAdminUi();
  const v = useAdminView();
  const current = v.today.slice(0, 7);
  const [month, setMonth] = useState(current);
  const [y, m] = month.split("-").map(Number) as [number, number];
  const move = (d: number) => setMonth(new Date(Date.UTC(y, m - 1 + d, 1)).toISOString().slice(0, 7));
  const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7, days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const entries = v.events.filter((e) => e.date.startsWith(month)).sort((a, b) => a.date.localeCompare(b.date));
  const offDays = new Set(entries.filter((e) => isOffType(e.type)).map((e) => e.date)).size;
  return (
    <div className="card-body cal-month">
      <div className="cal-month-head">
        <button type="button" className="icon-btn" aria-label="Previous month" onClick={() => move(-1)}>
          <Icon name="chevL" size={16} />
        </button>
        <b>
          {MON[m - 1]} {y}
        </b>
        <button type="button" className="icon-btn" aria-label="Next month" onClick={() => move(1)}>
          <Icon name="chevR" size={16} />
        </button>
        <span className="sm muted">
          {offDays} holiday{offDays === 1 ? "" : "s"}
        </span>
      </div>
      <div className="cal">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
          <div key={d} className="cal-h">
            {d}
          </div>
        ))}
        {Array.from({ length: lead }, (_, i) => (
          <div key={`b${i}`} className="cal-d blank" />
        ))}
        {Array.from({ length: days }, (_, i) => {
          const iso = `${month}-${pad(i + 1)}`;
          const list = entries.filter((e) => e.date === iso);
          const off = list.some((e) => isOffType(e.type));
          return (
            <button key={iso} type="button" data-date={iso} className={`cal-d${off ? " off" : ""}${iso === v.today ? " today" : ""}`} disabled={iso < `${current}-01`} title={list.map((e) => e.title).join(", ") || `Add on ${fdate(iso)}`} onClick={() => open({ kind: "add-event", date: iso })}>
              {i + 1}
              {list.length ? <span className="cd" /> : null}
            </button>
          );
        })}
      </div>
      {entries.length ? (
        <ul className="cal-entries">
          {entries.map((e) => (
            <li key={e.id}>
              <span className="num">{fdate(e.date)}</span>
              <span>
                <b>{e.title}</b>
                <small>
                  {e.type} · {e.classes?.length ? e.classes.join(", ") : "All classes"}
                </small>
              </span>
              <button type="button" className="icon-btn danger" aria-label={`Remove ${e.title} on ${fdate(e.date)}`} title="Remove from calendar" onClick={() => onDel(e)}>
                <Icon name="trash" size={14} />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
