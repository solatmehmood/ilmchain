"use client";

/* Exact port of the design's quick search (#cmdk · cmdkAll/cmdkRender/cmdkRun, Ctrl/Cmd+K). */

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ROLE_NAV_ITEMS } from "@/lib/config/navigation";
import { useSuperAdmin } from "@/lib/services/superAdminStore";
import { Icon } from "@/components/design/Icon";

const STATUS_LABEL: Record<string, string> = { Trial: "15-Day Trial", Active: "Active", Grace: "Grace Period", Locked: "Read-Only Lockout" };

export interface QuickSearchItem {
  g: string;
  ic: string;
  tone: string;
  t: string;
  d: string;
  run: () => void;
}

/** Super Admin quick search (design cmdkAll() for role superadmin). */
export function QuickSearch({ onAddSchool }: { onAddSchool: () => void }) {
  const router = useRouter();
  const { schools } = useSuperAdmin();
  const all = useMemo<QuickSearchItem[]>(() => {
    const it: QuickSearchItem[] = [];
    ROLE_NAV_ITEMS.superadmin
      .filter((p) => p.id !== "sa-settings")
      .forEach((p) => it.push({ g: "Pages", ic: p.icon, tone: "t-blue", t: p.label, d: "Go to page", run: () => router.push(p.href) }));
    (
      [
        ["Add school", "plus", onAddSchool],
        ["Payment history", "receipt", () => router.push("/super-admin/payments")],
        ["Billing And lockout rules", "sliders", () => router.push("/super-admin/billing")],
        ["Deleted schools", "trash", () => router.push("/super-admin/deleted")],
      ] as Array<[string, string, () => void]>
    ).forEach(([t, ic, run]) => it.push({ g: "Actions", ic, tone: "t-green", t, d: "Quick action", run }));
    schools.forEach((s) =>
      it.push({
        g: "Schools",
        ic: "building",
        tone: "t-navy",
        t: s.name,
        d: `ilmchain.com/${s.slug} · ${STATUS_LABEL[s.status]}`,
        run: () => router.push(`/super-admin/schools?open=${s.id}`),
      })
    );
    return it;
  }, [onAddSchool, router, schools]);
  return <QuickSearchBox all={all} />;
}

/** Design #cmdk box (cmdkRender/cmdkRun) for any role's item list. */
export function QuickSearchBox({ all }: { all: QuickSearchItem[] }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const ql = q.trim().toLowerCase();
  const items = all.filter((i) => !ql || `${i.t} ${i.d} ${i.g}`.toLowerCase().includes(ql)).slice(0, 40);
  const cur = sel >= items.length ? 0 : sel;

  const close = () => setOpen(false);
  const run = (k: number) => {
    const i = items[k];
    if (!i) return;
    close();
    setTimeout(() => i.run(), 30);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => {
          if (!o) {
            setQ("");
            setSel(0);
            setTimeout(() => inputRef.current?.focus(), 20);
          }
          return !o;
        });
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    listRef.current?.querySelector(`.cmdk-it[data-cmd="${cur}"]`)?.scrollIntoView({ block: "nearest" });
  }, [cur]);

  let last = "";
  return (
    <div
      className="cmdk"
      id="cmdk"
      hidden={!open}
      onClick={(e) => {
        if ((e.target as HTMLElement).id === "cmdk") close();
      }}
    >
      <div className="cmdk-box" role="dialog" aria-label="Quick search">
        <div className="cmdk-in">
          <Icon name="search" />
          <input
            ref={inputRef}
            id="cmdk-q"
            type="text"
            placeholder="Search pages, actions, students and schools…"
            autoComplete="off"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setSel(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                const n = items.length;
                if (n) setSel((cur + (e.key === "ArrowDown" ? 1 : -1) + n) % n);
              } else if (e.key === "Enter") {
                e.preventDefault();
                run(cur);
              } else if (e.key === "Escape") {
                e.preventDefault();
                e.stopPropagation();
                close();
              }
            }}
          />
          <kbd className="kbdk">Esc</kbd>
        </div>
        <div className="cmdk-list" id="cmdk-list" ref={listRef}>
          {items.length ? (
            items.map((i, k) => {
              const grp = i.g !== last ? <div className="cmdk-grp">{i.g}</div> : null;
              last = i.g;
              return (
                <React.Fragment key={`${i.g}-${i.t}-${k}`}>
                  {grp}
                  <button
                    className={`cmdk-it ${k === cur ? "sel" : ""}`}
                    data-cmd={k}
                    onMouseMove={() => k !== cur && setSel(k)}
                    onClick={() => run(k)}
                  >
                    <span className={`h-ic ${i.tone}`}>
                      <Icon name={i.ic} size={15} />
                    </span>
                    <span>
                      <b>{i.t}</b>
                      <small>{i.d}</small>
                    </span>
                    <span className="go">
                      <Icon name="arrow" size={15} />
                    </span>
                  </button>
                </React.Fragment>
              );
            })
          ) : (
            <div className="cmdk-empty">No matches for “{q.trim().toLowerCase()}”.</div>
          )}
        </div>
        <div className="cmdk-foot">
          <span>↑ ↓ to move</span>
          <span>Enter to open</span>
          <span>Esc to close</span>
        </div>
      </div>
    </div>
  );
}
