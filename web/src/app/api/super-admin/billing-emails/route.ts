import { apiError, apiOk, parseJsonBody, requireApiAuth } from "@/lib/supabase/apiGuard";
import { cleanBillingEmails } from "@/lib/config/billingEmailSettings";
import { loadBillingEmails, saveBillingEmails } from "@/lib/services/billingEmails";

export async function GET() {
  const guard = await requireApiAuth({ allowedRoles: ["superadmin"], allowMockRead: false });
  if (!guard.ok) return guard.response;
  try {
    return apiOk({ settings: await loadBillingEmails() });
  } catch (e) {
    return apiError(e instanceof Error ? e.message : "Could not load the email settings.", 500);
  }
}

export async function PATCH(request: Request) {
  const guard = await requireApiAuth({ allowedRoles: ["superadmin"], allowMockRead: false });
  if (!guard.ok) return guard.response;
  const body = await parseJsonBody<{ settings?: unknown }>(request);
  const settings = cleanBillingEmails(body?.settings);
  if (typeof settings === "string") return apiError(settings, 400);
  try {
    await saveBillingEmails(settings);
    return apiOk({ saved: true });
  } catch (e) {
    return apiError(e instanceof Error ? e.message : "Could not save the email settings.", 500);
  }
}
