import {
  apiError,
  apiOk,
  isValidEmail,
  parseJsonBody,
  requireApiAuth,
} from "@/lib/supabase/apiGuard";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  ALLOWED_NOTIFICATION_EVENTS,
  normalizeWhatsAppPhone,
  redactPayloadForLog,
  renderNotificationTemplate,
  sendEmailNotification,
  sendWhatsAppNotification,
  type NotificationChannel,
  type NotificationEventType,
  type SchoolWhatsAppConfig,
} from "@/lib/services/notificationService";
import type { Role } from "@/lib/types/domain";

const ALLOWED_CHANNELS = new Set<NotificationChannel>(["email", "whatsapp"]);
const ALLOWED_STATUSES = new Set(["queued", "sent", "failed"]);

const ROLE_ALLOWED_EVENTS: Record<Role, Set<NotificationEventType>> = {
  superadmin: ALLOWED_NOTIFICATION_EVENTS,
  group: ALLOWED_NOTIFICATION_EVENTS,
  admin: ALLOWED_NOTIFICATION_EVENTS,
  accountant: new Set(["fee_voucher", "payment_receipt", "overdue_reminder"]),
  teacher: new Set(["meeting_link", "event_notice", "absence_alert"]),
  parent: new Set(),
};

export async function GET(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["superadmin", "group", "admin", "accountant"],
    allowMockRead: true,
  });
  if (!guard.ok) return guard.response;

  const url = new URL(request.url);
  const channel = url.searchParams.get("channel");
  const eventType = url.searchParams.get("eventType");
  const status = url.searchParams.get("status");

  if (guard.mode === "mock") {
    let logs = [
      {
        id: "nl-1",
        channel: "email",
        event_type: "credentials",
        recipient: "principal@beacons.edu",
        template_key: "credentials",
        status: "sent",
        created_at: "2026-12-08T10:00:00Z",
      },
      {
        id: "nl-2",
        channel: "whatsapp",
        event_type: "fee_voucher",
        recipient: "923001234567",
        template_key: "fee_voucher",
        status: "queued",
        created_at: "2026-12-08T11:30:00Z",
      },
    ];
    if (channel && ALLOWED_CHANNELS.has(channel as NotificationChannel)) {
      logs = logs.filter((l) => l.channel === channel);
    }
    if (eventType && ALLOWED_NOTIFICATION_EVENTS.has(eventType as NotificationEventType)) {
      logs = logs.filter((l) => l.event_type === eventType);
    }
    if (status && ALLOWED_STATUSES.has(status)) {
      logs = logs.filter((l) => l.status === status);
    }
    return apiOk({ mode: "mock", logs });
  }

  let query = guard.supabase
    .from("notification_logs")
    .select(
      "id, school_id, campus_id, channel, event_type, recipient, template_key, payload, status, error_message, created_at"
    )
    .order("created_at", { ascending: false })
    .limit(100);

  if (guard.profile.role !== "superadmin") {
    if (!guard.profile.school_id) return apiError("No school scope assigned.", 403);
    query = query.eq("school_id", guard.profile.school_id);
    if (guard.profile.role === "admin" || guard.profile.role === "accountant") {
      if (!guard.profile.campus_id) return apiError("Campus scope missing.", 403);
      query = query.eq("campus_id", guard.profile.campus_id);
    }
  }

  if (channel && ALLOWED_CHANNELS.has(channel as NotificationChannel)) {
    query = query.eq("channel", channel);
  }
  if (eventType && ALLOWED_NOTIFICATION_EVENTS.has(eventType as NotificationEventType)) {
    query = query.eq("event_type", eventType);
  }
  if (status && ALLOWED_STATUSES.has(status)) {
    query = query.eq("status", status);
  }

  const { data, error } = await query;
  if (error) return apiError(error.message, 500);
  return apiOk({ mode: "supabase", logs: data ?? [] });
}

interface DispatchNotificationPayload {
  channel?: NotificationChannel;
  event_type?: NotificationEventType;
  recipient?: string; // email address or phone number
  payload?: Record<string, unknown>;
}

