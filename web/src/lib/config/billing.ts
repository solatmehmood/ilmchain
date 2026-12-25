import type { School } from "@/lib/types/domain";
import { usd } from "@/lib/design/charts";

export const cycleLabel = (s: Pick<School, "billingCycle">) => (s.billingCycle === "yearly" ? "Yearly" : "Monthly");
/** The school's fee as agreed: `monthlyFeePKR` holds the amount per billing cycle. */
export const feeText = (s: Pick<School, "billingCycle" | "monthlyFeePKR">) =>
  `${usd(s.monthlyFeePKR)} / ${s.billingCycle === "yearly" ? "year" : "month"}`;
/** What the fee is worth per month, for platform totals. */
export const monthlyValue = (s: Pick<School, "billingCycle" | "monthlyFeePKR">) =>
  s.billingCycle === "yearly" ? Math.round(s.monthlyFeePKR / 12) : s.monthlyFeePKR;
/** One month or one year after a YYYY-MM-DD day (month ends are clamped). */
export function nextDue(from: string, cycle: School["billingCycle"]): string {
  const [y, m, d] = from.split("-").map(Number);
  const months = cycle === "yearly" ? 12 : 1;
  const last = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + months, Math.min(d, last))).toISOString().slice(0, 10);
}

/**
 * The payment rule (owner, 2026-12-25): the school is reminded 2 days before the due date, told on the day after it,
 * and signed out once 5 full days have passed unpaid. There are no other grace settings.
 */
export const LOCK_AFTER_DAYS = 5;

export function addDaysIso(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}
/** First day on which an unpaid school can no longer sign in. */
export const logoutDay = (due: string) => addDaysIso(due, LOCK_AFTER_DAYS + 1);

export interface BillingDates {
  status: School["status"];
  trial_ends_at?: string | null;
  next_invoice_date?: string | null;
}
export const dueDay = (r: BillingDates) => (r.status === "Trial" ? r.trial_ends_at || r.next_invoice_date : r.next_invoice_date) || "";

/** What the school is today. A stored "Locked" is the Super Admin's own lock; everything else follows the due date. */
export function billingState(r: BillingDates, today: string): School["status"] {
  if (r.status === "Locked") return "Locked";
  const due = dueDay(r);
  if (!due || today <= due) return r.status === "Trial" ? "Trial" : "Active";
  return today < logoutDay(due) ? "Grace" : "Locked";
}

/** A database row with today's status in place of the stored one. "Grace" is shown to people as "Overdue". */
export function withBilling<T extends BillingDates>(row: T, today: string): T & { lockout_mode: "force_signout"; grace_until: string | null } {
  const status = billingState(row, today);
  return { ...row, status, lockout_mode: "force_signout", grace_until: status === "Grace" ? logoutDay(dueDay(row)) : null };
}
