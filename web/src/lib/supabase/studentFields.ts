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
