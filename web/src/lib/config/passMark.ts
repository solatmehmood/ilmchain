import { isSupabaseConfigured } from "@/lib/supabase/env";

/** Lowest passing percentage for every role: 40 with a database (owner, 2026-12-17), the locked design's 50 in mock mode. */
export const passPct = () => (isSupabaseConfigured() ? 40 : 50);
export const gradeFor = (p: number) => (p >= 90 ? "A+" : p >= 80 ? "A" : p >= 70 ? "B" : p >= 60 ? "C" : p >= passPct() ? "D" : "F");
