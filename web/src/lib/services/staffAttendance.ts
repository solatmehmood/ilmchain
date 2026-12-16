"use client";

import { useCallback, useEffect, useState } from "react";
import { DEMO_TODAY } from "@/lib/services/authService";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { toDbId } from "@/lib/supabase/idMap";
import { designToast } from "@/lib/design/toasts";

export type StaffAttStatus = "P" | "A" | "L" | "Lv";

export const STAFF_ATT_LABEL: Record<StaffAttStatus, string> = {
  P: "Present",
  A: "Absent",
  L: "Late",
  Lv: "Leave",
};

export const STAFF_ATT_KIND: Record<StaffAttStatus, string> = {
  P: "green",
  A: "red",
  L: "amber",
  Lv: "blue",
};

export interface StaffAttEntry {
  status: StaffAttStatus;
  note?: string;
}

/** Map of date (`YYYY-MM-DD`) -> staffId -> entry. */
export type StaffAttRegister = Record<string, Record<string, StaffAttEntry>>;

export interface StaffLike {
  id: string;
  campus_id?: string;
  status?: string;
}

const STORAGE_KEY = "ilmchain_staff_attendance_v1";
const SYNC_EVENT = "ilmchain:staff-att-sync";

function readStorage(): StaffAttRegister {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as StaffAttRegister;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeStorage(next: StaffAttRegister) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(SYNC_EVENT));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Deterministic baseline for DEMO_TODAY when a staff member has no saved mark yet:
 * "On Leave" / "Inactive" staff default to Leave, one staff member is Late, rest Present.
 */
export function defaultStaffMarksForDate(
  date: string,
  staffList: StaffLike[]
): Record<string, StaffAttEntry> {
  if (date !== DEMO_TODAY || isSupabaseConfigured()) return {};
  const out: Record<string, StaffAttEntry> = {};
  staffList.forEach((s, idx) => {
    if (s.status === "On Leave" || s.status === "Inactive") {
      out[s.id] = { status: "Lv", note: "Approved leave" };
    } else if (idx === 4 || (staffList.length > 8 && idx === 11)) {
      out[s.id] = { status: "L", note: "Arrived 12 min late" };
    } else {
      out[s.id] = { status: "P" };
    }
  });
  return out;
}

export interface StaffAttSummary {
  total: number;
  marked: number;
  present: number;
  absent: number;
  late: number;
  leave: number;
  unmarked: number;
  /** (Present + Late) / marked * 100, or null if none marked. */
  ratePct: number | null;
}

export function summarizeStaffAtt(
  staffIds: string[],
  marks: Record<string, StaffAttEntry>
): StaffAttSummary {
  let present = 0;
  let absent = 0;
  let late = 0;
  let leave = 0;
  let unmarked = 0;
  for (const id of staffIds) {
    const m = marks[id]?.status;
    if (m === "P") present++;
    else if (m === "A") absent++;
    else if (m === "L") late++;
    else if (m === "Lv") leave++;
    else unmarked++;
  }
  const marked = present + absent + late + leave;
  const ratePct = marked ? Math.round(((present + late) / marked) * 1000) / 10 : null;
  return { total: staffIds.length, marked, present, absent, late, leave, unmarked, ratePct };
}

/**
 * Shared Staff Attendance hook used by both School Admin and Executive Principal.
 * Syncs across portals via localStorage + CustomEvent and writes through to
 * `/api/admin/staff-attendance` when Supabase is configured.
 */
export function useStaffAttendance(date: string, staffList: StaffLike[]) {
  const [register, setRegister] = useState<StaffAttRegister>({});
  const backend = isSupabaseConfigured();

  useEffect(() => {
    if (backend) return; // live mode: the database is the register
    setRegister(readStorage());
    const onSync = () => setRegister(readStorage());
    window.addEventListener(SYNC_EVENT, onSync);
    window.addEventListener("storage", onSync);
    return () => {
      window.removeEventListener(SYNC_EVENT, onSync);
      window.removeEventListener("storage", onSync);
    };
  }, [backend]);

  // Load saved rows from Supabase when configured (silently falls back to local state if table not migrated yet).
  useEffect(() => {
    if (!backend || !date) return;
    let active = true;
    fetch(`/api/admin/staff-attendance?date=${encodeURIComponent(date)}`, {
      credentials: "same-origin",
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((json: { ok?: boolean; records?: Array<{ staff_id: string; status: StaffAttStatus; note?: string | null }> } | null) => {
        if (!active || !json?.ok || !Array.isArray(json.records) || json.records.length === 0) return;
        const dayMap: Record<string, StaffAttEntry> = {};
        for (const rec of json.records) {
          dayMap[rec.staff_id] = { status: rec.status, note: rec.note || undefined };
        }
        setRegister((prev) => ({
          ...prev,
          [date]: { ...(prev[date] ?? {}), ...dayMap },
        }));
      })
      .catch(() => {
        // Keep local register
      });
    return () => {
      active = false;
    };
  }, [backend, date]);

  const savedDay = register[date];
  const marks: Record<string, StaffAttEntry> = savedDay
    ? { ...defaultStaffMarksForDate(date, staffList), ...savedDay }
    : defaultStaffMarksForDate(date, staffList);

  const isSavedForDate = Boolean(savedDay && Object.keys(savedDay).length > 0);

  const saveDayMarks = useCallback(
    async (
      targetDate: string,
      dayMarks: Record<string, StaffAttEntry>,
      campusByStaffId?: Record<string, string>
    ): Promise<boolean> => {
      const apply = () =>
        setRegister((prev) => {
          const next: StaffAttRegister = {
            ...prev,
            [targetDate]: { ...(prev[targetDate] ?? {}), ...dayMarks },
          };
          if (!backend) writeStorage(next);
          return next;
        });

      if (!backend) {
        apply();
        return true;
      }
      const entries = Object.entries(dayMarks).map(([staffId, entry]) => ({
        staff_id: staffId,
        campus_id: campusByStaffId?.[staffId] ? toDbId(campusByStaffId[staffId]) : undefined,
        status: entry.status,
        note: entry.note ?? "",
      }));
      if (entries.length === 0) return true;

      try {
        const res = await fetch("/api/admin/staff-attendance", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ date: targetDate, entries }),
        });
        const json = (await res.json().catch(() => null)) as { ok?: boolean; error?: string; pendingMigration?: boolean } | null;
        if (!res.ok || !json?.ok || json.pendingMigration) {
          throw new Error(json?.pendingMigration ? "Staff attendance is not set up on this database yet." : (json?.error ?? "Could not save staff attendance."));
        }
        apply();
        return true;
      } catch (e) {
        designToast(e instanceof Error ? e.message : "Could not save staff attendance.", "error");
        return false;
      }
    },
    [backend]
  );

  return { marks, isSavedForDate, saveDayMarks, register };
}
