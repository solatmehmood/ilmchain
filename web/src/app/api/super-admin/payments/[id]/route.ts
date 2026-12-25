import { apiError, apiOk, isUuid, requireApiAuth } from "@/lib/supabase/apiGuard";

/** One payment's screenshot (kept out of the list, which would grow heavy). */
export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const guard = await requireApiAuth({ allowedRoles: ["superadmin"], allowMockRead: false });
  if (!guard.ok) return guard.response;
  const { id } = await context.params;
  if (!isUuid(id) || !guard.supabase) return apiError("Payment not found.", 404);
  const { data, error } = await guard.supabase.from("school_payments").select("proof").eq("id", id).maybeSingle();
  if (error) return apiError(error.message, 500);
  if (!data?.proof) return apiError("No screenshot was saved for this payment.", 404);
  return apiOk({ proof: data.proof });
}
