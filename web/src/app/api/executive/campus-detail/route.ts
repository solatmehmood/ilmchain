import { currentSessionId } from "@/lib/supabase/currentSession";
import { apiError, apiOk, fetchAllRows, requireApiAuth } from "@/lib/supabase/apiGuard";
import { getAppToday } from "@/lib/config/demoDate";
import { UUID_RE } from "@/lib/supabase/schoolExtras";

/** Read-only records behind the Executive campus sub-pages: students, today's diary, online classes. */
export async function GET(request: Request) {
  const guard = await requireApiAuth({ allowedRoles: ["group"], allowMockRead: true });
  if (!guard.ok) return guard.response;
  if (guard.mode === "mock") return apiOk({ mode: "mock", students: [], diary: [], online: [] });

  const schoolId = guard.profile.school_id;
  if (!schoolId) return apiError("No school scope assigned.", 400);
  const campusId = new URL(request.url).searchParams.get("campusId") ?? "";
  if (!UUID_RE.test(campusId)) return apiError("campusId is not valid.", 400);

  const db = guard.supabase;
  const { data: campus } = await db.from("campuses").select("id").eq("id", campusId).eq("school_id", schoolId).maybeSingle();
  if (!campus) return apiError("Campus not found for your school.", 404);

  const sessionId = (await currentSessionId(db, schoolId)) ?? "00000000-0000-0000-0000-000000000000";

  const [students, diary, online] = await Promise.all([
    fetchAllRows((from, to) =>
      db.from("students")
        .select("id, admission_no, full_name, class_name, guardian_name")
        .eq("school_id", schoolId).eq("campus_id", campusId).eq("is_active", true)
        .order("class_name").order("roll_no").order("id").range(from, to)
    ),
    db.from("diary_entries")
      .select("id, class_name, subject, title, created_at, posted_by")
      .eq("school_id", schoolId).eq("campus_id", campusId).eq("session_id", sessionId).eq("entry_date", getAppToday())
      .order("created_at", { ascending: false }).limit(200),
    db.from("online_classes")
      .select("id, class_name, subject, class_date, class_time, platform, attendees_count, status")
      .eq("school_id", schoolId).eq("campus_id", campusId).eq("session_id", sessionId)
      .order("class_date", { ascending: false }).limit(50),
  ]);
  const err = students.error || diary.error || online.error;
  if (err) return apiError("Could not load campus records.", 500);

  const posters = [...new Set((diary.data ?? []).map((d) => d.posted_by).filter((x): x is string => !!x))];
  const names = new Map<string, string>();
  if (posters.length) {
    const { data } = await db.from("profiles").select("id, full_name").eq("school_id", schoolId).in("id", posters);
    for (const p of data ?? []) names.set(p.id, p.full_name);
  }

  return apiOk({
    mode: "supabase",
    students: students.data ?? [],
    diary: (diary.data ?? []).map(({ posted_by, ...d }) => ({ ...d, teacher: (posted_by && names.get(posted_by)) || "" })),
    online: online.data ?? [],
  });
}
