"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { designToast } from "@/lib/design/toasts";
import { isSupabaseConfigured } from "@/lib/supabase/env";

/** The campus meeting list shared by School Admin, teachers and parents. Stays empty in mock mode. */
export function useSharedPtms<T>(userKey: string | undefined) {
  const [list, setList] = useState<T[]>([]);
  const ref = useRef(list);
  ref.current = list;

  useEffect(() => {
    if (!isSupabaseConfigured() || !userKey) return;
    let live = true;
    fetch("/api/admin/ptms", { credentials: "same-origin" })
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok || !j.ok) throw new Error();
        if (live) setList(j.ptms as T[]);
      })
      .catch(() => designToast("Could not load meetings.", "error"));
    return () => {
      live = false;
    };
  }, [userKey]);

  const save = useCallback((next: T[]) => {
    ref.current = next;
    setList(next);
    const body = JSON.stringify({ ptms: next });
    fetch("/api/admin/ptms", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body,
      credentials: "same-origin",
      keepalive: body.length < 60_000,
    })
      .then(async (r) => {
        if (!r.ok) return designToast("Could not save the meeting.", "error");
        // The server's list carries the saved ids; skip it if the screen has changed since.
        const j = await r.json();
        if (ref.current === next && Array.isArray(j.ptms)) setList(j.ptms as T[]);
      })
      .catch(() => designToast("Could not save the meeting.", "error"));
  }, []);

  return [list, save, ref] as const;
}
