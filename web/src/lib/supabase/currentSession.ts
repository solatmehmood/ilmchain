import type { SupabaseClient } from "@supabase/supabase-js";

/** The school's running academic session. Reads that match rows by class name must be scoped to it,
 *  otherwise last year's "Class Two-A" shows up under this year's "Class Two-A" after a promotion. */
export async function currentSessionId(client: SupabaseClient, schoolId: string): Promise<string | null> {
  const { data } = await client.from("academic_sessions").select("id").eq("school_id", schoolId).eq("is_default", true).maybeSingle();
  return (data?.id as string | undefined) ?? null;
}
