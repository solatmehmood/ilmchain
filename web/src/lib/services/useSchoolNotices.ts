"use client";

import { useEffect, useState } from "react";
import type { ShellBellItem } from "@/components/design/ShellFrame";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { fdate } from "@/lib/design/charts";
import { designToast } from "@/lib/design/toasts";
import { useAuth } from "@/components/auth/AuthProvider";

interface Row { id: string; title: string; summary: string; event_date: string }

/** Announcements published by the principal or campus admin, as bell items. Live mode only; the demo keeps its own list. */
export function useSchoolNotices(readNotifs: Record<string, boolean>): ShellBellItem[] {
  const [rows, setRows] = useState<Row[]>([]);
  const forced = useAuth().session?.mustChangePassword === true;
  useEffect(() => {
    if (!isSupabaseConfigured() || forced) return;
    let on = true;
    fetch("/api/notices", { credentials: "same-origin" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { ok?: boolean; notices?: Row[] } | null) => {
        if (on && j?.ok && j.notices) setRows(j.notices);
      })
      .catch(() => undefined);
    return () => {
      on = false;
    };
  }, [forced]);
  return rows.map((n) => ({
    id: `notice-${n.id}`,
    read: !!readNotifs[`notice-${n.id}`],
    icon: "bell",
    tone: "t-blue",
    title: n.title,
    detail: `Announcement · ${fdate(n.event_date)}`,
    onGo: () => designToast(n.title, "info", n.summary),
  }));
}
