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
