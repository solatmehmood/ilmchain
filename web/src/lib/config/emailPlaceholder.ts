import { isSupabaseConfigured } from "@/lib/supabase/env";

/** Email field placeholder: the design's demo domain in mock mode, a neutral one in production. */
export const emailPlaceholder = () => (isSupabaseConfigured() ? "name@school.edu" : "name@beacons.edu");
