"use client";

import { getAppToday } from "@/lib/config/demoDate";
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "@/components/design/Icon";
import { fdate, monthLabel } from "@/lib/design/charts";

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
// Birth dates need old years, so the list starts in 1970.
const YEARS = Array.from({ length: 70 }, (_, idx) => 1970 + idx);

/** Year and month to open on: the value's, else today's. */
function parseYearMonth(value: string): [number, number] {
  const [fallbackYear, fallbackMonth] = getAppToday().split("-").map(Number) as [number, number];
  const parts = value.split("-").map(Number);
  const y = parts[0] && parts[0] >= 1970 ? parts[0] : fallbackYear;
  const m = parts[1] && parts[1] >= 1 && parts[1] <= 12 ? parts[1] : fallbackMonth;
  return [y, m];
}

export interface CalendarFilterProps {
  type: "month" | "date";
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  /** Optional formatted label override for the trigger button. */
  label?: string;
  ariaLabel?: string;
  title?: string;
  minWidth?: number;
  clearable?: boolean;
  min?: string;
  max?: string;
  fontWeight?: number;
  /** Form field: full width, carries the input name. */
  block?: boolean;
  name?: string;
  id?: string;
  required?: boolean;
}

/**
 * Shared Super Admin–style calendar popover filter for both month (`YYYY-MM`) and
 * exact date (`YYYY-MM-DD`) selection across all portals.
 */
