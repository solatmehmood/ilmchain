/** Month helpers relative to the app's "today" (the frozen demo date in mock mode, the real date in production). */
import { getAppToday } from "@/lib/config/demoDate";

/** Current month, YYYY-MM. */
export const thisMonth = () => getAppToday().slice(0, 7);

/** YYYY-MM shifted by n months. */
export function addMonths(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
}

/** Months from `from` to `to` (inclusive offsets around the current month). */
export const monthWindow = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => addMonths(thisMonth(), from + i));

const part = (month: string, style: "short" | "long") =>
  new Date(`${month}-01T00:00:00Z`).toLocaleString("en-US", { month: style, timeZone: "UTC" });

/** Current month names: "Dec", "December", "Dec 2026", "December 2026". */
export const curMon = () => part(thisMonth(), "short");
export const curMonth = () => part(thisMonth(), "long");
export const curMonYear = () => `${curMon()} ${thisMonth().slice(0, 4)}`;
export const curMonthYear = () => `${curMonth()} ${thisMonth().slice(0, 4)}`;
export const shortMonthYear = (month: string) => `${part(month, "short")} ${month.slice(0, 4)}`;