export async function POST(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["superadmin", "group", "admin", "accountant", "teacher"],
    allowMockRead: false,
    requireWritable: true,
  });
  if (!guard.ok) return guard.response;

  const body = await parseJsonBody<DispatchNotificationPayload>(request);
  if (!body) return apiError("Invalid JSON payload.", 400);

  const channel = body.channel;
  const eventType = body.event_type;
  const recipient = typeof body.recipient === "string" ? body.recipient.trim() : "";
  let payload: Record<string, unknown> =
    body.payload && typeof body.payload === "object" ? body.payload : {};

  if (!channel || !ALLOWED_CHANNELS.has(channel)) {
    return apiError(
      "Invalid channel. Only 'email' and 'whatsapp' are supported.",
      400
    );
  }
  if (!eventType || !ALLOWED_NOTIFICATION_EVENTS.has(eventType)) {
    return apiError("Invalid event_type.", 400);
  }

  const allowedForRole = ROLE_ALLOWED_EVENTS[guard.profile.role];
  if (!allowedForRole.has(eventType)) {
    return apiError(
      `Forbidden: role '${guard.profile.role}' cannot trigger '${eventType}' notifications.`,
      403
    );
  }

  if (channel === "email" && !isValidEmail(recipient)) {
    return apiError("A valid recipient email address is required.", 400);
  }
  if (channel === "whatsapp" && !normalizeWhatsAppPhone(recipient)) {
    return apiError(
      "A valid recipient WhatsApp phone number (10–15 digits) is required.",
      400
    );
  }

  // An accountant may only message a guardian on file in their campus, about that guardian's own student.
  if (guard.profile.role === "accountant") {
    const { school_id: sid, campus_id: cid } = guard.profile;
    if (!sid || !cid) return apiError("Campus scope missing.", 403);
    const phone = channel === "whatsapp" ? normalizeWhatsAppPhone(recipient) : null;
    let q = guard.supabase
      .from("students")
      .select("full_name, guardian_email, guardian_phone")
      .eq("school_id", sid)
      .eq("campus_id", cid)
      .eq("full_name", typeof payload.studentName === "string" ? payload.studentName : "");
    if (channel === "email") q = q.ilike("guardian_email", recipient.replace(/[\\%_]/g, "\\$&"));
    const { data: matches, error: matchErr } = await q;
    if (matchErr) return apiError(matchErr.message, 500);
    const match = (matches ?? []).find((m) => channel === "email" || normalizeWhatsAppPhone(String(m.guardian_phone ?? "")) === phone);
    if (!match) return apiError("Reminders can only be sent to the guardian on file for a student in your campus.", 403);
    const clean = (k: string) => (typeof payload[k] === "string" || typeof payload[k] === "number" ? String(payload[k]).replace(/[^\p{L}\p{N} .,:/()#-]/gu, "").slice(0, 60) : undefined);
    payload = {
      studentName: match.full_name,
      ...Object.fromEntries(
        ["billingMonth", "amountPKR", "dueDate", "challanNo", "receiptNo", "remainingPKR"].flatMap((k) => (clean(k) === undefined ? [] : [[k, clean(k)]]))
      ),
    };
  }

  // Resolve school name & per-school WhatsApp Cloud API config via admin client
  // (schools.whatsapp_config is column-revoked from authenticated JWTs to protect Meta access_token)
  const adminClient = createSupabaseAdminClient();
  const schoolId = guard.profile.school_id;
  const campusId = guard.profile.campus_id;
  let schoolName = "Ilmchain Platform";
  let waConfig: SchoolWhatsAppConfig | null = null;

  if (schoolId) {
    const { data: school } = await adminClient
      .from("schools")
      .select("name, whatsapp_config")
      .eq("id", schoolId)
      .single();
    if (school) {
      schoolName = school.name;
      waConfig = (school.whatsapp_config as SchoolWhatsAppConfig) ?? null;
    }
  }

  const rendered = renderNotificationTemplate(eventType, schoolName, payload);

  let status: "sent" | "queued" | "failed" = "queued";
  let provider = "unconfigured";
  let errorMessage: string | null = null;
  let waMeFallbackUrl: string | null = null;

  if (channel === "email") {
    const res = await sendEmailNotification({
      to: recipient,
      subject: rendered.subject,
      text: rendered.text,
      html: rendered.html,
    });
    status = res.status;
    provider = res.provider;
    errorMessage = res.error ?? null;
  } else {
    const res = await sendWhatsAppNotification({
      toPhone: recipient,
      text: rendered.text,
      config: waConfig,
    });
    status = res.status;
    provider = res.provider;
    errorMessage = res.error ?? null;
    waMeFallbackUrl = res.waMeFallbackUrl;
  }

  // Persist redacted audit log into notification_logs via admin client (client RLS is SELECT-only)
  const { data: logRow, error: logErr } = await adminClient
    .from("notification_logs")
    .insert({
      school_id: schoolId,
      campus_id: campusId,
      channel,
      event_type: eventType,
      recipient:
        channel === "whatsapp"
          ? normalizeWhatsAppPhone(recipient) ?? recipient
          : recipient.toLowerCase(),
      template_key: eventType,
      payload: redactPayloadForLog(payload),
      status,
      error_message: errorMessage,
    })
    .select("id, channel, event_type, status, created_at")
    .single();

  if (logErr) {
    return apiError(`Notification processed, but audit logging failed: ${logErr.message}`, 500);
  }

  return apiOk(
    {
      log: logRow,
      provider,
      status,
      waMeFallbackUrl,
      error: errorMessage,
    },
    201
  );
}
