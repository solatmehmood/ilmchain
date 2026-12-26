import { appDate } from "@/lib/config/demoDate";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isValidIsoDate } from "@/lib/supabase/apiGuard";

const GENDERS = new Set(["Female", "Male"]);
const RELATIONS = new Set(["Father", "Mother", "Guardian"]);

/** Optional admission-form columns (migration 202612170001). Returns the columns to insert or an error message. */
export function studentDetails(body: {
  gender?: unknown;
  date_of_birth?: unknown;
  guardian_relation?: unknown;
  address?: unknown;
}): Record<string, unknown> | string {
  const out: Record<string, unknown> = {};
  const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const gender = text(body.gender);
  if (gender) {
    if (!GENDERS.has(gender)) return "Gender must be Female or Male.";
    out.gender = gender;
  }
  const dob = text(body.date_of_birth);
  if (dob) {
    if (!isValidIsoDate(dob)) return "Date of birth must be a valid date.";
    if (dob > appDate(new Date())) return "Date of birth cannot be in the future.";
    out.date_of_birth = dob;
  }
  const relation = text(body.guardian_relation);
  if (relation) {
    if (!RELATIONS.has(relation)) return "Relation must be Father, Mother or Guardian.";
    out.guardian_relation = relation;
  }
  const address = text(body.address);
  if (address) out.address = address.slice(0, 300);
  return out;
}

/** Returns a counter that hands out the next free roll number per class of one campus, or null when the lookup failed. */
export async function nextRollNumbers(
  db: SupabaseClient,
  campusId: string,
  classNames: string[]
): Promise<((className: string) => number) | null> {
  const last = new Map<string, number>();
  for (const name of classNames) {
    const { data, error } = await db
      .from("students")
      .select("roll_no")
      .eq("campus_id", campusId)
      .eq("class_name", name)
      .order("roll_no", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) return null;
    last.set(name, Number(data?.roll_no ?? 0));
  }
  return (className: string) => {
    const n = (last.get(className) ?? 0) + 1;
    last.set(className, n);
    return n;
  };
}

/** Free seats per class label of one campus in the running session; a section without a capacity is unlimited. Null when the lookup failed. */
export async function freeSeats(db: SupabaseClient, campusId: string, sessionId: string, classNames: string[]): Promise<Map<string, number> | null> {
  const { data: sections, error } = await db.from("classes_sections").select("grade, section, capacity").eq("campus_id", campusId).eq("session_id", sessionId);
  if (error) return null;
  const out = new Map<string, number>();
  for (const name of new Set(classNames)) {
    const cap = Number((sections ?? []).find((c) => `${c.grade}-${c.section}` === name)?.capacity ?? 0);
    if (!cap) continue;
    const { count, error: cErr } = await db.from("students").select("id", { count: "exact", head: true }).eq("campus_id", campusId).eq("class_name", name).eq("is_active", true);
    if (cErr) return null;
    out.set(name, Math.max(0, cap - (count ?? 0)));
  }
  return out;
}

/** Campus discount_rules caps for Reference and Custom concessions. Returns the refusal message, or null when allowed. */
export async function concessionCapError(db: SupabaseClient, o: { schoolId: string; campusId: string; sessionId: string; grade: string; type: string; unit: "pct" | "pkr"; value: number }): Promise<string | null> {
  if (o.type !== "Reference" && o.type !== "Custom") return null;
  const { data: rules } = await db.from("discount_rules").select("reference_max_pct, custom_max_pct").eq("school_id", o.schoolId).eq("campus_id", o.campusId).maybeSingle();
  if (!rules) return null;
  const maxPct = Number(o.type === "Reference" ? rules.reference_max_pct : rules.custom_max_pct);
  if (o.unit === "pct") return o.value > maxPct ? `${o.type} discount (${o.value}%) exceeds campus cap (${maxPct}%).` : null;
  const { data: fee } = await db.from("fee_structures").select("tuition_pkr").eq("school_id", o.schoolId).eq("campus_id", o.campusId).eq("session_id", o.sessionId).eq("grade", o.grade).maybeSingle();
  if (!fee) return `Set the fee structure for ${o.grade} before giving a fixed PKR discount.`;
  const maxPKR = Math.round((Number(fee.tuition_pkr) * maxPct) / 100);
  return o.value > maxPKR ? `${o.type} discount (PKR ${o.value}) exceeds campus cap (PKR ${maxPKR} / ${maxPct}%).` : null;
}
