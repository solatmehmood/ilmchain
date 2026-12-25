import { oversightOff } from "@/lib/supabase/schoolFeatures";
import { appDate } from "@/lib/config/demoDate";
import {
  apiError,
  apiOk,
  asTrimmedString,
  isValidIsoDate,
  parseJsonBody,
  requireApiAuth,
} from "@/lib/supabase/apiGuard";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { sendEmailBatch } from "@/lib/services/notifyEmail";
import { UUID_RE } from "@/lib/supabase/schoolExtras";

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

  if (guard.profile.role === "group" && (await oversightOff(guard.supabase, schoolId, guard.profile.offModules))) return apiOk({ mode: "supabase", notices: [] });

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
  /** Email the audience (default true). */
  notify?: boolean;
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

  const title = asTrimmedString(payload.title);
  const summaryText = asTrimmedString(payload.summary ?? payload.body);
  const audience = asTrimmedString(payload.audience) || "Parents & Staff";
  const kind = payload.kind === "PTM" || payload.is_ptm ? "PTM" : "Notice";
  const eventDate =
    asTrimmedString(payload.event_date) || appDate();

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
  if (targetCampusId !== null && (typeof targetCampusId !== "string" || !UUID_RE.test(targetCampusId))) {
    return apiError("campus_id is not valid.", 400);
  }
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

  // Email the audience (best effort). Without a provider key every send is recorded as "queued".
  const emailEnabled = payload.notify !== false;
  const wantsStaff =
    emailEnabled &&
    (audience === "Parents & Staff" || audience === "All Staff" || audience === "Staff" || audience === "Teachers" || audience === "All");
  const wantsParents =
    emailEnabled &&
    (audience === "Parents & Staff" || audience === "Parents Only" || audience === "Parents" || audience === "All");
  const admin = createSupabaseAdminClient();
  const recipients: string[] = [];

  if (wantsStaff) {
    let q = admin
      .from("profiles")
      .select("email")
      .eq("school_id", schoolId)
      .eq("is_active", true)
      .in("role", ["group", "admin", "accountant", "teacher"]);
    if (targetCampusId) q = q.or(`campus_id.eq.${targetCampusId},campus_id.is.null`);
    const { data: staffRows } = await q;
    for (const r of staffRows ?? []) if (r.email) recipients.push(r.email);
  }
  if (wantsParents) {
    let q = admin
      .from("students")
      .select("guardian_email")
      .eq("school_id", schoolId)
      .eq("is_active", true)
      .not("guardian_email", "is", null);
    if (targetCampusId) q = q.eq("campus_id", targetCampusId);
    const { data: studentRows } = await q;
    for (const r of studentRows ?? []) if (r.guardian_email) recipients.push(r.guardian_email);
  }

  const { data: schoolRow } = await admin.from("schools").select("name").eq("id", schoolId).single();
  const delivery = await sendEmailBatch({
    recipients,
    eventType: "event_notice",
    schoolId,
    campusId: targetCampusId,
    schoolName: schoolRow?.name ?? "Ilmchain School",
    payload: { title, summary: summaryText, eventDate },
  });

  return apiOk({ notice: data, delivery }, 201);
}
