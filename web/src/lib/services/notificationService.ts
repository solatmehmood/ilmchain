import { appDate } from "@/lib/config/demoDate";
import { isDryRunRecipient } from "@/lib/supabase/emailDryRun";

export type NotificationChannel = "email" | "whatsapp";

export type NotificationEventType =
  | "credentials"
  | "billing_status"
  | "billing_reminder"
  | "billing_due"
  | "billing_overdue"
  | "billing_locked"
  | "password_reset"
  | "fee_voucher"
  | "payment_receipt"
  | "overdue_reminder"
  | "meeting_link"
  | "event_notice"
  | "absence_alert"
  | "issue_reply";

export const ALLOWED_NOTIFICATION_EVENTS = new Set<NotificationEventType>([
  "credentials",
  "billing_status",
  "password_reset",
  "fee_voucher",
  "payment_receipt",
  "overdue_reminder",
  "meeting_link",
  "event_notice",
  "absence_alert",
  "issue_reply",
]);

export interface SchoolWhatsAppConfig {
  enabled?: boolean;
  phone_number_id?: string | null;
  business_account_id?: string | null;
  access_token?: string | null;
}

export interface RenderedNotification {
  subject: string;
  text: string;
  html: string;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function str(payload: Record<string, unknown>, key: string, fallback = ""): string {
  const val = payload[key];
  return typeof val === "string" || typeof val === "number"
    ? String(val).trim()
    : fallback;
}

/**
 * Normalizes a Pakistani or international phone string into E.164 digits-only
 * suitable for Meta WhatsApp Cloud API and `https://wa.me/<digits>`.
 */
export function normalizeWhatsAppPhone(raw: string): string | null {
  const digits = raw.replace(/[^\d]/g, "");
  if (digits.length < 10 || digits.length > 15) return null;
  // Convert local Pakistani 03xxxxxxxxx to 923xxxxxxxxx
  if (digits.startsWith("03") && digits.length === 11) {
    return `92${digits.slice(1)}`;
  }
  return digits;
}

export function buildWaMeFallbackUrl(phone: string, text: string): string | null {
  const normalized = normalizeWhatsAppPhone(phone);
  if (!normalized) return null;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`;
}

/**
 * Redacts sensitive fields (e.g. one-time passwords, tokens) before persisting
 * payload metadata in `notification_logs`.
 */
export function redactPayloadForLog(
  payload: Record<string, unknown>
): Record<string, unknown> {
  const safe: Record<string, unknown> = {};
  const SENSITIVE_KEYS = new Set([
    "tempPassword",
    "temp_password",
    "password",
    "access_token",
    "accessToken",
    "token",
  ]);
  for (const [k, v] of Object.entries(payload)) {
    safe[k] = SENSITIVE_KEYS.has(k) ? "[REDACTED]" : v;
  }
  return safe;
}

export function renderNotificationTemplate(
  eventType: NotificationEventType,
  schoolName: string,
  payload: Record<string, unknown>
): RenderedNotification {
  const safeSchool = schoolName || "Ilmchain School";
  let subject = "";
  let text = "";

  switch (eventType) {
    case "credentials": {
      const name = str(payload, "recipientName", "Principal / Admin");
      const role = str(payload, "roleLabel", "Principal / School Admin");
      const loginUrl = str(payload, "loginUrl", "https://ilmchain.com/login");
      const email = str(payload, "email");
      const tempPassword = str(payload, "tempPassword", "(set via portal)");
      subject = `Welcome to Ilmchain — ${safeSchool} Onboarding & Login Credentials`;
      text =
        `Assalam-o-Alaikum ${name},\n\n` +
        `Thank you for choosing Ilmchain! We are delighted to welcome ${safeSchool} to the Ilmchain platform. Your ${role} account has been created and is ready to use.\n\n` +
        `Principal / Admin Login Credentials:\n` +
        `• Portal Login URL: ${loginUrl}\n` +
        `• Email: ${email}\n` +
        `• Temporary Password: ${tempPassword}\n\n` +
        `For your security, please sign in using the link above and change your password on your first login.\n\n` +
        `Thank you for partnering with us,\nThe Ilmchain Team`;
      break;
    }
    case "billing_status": {
      const prevStatus = str(payload, "previousStatus", "Previous");
      const newStatus = str(payload, "newStatus", "Active");
      const summary = str(payload, "summary", "Your school billing status has been updated.");
      const loginUrl = str(payload, "loginUrl", "https://ilmchain.com/login");
      subject = `Billing Status Updated (${newStatus}) — ${safeSchool}`;
      text =
        `Assalam-o-Alaikum,\n\n` +
        `The billing status for ${safeSchool} on Ilmchain has been updated.\n\n` +
        `Previous Status: ${prevStatus}\n` +
        `New Status: ${newStatus}\n` +
        `Details: ${summary}\n` +
        `Portal URL: ${loginUrl}\n\n` +
        `If you have any questions regarding your subscription or billing, please contact Ilmchain Support.\n\n` +
        `Regards,\nThe Ilmchain Team`;
      break;
    }
    case "password_reset": {
      const resetUrl = str(payload, "resetUrl", "https://ilmchain.com/reset-password");
      subject = `Reset Your Password — ${safeSchool}`;
      text =
        `Assalam-o-Alaikum,\n\n` +
        `We received a request to reset your password for ${safeSchool} on Ilmchain.\n\n` +
        `Click the link below to set a new password:\n${resetUrl}\n\n` +
        `This link will expire in 1 hour. If you did not request a password reset, you can safely ignore this email.\n\n` +
        `Regards,\nThe Ilmchain Team`;
      break;
    }
    case "fee_voucher": {
      const student = str(payload, "studentName", "Student");
      const month = str(payload, "billingMonth", "Current Month");
      const amount = str(payload, "amountPKR", "0");
      const dueDate = str(payload, "dueDate", "—");
      const challanNo = str(payload, "challanNo", "");
      subject = `Fee Challan Issued (${month}) — ${student}`;
      text = `${safeSchool}: Monthly fee challan ${challanNo} for ${student} (${month}) is PKR ${amount}. Due date: ${dueDate}.`;
      break;
    }
    case "payment_receipt": {
      const student = str(payload, "studentName", "Student");
      const amount = str(payload, "amountPKR", "0");
      const receiptNo = str(payload, "receiptNo", "");
      const remaining = str(payload, "remainingPKR", "0");
      subject = `Fee Payment Receipt ${receiptNo} — ${student}`;
      text = `${safeSchool}: Payment of PKR ${amount} received for ${student} (Receipt ${receiptNo}). Remaining balance: PKR ${remaining}. Thank you!`;
      break;
    }
    case "overdue_reminder": {
      const student = str(payload, "studentName", "Student");
      const amount = str(payload, "amountPKR", "0");
      const dueDate = str(payload, "dueDate", "—");
      subject = `Fee Overdue Reminder — ${student}`;
      text = `${safeSchool}: Friendly reminder that fee balance of PKR ${amount} for ${student} was due on ${dueDate}. Please clear at your earliest convenience.`;
      break;
    }
    case "meeting_link": {
      const title = str(payload, "title", "Online Session");
      const date = str(payload, "date", "");
      const time = str(payload, "time", "");
      const platform = str(payload, "platform", "Zoom");
      const meetingUrl = str(payload, "meetingUrl", "");
      subject = `${platform} Link: ${title} (${date} ${time})`;
      text = `${safeSchool}: ${title} is scheduled on ${date} at ${time} via ${platform}.\nJoin link: ${meetingUrl}`;
      break;
    }
    case "event_notice": {
      const title = str(payload, "title", "School Notice");
      const summary = str(payload, "summary", "");
      const eventDate = str(payload, "eventDate", "");
      subject = `${safeSchool} Notice: ${title}`;
      text = `${safeSchool} — ${title}${eventDate ? ` (${eventDate})` : ""}\n${summary}`;
      break;
    }
    case "absence_alert": {
      const student = str(payload, "studentName", "Student");
      const attDate = str(payload, "date", appDate());
      subject = `Attendance Alert: ${student} Marked Absent (${attDate})`;
      text = `${safeSchool}: Your child ${student} was marked Absent on ${attDate}. Please contact the campus office if this is unexpected.`;
      break;
    }
    case "issue_reply": {
      const issueId = str(payload, "issueId", "");
      const issueSubject = str(payload, "issueSubject", "your issue");
      const status = str(payload, "status", "In Review");
      const response = str(payload, "response", "");
      subject = `Re: ${issueSubject} — ${safeSchool}`;
      text = `${safeSchool}: Your issue ${issueId} ("${issueSubject}") was updated to ${status}.\n\nResponse:\n${response}`;
      break;
    }
  }

  const FONT = "Arial, Helvetica, sans-serif";
  let bodyHtml = `<p style="font-family:${FONT};font-size:14px;font-style:normal;font-weight:400;line-height:1.6;color:#1E293B;margin:0;white-space:pre-line">${escapeHtml(text)}</p>`;

  if (eventType === "credentials") {
    const name = str(payload, "recipientName", "Principal / Admin");
    const role = str(payload, "roleLabel", "Principal / School Admin");
    const loginUrl = str(payload, "loginUrl", "https://ilmchain.com/login");
    const email = str(payload, "email");
    const tempPassword = str(payload, "tempPassword", "(set via portal)");
    bodyHtml = `
      <p style="font-family:${FONT};font-size:14px;font-style:normal;font-weight:400;line-height:1.6;color:#1E293B;margin:0 0 14px">
        Assalam-o-Alaikum ${escapeHtml(name)},
      </p>
      <p style="font-family:${FONT};font-size:14px;font-style:normal;font-weight:400;line-height:1.6;color:#1E293B;margin:0 0 16px">
        Thank you for choosing <strong>Ilmchain</strong>! We are delighted to welcome <strong>${escapeHtml(safeSchool)}</strong> to the Ilmchain platform. Your ${escapeHtml(role)} account has been created and is ready to use.
      </p>
      <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="border-collapse:collapse;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:8px;margin:0 0 16px">
        <tr>
          <td colspan="2" style="font-family:${FONT};font-size:13px;font-style:normal;font-weight:700;color:#0F172A;padding:12px 16px 8px;border-bottom:1px solid #E2E8F0">
            Principal / Admin Login Credentials
          </td>
        </tr>
        <tr>
          <td style="font-family:${FONT};font-size:13px;font-style:normal;font-weight:600;color:#475569;padding:10px 16px 6px;width:150px">Portal Login URL</td>
          <td style="font-family:${FONT};font-size:13px;font-style:normal;font-weight:400;color:#0F172A;padding:10px 16px 6px"><a href="${escapeHtml(loginUrl)}" style="color:#1D4ED8;text-decoration:underline">${escapeHtml(loginUrl)}</a></td>
        </tr>
        <tr>
          <td style="font-family:${FONT};font-size:13px;font-style:normal;font-weight:600;color:#475569;padding:6px 16px">Email</td>
          <td style="font-family:${FONT};font-size:13px;font-style:normal;font-weight:400;color:#0F172A;padding:6px 16px">${escapeHtml(email)}</td>
        </tr>
        <tr>
          <td style="font-family:${FONT};font-size:13px;font-style:normal;font-weight:600;color:#475569;padding:6px 16px 12px">Temporary Password</td>
          <td style="font-family:${FONT};font-size:13px;font-style:normal;font-weight:700;color:#0F172A;padding:6px 16px 12px">${escapeHtml(tempPassword)}</td>
        </tr>
      </table>
      <p style="font-family:${FONT};font-size:14px;font-style:normal;font-weight:400;line-height:1.6;color:#1E293B;margin:0 0 14px">
        For your security, please sign in using the link above and change your password on your first login.
      </p>
      <p style="font-family:${FONT};font-size:14px;font-style:normal;font-weight:400;line-height:1.6;color:#1E293B;margin:0">
        Thank you for partnering with us,<br />
        <strong>The Ilmchain Team</strong>
      </p>`;
  } else if (eventType === "billing_status") {
    const prevStatus = str(payload, "previousStatus", "Previous");
    const newStatus = str(payload, "newStatus", "Active");
    const summary = str(payload, "summary", "Your school billing status has been updated.");
    const loginUrl = str(payload, "loginUrl", "https://ilmchain.com/login");
    bodyHtml = `
      <p style="font-family:${FONT};font-size:14px;font-style:normal;font-weight:400;line-height:1.6;color:#1E293B;margin:0 0 14px">
        Assalam-o-Alaikum,
      </p>
      <p style="font-family:${FONT};font-size:14px;font-style:normal;font-weight:400;line-height:1.6;color:#1E293B;margin:0 0 16px">
        The subscription billing status for <strong>${escapeHtml(safeSchool)}</strong> on Ilmchain has been updated.
      </p>
      <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="border-collapse:collapse;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:8px;margin:0 0 16px">
        <tr>
          <td colspan="2" style="font-family:${FONT};font-size:13px;font-style:normal;font-weight:700;color:#0F172A;padding:12px 16px 8px;border-bottom:1px solid #E2E8F0">
            Billing Status Summary
          </td>
        </tr>
        <tr>
          <td style="font-family:${FONT};font-size:13px;font-style:normal;font-weight:600;color:#475569;padding:10px 16px 6px;width:150px">Previous Status</td>
          <td style="font-family:${FONT};font-size:13px;font-style:normal;font-weight:400;color:#0F172A;padding:10px 16px 6px">${escapeHtml(prevStatus)}</td>
        </tr>
        <tr>
          <td style="font-family:${FONT};font-size:13px;font-style:normal;font-weight:600;color:#475569;padding:6px 16px">New Status</td>
          <td style="font-family:${FONT};font-size:13px;font-style:normal;font-weight:700;color:#0F172A;padding:6px 16px">${escapeHtml(newStatus)}</td>
        </tr>
        <tr>
          <td style="font-family:${FONT};font-size:13px;font-style:normal;font-weight:600;color:#475569;padding:6px 16px">Details</td>
          <td style="font-family:${FONT};font-size:13px;font-style:normal;font-weight:400;color:#0F172A;padding:6px 16px">${escapeHtml(summary)}</td>
        </tr>
        <tr>
          <td style="font-family:${FONT};font-size:13px;font-style:normal;font-weight:600;color:#475569;padding:6px 16px 12px">Portal URL</td>
          <td style="font-family:${FONT};font-size:13px;font-style:normal;font-weight:400;color:#0F172A;padding:6px 16px 12px"><a href="${escapeHtml(loginUrl)}" style="color:#1D4ED8;text-decoration:underline">${escapeHtml(loginUrl)}</a></td>
        </tr>
      </table>
      <p style="font-family:${FONT};font-size:14px;font-style:normal;font-weight:400;line-height:1.6;color:#1E293B;margin:0 0 14px">
        If you have any questions regarding your subscription or billing, please contact Ilmchain Support.
      </p>
      <p style="font-family:${FONT};font-size:14px;font-style:normal;font-weight:400;line-height:1.6;color:#1E293B;margin:0">
        Regards,<br />
        <strong>The Ilmchain Team</strong>
      </p>`;
  } else if (eventType === "password_reset") {
    const resetUrl = str(payload, "resetUrl", "https://ilmchain.com/reset-password");
    bodyHtml = `
      <p style="font-family:${FONT};font-size:14px;font-style:normal;font-weight:400;line-height:1.6;color:#1E293B;margin:0 0 14px">
        Assalam-o-Alaikum,
      </p>
      <p style="font-family:${FONT};font-size:14px;font-style:normal;font-weight:400;line-height:1.6;color:#1E293B;margin:0 0 18px">
        We received a request to reset your password for <strong>${escapeHtml(safeSchool)}</strong> on Ilmchain. Click the button below to choose a new password:
      </p>
      <div style="margin:0 0 18px">
        <a href="${escapeHtml(resetUrl)}" style="display:inline-block;font-family:${FONT};font-size:14px;font-style:normal;font-weight:700;color:#FFFFFF;background:#162B4D;text-decoration:none;padding:11px 22px;border-radius:8px">
          Reset Password
        </a>
      </div>
      <p style="font-family:${FONT};font-size:13px;font-style:normal;font-weight:400;line-height:1.6;color:#475569;margin:0 0 14px">
        Or copy and paste this link into your browser:<br />
        <a href="${escapeHtml(resetUrl)}" style="color:#1D4ED8;text-decoration:underline;word-break:break-all">${escapeHtml(resetUrl)}</a>
      </p>
      <p style="font-family:${FONT};font-size:13px;font-style:normal;font-weight:400;line-height:1.6;color:#64748B;margin:0 0 14px">
        This link expires in 1 hour. If you did not request a password reset, you can safely ignore this email.
      </p>
      <p style="font-family:${FONT};font-size:14px;font-style:normal;font-weight:400;line-height:1.6;color:#1E293B;margin:0">
        Regards,<br />
        <strong>The Ilmchain Team</strong>
      </p>`;
  }

  const html = `<div style="font-family:${FONT};font-size:14px;font-style:normal;font-weight:400;max-width:560px;margin:0 auto;padding:24px;color:#0F172A;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:10px">
    <div style="font-family:${FONT};font-size:18px;font-style:normal;font-weight:700;color:#162B4D;margin:0 0 16px;padding-bottom:12px;border-bottom:1px solid #E2E8F0">${escapeHtml(safeSchool)}</div>
    ${bodyHtml}
    <hr style="border:none;border-top:1px solid #E2E8F0;margin:20px 0 12px" />
    <div style="font-family:${FONT};font-size:12px;font-style:normal;font-weight:400;color:#64748B">Sent via Ilmchain Campus Platform</div>
  </div>`;

  return { subject, text, html };
}

function parseFromAddress(raw: string): { name: string; email: string; formatted: string } {
  const trimmed = raw.trim().replace(/^["']|["']$/g, "");
  const match = trimmed.match(/^(.*?)\s*<([^>]+)>$/);
  if (match) {
    const name = match[1].trim() || "Ilmchain";
    const email = match[2].trim();
    return { name, email, formatted: `${name} <${email}>` };
  }
  return { name: "Ilmchain", email: trimmed || "no-reply@ilmchain.com", formatted: trimmed || "no-reply@ilmchain.com" };
}

export async function sendEmailNotification(params: {
  to: string;
  subject: string;
  fromName?: string;
  fromEmail?: string;
  replyTo?: string;
  text: string;
  html: string;
}): Promise<{ status: "sent" | "queued" | "failed"; provider: string; error?: string }> {
  if (isDryRunRecipient(params.to)) return { status: "queued", provider: "dry-run", error: "dry-run: not sent" };
  const platform = parseFromAddress(
    process.env.NOTIFY_FROM_EMAIL?.trim() ||
      process.env.EMAIL_FROM?.trim() ||
      "Ilmchain <no-reply@ilmchain.com>"
  );
  const fromName = params.fromName || platform.name;
  const fromEmail = params.fromEmail || platform.email;
  const fromParsed = { name: fromName, email: fromEmail, formatted: `${fromName} <${fromEmail}>` };
  const resendKey = process.env.RESEND_API_KEY?.trim();
  const brevoKey = process.env.BREVO_API_KEY?.trim();

  if (resendKey) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromParsed.formatted,
          to: [params.to],
          ...(params.replyTo ? { reply_to: params.replyTo } : {}),
          subject: params.subject,
          text: params.text,
          html: params.html,
        }),
      });
      if (!res.ok) {
        const msg = await res.text().catch(() => res.statusText);
        return { status: "failed", provider: "resend", error: msg.slice(0, 300) };
      }
      return { status: "sent", provider: "resend" };
    } catch (err) {
      return {
        status: "failed",
        provider: "resend",
        error: err instanceof Error ? err.message : "Email request failed",
      };
    }
  }

  if (brevoKey) {
    try {
      const res = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: {
          "api-key": brevoKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          sender: { email: fromParsed.email, name: fromParsed.name },
          to: [{ email: params.to }],
          ...(params.replyTo ? { replyTo: { email: params.replyTo } } : {}),
          subject: params.subject,
          textContent: params.text,
          htmlContent: params.html,
        }),
      });
      if (!res.ok) {
        const msg = await res.text().catch(() => res.statusText);
        return { status: "failed", provider: "brevo", error: msg.slice(0, 300) };
      }
      return { status: "sent", provider: "brevo" };
    } catch (err) {
      return {
        status: "failed",
        provider: "brevo",
        error: err instanceof Error ? err.message : "Email request failed",
      };
    }
  }

  // Graceful unconfigured mode (no email provider API key yet)
  return { status: "queued", provider: "unconfigured" };
}

export async function sendWhatsAppNotification(params: {
  toPhone: string;
  text: string;
  config: SchoolWhatsAppConfig | null;
}): Promise<{
  status: "sent" | "queued" | "failed";
  provider: string;
  waMeFallbackUrl: string | null;
  error?: string;
}> {
  const normalizedPhone = normalizeWhatsAppPhone(params.toPhone);
  const waMeFallbackUrl = buildWaMeFallbackUrl(params.toPhone, params.text);

  if (!normalizedPhone) {
    return {
      status: "failed",
      provider: "validation",
      waMeFallbackUrl: null,
      error: "Invalid WhatsApp phone number (expected 10–15 digits).",
    };
  }

  const enabled = Boolean(params.config?.enabled);
  const phoneNumberId = params.config?.phone_number_id?.trim();
  const accessToken = params.config?.access_token?.trim();

  if (!enabled || !phoneNumberId || !accessToken) {
    // School has not plugged in Meta Cloud API keys yet -> 1-click wa.me fallback ready
    return {
      status: "queued",
      provider: "wa_me_fallback",
      waMeFallbackUrl,
    };
  }

  try {
    const res = await fetch(
      `https://graph.facebook.com/v20.0/${encodeURIComponent(phoneNumberId)}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to: normalizedPhone,
          type: "text",
          text: { body: params.text },
        }),
      }
    );

    if (!res.ok) {
      const msg = await res.text().catch(() => res.statusText);
      return {
        status: "failed",
        provider: "meta_cloud_api",
        waMeFallbackUrl,
        error: msg.slice(0, 300),
      };
    }

    return {
      status: "sent",
      provider: "meta_cloud_api",
      waMeFallbackUrl,
    };
  } catch (err) {
    return {
      status: "failed",
      provider: "meta_cloud_api",
      waMeFallbackUrl,
      error: err instanceof Error ? err.message : "WhatsApp dispatch failed",
    };
  }
}
