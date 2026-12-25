import { apiError, apiOk } from "@/lib/supabase/apiGuard";
import { appDate } from "@/lib/config/demoDate";
import { sendBillingEmails } from "@/lib/services/billingEmails";

export const dynamic = "force-dynamic";

/** Called once a day by the scheduler with `Authorization: Bearer $CRON_SECRET`. */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) return apiError("Forbidden.", 403);
  try {
    return apiOk(await sendBillingEmails(appDate()));
  } catch (e) {
    return apiError(e instanceof Error ? e.message : "Could not send billing e-mails.", 500);
  }
}
