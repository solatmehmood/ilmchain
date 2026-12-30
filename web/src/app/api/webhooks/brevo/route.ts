import { timingSafeEqual } from "crypto";
import { apiError, apiOk } from "@/lib/supabase/apiGuard";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

/**
 * Brevo transactional-email webhook. A bounce turns the matching `sent` notification_logs row into
 * `failed` with "Bounced: <reason>" (no schema change). Protected by a shared secret (BREVO_WEBHOOK_SECRET),
 * sent as `Authorization: Bearer <secret>` or `?token=<secret>`.
 */
const BOUNCE_EVENTS = new Set(["hard_bounce", "invalid_email", "blocked", "error"]);
const MAX_EVENTS = 100;

interface BrevoEvent {
  event?: unknown;
  email?: unknown;
  reason?: unknown;
}

function secretMatches(given: string, expected: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  const expected = process.env.BREVO_WEBHOOK_SECRET?.trim() ?? "";
  if (expected.length < 16) return apiError("Webhook is not configured.", 503);
  const bearer = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const given = bearer || new URL(request.url).searchParams.get("token") || "";
  if (!given || !secretMatches(given, expected)) return apiError("Unauthorized.", 401);

  // Brevo sends one event or a batch (array).
  const body = (await request.json().catch(() => null)) as BrevoEvent | BrevoEvent[] | null;
  if (!body || typeof body !== "object") return apiError("Invalid JSON payload.", 400);
  const events = (Array.isArray(body) ? body : [body]).slice(0, MAX_EVENTS);

  const admin = createSupabaseAdminClient();
  let updated = 0;
  for (const ev of events) {
    const kind = typeof ev.event === "string" ? ev.event : "";
    const email = typeof ev.email === "string" ? ev.email.trim().toLowerCase() : "";
    if (!BOUNCE_EVENTS.has(kind) || !email) continue;
    const reason = (typeof ev.reason === "string" && ev.reason.trim() ? ev.reason.trim() : kind.replace(/_/g, " ")).slice(0, 200);
    const { data: row } = await admin
      .from("notification_logs")
      .select("id")
      .eq("channel", "email")
      .eq("recipient", email)
      .eq("status", "sent")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!row) continue;
    const { error } = await admin
      .from("notification_logs")
      .update({ status: "failed", error_message: `Bounced: ${reason}` })
      .eq("id", row.id);
    if (!error) updated += 1;
  }
  // Always 200 for a valid call (unmatched events are fine) so the provider does not keep retrying.
  return apiOk({ updated });
}
