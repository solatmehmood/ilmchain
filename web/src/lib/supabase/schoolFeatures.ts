import type { SupabaseClient } from "@supabase/supabase-js";

/** Multi-Campus Oversight never hides pages from a school that has only one campus. */
export function featureOn(features: Record<string, unknown> | null | undefined, key: string, campusCount: number): boolean {
  if (key === "campuses" && campusCount === 1) return true;
  return !!features?.[key];
}

/** Server check for a school module switch. A missing key counts as on (older schools predate some keys). */
export async function schoolModuleOn(db: SupabaseClient, schoolId: string, key: string): Promise<boolean> {
  const { data } = await db.from("schools").select("features").eq("id", schoolId).maybeSingle();
  const f = (data?.features ?? {}) as Record<string, unknown>;
  return f[key] !== false;
}

/** True when the School Owner's Multi-Campus Oversight pages are off (never with a single campus). */
export async function oversightOff(db: SupabaseClient, schoolId: string, offModules: string[]): Promise<boolean> {
  if (!offModules.includes("campuses")) return false;
  const { count } = await db.from("campuses").select("id", { count: "exact", head: true }).eq("school_id", schoolId);
  return (count ?? 0) > 1;
}