export function CalendarFilter({
  type,
  value,
  onChange,
  placeholder,
  label,
  ariaLabel,
  title,
  minWidth = 185,
  clearable = true,
  min,
  max,
  fontWeight,
  block,
  name,
  id,
  required,
}: CalendarFilterProps) {
  const [open, setOpen] = useState(false);
  const [initY, initM] = parseYearMonth(value);
  const [calYear, setCalYear] = useState<number>(initY);
  const [calMonth, setCalMonth] = useState<number>(initM); // 1..12
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const popRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState<{ top: number; left: number; flipUp: boolean } | null>(null);
  const popWidth = type === "month" ? 248 : 276;

  const placePop = () => {
    const el = wrapRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const estH = type === "month" ? 260 : 310;
    const spaceBelow = window.innerHeight - r.bottom;
    const flipUp = spaceBelow < estH && r.top > spaceBelow;
    const maxLeft = Math.max(8, window.innerWidth - popWidth - 8);
    setPos({
      top: flipUp ? r.top - 6 : r.bottom + 6,
      left: Math.min(Math.max(8, r.left), maxLeft),
      flipUp,
    });
  };

  useLayoutEffect(() => {
    if (!open) return;
    placePop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, type]);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      const t = e.target as Node;
      if (wrapRef.current?.contains(t) || popRef.current?.contains(t)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // Close only the calendar, not the drawer behind it.
      e.preventDefault();
      setOpen(false);
    };
    const onScrollOrResize = () => placePop();
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey, true);
    window.addEventListener("resize", onScrollOrResize);
    window.addEventListener("scroll", onScrollOrResize, true);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey, true);
      window.removeEventListener("resize", onScrollOrResize);
      window.removeEventListener("scroll", onScrollOrResize, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const toggle = () => {
    if (!open && value) {
      const [y, m] = parseYearMonth(value);
      setCalYear(y);
      setCalMonth(m);
    }
    setOpen((o) => !o);
  };

  const defaultPlaceholder = type === "month" ? "Select month & year" : "Select date";
  const formattedValue = value
    ? type === "month"
      ? monthLabel(value)
      : fdate(value)
    : "";
  const displayText = label || formattedValue || placeholder || defaultPlaceholder;

  const shiftMonth = (delta: number) => {
    const dt = new Date(Date.UTC(calYear, calMonth - 1 + delta, 1));
    setCalYear(dt.getUTCFullYear());
    setCalMonth(dt.getUTCMonth() + 1);
  };

  // Build day cells for exact-date picker
  const firstDow = new Date(Date.UTC(calYear, calMonth - 1, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(calYear, calMonth, 0)).getUTCDate();
  const dayCells: Array<number | null> = [
    ...Array.from({ length: firstDow }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  return (
    <div ref={wrapRef} style={{ position: "relative", display: block ? "block" : "inline-block" }}>
      <button
        type="button"
        className="input"
        title={title}
        id={id}
        name={name}
        data-date={required ? value : undefined}
        style={{
          width: block ? "100%" : "auto",
          minWidth: block ? 0 : minWidth,
          height: block ? 44 : 34,
          display: "inline-flex",
          alignItems: "center",
          gap: 8,
          justifyContent: "space-between",
          cursor: "pointer",
          fontWeight,
          color: value ? "var(--text)" : "var(--muted)",
        }}
        onClick={toggle}
        aria-label={ariaLabel || defaultPlaceholder}
        aria-expanded={open}
      >
        <span style={{ display: "inline-flex", alignItems: "center", gap: 7, whiteSpace: "nowrap" }}>
          <Icon name="calendar" size={14} />
          <span>{displayText}</span>
        </span>
        {value && clearable ? (
          <span
            role="button"
            tabIndex={-1}
            title={type === "month" ? "Clear month filter" : "Clear date filter"}
            onClick={(e) => {
              e.stopPropagation();
              onChange("");
              setOpen(false);
            }}
            style={{ display: "inline-flex", alignItems: "center", color: "var(--muted)" }}
          >
            <Icon name="x" size={13} />
          </span>
        ) : (
          <Icon name="chevron" size={13} />
        )}
      </button>

      {open && pos && typeof document !== "undefined"
        ? createPortal(
            <div
              ref={popRef}
              className="card"
              style={{
                position: "fixed",
                top: pos.top,
                left: pos.left,
                transform: pos.flipUp ? "translateY(-100%)" : undefined,
                zIndex: 9999,
                width: popWidth,
                padding: 12,
                boxShadow: "var(--shadow-lg)",
          }}
        >
          {type === "month" ? (
            <>
              <div className="row-between" style={{ marginBottom: 10, gap: 6 }}>
                <button
                  type="button"
                  className="icon-btn"
                  style={{ width: 28, height: 28 }}
                  onClick={() => setCalYear((y) => y - 1)}
                  aria-label="Previous year"
                >
                  <Icon name="chevL" size={14} />
                </button>
                <select
                  className="input"
                  style={{ width: "auto", height: 28, padding: "0 8px", fontWeight: 700, textAlign: "center" }}
                  value={calYear}
                  onChange={(e) => setCalYear(Number(e.target.value))}
                  aria-label="Select year"
                >
                  {YEARS.map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="icon-btn"
                  style={{ width: 28, height: 28 }}
                  onClick={() => setCalYear((y) => y + 1)}
                  aria-label="Next year"
                >
                  <Icon name="chevR" size={14} />
                </button>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 6 }}>
                {MONTH_NAMES.map((mn, idx) => {
                  const val = `${calYear}-${String(idx + 1).padStart(2, "0")}`;
                  const active = value === val;
                  const disabled = Boolean((min && val < min.slice(0, 7)) || (max && val > max.slice(0, 7)));
                  return (
                    <button
                      key={val}
                      type="button"
                      disabled={disabled}
                      className={`btn btn-sm ${active ? "btn-primary" : ""}`}
                      style={{ justifyContent: "center", height: 30 }}
                      onClick={() => {
                        onChange(val);
                        setOpen(false);
                      }}
                    >
                      {mn}
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            <>
              <div className="row-between" style={{ marginBottom: 10, gap: 6 }}>
                <button
                  type="button"
                  className="icon-btn"
                  style={{ width: 28, height: 28 }}
                  onClick={() => shiftMonth(-1)}
                  aria-label="Previous month"
                >
                  <Icon name="chevL" size={14} />
                </button>
                <div style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                  <select
                    className="input"
                    style={{ width: "auto", height: 28, padding: "0 6px", fontWeight: 700 }}
                    value={calMonth}
                    onChange={(e) => setCalMonth(Number(e.target.value))}
                    aria-label="Select month"
                  >
                    {MONTH_NAMES.map((mn, idx) => (
                      <option key={mn} value={idx + 1}>
                        {mn}
                      </option>
                    ))}
                  </select>
                  <select
                    className="input"
                    style={{ width: "auto", height: 28, padding: "0 6px", fontWeight: 700 }}
                    value={calYear}
                    onChange={(e) => setCalYear(Number(e.target.value))}
                    aria-label="Select year"
                  >
                    {YEARS.map((yr) => (
                      <option key={yr} value={yr}>
                        {yr}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  className="icon-btn"
                  style={{ width: 28, height: 28 }}
                  onClick={() => shiftMonth(1)}
                  aria-label="Next month"
                >
                  <Icon name="chevR" size={14} />
                </button>
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(7, minmax(0, 1fr))",
                  gap: 3,
                  marginBottom: 4,
                  textAlign: "center",
                }}
              >
                {WEEKDAYS.map((wd) => (
                  <span key={wd} className="sm muted" style={{ fontSize: 11, fontWeight: 600 }}>
                    {wd}
                  </span>
                ))}
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: 3 }}>
                {dayCells.map((day, idx) => {
                  if (day === null) return <span key={`empty-${idx}`} />;
                  const val = `${calYear}-${String(calMonth).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
                  const active = value === val;
                  const disabled = Boolean((min && val < min) || (max && val > max));
                  return (
                    <button
                      key={val}
                      type="button"
                      disabled={disabled}
                      className={`btn btn-sm ${active ? "btn-primary" : "btn-ghost"}`}
                      style={{
                        justifyContent: "center",
                        height: 28,
                        padding: 0,
                        minWidth: 0,
                        fontSize: 12,
                        fontWeight: active ? 700 : 500,
                      }}
                      onClick={() => {
                        onChange(val);
                        setOpen(false);
                      }}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {value && clearable ? (
            <div
              style={{
                marginTop: 10,
                paddingTop: 8,
                borderTop: "1px solid var(--border)",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <span className="sm muted">{formattedValue}</span>
              <button
                type="button"
                className="btn-link sm"
                onClick={() => {
                  onChange("");
                  setOpen(false);
                }}
              >
                Reset
              </button>
            </div>
          ) : null}
            </div>,
            document.body
          )
        : null}
    </div>
  );
}

/** Date field inside a form: the same calendar as the date filters. */
export function DateField({ value, onChange, req, ...p }: Pick<CalendarFilterProps, "value" | "onChange" | "min" | "max" | "name" | "id"> & { req?: boolean }) {
  return <CalendarFilter type="date" block required={req} clearable={!req} value={value} onChange={onChange} {...p} />;
}
