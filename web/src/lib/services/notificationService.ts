import { appDate } from "@/lib/config/demoDate";
import { emailLayout, type EmailContent } from "@/lib/services/emailLayout";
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
      const name = str(payload, "recipientName", "School Owner");
      const role = str(payload, "roleLabel", "School Owner");
      const loginUrl = str(payload, "loginUrl", "https://ilmchain.com/login");
      const email = str(payload, "email");
      const tempPassword = str(payload, "tempPassword", "(set via portal)");
      subject = `Welcome to Ilmchain — ${safeSchool} Onboarding & Login Credentials`;
      text =
        `Assalam-o-Alaikum ${name},\n\n` +
        `Thank you for choosing Ilmchain! We are delighted to welcome ${safeSchool} to the Ilmchain platform. Your ${role} account has been created and is ready to use.\n\n` +
        `School Owner Login Credentials:\n` +
        `• Portal Login URL: ${loginUrl}\n` +
        `• Email: ${email}\n` +
        `• Temporary Password: ${tempPassword}\n\n` +
        `Sign in using the link above. You can change your password any time in Account Settings.\n\n` +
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
      subject = `Fee Payment Overdue — ${student}`;
      text = `${safeSchool}: The school fee for ${student}, PKR ${amount}, was due on ${dueDate} and has not been paid. Please pay it at the school fee office as soon as you can. If you have already paid, please show your receipt to the fee office.`;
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
      text = `${safeSchool} has posted a new notice: ${title}${eventDate ? ` (${eventDate})` : ""}\n\n${summary}`;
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
      text = `${safeSchool} has replied to your message about "${issueSubject}" (reference ${issueId}). Current status: ${status}.\n\nReply from the school:\n${response}`;
      break;
    }
  }

  return { subject, text, html: emailLayout(emailContent(eventType, safeSchool, payload, text)) };
}

/** What each e-mail shows inside the shared layout. */
function emailContent(eventType: NotificationEventType, school: string, payload: Record<string, unknown>, text: string): EmailContent {
  const s = (key: string, fallback = "") => str(payload, key, fallback);
  const hello = "Assalam-o-Alaikum,";
  const pkr = (key: string) => `PKR ${Number(s(key, "0").replace(/,/g, "") || 0).toLocaleString("en-PK")}`;
  const rows = (list: Array<[string, string]>) => list.filter(([, v]) => v !== "");
  switch (eventType) {
    case "credentials":
      return {
        brand: school,
        title: "Your account is ready",
        body: [`Assalam-o-Alaikum ${s("recipientName", "School Owner")},`, `Welcome to Ilmchain. Your ${s("roleLabel", "School Owner")} account for ${school} has been created.`],
        rows: rows([["Email", s("email")], ["Temporary password", s("tempPassword", "(set via portal)")]]),
        button: { label: "Sign In", url: s("loginUrl", "https://ilmchain.com/login") },
        note: "You can change your password any time in Account Settings.",
      };
    case "billing_status":
      return {
        brand: school,
        title: "Billing status updated",
        body: [hello, `The billing status of ${school} has been updated.`],
        rows: rows([["Previous status", s("previousStatus", "Previous")], ["New status", s("newStatus", "Active")], ["Details", s("summary")]]),
        button: { label: "Open Portal", url: s("loginUrl", "https://ilmchain.com/login") },
        note: "Questions about billing? Contact Ilmchain Support.",
      };
    case "password_reset":
      return {
        brand: school,
        title: "Reset your password",
        body: [hello, `We received a request to reset your password for ${school}.`],
        button: { label: "Reset Password", url: s("resetUrl", "https://ilmchain.com/reset-password") },
        note: "This link expires in 1 hour. If you did not ask for it, you can ignore this e-mail.",
      };
    case "fee_voucher":
      return {
        brand: school,
        title: "Fee challan issued",
        body: [hello, "A new fee challan has been issued."],
        rows: rows([["Student", s("studentName")], ["Month", s("billingMonth")], ["Challan", s("challanNo")], ["Amount", pkr("amountPKR")], ["Due date", s("dueDate")]]),
      };
    case "payment_receipt":
      return {
        brand: school,
        title: "Payment received",
        body: [hello, "Thank you. We have received your fee payment."],
        rows: rows([["Student", s("studentName")], ["Receipt", s("receiptNo")], ["Amount paid", pkr("amountPKR")], ["Remaining balance", pkr("remainingPKR")]]),
      };
    case "overdue_reminder":
      return {
        brand: school,
        title: "Fee payment overdue",
        body: [
          "Assalam-o-Alaikum,",
          `The school fee for ${s("studentName", "your child")} has not been paid. The amount is ${pkr("amountPKR")} and it was due on ${s("dueDate", "the due date")}.`,
          "Please pay it at the school fee office as soon as you can. If you have already paid, please show your receipt to the fee office.",
        ],
        rows: rows([["Student", s("studentName")], ["Amount due", pkr("amountPKR")], ["Due date", s("dueDate")]]),
      };
    case "meeting_link":
      return {
        brand: school,
        title: s("title", "Online session"),
        body: [hello, "An online session has been scheduled."],
        rows: rows([["Date", s("date")], ["Time", s("time")], ["Platform", s("platform", "Zoom")]]),
        button: { label: "Join", url: s("meetingUrl") },
      };
    case "event_notice":
      return {
        brand: school,
        title: s("title", "School notice"),
        body: ["Assalam-o-Alaikum,", `${school} has posted a new notice for you.`, s("summary")].filter(Boolean),
        rows: rows([["Notice", s("title")], ["Date", s("eventDate")], ["From", school]]),
        note: "You can also read this notice by signing in to your school portal.",
      };
    case "absence_alert":
      return {
        brand: school,
        title: "Attendance alert",
        body: [hello, "Your child was marked absent. Please contact the campus office if this is unexpected."],
        rows: rows([["Student", s("studentName", "Student")], ["Date", s("date", appDate())]]),
      };
    case "issue_reply":
      return {
        brand: school,
        title: "We have replied to you",
        body: ["Assalam-o-Alaikum,", `${school} has replied to your message about "${s("issueSubject", "your issue")}".`, s("response") && `Reply from the school:\n${s("response")}`].filter(Boolean),
        rows: rows([["Your subject", s("issueSubject")], ["Reference number", s("issueId")], ["Current status", s("status", "In Review")]]),
        note: "Sign in to your school portal to see your messages.",
      };
    default:
      return { brand: school, title: "Message from your school", body: [text] };
  }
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
