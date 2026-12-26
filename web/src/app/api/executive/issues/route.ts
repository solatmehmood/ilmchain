import {
  apiError,
  apiOk,
  parseJsonBody,
  requireApiAuth,
} from "@/lib/supabase/apiGuard";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { sendEmailAndLog } from "@/lib/services/notifyEmail";
import { UUID_RE } from "@/lib/supabase/schoolExtras";

const ALLOWED_ISSUE_STATUSES = new Set(["Open", "In Review", "Resolved"]);

export async function GET(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["group", "admin"],
    allowMockRead: true,
  });
  if (!guard.ok) return guard.response;

  const url = new URL(request.url);
  const statusFilter = url.searchParams.get("status");
  const campusId = url.searchParams.get("campusId");

  if (guard.mode === "mock") {
    let mockIssues = [
      {
        id: "iss-1",
        campus_id: "cmp-1",
        type: "Complaint",
        subject: "School Van Delay on Route B",
        detail: "Morning pickup was 15 minutes late twice this week.",
        status: "Open",
        response: "",
      },
    ];
    if (statusFilter) mockIssues = mockIssues.filter((i) => i.status === statusFilter);
    if (campusId) mockIssues = mockIssues.filter((i) => i.campus_id === campusId);
    return apiOk({ mode: "mock", issues: mockIssues });
  }

  const schoolId = guard.profile.school_id;
  if (!schoolId) return apiError("No school scope assigned.", 400);

  if (guard.profile.offModules.includes("complaints")) return apiOk({ mode: "supabase", issues: [] });
  if (campusId && !UUID_RE.test(campusId)) return apiError("campusId is not valid.", 400);

  let query = guard.supabase
    .from("issues")
    .select("*")
    .eq("school_id", schoolId)
    .order("created_at", { ascending: false })
    .limit(100);

  if (guard.profile.role === "admin") {
    if (!guard.profile.campus_id) {
      return apiError("Campus scope missing.", 403);
    }
    query = query.eq("campus_id", guard.profile.campus_id);
  } else if (campusId) {
    query = query.eq("campus_id", campusId);
  }

  if (statusFilter && ALLOWED_ISSUE_STATUSES.has(statusFilter)) {
    query = query.eq("status", statusFilter);
  }

  const { data, error } = await query;
  if (error) return apiError(error.message, 500);
  return apiOk({ mode: "supabase", issues: data ?? [] });
}

interface UpdateIssuePayload {
  id?: string;
  status?: "Open" | "In Review" | "Resolved";
  official_response?: string;
  response?: string;
  /** Email the response to the reporter (default true). */
  notify?: boolean;
}

export async function PATCH(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["group", "admin"],
    allowMockRead: false,
    requireWritable: true,
  });
  if (!guard.ok) return guard.response;

  const schoolId = guard.profile.school_id;
  if (!schoolId) return apiError("No school scope assigned.", 400);

  const body = await parseJsonBody<UpdateIssuePayload>(request);
  if (!body?.id) return apiError("Issue id is required.", 400);
  if (typeof body.id !== "string" || !UUID_RE.test(body.id)) return apiError("Issue id is not valid.", 400);
  if (guard.profile.offModules.includes("complaints")) return apiError("Complaints And Feedback is turned off for this school.", 403);

  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (body.status !== undefined) {
    if (!ALLOWED_ISSUE_STATUSES.has(body.status)) {
      return apiError("Invalid status. Use Open, In Review, or Resolved.", 400);
    }
    patch.status = body.status;
  }
  const nextResponse =
    body.official_response !== undefined ? body.official_response : body.response;
  if (typeof nextResponse === "string") {
    patch.official_response = nextResponse.trim().slice(0, 2000);
  }

  const { data: current } = await guard.supabase.from("issues").select("status, official_response").eq("id", body.id).eq("school_id", schoolId).maybeSingle();
  // A resolved issue is closed to the School Admin.
  if (guard.profile.role === "admin" && current?.status === "Resolved") return apiError("This issue is resolved and can no longer be changed.", 409);
  // A status change that resends the same text keeps the original author.
  if (patch.official_response && patch.official_response !== current?.official_response) {
    patch.responded_by_name = guard.profile.full_name;
    patch.responded_by_role = guard.profile.role === "group" ? "School Owner" : "School Admin";
    patch.responded_at = new Date().toISOString();
  }

  let query = guard.supabase
    .from("issues")
    .update(patch)
    .eq("id", body.id)
    .eq("school_id", schoolId);

  if (guard.profile.role === "admin") {
    if (!guard.profile.campus_id) {
      return apiError("Campus scope missing.", 403);
    }
    query = query.eq("campus_id", guard.profile.campus_id);
  }

  const { data, error } = await query.select().single();
  if (error) return apiError(error.code === "PGRST116" ? "Issue not found." : "Could not update the issue.", 400);

  // Email the reporter when there is an account email for them (best effort).
  let emailStatus: Awaited<ReturnType<typeof sendEmailAndLog>> | null = null;
  const responseText = typeof nextResponse === "string" ? nextResponse.trim() : data.official_response;
  if (body.notify !== false && data.reporter_id && responseText) {
    const admin = createSupabaseAdminClient();
    const [{ data: reporter }, { data: schoolRow }] = await Promise.all([
      admin.from("profiles").select("email").eq("id", data.reporter_id).maybeSingle(),
      admin.from("schools").select("name").eq("id", schoolId).single(),
    ]);
    if (reporter?.email) {
      emailStatus = await sendEmailAndLog({
        to: reporter.email,
        eventType: "issue_reply",
        schoolId,
        campusId: data.campus_id,
        schoolName: schoolRow?.name ?? "Ilmchain School",
        payload: {
          issueId: data.id,
          issueSubject: data.subject,
          status: data.status,
          response: responseText,
        },
      });
    }
  }

  return apiOk({ issue: data, emailStatus });
}
