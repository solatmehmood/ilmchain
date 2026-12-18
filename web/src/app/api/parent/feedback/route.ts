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

  // Module switched off by the Super Admin: nothing to list.
  const { data: sch } = await guard.supabase.from("schools").select("features").eq("id", schoolId).maybeSingle();
  if ((sch?.features as Record<string, unknown> | null)?.complaints === false) return apiOk({ mode: "supabase", issues: [] });

  // Strictly return ONLY issues reported by auth.uid()
  const { data, error } = await guard.supabase
    .from("issues")
    .select("id, type, subject, detail, category, about_student_id, status, official_response, created_at, updated_at")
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
  category?: string;
  aboutStudentId?: string | null;
}

const FEEDBACK_SUBJECT_MAX = 160;
const FEEDBACK_DETAIL_MAX = 2000;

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
  if (typeof body.subject !== "string" || typeof body.detail !== "string") {
    return apiError("subject and detail are required.", 400);
  }
  const subject = body.subject.trim();
  const detail = body.detail.trim();

  if (!ALLOWED_ISSUE_TYPES.has(type)) {
    return apiError("type must be Complaint, Suggestion or Feedback.", 400);
  }
  if (!subject || !detail) {
    return apiError("subject and detail are required.", 400);
  }

  if (subject.length > FEEDBACK_SUBJECT_MAX) return apiError(`Subject must be ${FEEDBACK_SUBJECT_MAX} characters or fewer.`, 400);
  if (detail.length > FEEDBACK_DETAIL_MAX) return apiError(`Details must be ${FEEDBACK_DETAIL_MAX} characters or fewer.`, 400);
  const category = typeof body.category === "string" ? body.category.trim().slice(0, 60) : "";

  // "About" child must be one of this parent's own linked children.
  let aboutStudentId: string | null = null;
  if (body.aboutStudentId) {
    if (guard.profile.role !== "parent") return apiError("Only a parent can pick a child.", 400);
    const { data: link } = await guard.supabase.from("parent_students").select("student_id").eq("parent_id", guard.profile.id).eq("school_id", schoolId).eq("student_id", String(body.aboutStudentId)).maybeSingle();
    if (!link) return apiError("Forbidden: student is not linked to your parent account.", 403);
    aboutStudentId = link.student_id;
  }

  const { data, error } = await guard.supabase
    .from("issues")
    .insert({
      school_id: schoolId,
      campus_id: campusId,
      type,
      subject,
      detail,
      category: category || null,
      about_student_id: aboutStudentId,
      reporter_id: guard.profile.id,
      reporter_name: guard.profile.full_name,
      reporter_role: guard.profile.role,
      status: "Open",
      official_response: "",
    })
    .select("id, type, subject, detail, category, about_student_id, status, official_response, created_at")
    .single();

  if (error) return apiError(error.message, 500);
  return apiOk({ issue: data }, 201);
}
