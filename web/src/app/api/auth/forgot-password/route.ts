import {
  apiError,
  apiOk,
  asTrimmedString,
  checkRateLimit,
  isValidEmail,
  parseJsonBody,
} from "@/lib/supabase/apiGuard";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  renderNotificationTemplate,
  sendEmailNotification,
} from "@/lib/services/notificationService";
import { sendEmailAndLog } from "@/lib/services/notifyEmail";

interface ForgotPasswordPayload {
  email?: unknown;
  schoolName?: unknown;
  returnTo?: unknown;
}

export async function POST(request: Request) {
  const body = await parseJsonBody<ForgotPasswordPayload>(request);
  if (!body) return apiError("Invalid JSON payload.", 400);

  const email = asTrimmedString(body.email).toLowerCase();
  const schoolName = asTrimmedString(body.schoolName) || "Ilmchain Platform";
  const returnTo = asTrimmedString(body.returnTo);
  const safeReturn = returnTo.startsWith("/") && !returnTo.startsWith("//") ? returnTo : "/login";

  if (!isValidEmail(email)) {
    return apiError("Please enter a valid email address.", 400);
  }

  const clientIp =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip")?.trim() ||
    "unknown";
  const WINDOW_MS = 15 * 60 * 1000;
  if (
    !checkRateLimit(`forgot:ip:${clientIp}`, 8, WINDOW_MS) ||
    !checkRateLimit(`forgot:email:${email}`, 3, WINDOW_MS)
  ) {
    return apiError(
      "Too many password reset requests. Please wait a few minutes before trying again.",
      429
    );
  }

  const configuredBase = process.env.NEXT_PUBLIC_APP_URL?.trim();
  const reqOrigin = request.headers.get("origin")?.trim() || "";
  const isLocalDevOrigin = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(reqOrigin);
  const origin = configuredBase || (isLocalDevOrigin ? reqOrigin : "https://ilmchain.com");
  const resetRedirect = `${origin.replace(/\/$/, "")}/reset-password?from=${encodeURIComponent(safeReturn)}`;

  if (isSupabaseConfigured()) {
    try {
      const admin = createSupabaseAdminClient();
      const { data, error } = await admin.auth.admin.generateLink({
        type: "recovery",
        email,
        options: { redirectTo: resetRedirect },
      });

      // Avoid account enumeration: always return ok: true even if email is not registered.
      if (error || !data?.properties?.hashed_token) {
        return apiOk({ sent: true });
      }

      const emailStatus = await sendEmailAndLog({
        to: email,
        eventType: "password_reset",
        schoolId: null,
        schoolName,
        // Our page verifies the token itself: action_link returns a hash session the PKCE browser client rejects.
        payload: { resetUrl: `${resetRedirect}&token_hash=${data.properties.hashed_token}` },
      });

      if (emailStatus.status === "failed") {
        return apiError(emailStatus.error || "Could not send password reset email.", 502);
      }

      return apiOk({ sent: true, emailStatus });
    } catch (err) {
      return apiError(
        err instanceof Error ? err.message : "Could not process password reset request.",
        500
      );
    }
  }

  // Local mock mode: send a real email if Brevo/Resend is configured so the flow can be tested end-to-end.
  const demoResetUrl = `${resetRedirect}&email=${encodeURIComponent(email)}&mode=demo`;
  const rendered = renderNotificationTemplate("password_reset", schoolName, {
    resetUrl: demoResetUrl,
  });
  const emailStatus = await sendEmailNotification({
    to: email,
    subject: rendered.subject,
    text: rendered.text,
    html: rendered.html,
  });

  if (emailStatus.status === "failed") {
    return apiError(emailStatus.error || "Could not send password reset email.", 502);
  }

  return apiOk({ sent: true, emailStatus });
}
