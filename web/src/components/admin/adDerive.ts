/**
 * School Admin design derivations (famSuggestions, ocStatus, tsClashes, toMin, t12) applied to
 * the app's admin store data. No data is created here — only computed views.
 */

import { sameTime } from "@/lib/utils/paperSlot";
import { appTime } from "@/lib/config/demoDate";
import { ocState } from "@/lib/utils/onlineClassState";
import type { AdminStudent, CampusTest, OnlineClassLog } from "@/lib/services/adminStore";
import { isSupabaseConfigured } from "@/lib/supabase/env";

/** Design DEMO_NOW (clock used by the online-class live status). */
export const DEMO_NOW = "10:20";
/** Clock for live / ended status: the design's fixed time in mock mode, the real time in the school time zone with a database. */
export function nowHHMM(): string {
  if (!isSupabaseConfigured()) return DEMO_NOW;
  return appTime();
}
/** App online classes carry no duration; the design default class length is used. */
export const OC_DUR = 40;
export const ocDur = (o: OnlineClassLog) => o.durationMin ?? OC_DUR;

export const toMin = (t: string) => +t.slice(0, 2) * 60 + +t.slice(3, 5);
export const t12 = (t: string) => {
  if (!t) return "—";
  const h = +t.slice(0, 2);
  return `${h % 12 || 12}:${t.slice(3, 5)} ${h < 12 ? "am" : "pm"}`;
};
/** App "10:00 AM" → "10:00". */
export const to24 = (t: string) => {
  const m = t.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!m) return t;
  let h = +m[1]! % 12;
  if (/pm/i.test(m[3]!)) h += 12;
  return `${String(h).padStart(2, "0")}:${m[2]}`;
};

/** Design ocStatus(). */
export function ocStatus(o: OnlineClassLog, today: string): "Scheduled" | "Live" | "Ended" {
  return ocState(o.date, to24(o.time), ocDur(o), today, nowHHMM());
}
export const liveOnline = (list: OnlineClassLog[], today: string) => list.filter((o) => ocStatus(o, today) === "Live");

/** Design tsClashes().days: same class, two upcoming tests on one day. */
export function testClashDays(tests: CampusTest[]): CampusTest[][] {
  const by: Record<string, CampusTest[]> = {};
  tests.filter((t) => t.status !== "Completed").forEach((t) => (by[`${t.className}|${t.date}`] ||= []).push(t));
  // Same rule as Tests And Exams: two papers clash only when their times overlap.
  const slot = (t: CampusTest) => ({ time: t.startTime, dur: t.durationMin });
  return Object.values(by).filter((a) => a.some((t, i) => a.some((x, j) => j > i && sameTime(slot(t), slot(x)))));
}

/** Families = students grouped by app familyId. */
export function families(students: AdminStudent[]) {
  const g: Record<string, AdminStudent[]> = {};
  students.filter((s) => s.familyId).forEach((s) => (g[s.familyId!] ||= []).push(s));
  return Object.entries(g).map(([id, kids]) => ({ id, kids }));
}

/** Design famSuggestions(): unlinked students sharing one guardian. */
export function famSuggestions(students: AdminStudent[]) {
  const g: Record<string, AdminStudent[]> = {};
  // Same guardian name and same phone (owner, 2026-12-26): a name alone matches unrelated families.
  students.filter((s) => !s.familyId).forEach((s) => {
    const phone = (s.guardianPhone ?? "").replace(/\D/g, "");
    if (phone) (g[`${s.guardianName.trim().toLowerCase()}|${phone}`] ||= []).push(s);
  });
  return Object.values(g)
    .filter((a) => a.length > 1)
    .map((a) => ({
      ids: a.map((s) => s.id),
      kids: a,
      reason: `Same guardian · ${a[0]!.guardianName} · same phone`,
    }));
}

/** Design ocHost(): app logs carry no host-join time, so a started class counts as hosted on time. */
export function ocHost(o: OnlineClassLog, today: string): { t: string; k: string; d: string } {
  const st = ocStatus(o, today), start = to24(o.time);
  if (st === "Scheduled") return { t: "Not started", k: "gray", d: `Starts ${t12(start)}` };
  // With a database there is no host join log, so no on-time claim is made.
  if (isSupabaseConfigured()) return { t: "Not tracked", k: "gray", d: "" };
  return { t: "On time", k: "green", d: `Joined ${t12(start)}` };
}
/** Design ocSum(): joined / marked derived from the app attendee count, capped by class size. */
export function ocSum(o: OnlineClassLog, today: string, classSize: number) {
  const st = ocStatus(o, today), n = Math.min(o.attendees, classSize);
  const joined = st === "Scheduled" ? 0 : n, marked = st === "Ended" ? n : 0;
  return { st, joined, marked, total: classSize, pct: classSize ? Math.round(((st === "Ended" ? marked : joined) / classSize) * 100) : 0 };
}
