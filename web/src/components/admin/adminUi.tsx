"use client";

/**
 * School Admin UI state (design global `ui` for role admin) + derived view data.
 * Holds ONLY presentation state (open overlay, filters, read notifications, ticker pause).
 * App data stays in lib/services/adminStore.tsx (never reseeded — user rule 2026-12-11).
 */

import type { EventType } from "@/lib/calendar/offDays";
import { usePersistedState } from "@/lib/services/usePersistedState";
import React, { createContext, useCallback, useContext, useMemo, useState, useEffect } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { useAdmin, type CampusPtm } from "@/lib/services/adminStore";
import { DEFAULT_SESSION } from "@/lib/services/mockData";
import { DEMO_TODAY, getAppToday } from "@/lib/services/authService";
import { SCHOOL_TICKER_EVENTS } from "@/lib/config/navigation";
import { designToast } from "@/lib/design/toasts";
import { CAMPUS_SEEDS } from "@/lib/services/executiveCampus";
import { isSupabaseConfigured } from "@/lib/supabase/env";

/** Overlays opened from anywhere (pages, quick search). */
export type AdOverlay =
  | { kind: "add-student" }
  | { kind: "import-students" }
  | { kind: "add-expense" }
  | { kind: "add-asset" }
  | { kind: "add-event"; date?: string }
  | { kind: "edit-session" }
  | { kind: "add-staff" }
  | { kind: "edit-staff"; id: string }
  | { kind: "edit-student"; id: string }
  | { kind: "add-class" }
  | { kind: "edit-class"; id: string }
  | { kind: "del-class"; id: string }
  | { kind: "student"; id: string }
  | { kind: "complaint"; id: string }
  | { kind: "add-test" }
  | { kind: "add-online" }
  | { kind: "add-ptm" }
  | { kind: "add-family"; ids?: string[] }
  | { kind: "edit-family"; id: string }
  | { kind: "expense"; id: string }
  | { kind: "rules" }
  | { kind: "edit-profile" }
  | { kind: "del-staff"; id: string }
  | { kind: "export-students" }
  | { kind: "online"; id: string }
  | { kind: "test"; id: string }
  | { kind: "edit-ptm"; id: string }
  | null;

/**
 * Page-level additions/removals made in this session (design writes that have no app store action):
 * calendar events, removed events / staff, campus profile + session edits. Never persisted, never seeded.
 */
/** Parent-teacher meeting (design state.ptms shape). The app store has none; Schedule PTM adds session-only rows. */
export type AdPtm = CampusPtm;
export interface AdExt {
  events: AdEvent[];
  ptms: AdPtm[];
  delEvents: string[];
  delStaff: string[];
  /** Tests removed from the master schedule this session (Undo restores). */
  delTests: string[];
  /** Sibling links made / removed this session: student id → family id (null = unlinked). */
  fam: Record<string, string | null>;
  profile: Partial<{ name: string; logo: string; address: string; phone: string; email: string; website: string; motto: string }>;
  session: Partial<{ name: string; startDate: string; endDate: string; term: string; days: string }>;
}
const EXT0: AdExt = { events: [], ptms: [], delTests: [], delEvents: [], delStaff: [], fam: {}, profile: {}, session: {} };

interface AdminUiValue {
  overlay: AdOverlay;
  open: (o: Exclude<AdOverlay, null>) => void;
  close: () => void;
  ui: Record<string, string>;
  setUi: (patch: Record<string, string>) => void;
  readNotifs: Record<string, boolean>;
  markNotifsRead: (ids: string[]) => void;
  tkPaused: boolean;
  setTkPaused: (v: boolean) => void;
  guard: () => boolean;
  locked: boolean;
  ext: AdExt;
  setExt: (f: (e: AdExt) => AdExt) => void;
}

const Ctx = createContext<AdminUiValue | null>(null);

