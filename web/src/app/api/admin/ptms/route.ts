import { schoolModuleOn } from "@/lib/supabase/schoolFeatures";
import { apiError, apiOk, isValidIsoDate, parseJsonBody, requireApiAuth } from "@/lib/supabase/apiGuard";
import { fromDbId } from "@/lib/supabase/idMap";
import { currentSessionId } from "@/lib/supabase/currentSession";
import { teacherClassNames } from "@/lib/supabase/teacherScope";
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

type Ptm = { id: string; cls: string; teacher: string; sids: string[]; teacherId?: string; mine?: boolean } & Record<string, unknown>;

/** A teacher receives only meetings of their own classes, whole-campus ones and their own. */
const seenBy = (classes: string[]) => (p: Ptm) => p.cls === "All classes" || classes.includes(p.cls) || Boolean(p.mine);

/** Which account each meeting's teacher name means: two teachers may share a name. */
async function teacherIds(schoolId: string, campusId: string | null) {
  const admin = createSupabaseAdminClient();
  const sessionId = await currentSessionId(admin, schoolId);
  let people = admin.from("profiles").select("id, full_name").eq("school_id", schoolId).eq("role", "teacher");
  if (campusId) people = people.eq("campus_id", campusId);
  const [{ data: teachers, error }, { data: classes, error: classError }] = await Promise.all([
    people,
    admin.from("classes_sections").select("grade, section, teacher_id").eq("school_id", schoolId).eq("session_id", sessionId ?? "00000000-0000-0000-0000-000000000000"),
  ]);
  if (error || classError) throw new Error("teacher lookup failed");
  return (p: { teacher: string; cls: string; teacherId?: string }) => {
    const named = (teachers ?? []).filter((t) => t.full_name === p.teacher);
    if (named.some((t) => t.id === p.teacherId)) return p.teacherId as string;
    if (named.length < 2) return named[0]?.id as string | undefined;
    const lead = (classes ?? []).find((c) => `${c.grade}-${c.section}` === p.cls)?.teacher_id;
    return named.find((t) => t.id === lead)?.id as string | undefined;
  };
}

