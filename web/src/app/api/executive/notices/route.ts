import {
  apiError,
  apiOk,
  isValidIsoDate,
  parseJsonBody,
  requireApiAuth,
} from "@/lib/supabase/apiGuard";

const ALLOWED_AUDIENCES = new Set(["Parents & Staff", "All Staff", "Parents Only", "All", "Parents", "Teachers", "Staff"]);

export async function GET() {
  const guard = await requireApiAuth({
    allowedRoles: ["group", "admin"],
    allowMockRead: true,
  });
  if (!guard.ok) return guard.response;

  if (guard.mode === "mock") {
    return apiOk({
      mode: "mock",
      notices: [
        {
          id: "nt-1",
          title: "Winter Term PTM — All Campuses",
          body: "Parent-Teacher Meetings are scheduled for Saturday 10:00 AM – 1:00 PM.",
          audience: "Parents",
          campus_id: null,
          is_ptm: true,
          event_date: "2026-12-19",
        },
      ],
    });
  }

  const schoolId = guard.profile.school_id;
  if (!schoolId) return apiError("No school scope assigned.", 400);

  let query = guard.supabase
    .from("notices")
    .select("*")
    .eq("school_id", schoolId)
    .order("created_at", { ascending: false })
    .limit(100);

  if (guard.profile.role === "admin") {
    if (!guard.profile.campus_id) {
      return apiError("Campus scope missing.", 403);
    }
    query = query.or(`campus_id.is.null,campus_id.eq.${guard.profile.campus_id}`);
  }

  const { data, error } = await query;

  if (error) return apiError(error.message, 500);
  return apiOk({ mode: "supabase", notices: data ?? [] });
}

interface CreateNoticePayload {
  kind?: "Notice" | "PTM";
  title?: string;
  summary?: string;
  body?: string;
  audience?: string;
  campus_id?: string | null;
  is_ptm?: boolean;
  event_date?: string | null;
}

export async function POST(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["group", "admin"],
    allowMockRead: false,
    requireWritable: true,
  });
  if (!guard.ok) return guard.response;

  const schoolId = guard.profile.school_id;
  if (!schoolId) return apiError("No school scope assigned.", 400);

  const payload = await parseJsonBody<CreateNoticePayload>(request);
  if (!payload) return apiError("Invalid JSON payload.", 400);

  const title = payload.title?.trim() ?? "";
  const summaryText = (payload.summary ?? payload.body ?? "").trim();
  const audience = payload.audience?.trim() || "Parents & Staff";
  const kind = payload.kind === "PTM" || payload.is_ptm ? "PTM" : "Notice";
  const eventDate =
    payload.event_date?.trim() || new Date().toISOString().slice(0, 10);

  if (!title || !summaryText) {
    return apiError("Notice title and summary are required.", 400);
  }
  if (!ALLOWED_AUDIENCES.has(audience)) {
    return apiError("Invalid audience. Use Parents & Staff, All Staff, or Parents Only.", 400);
  }
  if (!isValidIsoDate(eventDate)) {
    return apiError("event_date must be YYYY-MM-DD.", 400);
  }

  // Campus Admin is strictly restricted to their own campus_id
  let targetCampusId: string | null = payload.campus_id ?? null;
  if (guard.profile.role === "admin") {
    targetCampusId = guard.profile.campus_id;
    if (!targetCampusId) return apiError("Campus scope missing.", 403);
  } else if (targetCampusId) {
    const { data: campus } = await guard.supabase
      .from("campuses")
      .select("id")
      .eq("id", targetCampusId)
      .eq("school_id", schoolId)
      .single();
    if (!campus) {
      return apiError("Target campus does not belong to your school.", 403);
    }
  }

  const { data, error } = await guard.supabase
    .from("notices")
    .insert({
      school_id: schoolId,
      campus_id: targetCampusId,
      kind,
      title: title.slice(0, 160),
      summary: summaryText.slice(0, 2000),
      audience,
      event_date: eventDate,
      created_by: guard.profile.id,
    })
    .select()
    .single();

  if (error) return apiError(error.message, 500);
  return apiOk({ notice: data }, 201);
}
