import { apiError, apiOk, parseJsonBody, requireApiAuth } from "@/lib/supabase/apiGuard";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { Role } from "@/lib/types/domain";

/**
 * Screen data that has no table of its own (calendar events, profile extras, PTMs, plan switches …), stored as JSON in
 * platform_settings. The key is built from the signed-in profile only, never from client input, so one tenant cannot
 * read or write another's data.
 */
const ROLES: Role[] = ["superadmin", "group", "admin", "accountant", "teacher", "parent"];
const MAX_BYTES = 200_000;

async function scope() {
  const guard = await requireApiAuth({ allowedRoles: ROLES, allowMockRead: true });
  if (!guard.ok) return { response: guard.response } as const;
  if (guard.mode === "mock") return { response: apiOk({ mode: "mock", value: null }) } as const;
  const { role, school_id, campus_id, id } = guard.profile;
  if (role !== "superadmin" && !school_id) return { response: apiError("No school scope assigned.", 400) } as const;
  const key =
    role === "superadmin" ? "ui:superadmin"
    : role === "group" ? `ui:group:${school_id}`
    : role === "teacher" || role === "parent" ? `ui:${role}:${school_id}:${id}`
    : `ui:${role}:${school_id}:${campus_id}`;
  return { key } as const;
}

export async function GET() {
  const s = await scope();
  if ("response" in s) return s.response;
  const { data, error } = await createSupabaseAdminClient().from("platform_settings").select("value").eq("key", s.key).maybeSingle();
  if (error) return apiError("Could not load saved data.", 500);
  return apiOk({ value: data?.value ?? null });
}

export async function PUT(request: Request) {
  const s = await scope();
  if ("response" in s) return s.response;
  const body = await parseJsonBody<{ value?: unknown }>(request);
  if (!body?.value || typeof body.value !== "object") return apiError("A value object is required.", 400);
  if (JSON.stringify(body.value).length > MAX_BYTES) return apiError("Too much data to save.", 413);
  const { error } = await createSupabaseAdminClient()
    .from("platform_settings")
    .upsert({ key: s.key, value: body.value, updated_at: new Date().toISOString() }, { onConflict: "key" });
  if (error) return apiError("Could not save.", 500);
  return apiOk({ saved: true });
}
