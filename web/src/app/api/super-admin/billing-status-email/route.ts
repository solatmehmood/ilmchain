import {
  apiError,
  apiOk,
  asTrimmedString,
  isValidEmail,
  parseJsonBody,
  requireApiAuth,
} from "@/lib/supabase/apiGuard";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import {
  renderNotificationTemplate,
  sendEmailNotification,
} from "@/lib/services/notificationService";
import { sendEmailAndLog } from "@/lib/services/notifyEmail";
import { toDbId } from "@/lib/supabase/idMap";
import { UUID_RE } from "@/lib/supabase/schoolExtras";

interface BillingStatusEmailPayload {
  schoolId?: unknown;
  schoolName?: unknown;
  email?: unknown;
  previousStatus?: unknown;
  newStatus?: unknown;
  summary?: unknown;
  loginUrl?: unknown;
}

/**
 * Notifies the school principal by email whenever Super Admin changes the school's billing status.
 * In Supabase mode, requires an authenticated Super Admin session and audits into notification_logs.
 * In mock mode, allowed only in non-production environments for local testing.
 */
export async function POST(request: Request) {
  const supabaseMode = isSupabaseConfigured();
  if (supabaseMode) {
    const guard = await requireApiAuth({
      allowedRoles: ["superadmin"],
      allowMockRead: false,
    });
    if (!guard.ok) return guard.response;
  } else if (process.env.NODE_ENV === "production") {
    return apiError("Billing status email endpoint requires configured authentication.", 403);
  }

  const body = await parseJsonBody<BillingStatusEmailPayload>(request);
  if (!body) return apiError("Invalid JSON payload.", 400);

  const schoolName = asTrimmedString(body.schoolName);
  const email = asTrimmedString(body.email).toLowerCase();
  const previousStatus = asTrimmedString(body.previousStatus);
  const newStatus = asTrimmedString(body.newStatus);
  const summary = asTrimmedString(body.summary);
  const loginUrl = asTrimmedString(body.loginUrl) || "https://ilmchain.com/login";
  const rawSchoolId = asTrimmedString(body.schoolId);

  if (!schoolName || !isValidEmail(email) || !newStatus) {
    return apiError("schoolName, valid email, and newStatus are required.", 400);
  }

  const payload = {
    previousStatus: previousStatus || "Previous",
    newStatus,
    summary: summary || "Your school billing status has been updated.",
    loginUrl,
  };

  if (supabaseMode) {
    const mappedId = rawSchoolId ? String(toDbId(rawSchoolId) ?? rawSchoolId) : "";
    const emailStatus = await sendEmailAndLog({
      to: email,
      eventType: "billing_status",
      schoolId: UUID_RE.test(mappedId) ? mappedId : null,
      schoolName,
      payload,
    });
    return apiOk({ emailStatus });
  }

  const rendered = renderNotificationTemplate("billing_status", schoolName, payload);
  const emailStatus = await sendEmailNotification({
    to: email,
    subject: rendered.subject,
    text: rendered.text,
    html: rendered.html,
  });
  return apiOk({ emailStatus });
}
