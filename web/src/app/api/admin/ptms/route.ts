import { apiError, apiOk, isValidIsoDate, parseJsonBody, requireApiAuth } from "@/lib/supabase/apiGuard";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

/**
 * Parent-Teacher Meetings. The schema has no PTM table, so the campus's meeting list is stored as JSON in
 * platform_settings under `ptms:<schoolId>:<campusId>` (service-role access, scoped by authenticated campus).
 */

const keyFor = (schoolId: string, campusId?: string | null) =>
  campusId ? `ptms:${schoolId}:${campusId}` : `ptms:${schoolId}`;

function sanitizeHttpUrl(raw: unknown): string {
  const s = String(raw ?? "").trim().slice(0, 300);
  if (!s) return "";
  try {
    const u = new URL(s);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : "";
  } catch {
    return "";
  }
}

export async function GET(request: Request) {
  const guard = await requireApiAuth({ allowedRoles: ["admin", "group"], allowMockRead: true });
  if (!guard.ok) return guard.response;

  if (guard.mode === "mock") return apiOk({ mode: "mock", ptms: [] });

  const schoolId = guard.profile.school_id;
  if (!schoolId) return apiError("No school scope assigned.", 400);

  const url = new URL(request.url);
  let campusId: string | null = guard.profile.campus_id;
  if (guard.profile.role === "admin") {
    if (!campusId) return apiError("Campus scope missing.", 403);
  } else {
    campusId = url.searchParams.get("campusId") || null;
  }

  const admin = createSupabaseAdminClient();
  const { data, error } = await admin.from("platform_settings").select("value").eq("key", keyFor(schoolId, campusId)).maybeSingle();
  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205") return apiOk({ ptms: [], migrationRequired: true });
    return apiError(error.message, 500);
  }
  return apiOk({ ptms: Array.isArray(data?.value) ? data.value : [] });
}

export async function PUT(request: Request) {
  const guard = await requireApiAuth({ allowedRoles: ["admin"], allowMockRead: false, requireWritable: true });
  if (!guard.ok) return guard.response;

  const schoolId = guard.profile.school_id;
  const campusId = guard.profile.campus_id;
  if (!schoolId || !campusId) return apiError("Campus scope missing.", 403);

  const body = await parseJsonBody<{ ptms?: unknown }>(request);
  if (!Array.isArray(body?.ptms)) return apiError("A ptms array is required.", 400);
  if (body.ptms.length > 200) return apiError("Too many meetings (max 200).", 400);

  const clean = body.ptms
    .filter((p): p is Record<string, unknown> => Boolean(p) && typeof p === "object")
    .map((p) => {
      const rawDate = String(p.date ?? "").slice(0, 10);
      return {
        id: String(p.id ?? "").slice(0, 40) || `ptm-${Date.now()}`,
        date: isValidIsoDate(rawDate) ? rawDate : "",
        start: String(p.start ?? "").slice(0, 8),
        end: String(p.end ?? "").slice(0, 8),
        cls: String(p.cls ?? "").slice(0, 60),
        teacher: String(p.teacher ?? "").slice(0, 80),
        sids: Array.isArray(p.sids) ? p.sids.map((s) => String(s).slice(0, 40)).slice(0, 200) : [],
        mode: p.mode === "Online" ? "Online" : "In person",
        venue: String(p.venue ?? "").slice(0, 120),
        link: sanitizeHttpUrl(p.link),
        agenda: String(p.agenda ?? "").slice(0, 1000),
        notes: String(p.notes ?? "").slice(0, 1000),
        status: p.status === "Completed" || p.status === "Cancelled" ? p.status : "Upcoming",
      };
    });

  const admin = createSupabaseAdminClient();
  const { error } = await admin
    .from("platform_settings")
    .upsert({ key: keyFor(schoolId, campusId), value: clean, updated_at: new Date().toISOString() }, { onConflict: "key" });

  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205") {
      return apiError("Platform settings table is missing. Apply supabase/migrations/202612120002_platform_settings.sql.", 503);
    }
    return apiError(error.message, 500);
  }
  return apiOk({ saved: true, ptms: clean });
}
