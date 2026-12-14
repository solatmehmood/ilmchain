import { createSupabaseAdminClient } from "@/lib/supabase/admin";

/** Server-only: school settings that have no column in `schools`, kept in platform_settings (`school_extra:<uuid>`). */
export interface SchoolExtra {
  paymentMethod?: string;
  address?: string;
  graceOverride?: { days: number; reason: string } | null;
}

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const RESERVED_SLUGS = new Set(["admin", "www", "app", "api", "mail", "help", "status", "login"]);

const key = (id: string) => `school_extra:${id}`;

export async function readSchoolExtras(ids: string[]): Promise<Map<string, SchoolExtra>> {
  if (!ids.length) return new Map();
  const { data } = await createSupabaseAdminClient().from("platform_settings").select("key, value").in("key", ids.map(key));
  return new Map((data ?? []).map((r) => [String(r.key).slice("school_extra:".length), r.value as SchoolExtra]));
}

export async function saveSchoolExtra(id: string, patch: SchoolExtra): Promise<string | null> {
  const prev = (await readSchoolExtras([id])).get(id) ?? {};
  const { error } = await createSupabaseAdminClient()
    .from("platform_settings")
    .upsert({ key: key(id), value: { ...prev, ...patch }, updated_at: new Date().toISOString() }, { onConflict: "key" });
  return error?.message ?? null;
}
