"use client";

import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "@/components/design/Icon";

export type SearchSelectOption = string | [string, string];

export interface SearchSelectProps {
  name?: string;
  id?: string;
  opts: SearchSelectOption[];
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
  className?: string;
  style?: React.CSSProperties;
  placeholder?: string;
  compact?: boolean;
  "aria-label"?: string;
  formatLabel?: (label: string) => string;
}

export function SearchSelect({
  name,
  id,
  opts,
  value,
  onChange,
  disabled,
  className,
  style,
  placeholder = "Select…",
  compact,
  "aria-label": ariaLabel,
  formatLabel,
}: SearchSelectProps) {
  const autoId = useId();
  const listId = `${id ?? autoId}-listbox`;
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [hi, setHi] = useState(0);
  const [pos, setPos] = useState<{ top: number; left: number; width: number; flipUp: boolean } | null>(null);

  const normalized = useMemo(
    () =>
      opts.map((o) => {
        const [v, rawL] = Array.isArray(o) ? o : [o, o];
        return { value: v, label: formatLabel ? formatLabel(rawL) : rawL };
      }),
    [opts, formatLabel]
  );

  const selected = normalized.find((o) => o.value === value);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return normalized;
    return normalized.filter(
      (o) => o.label.toLowerCase().includes(q) || o.value.toLowerCase().includes(q)
    );
  }, [normalized, query]);

  const placeMenu = () => {
    const el = wrapRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const spaceBelow = window.innerHeight - r.bottom;
    const flipUp = spaceBelow < 230 && r.top > spaceBelow;
    const width = Math.max(r.width, compact ? 160 : 190);
    const maxLeft = Math.max(8, window.innerWidth - width - 8);
    setPos({
      top: flipUp ? r.top - 4 : r.bottom + 4,
      left: Math.min(Math.max(8, r.left), maxLeft),
      width,
      flipUp,
    });
  };

  useLayoutEffect(() => {
    if (!open) return;
    placeMenu();
    const idx = filtered.findIndex((o) => o.value === value);
    setHi(idx >= 0 ? idx : 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setHi((cur) => (cur >= filtered.length ? 0 : cur));
  }, [filtered.length, open]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (wrapRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
      setQuery("");
    };
    const onScrollOrResize = () => placeMenu();
    document.addEventListener("mousedown", onDown);
    window.addEventListener("resize", onScrollOrResize);
    window.addEventListener("scroll", onScrollOrResize, true);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("resize", onScrollOrResize);
      window.removeEventListener("scroll", onScrollOrResize, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const closeMenu = () => {
    setOpen(false);
    setQuery("");
  };

  const commit = (nextVal: string) => {
    onChange(nextVal);
    closeMenu();
    inputRef.current?.blur();
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (disabled) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!open) setOpen(true);
      else setHi((i) => (filtered.length ? (i + 1) % filtered.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) setOpen(true);
      else setHi((i) => (filtered.length ? (i - 1 + filtered.length) % filtered.length : 0));
    } else if (e.key === "Enter") {
      if (open) {
        e.preventDefault();
        const pick = filtered[hi];
        if (pick) commit(pick.value);
      }
    } else if (e.key === "Escape") {
      if (open) {
        e.preventDefault();
        closeMenu();
      }
    } else if (e.key === "Tab") {
      closeMenu();
    }
  };

  const menu =
    open && pos && typeof document !== "undefined"
      ? createPortal(
          <div
            ref={menuRef}
            className={`ss-menu${pos.flipUp ? " flip-up" : ""}`}
            style={{
              top: pos.top,
              left: pos.left,
              minWidth: pos.width,
              maxWidth: Math.max(pos.width, 320),
            }}
          >
            <div className="ss-list" id={listId} role="listbox">
              {filtered.length ? (
                filtered.map((o, idx) => {
                  const active = o.value === value;
                  const highlighted = idx === hi;
                  return (
                    <button
                      type="button"
                      key={`${o.value}-${idx}`}
                      role="option"
                      aria-selected={active}
                      className={`ss-opt${active ? " on" : ""}${highlighted ? " hi" : ""}`}
                      onMouseEnter={() => setHi(idx)}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => commit(o.value)}
                    >
                      <span className="ss-opt-lbl">{o.label}</span>
                      {active ? <Icon name="tick" size={13} /> : null}
                    </button>
                  );
                })
              ) : (
                <div className="ss-empty">No matching options</div>
              )}
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <div
      ref={wrapRef}
      className={`ss-wrap${compact ? " compact" : ""}${open ? " open" : ""}${disabled ? " disabled" : ""}${className ? ` ${className}` : ""}`}
      style={style}
      data-empty={value === "" ? "" : undefined}
    >
      {name ? <input type="hidden" name={name} value={value} /> : null}
      <input
        ref={inputRef}
        id={id}
        type="text"
        role="combobox"
        autoComplete="off"
        spellCheck={false}
        disabled={disabled}
        aria-label={ariaLabel}
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        className="ss-input"
        value={open ? query : selected?.label ?? ""}
        placeholder={open ? selected?.label || placeholder : placeholder}
        onClick={() => {
          if (disabled) return;
          if (open) return closeMenu();
          setQuery("");
          setOpen(true);
        }}
        onChange={(e) => {
          if (!open) setOpen(true);
          setQuery(e.target.value);
          setHi(0);
        }}
        onKeyDown={onKeyDown}
      />
      <button
        type="button"
        tabIndex={-1}
        disabled={disabled}
        className="ss-chev"
        aria-label={open ? "Close options" : "Open options"}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => {
          if (disabled) return;
          if (open) {
            closeMenu();
            inputRef.current?.blur();
          } else {
            inputRef.current?.focus();
            setQuery("");
            setOpen(true);
          }
        }}
      >
        <Icon name="chevron" size={14} />
      </button>
      {menu}
    </div>
  );
}
