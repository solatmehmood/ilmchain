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

interface OnboardingEmailPayload {
  schoolName?: unknown;
  recipientName?: unknown;
  roleLabel?: unknown;
  loginUrl?: unknown;
  email?: unknown;
  tempPassword?: unknown;
}

/**
 * Sends the school onboarding email (thank-you message + Principal/Admin credentials).
 * In Supabase mode, requires an authenticated Super Admin session.
 * In mock mode, allowed only in non-production environments for local testing.
 */
export async function POST(request: Request) {
  if (isSupabaseConfigured()) {
    const guard = await requireApiAuth({
      allowedRoles: ["superadmin"],
      allowMockRead: false,
    });
    if (!guard.ok) return guard.response;
  } else if (process.env.NODE_ENV === "production") {
    return apiError("Onboarding email endpoint requires configured authentication.", 403);
  }

  const body = await parseJsonBody<OnboardingEmailPayload>(request);
  if (!body) return apiError("Invalid JSON payload.", 400);

  const schoolName = asTrimmedString(body.schoolName);
  const email = asTrimmedString(body.email).toLowerCase();
  const loginUrl = asTrimmedString(body.loginUrl);
  const tempPassword = asTrimmedString(body.tempPassword);
  const recipientName = asTrimmedString(body.recipientName) || `${schoolName} Principal`;
  const roleLabel = asTrimmedString(body.roleLabel) || "Principal / School Admin";

  if (!schoolName || !isValidEmail(email) || !loginUrl || !tempPassword) {
    return apiError("schoolName, valid email, loginUrl and tempPassword are required.", 400);
  }

  const rendered = renderNotificationTemplate("credentials", schoolName, {
    recipientName,
    roleLabel,
    loginUrl,
    email,
    tempPassword,
  });

  const emailStatus = await sendEmailNotification({
    to: email,
    subject: rendered.subject,
    text: rendered.text,
    html: rendered.html,
  });

  return apiOk({ emailStatus });
}
