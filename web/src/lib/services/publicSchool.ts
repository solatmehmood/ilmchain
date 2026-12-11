import type { School } from "@/lib/types/domain";
import { toDbId } from "@/lib/supabase/idMap";
import { dbSchoolToSchool } from "./superAdminApi";

/** Fetch the public (login-safe) view of a school from the DB. Returns null when it does not exist. */
export async function fetchPublicSchool(key: { slug: string } | { id: string }): Promise<School | null> {
  const qs = "slug" in key ? `slug=${encodeURIComponent(key.slug)}` : `id=${encodeURIComponent(toDbId(key.id) ?? key.id)}`;
  const res = await fetch(`/api/public/school?${qs}`, { credentials: "same-origin" });
  if (res.status === 404) return null;
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.ok) throw new Error(json?.error ?? "Could not load school.");
  return dbSchoolToSchool(json.school);
}
