import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  redactPayloadForLog,
  renderNotificationTemplate,
  sendEmailNotification,
  type NotificationEventType,
} from "@/lib/services/notificationService";
import { emailLayout } from "@/lib/services/emailLayout";

/** Server-only: render a template, send it through the configured provider, and audit it in notification_logs. */

export interface EmailDelivery {
  status: "sent" | "queued" | "failed";
  provider: string;
  error?: string;
}

export interface BulkDelivery {
  attempted: number;
  sent: number;
  queued: number;
  failed: number;
}

export async function sendEmailAndLog(params: {
  to: string;
  eventType: NotificationEventType;
  schoolId: string | null;
  campusId?: string | null;
  schoolName: string;
  payload: Record<string, unknown>;
  /** Text written by the Super Admin, used instead of the built-in template. */
  custom?: { subject: string; text: string; fromName?: string; fromEmail?: string; replyTo?: string };
}): Promise<EmailDelivery> {
  const c = params.custom;
  const { subject, text, html } = c
    ? {
        subject: c.subject,
        text: c.text,
        html: emailLayout({ brand: params.schoolName, title: c.subject, body: c.text.split(/\n{2,}/) }),
      }
    : renderNotificationTemplate(params.eventType, params.schoolName, params.payload);
  const res = await sendEmailNotification({ to: params.to, subject, text, html, fromName: c?.fromName, fromEmail: c?.fromEmail, replyTo: c?.replyTo });
  try {
    const admin = createSupabaseAdminClient();
    await admin.from("notification_logs").insert({
      school_id: params.schoolId,
      campus_id: params.campusId ?? null,
      channel: "email",
      event_type: params.eventType,
      recipient: params.to.trim().toLowerCase(),
      template_key: params.eventType,
      payload: redactPayloadForLog(params.payload),
      status: res.status,
      error_message: res.error ?? null,
    });
  } catch {
    // The audit log must never break the user's action.
  }
  return res;
}

/** Sends to a deduped, capped recipient list in small batches. */
export async function sendEmailBatch(params: {
  recipients: string[];
  eventType: NotificationEventType;
  schoolId: string;
  campusId?: string | null;
  schoolName: string;
  max?: number;
  payload: Record<string, unknown>;
}): Promise<BulkDelivery> {
  const unique = Array.from(
    new Set(params.recipients.map((r) => r.trim().toLowerCase()).filter((r) => r.includes("@")))
  ).slice(0, params.max ?? 25);

  const out: BulkDelivery = { attempted: unique.length, sent: 0, queued: 0, failed: 0 };
  const size = 5;
  for (let i = 0; i < unique.length; i += size) {
    const slice = unique.slice(i, i + size);
    const results = await Promise.all(
      slice.map((to) =>
        sendEmailAndLog({
          to,
          eventType: params.eventType,
          schoolId: params.schoolId,
          campusId: params.campusId,
          schoolName: params.schoolName,
          payload: params.payload,
        })
      )
    );
    for (const r of results) out[r.status] += 1;
  }
  return out;
}
