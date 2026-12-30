import { isSupabaseConfigured } from "@/lib/supabase/env";

/** Frozen demo "today" for mock/preview mode so design QA baselines stay deterministic. */
export const DEMO_TODAY = "2026-12-08";

/** Schools run on Pakistan time. Server (UTC) and browser must agree on what day and hour it is. */
export const APP_TIME_ZONE = "Asia/Karachi";

/** Calendar date (YYYY-MM-DD) of an instant in the school time zone. Never use `toISOString()` for this: that is the UTC date. */
export function appDate(at: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: APP_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
}

/** Wall-clock time (HH:MM, 24h) of an instant in the school time zone. */
export function appTime(at: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: APP_TIME_ZONE, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(at);
}

/**
 * Today (YYYY-MM-DD, school time zone) when running against Supabase,
 * and DEMO_TODAY in mock/demo mode so QA baselines stay deterministic.
 */
export function getAppToday(): string {
  if (!isSupabaseConfigured()) return DEMO_TODAY;
  return appDate();
}

/** Default due date of a voucher raised today: the 10th of its billing month, or 7 days from today if that is later (owner, 2026-12-30). */
export function voucherDueDate(month: string, today: string): string {
  const tenth = `${month}-10`;
  const week = new Date(Date.parse(`${today}T00:00:00Z`) + 7 * 86_400_000).toISOString().slice(0, 10);
  return week > tenth ? week : tenth;
}

/** Due date of a voucher raised at admission (billing month = the current one). */
export const admissionDueDate = (today: string): string => voucherDueDate(today.slice(0, 7), today);

/** Week number inside a school session, kept within 1..total (a session may not have started yet, or be over). */
export function sessionWeek(startDate: string, endDate: string, today: string): { wk: number; totWk: number } {
  const days = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
  const totWk = Math.max(1, Math.ceil(days(startDate, endDate) / 7));
  return { wk: Math.min(totWk, Math.max(1, Math.floor(days(startDate, today) / 7) + 1)), totWk };
}
