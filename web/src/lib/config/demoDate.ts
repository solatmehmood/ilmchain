import { isSupabaseConfigured } from "@/lib/supabase/env";

/** Frozen demo "today" for mock/preview mode so design QA baselines stay deterministic. */
export const DEMO_TODAY = "2026-12-08";

/**
 * Returns the live UTC calendar date (YYYY-MM-DD) when running against Supabase,
 * and falls back to DEMO_TODAY in mock/demo mode so QA baselines stay deterministic.
 */
export function getAppToday(): string {
  if (!isSupabaseConfigured()) return DEMO_TODAY;
  return new Date().toISOString().slice(0, 10);
}