export async function GET(request: Request) {
  const guard = await requireApiAuth({ allowedRoles: ["admin", "group", "teacher", "parent"], allowMockRead: true });
  if (!guard.ok) return guard.response;

  if (guard.mode === "mock") return apiOk({ mode: "mock", ptms: [] });
  if (guard.profile.offModules.includes("ptm")) return apiOk({ ptms: [] });

  const schoolId = guard.profile.school_id;
  if (!schoolId) return apiError("No school scope assigned.", 400);

  const url = new URL(request.url);
  let campusId: string | null = guard.profile.campus_id;
  if (guard.profile.role === "parent") return parentMeetings(guard.profile.id, schoolId);
  if (guard.profile.role === "admin" || guard.profile.role === "teacher") {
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
  const stored = (Array.isArray(data?.value) ? data.value : []) as Ptm[];
  if (guard.profile.role !== "teacher") return apiOk({ ptms: stored });
  const idOf = await teacherIds(schoolId, campusId);
  const classes = await teacherClassNames(guard.supabase, guard.profile, await currentSessionId(guard.supabase, schoolId));
  return apiOk({ ptms: stored.map((p) => ({ ...p, mine: idOf(p) === guard.profile.id })).filter(seenBy(classes)) });
}

/** Only the meetings that concern the signed-in parent's own children, without other families' ids. */
async function parentMeetings(parentId: string, schoolId: string) {
  const admin = createSupabaseAdminClient();
  const { data: links, error } = await admin.from("parent_students").select("student_id").eq("parent_id", parentId).eq("school_id", schoolId);
  if (error) return apiError("Could not load meetings.", 500);
  const ids = (links ?? []).map((l) => l.student_id as string);
  if (!ids.length) return apiOk({ ptms: [] });
  const { data: kids, error: kidErr } = await admin.from("students").select("id, admission_no, campus_id, class_name").eq("school_id", schoolId).in("id", ids);
  if (kidErr) return apiError("Could not load meetings.", 500);

  const ptms: Ptm[] = [];
  for (const campusId of new Set((kids ?? []).map((k) => k.campus_id as string))) {
    const here = (kids ?? []).filter((k) => k.campus_id === campusId);
    // Meetings store students by admission number (older rows: row id); the parent portal matches children by admission number.
    const own = new Map(here.flatMap((k) => [k.id as string, fromDbId(k.id) ?? "", k.admission_no as string].filter(Boolean).map((key) => [key, k.admission_no as string] as const)));
    const { data } = await admin.from("platform_settings").select("value").eq("key", keyFor(schoolId, campusId)).maybeSingle();
    for (const p of (Array.isArray(data?.value) ? data.value : []) as Ptm[]) {
      const mine = [...new Set(p.sids.flatMap((s) => own.get(s) ?? []))];
      if (p.sids.length ? mine.length : p.cls === "All classes" || here.some((k) => k.class_name === p.cls)) ptms.push({ ...p, sids: mine });
    }
  }
  return apiOk({ ptms });
}

export async function PUT(request: Request) {
  const guard = await requireApiAuth({ allowedRoles: ["admin", "teacher"], allowMockRead: false, requireWritable: true, feature: "ptm" });
  if (!guard.ok) return guard.response;

  const schoolId = guard.profile.school_id;
  const campusId = guard.profile.campus_id;
  if (!schoolId || !campusId) return apiError("Campus scope missing.", 403);
  if (!(await schoolModuleOn(guard.supabase, schoolId, "ptm"))) return apiError("Parent Meetings is turned off for this school.", 403);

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
        teacherId: String(p.teacherId ?? "").slice(0, 40) || undefined,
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
  const idOf = await teacherIds(schoolId, campusId);
  let value = clean.map((p) => ({ ...p, teacherId: idOf(p) }));
  let classes: string[] = [];
  if (guard.profile.role === "teacher") {
    // A teacher may only add or change their own meetings; everyone else's stay as stored.
    const me = guard.profile.full_name;
    const { data, error: readErr } = await admin.from("platform_settings").select("value").eq("key", keyFor(schoolId, campusId)).maybeSingle();
    if (readErr) return apiError("Could not save the meeting.", 500);
    const stored = (Array.isArray(data?.value) ? data.value : []) as typeof clean;
    const isMine = (p: (typeof clean)[number]) => p.teacher === me && idOf(p) === guard.profile.id;
    const others = stored.filter((p) => !isMine(p));
    const taken = new Set(others.map((p) => p.id));
    // A meeting they already own, or a new one under their name.
    const sessionId = await currentSessionId(guard.supabase, schoolId);
    classes = await teacherClassNames(guard.supabase, guard.profile, sessionId);
    // A new id may match a meeting this teacher was never sent: give it the next free number instead of dropping it.
    const hidden = new Set(others.filter((p) => !seenBy(classes)(p)).map((p) => p.id));
    let last = Math.max(300, ...[...stored, ...clean].map((p) => Number(p.id.slice(4)) || 0));
    const own = clean
      .filter((p) => p.teacher === me && (!taken.has(p.id) || hidden.has(p.id)))
      .map((p) => ({ ...p, id: hidden.has(p.id) ? `PTM-${++last}` : p.id, teacherId: guard.profile.id }));
    // Families of other classes must never receive a teacher's invitation.
    const before = new Set(stored.map((p) => JSON.stringify([p.id, p.cls, p.sids])));
    const changed = own.filter((p) => !before.has(JSON.stringify([p.id, p.cls, p.sids])));
    if (changed.length) {
      const { data: kids, error: kidErr } = classes.length ? await admin.from("students").select("id, admission_no").eq("school_id", schoolId).eq("campus_id", campusId).in("class_name", classes).limit(1000) : { data: [], error: null };
      if (kidErr) return apiError("Could not save the meeting.", 500);
      const allowed = new Set((kids ?? []).flatMap((k) => [k.id as string, k.admission_no as string, fromDbId(k.id as string) ?? ""]));
      if (changed.some((p) => !classes.includes(p.cls) || p.sids.some((s) => !allowed.has(s)))) return apiError("You can only invite families of your own class.", 403);
    }
    value = [...others, ...own];
  }
  const { error } = await admin
    .from("platform_settings")
    .upsert({ key: keyFor(schoolId, campusId), value, updated_at: new Date().toISOString() }, { onConflict: "key" });

  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205") {
      return apiError("Platform settings table is missing. Apply supabase/migrations/202612120002_platform_settings.sql.", 503);
    }
    return apiError(error.message, 500);
  }
  if (guard.profile.role !== "teacher") return apiOk({ saved: true, ptms: value });
  return apiOk({ saved: true, ptms: value.map((p) => ({ ...p, mine: idOf(p) === guard.profile.id })).filter(seenBy(classes)) });
}
