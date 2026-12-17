import {
  apiError,
  apiOk,
  parseJsonBody,
  requireApiAuth,
} from "@/lib/supabase/apiGuard";

const ALLOWED_ISSUE_TYPES = new Set(["Complaint", "Suggestion", "Feedback"]);

export async function GET() {
  const guard = await requireApiAuth({
    allowedRoles: ["parent", "teacher"],
    allowMockRead: true,
  });
  if (!guard.ok) return guard.response;

  if (guard.mode === "mock") {
    return apiOk({
      mode: "mock",
      issues: [
        {
          id: "iss-p1",
          type: "Feedback",
          subject: "Math Homework Clarity",
          detail: "Weekly worksheets have been very helpful.",
          status: "Resolved",
          official_response: "Thank you for the positive feedback!",
        },
      ],
    });
  }

  const schoolId = guard.profile.school_id;
  if (!schoolId) return apiError("No school scope assigned.", 400);

  // Strictly return ONLY issues reported by auth.uid()
  const { data, error } = await guard.supabase
    .from("issues")
    .select("id, type, subject, detail, status, official_response, created_at, updated_at")
    .eq("school_id", schoolId)
    .eq("reporter_id", guard.profile.id)
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) return apiError(error.message, 500);
  return apiOk({ mode: "supabase", issues: data ?? [] });
}

interface SubmitFeedbackPayload {
  type?: "Complaint" | "Suggestion" | "Feedback";
  subject?: string;
  detail?: string;
}

export async function POST(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["parent", "teacher"],
    allowMockRead: false,
    requireWritable: true,
    feature: "complaints",
  });
  if (!guard.ok) return guard.response;

  const schoolId = guard.profile.school_id;
  const campusId = guard.profile.campus_id;
  if (!schoolId || !campusId) return apiError("Campus scope missing.", 403);

  const body = await parseJsonBody<SubmitFeedbackPayload>(request);
  if (!body) return apiError("Invalid JSON payload.", 400);

  const type = body.type ?? "Feedback";
  const subject = body.subject?.trim() ?? "";
  const detail = body.detail?.trim() ?? "";

  if (!ALLOWED_ISSUE_TYPES.has(type)) {
    return apiError("type must be Complaint, Suggestion, or Feedback.", 400);
  }
  if (!subject || !detail) {
    return apiError("subject and detail are required.", 400);
  }

  const { data, error } = await guard.supabase
    .from("issues")
    .insert({
      school_id: schoolId,
      campus_id: campusId,
      type,
      subject: subject.slice(0, 160),
      detail: detail.slice(0, 2000),
      reporter_id: guard.profile.id,
      reporter_name: guard.profile.full_name,
      reporter_role: guard.profile.role,
      status: "Open",
      official_response: "",
    })
    .select("id, type, subject, detail, status, official_response, created_at")
    .single();

  if (error) return apiError(error.message, 500);
  return apiOk({ issue: data }, 201);
}
