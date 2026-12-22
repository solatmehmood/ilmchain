"use client";

import { useEffect, useState } from "react";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export interface LiveSession {
  name: string | null;
  term: string | null;
  startDate: string | null;
  endDate: string | null;
}

/** The school's running session (name, term, dates) in Supabase mode (it changes when a new year is started); null otherwise. */
export function useLiveSession(
  /** Pass the signed-in user id from providers that stay mounted across sign-in, so it refetches. */
  userKey?: string | null,
  /** False while the user must still change a forced password: the server refuses every API call until then. */
  enabled = true
): LiveSession | null {
  const [info, setInfo] = useState<LiveSession | null>(null);
  useEffect(() => {
    if (!isSupabaseConfigured() || !enabled) return;
    let on = true;
    fetch("/api/academic-session", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (on && typeof j?.name === "string") setInfo({ name: j.name, term: j.term ?? null, startDate: j.startDate ?? null, endDate: j.endDate ?? null });
      })
      .catch(() => {});
    return () => {
      on = false;
    };
  }, [userKey, enabled]);
  return info;
}

/** `fallback` (the demo session) overlaid with whatever the school's live session provides. */
export function withLiveSession<T extends { name: string; term: string; startDate: string; endDate: string }>(fallback: T, live: LiveSession | null): T {
  if (!live?.name) return fallback;
  return { ...fallback, name: live.name, ...(live.term ? { term: live.term } : {}), ...(live.startDate ? { startDate: live.startDate } : {}), ...(live.endDate ? { endDate: live.endDate } : {}) };
}

/** The school's running session name in Supabase mode; null otherwise. */
export function useLiveSessionName(userKey?: string | null, enabled = true): string | null {
  return useLiveSession(userKey, enabled)?.name ?? null;
}
