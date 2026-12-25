"use client";

import { useCallback, useEffect, useState } from "react";
import { Icon } from "@/components/design/Icon";
import { designToast } from "@/lib/design/toasts";
import { isSupabaseConfigured } from "@/lib/supabase/env";

/**
 * "Send parent login": for students admitted while the Parent portal was off (or imported), once it is on.
 * Without `studentId` it is the page button for everyone still waiting; with it, the one student's button.
 */
export function ParentLoginButton({ studentId, refresh }: { studentId?: string; refresh?: unknown }) {
  const [ids, setIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    if (!isSupabaseConfigured()) return;
    const r = await fetch("/api/admin/students/parent-logins").catch(() => null);
    const j = r?.ok ? await r.json().catch(() => null) : null;
    setIds((j?.data ?? j)?.studentIds ?? []);
  }, []);
  useEffect(() => {
    void load();
  }, [load, refresh]);

  if (studentId ? !ids.includes(studentId) : !ids.length) return null;

  const send = async () => {
    setBusy(true);
    const total = { sent: 0, linked: 0, failed: 0 };
    try {
      for (;;) {
        const r = await fetch("/api/admin/students/parent-logins", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(studentId ? { studentId } : {}),
        });
        const j = await r.json().catch(() => null);
        if (!r.ok) throw new Error(j?.error || "Could not send parent logins.");
        const d = j.data ?? j;
        total.sent += d.sent;
        total.linked += d.linked;
        total.failed += d.failed.length;
        if (!d.remaining || d.failed.length) break;
      }
      designToast(
        total.failed ? "Some Parent Logins Were Not Sent" : "Parent Logins Sent",
        total.failed ? "error" : "ok",
        `${total.sent} e-mailed · ${total.linked} added to an existing login${total.failed ? ` · ${total.failed} failed` : ""}`
      );
    } catch (e) {
      designToast(e instanceof Error ? e.message : "Could not send parent logins.", "error");
    }
    await load();
    setBusy(false);
  };

  return (
    <button type="button" className={studentId ? "btn btn-sm" : "btn"} data-write="" disabled={busy} onClick={() => void send()}>
      <Icon name="mail" size={14} />
      {studentId ? "Send parent login" : `Send Parent Logins (${ids.length})`}
    </button>
  );
}
