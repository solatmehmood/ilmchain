"use client";

import { useEffect, useState } from "react";
import { isSupabaseConfigured } from "@/lib/supabase/env";

/** The school's running session name in Supabase mode (it changes when a new year is started); null otherwise. */
export function useLiveSessionName(
  /** Pass the signed-in user id from providers that stay mounted across sign-in, so it refetches. */
  userKey?: string | null
): string | null {
  const [name, setName] = useState<string | null>(null);
  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    let on = true;
    fetch("/api/academic-session", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (on && typeof j?.name === "string") setName(j.name);
      })
      .catch(() => {});
    return () => {
      on = false;
    };
  }, [userKey]);
  return name;
}
