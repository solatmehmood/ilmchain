/** Campus salary-cut rules, applied when payroll is generated. Database mode: table `campus_salary_rules`; mock: browser storage. */
import { isSupabaseConfigured } from "@/lib/supabase/env";

export interface SalaryRule {
  when: "late" | "absent" | "leave";
  /** Every this many such days... */
  every: number;
  /** ...cuts this many days' pay, rupees, percent of one day's pay, or percent of basic salary. */
  cut: "days" | "pkr" | "dayPct" | "basicPct";
  value: number;
}

export interface SalaryRules {
  /** Absent days each month with no cut. */
  freeAbsences: number;
  rules: SalaryRule[];
}

export interface Tally {
  absent: number;
  late: number;
  leave: number;
}

const KEY = "ilmchain_salary_rules_v2";
const whole = (n: unknown, max: number) => Math.max(0, Math.min(max, Math.floor(Number(n) || 0)));

/** Largest value allowed for each cut type. */
export const CUT_MAX = { days: 31, pkr: 100_000_000, dayPct: 100, basicPct: 100 } as const;

/** Keeps only complete, in-range rules; anything else is dropped. */
export function cleanSalaryRules(raw: unknown): SalaryRules {
  const r = (raw ?? {}) as { freeAbsences?: unknown; rules?: unknown };
  const rules = (Array.isArray(r.rules) ? r.rules : []).slice(0, 20).flatMap((x: Partial<SalaryRule>) => {
    const when = x?.when === "absent" || x?.when === "leave" ? x.when : "late";
    const cut = x?.cut === "pkr" || x?.cut === "dayPct" || x?.cut === "basicPct" ? x.cut : "days";
    const every = whole(x?.every, 31), value = whole(x?.value, CUT_MAX[cut]);
    return every && value ? [{ when, every, cut, value } as SalaryRule] : [];
  });
  return { freeAbsences: whole(r.freeAbsences, 31), rules };
}

export function readSalaryRules(): SalaryRules {
  try {
    if (typeof window !== "undefined") return cleanSalaryRules(JSON.parse(window.localStorage.getItem(KEY) ?? "{}"));
  } catch {
    /* unreadable storage: no rules */
  }
  return cleanSalaryRules(null);
}

/** Loads the rules from the database, or from the browser in mock mode. */
export async function loadSalaryRules(): Promise<SalaryRules> {
  return isSupabaseConfigured() ? call() : readSalaryRules();
}

export async function storeSalaryRules(rules: SalaryRules): Promise<SalaryRules> {
  if (isSupabaseConfigured()) return call({ method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(rules) });
  window.localStorage.setItem(KEY, JSON.stringify(cleanSalaryRules(rules)));
  return readSalaryRules();
}

async function call(init?: RequestInit): Promise<SalaryRules> {
  const res = await fetch("/api/accountant/payroll/rules", { cache: "no-store", ...init });
  const json = (await res.json().catch(() => null)) as { rules?: SalaryRules; data?: { rules?: SalaryRules }; error?: string } | null;
  const rules = json?.rules ?? json?.data?.rules;
  if (!res.ok || !rules) throw new Error(json?.error ?? "Salary rules could not be loaded.");
  return cleanSalaryRules(rules);
}

/**
 * The month's attendance cut: absent days (less the free ones) plus every rule.
 * One day = basic salary ÷ working days; the cut never exceeds the basic salary.
 */
export function salaryCut(tally: Tally | undefined, set: SalaryRules, base: number, workingDays: number) {
  if (!tally) return { days: 0, amount: 0 };
  let days = Math.max(0, tally.absent - set.freeAbsences);
  let pkr = 0;
  for (const r of set.rules) {
    const times = Math.floor(tally[r.when] / r.every);
    if (r.cut === "days") days += times * r.value;
    else if (r.cut === "dayPct") pkr += workingDays > 0 ? (times * r.value * base) / workingDays / 100 : 0;
    else if (r.cut === "basicPct") pkr += (times * r.value * base) / 100;
    else pkr += times * r.value;
  }
  days = Math.min(days, workingDays);
  const amount = Math.min(base, Math.round((workingDays > 0 ? (base / workingDays) * days : 0) + pkr));
  return { days, amount };
}

/** Line for the payslip: what the attendance cut is made of. */
export const cutNote = (days: number, amount: number) => (days > 0 ? `${days} day(s) cut for attendance` : amount > 0 ? "Attendance rule cut" : "");
