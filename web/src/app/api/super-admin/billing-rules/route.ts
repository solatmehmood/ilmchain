import { apiError, apiOk, parseJsonBody, requireApiAuth } from "@/lib/supabase/apiGuard";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const KEY = "billing_rules";

/** Keep only known, well-formed fields; anything else is rejected rather than stored as lockout policy. */
function cleanRules(input: Record<string, unknown>): Record<string, unknown> | string {
  const int = (v: unknown, lo: number, hi: number) => typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi;
  if (!int(input.graceDays, 1, 30)) return "Grace days must be 1 to 30.";
  if (input.defaultLockoutMode !== "blur" && input.defaultLockoutMode !== "force_signout") return "Invalid lockout mode.";
  const out: Record<string, unknown> = { graceDays: input.graceDays, defaultLockoutMode: input.defaultLockoutMode };
  if (input.trialDays !== undefined) {
    if (!int(input.trialDays, 1, 90)) return "Trial days must be 1 to 90.";
    out.trialDays = input.trialDays;
  }
  if (Array.isArray(input.remindDaysBefore)) {
    if (input.remindDaysBefore.length !== 3 || !input.remindDaysBefore.every((d) => int(d, 0, 60))) return "Invalid reminder days.";
    out.remindDaysBefore = input.remindDaysBefore;
  }
  const tpl = input.templates as Record<string, { subject?: unknown; body?: unknown }> | undefined;
  if (tpl && typeof tpl === "object") {
    const t: Record<string, { subject: string; body: string }> = {};
    for (const k of ["reminder", "grace", "lockout"]) {
      if (!tpl[k]) continue;
      t[k] = { subject: String(tpl[k].subject ?? "").slice(0, 200), body: String(tpl[k].body ?? "").slice(0, 4000) };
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
