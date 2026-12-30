import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { FeatureKey } from "@/lib/types/domain";
import { RESERVED_SLUG_LIST } from "@/lib/config/reservedSlugs";
import { appDate } from "@/lib/config/demoDate";

/** Server-only: school settings that have no column in `schools`, kept in platform_settings (`school_extra:<uuid>`). */
export interface SchoolExtra {
  paymentMethod?: string;
  address?: string;
  expectedStudents?: number;
  graceOverride?: { days: number; reason: string } | null;
  /** Day (Pakistan date) the school last entered Grace; the banner's end date counts from it. */
  graceStartedAt?: string;
  /** The school drawer's Activity list, newest first. */
  activity?: Array<{ date: string; text: string; by: string }>;
}

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const RESERVED_SLUGS = new Set(RESERVED_SLUG_LIST);

/** Known module keys; the Record type keeps this list in step with FeatureKey. */
const FEATURE_KEY_MAP: Record<FeatureKey, true> = {
  campuses: true, students: true, siblings: true, attendance: true, online: true, diary: true, testsched: true,
  testreports: true, exams: true, fees: true, expenses: true, ptm: true, complaints: true, guides: true,
  syllabus: true, timetable: true, assistant: true,
};
export const FEATURE_KEYS = new Set<string>(Object.keys(FEATURE_KEY_MAP));
export const ROLE_KEYS = new Set(["group", "admin", "accountant", "teacher", "parent"]);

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

/** Last day of full access for a school in Grace, or null when the start day was never recorded. */
export async function graceUntil(id: string): Promise<string | null> {
  const extra = (await readSchoolExtras([id])).get(id);
  if (!extra?.graceStartedAt) return null;
  let days = extra.graceOverride?.days;
  if (!days) {
    const { data } = await createSupabaseAdminClient().from("platform_settings").select("value").eq("key", "billing_rules").maybeSingle();
    days = Number((data?.value as { graceDays?: unknown } | null)?.graceDays) || 7;
  }
  const end = new Date(`${extra.graceStartedAt}T12:00:00Z`);
  end.setUTCDate(end.getUTCDate() + days);
  return appDate(end);
}
