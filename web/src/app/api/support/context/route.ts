import { ROLE_LABELS } from "@/lib/services/authService";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { apiOk } from "@/lib/supabase/apiGuard";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupportHost } from "@/lib/support/host";
import { loadSupportTarget, sessionIdOf } from "@/lib/support/server";

/** For the banner: who this support session is signed in as, or null for a normal sign-in. */
export async function GET(request: Request) {
  const none = () => apiOk({ support: null });
  if (!isSupabaseConfigured() || !isSupportHost(request.headers.get("host"))) return none();
  const supabase = await createSupabaseServerClient();
  const { data: user } = await supabase.auth.getUser();
  const { data } = await supabase.auth.getSession();
  const sessionId = data.session ? sessionIdOf(data.session.access_token) : null;
  if (!user.user || !sessionId) return none();
  const { data: row } = await createSupabaseAdminClient()
    .from("support_sessions")
    .select("target_id, expires_at")
    .eq("session_id", sessionId)
    .is("ended_at", null)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();
  if (!row) return none();
  const found = await loadSupportTarget(row.target_id);
  if (!found.ok) return none();
  const { full_name: name, role, school } = found.target;
  return apiOk({ support: { name, role: ROLE_LABELS[role], school: school.name, slug: school.slug, expiresAt: row.expires_at } });
}