export function AdminUiProvider({ children }: { children: React.ReactNode }) {
  const [overlay, setOverlay] = useState<AdOverlay>(null);
  const [ui, setUiState] = useState<Record<string, string>>({});
  const [readNotifs, setRead] = useState<Record<string, boolean>>({});
  const [tkPaused, setTkPaused] = useState(false);
  const setExt = useCallback((f: (e: AdExt) => AdExt) => setExtState(f), []);
  const { activeSchool, session } = useAuth();
  const [ext, setExtState] = usePersistedState<AdExt>("admin", EXT0, session?.mustChangePassword ? undefined : session?.user.id, ["fam"]);
  const locked = activeSchool?.status === "Locked";
  /** Design guard(): read-only lockout blocks every write. */
  const guard = useCallback(() => {
    if (locked) {
      designToast(
        "Action blocked — read-only lockout",
        "locked",
        `${activeSchool?.name} can view records but can’t create or edit anything until its subscription is paid.`
      );
      return false;
    }
    return true;
  }, [locked, activeSchool]);
  const open = useCallback(
    (o: Exclude<AdOverlay, null>) => {
      // Design data-write guard: read-only lockout blocks every write action.
      const read = o.kind === "student" || o.kind === "complaint" || o.kind === "expense" || o.kind === "online" || o.kind === "test";
      if (!read && !guard()) return;
      setOverlay(o);
    },
    [guard]
  );
  const close = useCallback(() => setOverlay(null), []);
  const setUi = useCallback((patch: Record<string, string>) => setUiState((u) => ({ ...u, ...patch })), []);
  // Supabase mode: read ids survive a reload, per signed-in user (same approach as the Super Admin bell).
  const readKey = isSupabaseConfigured() && session ? `ilm:admin-bell-read:${session.user.id}` : null;
  useEffect(() => {
    if (!readKey) return;
    try {
      const raw = window.localStorage.getItem(readKey);
      if (raw) setRead((r) => ({ ...Object.fromEntries((JSON.parse(raw) as string[]).map((i) => [i, true])), ...r }));
    } catch {
      /* storage unavailable: read state stays in memory */
    }
  }, [readKey]);
  const markNotifsRead = useCallback(
    (ids: string[]) =>
      setRead((r) => {
        const next = { ...r, ...Object.fromEntries(ids.map((i) => [i, true])) };
        if (readKey)
          try {
            window.localStorage.setItem(readKey, JSON.stringify(Object.keys(next).slice(-300)));
          } catch {
            /* storage unavailable */
          }
        return next;
      }),
    [readKey]
  );
  const value = useMemo(
    () => ({ overlay, open, close, ui, setUi, readNotifs, markNotifsRead, tkPaused, setTkPaused, guard, locked, ext, setExt }),
    [overlay, open, close, ui, setUi, readNotifs, markNotifsRead, tkPaused, guard, locked, ext, setExt]
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAdminUi() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useAdminUi must be used inside <AdminUiProvider>");
  return c;
}

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export interface AdEvent {
  id: string;
  date: string;
  title: string;
  who: string;
  type: EventType;
  /** Empty or missing: every class. */
  classes?: string[];
}

/** Calendar events derived from the app school ticker (dated entries only; type from the ticker icon). */
export const AD_EVENTS: AdEvent[] = SCHOOL_TICKER_EVENTS.filter((e) => /^\w{3} \d{2} \w{3}$/.test(e.date)).map((e, i) => {
  const [, d, m] = e.date.split(" ");
  const iso = `${DEMO_TODAY.slice(0, 4)}-${String(MON.indexOf(m!) + 1).padStart(2, "0")}-${d}`;
  const type = e.icon === "award" ? "Exam" : e.icon === "sun" ? "Holiday" : e.icon === "book" ? "Academic" : "Event";
  return { id: `ev-${i}`, date: iso, title: e.title, who: e.who, type };
});

/** Shared derived view data for admin pages. */
export function useAdminView() {
  const { session, activeSchool } = useAuth();
  const admin = useAdmin();
  const { ext } = useAdminUi();
  return useMemo(() => {
    const campusId = session?.user.campus_id ?? "cmp-1";
    const campus = activeSchool?.campuses.find((c) => c.id === campusId);
    const school = activeSchool?.name ?? "";
    const campusName = campus?.name ?? "";
    const person = session?.user.name ?? "";
    const parts = person.split(/\s+/);
    // Design greets "Dr. Karim": honorific + surname (or the first name without one).
    const greetName = parts[0]?.endsWith(".") ? `${parts[0]} ${parts[parts.length - 1]}` : parts[0] ?? "";
    const feats = (activeSchool?.features ?? {}) as Record<string, boolean>;
    const feat = (k: string) => feats[k] !== false;
    const classLabel = (c: { grade: string; section: string }) => `${c.grade}-${c.section}`;
    const classLabels = admin.classes.map(classLabel);
    const challans = admin.challans.filter((c) => !c.campus_id || c.campus_id === campusId);
    const seed = CAMPUS_SEEDS[campusId];
    const profile = {
      logo: activeSchool?.logoUrl ?? "",
      address: seed?.area ?? campus?.city ?? "",
      phone: seed?.phone ?? "",
      email: seed?.email ?? "",
      website: `ilmchain.com/${activeSchool?.slug ?? ""}`,
      motto: `${activeSchool?.city ?? ""}, ${activeSchool?.country ?? ""}`,
      ...admin.campusProfile,
      ...ext.profile,
    };
    const backend = isSupabaseConfigured();
    const today = getAppToday();
    // With a database the school's academic_sessions row is the session; only working days stay in ui-state.
    const sess = backend
      ? { ...DEFAULT_SESSION, name: "—", term: "—", startDate: today, endDate: today, ...admin.academicSession, days: ext.session.days ?? "Monday – Friday" }
      : { ...DEFAULT_SESSION, days: "Monday – Friday", ...ext.session };
    const staff = admin.staff.filter((s) => !ext.delStaff.includes(s.id));
    // Same rule as the ticker: demo calendar events never appear for a real school.
    const demoEvents = backend && activeSchool?.slug !== "beacons" ? [] : AD_EVENTS;
    const events = [...demoEvents, ...ext.events].filter((e) => !ext.delEvents.includes(e.id));
    const students = backend ? admin.students : admin.students.map((s) => (s.id in ext.fam ? { ...s, familyId: ext.fam[s.id] ?? undefined } : s));
    return {
      ...admin,
      students,
      staff,
      tests: admin.tests.filter((t) => !ext.delTests.includes(t.id)),
      profile,
      school,
      campusName,
      campusId,
      person,
      email: session?.user.email ?? "",
      greetName,
      slug: activeSchool?.slug ?? "",
      sess,
      feat,
      classLabel,
      classLabels,
      challans,
      events,
      today,
    };
  }, [session, activeSchool, admin, ext]);
}
