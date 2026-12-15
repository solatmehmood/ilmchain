"use client";

import { useEffect, useRef, useState } from "react";
import { designToast } from "@/lib/design/toasts";
import { isSupabaseConfigured } from "@/lib/supabase/env";

/** One request per page load, shared by every slice; writes are merged so slices do not overwrite each other. */
let cache: Promise<Record<string, unknown>> | null = null;
let pending: Record<string, unknown> = {};
let timer: ReturnType<typeof setTimeout> | null = null;
let owner = "";

function load(userKey: string) {
  if (!cache || owner !== userKey) {
    owner = userKey;
    pending = {};
    cache = fetch("/api/ui-state", { credentials: "same-origin" })
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok || !j.ok) throw new Error(j.error ?? "Could not load saved data.");
        return (j.value ?? {}) as Record<string, unknown>;
      })
      .catch((e) => {
        cache = null;
        throw e;
      });
  }
  return cache;
}

async function flush() {
  timer = null;
  if (!cache) return;
  const value = { ...(await cache), ...pending };
  const body = JSON.stringify({ value });
  const res = await fetch("/api/ui-state", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body,
    credentials: "same-origin",
    // keepalive finishes the save if the tab closes, but browsers reject such bodies over 64 KB
    keepalive: body.length < 60_000,
  }).catch(() => null);
  if (!res?.ok) designToast("Could not save your last change.", "error");
  else cache = Promise.resolve(value);
}

/**
 * useState that survives reload in production (mock mode: plain session state, as before).
 * Nothing is written until the saved value has loaded, so defaults can never overwrite stored data.
 */
export function usePersistedState<T>(slice: string, initial: T, userKey: string | undefined, sessionOnly: (keyof T)[] = []) {
  const [state, setState] = useState<T>(initial);
  const loaded = useRef<T | null>(null);
  const initialRef = useRef(initial);
  // Fields that already live in real tables: a stored copy would hide later changes made there.
  const skip = useRef(sessionOnly);

  useEffect(() => {
    if (!isSupabaseConfigured() || !userKey) return;
    let live = true;
    loaded.current = null;
    load(userKey)
      .then((all) => {
        if (!live) return;
        const saved = all[slice] as T | undefined;
        const next =
          saved === undefined ? initialRef.current
          : saved && typeof saved === "object" && !Array.isArray(saved) ? ({ ...initialRef.current, ...saved } as T)
          : saved;
        loaded.current = next;
        setState(next);
      })
      .catch(() => designToast("Could not load saved data.", "error"));
    return () => {
      live = false;
    };
  }, [slice, userKey]);

  useEffect(() => {
    if (loaded.current === null || Object.is(loaded.current, state)) return;
    loaded.current = state;
    const value = skip.current.length ? { ...(state as object) } : state;
    skip.current.forEach((k) => delete (value as Record<keyof T, unknown>)[k]);
    pending[slice] = value;
    if (timer) clearTimeout(timer);
    timer = setTimeout(flush, 400);
  }, [slice, state]);

  return [state, setState] as const;
}
