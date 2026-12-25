import { getAppToday } from "@/lib/config/demoDate";
import { apiError, apiOk, checkRateLimit, isValidSlug } from "@/lib/supabase/apiGuard";
import { withBilling } from "@/lib/config/billing";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/env";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Public, unauthenticated, read-only: the branding + billing-gate fields a login page needs for ONE school (by slug or id).
 * No principal email, fees, limits or counts. Deleted schools are not found. Rate limited per IP.
 */
export async function GET(request: Request) {
  if (!isSupabaseConfigured()) return apiError("Backend is not enabled.", 503);

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (!checkRateLimit(`public-school:${ip}`, 60, 60_000)) return apiError("Too many requests.", 429);

  const url = new URL(request.url);
  const slug = (url.searchParams.get("slug") ?? "").trim().toLowerCase();
  const id = (url.searchParams.get("id") ?? "").trim();
  if (!slug && !id) return apiError("slug or id is required.", 400);
  if (slug && !isValidSlug(slug)) return apiError("Invalid slug.", 400);
  if (id && !UUID_RE.test(id)) return apiError("Invalid id.", 400);

  let q = createSupabaseAdminClient()
    .from("schools")
    .select(
      "id, slug, name, city, country, plan, status, lockout_mode, accent_color, logo_url, assistant_name, enabled_roles, features, next_invoice_date, trial_ends_at, created_at, campuses(id, slug, name, city, features)"
    )
    .is("deleted_at", null);
  q = slug ? q.eq("slug", slug) : q.eq("id", id);
  const { data, error } = await q.maybeSingle();
  if (error) return apiError("Could not load school.", 500);
  if (!data) return apiError("School not found.", 404);

  return apiOk({
    school: { ...withBilling(data, getAppToday()), principal_email: "", monthly_fee_pkr: 0, student_limit: null, deleted_at: null, delete_reason: null, campuses: (data.campuses ?? []).map((c) => ({ ...c, head_name: "" })) },
  });
}
