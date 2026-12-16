import { apiError, apiOk, isValidEmail, parseJsonBody, requireApiAuth } from "@/lib/supabase/apiGuard";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const KEY = "billing_rules";

const TEMPLATE_KEYS = ["reminder", "due", "grace", "lockout"] as const;
const TRIGGER_KEYS = ["before", "due", "grace", "lock"] as const;
const TEMPLATE_LABEL: Record<(typeof TEMPLATE_KEYS)[number], string> = {
  reminder: "Before-due",
  due: "On-due-date",
  grace: "Grace-period",
  lockout: "Lockout",
};

/** Keep only known, well-formed fields; anything else is rejected rather than stored as lockout policy. Never truncates: too long is a 400. */
function cleanRules(input: Record<string, unknown>): Record<string, unknown> | string {
  const int = (v: unknown, lo: number, hi: number) => typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi;
  if (!int(input.graceDays, 1, 30)) return "Grace period must be a whole number of days from 1 to 30.";
  if (input.defaultLockoutMode !== "blur" && input.defaultLockoutMode !== "force_signout") return "Invalid lockout mode.";
  const out: Record<string, unknown> = { graceDays: input.graceDays, defaultLockoutMode: input.defaultLockoutMode };
  if (input.trialDays !== undefined) {
    if (!int(input.trialDays, 1, 90)) return "Trial days must be a whole number of days from 1 to 90.";
    out.trialDays = input.trialDays;
  }
  if (Array.isArray(input.remindDaysBefore)) {
    if (input.remindDaysBefore.length !== 3 || !input.remindDaysBefore.every((d) => int(d, 0, 60))) return "Invalid reminder days.";
    out.remindDaysBefore = input.remindDaysBefore;
  }
  for (const k of ["autoLock", "parentViewOnly"] as const) {
    if (input[k] === undefined) continue;
    if (typeof input[k] !== "boolean") return "Automatic lockout and parent view-only must be on or off.";
    out[k] = input[k];
  }
  if (input.senderEmail !== undefined) {
    if (typeof input.senderEmail !== "string" || input.senderEmail.length > 254 || !isValidEmail(input.senderEmail)) {
      return "Enter a valid sender email address.";
    }
    out.senderEmail = input.senderEmail.trim();
  }
  if (input.replyTo !== undefined) {
    if (typeof input.replyTo !== "string" || input.replyTo.length > 254 || (input.replyTo.trim() !== "" && !isValidEmail(input.replyTo))) {
      return "Enter a valid reply-to email address, or leave it empty.";
    }
    out.replyTo = input.replyTo.trim();
  }
  if (input.triggers !== undefined) {
    const t = input.triggers as Record<string, unknown> | null;
    if (!t || typeof t !== "object" || Array.isArray(t) || !TRIGGER_KEYS.every((k) => typeof t[k] === "boolean")) {
      return "Auto-send triggers must each be on or off.";
    }
    out.triggers = Object.fromEntries(TRIGGER_KEYS.map((k) => [k, t[k]]));
  }
  const tpl = input.templates as Record<string, { subject?: unknown; body?: unknown }> | undefined;
  if (tpl && typeof tpl === "object") {
    const t: Record<string, { subject: string; body: string }> = {};
    for (const k of TEMPLATE_KEYS) {
      if (!tpl[k]) continue;
      const { subject, body } = tpl[k];
      if (typeof subject !== "string" || typeof body !== "string" || !subject.trim() || !body.trim()) {
        return `The ${TEMPLATE_LABEL[k]} email needs a subject and a message.`;
      }
      if (subject.length > 200) return `The ${TEMPLATE_LABEL[k]} email subject can be at most 200 characters.`;
      if (body.length > 4000) return `The ${TEMPLATE_LABEL[k]} email message can be at most 4,000 characters.`;
      t[k] = { subject, body };
    }
    out.templates = t;
  }
  return out;
}

function isMissingTable(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  if (error.code === "42P01" || error.code === "PGRST205") return true;
  const msg = error.message ?? "";
  return /platform_settings/i.test(msg) && /not find|does not exist|schema cache/i.test(msg);
}

export async function GET() {
  const guard = await requireApiAuth({ allowedRoles: ["superadmin"], allowMockRead: false });
  if (!guard.ok) return guard.response;

  const admin = createSupabaseAdminClient();
  const { data, error } = await admin.from("platform_settings").select("value").eq("key", KEY).maybeSingle();

  if (error) {
    if (isMissingTable(error)) return apiOk({ rules: null, migrationRequired: true });
    return apiError(error.message, 500);
  }
  return apiOk({ rules: (data?.value as Record<string, unknown> | undefined) ?? null });
}

export async function PATCH(request: Request) {
  const guard = await requireApiAuth({ allowedRoles: ["superadmin"], allowMockRead: false });
  if (!guard.ok) return guard.response;

  const body = await parseJsonBody<{ rules?: unknown }>(request);
  if (!body || typeof body.rules !== "object" || body.rules === null) {
    return apiError("A rules object is required.", 400);
  }

  const rules = cleanRules(body.rules as Record<string, unknown>);
  if (typeof rules === "string") return apiError(rules, 400);

  const admin = createSupabaseAdminClient();
  const { error } = await admin
    .from("platform_settings")
    .upsert({ key: KEY, value: rules, updated_at: new Date().toISOString() }, { onConflict: "key" });

  if (error) {
    if (isMissingTable(error)) {
      return apiError(
        "Platform settings table is missing. Apply supabase/migrations/202612120002_platform_settings.sql.",
        503
      );
    }
    return apiError(error.message, 500);
  }
  return apiOk({ saved: true });
}
