import { apiError, apiOk, parseJsonBody, requireApiAuth } from "@/lib/supabase/apiGuard";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const DEFAULT_SUBJECTS = [
  "English",
  "Mathematics",
  "Science",
  "Urdu",
  "Social Studies",
  "Computer Science",
];

const keyFor = (schoolId: string, campusId?: string | null) =>
  campusId ? `subjects:${schoolId}:${campusId}` : `subjects:${schoolId}`;

export async function GET(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["admin", "teacher", "group"],
    allowMockRead: true,
  });
  if (!guard.ok) return guard.response;

  if (guard.mode === "mock") {
    return apiOk({ mode: "mock", subjects: DEFAULT_SUBJECTS });
  }

  const schoolId = guard.profile.school_id;
  if (!schoolId) return apiError("No school scope assigned.", 400);

  const url = new URL(request.url);
  let campusId: string | null = guard.profile.campus_id;
  if (guard.profile.role === "group") {
    campusId = url.searchParams.get("campusId") || campusId;
  } else if (!campusId) {
    return apiError("Campus scope missing.", 403);
  }

  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("platform_settings")
    .select("value")
    .eq("key", keyFor(schoolId, campusId))
    .maybeSingle();

  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205") {
      return apiOk({ mode: "supabase", subjects: DEFAULT_SUBJECTS, migrationRequired: true });
    }
    return apiError(error.message, 500);
  }

  const stored = Array.isArray(data?.value)
    ? data.value.map((x) => String(x).trim()).filter(Boolean)
    : null;

  return apiOk({
    mode: "supabase",
    subjects: stored && stored.length > 0 ? stored : DEFAULT_SUBJECTS,
  });
}

export async function PUT(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["admin"],
    allowMockRead: false,
    requireWritable: true,
  });
  if (!guard.ok) return guard.response;

  const schoolId = guard.profile.school_id;
  const campusId = guard.profile.campus_id;
  if (!schoolId || !campusId) return apiError("Campus scope missing.", 403);

  const body = await parseJsonBody<{ subjects?: unknown }>(request);
  if (!Array.isArray(body?.subjects)) {
    return apiError("A subjects array is required.", 400);
  }

  const seen = new Set<string>();
  const clean: string[] = [];
  for (const raw of body.subjects) {
    const s = String(raw ?? "").trim().slice(0, 60);
    if (!s) continue;
    const k = s.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    clean.push(s);
    if (clean.length >= 60) break;
  }

  if (clean.length === 0) {
    return apiError("At least one subject is required.", 400);
  }

  const admin = createSupabaseAdminClient();
  const { error } = await admin
    .from("platform_settings")
    .upsert(
      { key: keyFor(schoolId, campusId), value: clean, updated_at: new Date().toISOString() },
      { onConflict: "key" }
    );

  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205") {
      return apiError(
        "Platform settings table is missing. Apply supabase/migrations/202612120002_platform_settings.sql.",
        503
      );
    }
    return apiError(error.message, 500);
  }

  return apiOk({ saved: true, subjects: clean });
}
