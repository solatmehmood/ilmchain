/** Staff attendance counts for one month (YYYY-MM): database in Supabase mode, browser storage in mock. */
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { readLocalStaffAbsentCounts } from "@/lib/services/accountantStore";
import type { Tally } from "@/lib/services/salaryRules";

export async function loadMonthTallies(month: string): Promise<Record<string, Tally>> {
  if (!isSupabaseConfigured()) return readLocalStaffAbsentCounts(month);
  const res = await fetch(`/api/accountant/payroll?month=${month}`, { cache: "no-store" });
  const json = (await res.json().catch(() => null)) as { attendanceByStaff?: Record<string, Tally>; data?: { attendanceByStaff?: Record<string, Tally> } } | null;
  const tallies = json?.attendanceByStaff ?? json?.data?.attendanceByStaff;
  if (!res.ok || !tallies) throw new Error("Attendance could not be loaded.");
  return tallies;
}
