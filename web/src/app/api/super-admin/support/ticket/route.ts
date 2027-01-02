import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { apiError, apiOk, asTrimmedString, isUuid, parseJsonBody, requireApiAuth } from "@/lib/supabase/apiGuard";
import { supportUrl } from "@/lib/support/host";
import { hashTicket, loadSupportTarget, newTicket, TICKET_SECONDS } from "@/lib/support/server";

/** Super Admin asks to open one school account. Records the entry and returns a single-use ticket. */
export async function POST(request: Request) {
  const guard = await requireApiAuth({ allowedRoles: ["superadmin"], requireWritable: true });
  if (!guard.ok) return guard.response;
  if (!supportUrl()) return apiError("Support login is not set up on this server.", 503);

  const userId = asTrimmedString((await parseJsonBody<{ userId?: unknown }>(request))?.userId);
  if (!isUuid(userId)) return apiError("Choose a person.", 400);
  const found = await loadSupportTarget(userId);
  if (!found.ok) return apiError(found.error, 400);

  const ticket = newTicket();
  const { error } = await createSupabaseAdminClient().from("support_sessions").insert({
    actor_id: guard.profile.id,
    target_id: found.target.id,
    school_id: found.target.school_id,
    ticket_hash: hashTicket(ticket),
    ticket_expires_at: new Date(Date.now() + TICKET_SECONDS * 1000).toISOString(),
  });
  if (error) return apiError("Could not start the support login.", 500);
  return apiOk({ ticket });
}
