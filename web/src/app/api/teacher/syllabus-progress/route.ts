import { apiError, apiOk, asTrimmedString, isUuid, isValidIsoDate, parseJsonBody, requireApiAuth } from "@/lib/supabase/apiGuard";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getAppToday } from "@/lib/config/demoDate";
import { scheduleDbError } from "@/lib/supabase/scheduleServer";

/** Tick / untick a syllabus topic as covered. Row-level security limits a teacher to topics of their own class subjects. */
export async function POST(request: Request) {
  const guard = await requireApiAuth({ allowedRoles: ["teacher", "admin"], requireWritable: true, feature: "syllabus" });
  if (!guard.ok) return guard.response;
  const body = await parseJsonBody<{ topicId?: string; coveredOn?: string; note?: string }>(request);
  if (!body || !isUuid(body.topicId)) return apiError("topicId is required.", 400);
  const coveredOn = body.coveredOn ?? getAppToday();
  if (!isValidIsoDate(coveredOn)) return apiError("coveredOn must be YYYY-MM-DD.", 400);
  if (coveredOn > getAppToday()) return apiError("A topic cannot be covered on a future date.", 400);

  const { error } = await guard.supabase
    .from("topic_progress")
    .upsert({ topic_id: body.topicId, covered_on: coveredOn, covered_by: guard.profile.id }, { onConflict: "topic_id" });
  if (error) return /row-level security/i.test(error.message) ? apiError("You can only update topics of subjects assigned to you.", 403) : scheduleDbError(error.message);
  // Signed-in users cannot read the note column, so it is written after the row policy has accepted the tick.
  const { error: noteErr } = await createSupabaseAdminClient().from("topic_progress").update({ note: asTrimmedString(body.note).slice(0, 300) || null }).eq("topic_id", body.topicId);
  if (noteErr) return apiError("Marked as covered, but the note could not be saved.", 500);
  return apiOk({});
}

export async function DELETE(request: Request) {
  const guard = await requireApiAuth({ allowedRoles: ["teacher", "admin"], requireWritable: true, feature: "syllabus" });
  if (!guard.ok) return guard.response;
  const topicId = new URL(request.url).searchParams.get("topicId");
  if (!isUuid(topicId)) return apiError("topicId is required.", 400);
  const { error, count } = await guard.supabase.from("topic_progress").delete({ count: "exact" }).eq("topic_id", topicId as string);
  if (error) return scheduleDbError(error.message);
  if (!count) return apiError("Nothing to untick, or it is not yours to change.", 403);
  return apiOk({});
}
