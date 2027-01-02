import { ROLE_HOME_ROUTE } from "@/lib/services/authService";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { apiError, apiOk, asTrimmedString, parseJsonBody } from "@/lib/supabase/apiGuard";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupportHost, supportUrl } from "@/lib/support/host";
import { hashTicket, loadSupportTarget, SESSION_MINUTES, sessionIdOf } from "@/lib/support/server";

const EXPIRED = "This support link has expired. Open the account again from Super Admin.";

/** Support address only: exchanges a ticket for a real session of the chosen account. No password is read or changed. */
export async function POST(request: Request) {
  const host = request.headers.get("host");
  if (!isSupabaseConfigured() || !isSupportHost(host)) return apiError("Not found.", 404);
  if (request.headers.get("origin") !== new URL(supportUrl()!).origin) return apiError("Forbidden.", 403);
  const ticket = asTrimmedString((await parseJsonBody<{ ticket?: unknown }>(request))?.ticket);
  if (!ticket) return apiError(EXPIRED, 400);

  const admin = createSupabaseAdminClient();
  // One conditional update, so a ticket posted twice is used once.
  const now = new Date().toISOString();
  const { data: row } = await admin
    .from("support_sessions")
    .update({ started_at: now })
    .eq("ticket_hash", hashTicket(ticket))
    .is("started_at", null)
    .is("ended_at", null)
    .gt("ticket_expires_at", now)
    .select("id, target_id")
    .maybeSingle();
  if (!row) return apiError(EXPIRED, 400);

  const found = await loadSupportTarget(row.target_id);
  if (!found.ok) return apiError(found.error, 400);

  const supabase = await createSupabaseServerClient();
  // A support session already open in this browser ends first.
  const { data: previous } = await supabase.auth.getSession();
  if (previous.session) {
    const sid = sessionIdOf(previous.session.access_token);
    if (sid) await admin.from("support_sessions").update({ ended_at: now }).eq("session_id", sid).is("ended_at", null);
    await supabase.auth.signOut({ scope: "local" });
  }

  const { data: account } = await admin.auth.admin.getUserById(row.target_id);
  const email = account.user?.email;
  if (!email) return apiError("This account has no sign-in.", 400);
  const { data: link, error: linkError } = await admin.auth.admin.generateLink({ type: "magiclink", email });
  if (linkError) return apiError("Could not open this account.", 500);
  const { data: signedIn, error: signInError } = await supabase.auth.verifyOtp({ type: "magiclink", token_hash: link.properties.hashed_token });
  const sessionId = signedIn.session ? sessionIdOf(signedIn.session.access_token) : null;

  // Without its session id on record the session would have no time limit, so it is not kept.
  const saved =
    !signInError && sessionId && signedIn.user?.id === row.target_id
      ? !(
          await admin
            .from("support_sessions")
            .update({ session_id: sessionId, expires_at: new Date(Date.now() + SESSION_MINUTES * 60_000).toISOString() })
            .eq("id", row.id)
        ).error
      : false;
  if (!saved) {
    await supabase.auth.signOut({ scope: "local" });
    return apiError("Could not open this account.", 500);
  }

  const res = apiOk({ redirectTo: ROLE_HOME_ROUTE[found.target.role] });
  res.cookies.delete("ilm_mw_v");
  return res;
}
