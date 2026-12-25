import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { sendEmailAndLog } from "@/lib/services/notifyEmail";
import { addDaysIso, dueDay, feeText, logoutDay, type BillingDates } from "@/lib/config/billing";
import { cleanBillingEmails, DEFAULT_BILLING_EMAILS, fillTemplate, type BillingEmailKey, type BillingEmailSettings } from "@/lib/config/billingEmailSettings";
import { fdate } from "@/lib/design/charts";

const KEY = "billing_emails";

export async function loadBillingEmails(): Promise<BillingEmailSettings> {
  const { data, error } = await createSupabaseAdminClient().from("platform_settings").select("value").eq("key", KEY).maybeSingle();
  if (error) throw new Error(error.message);
  const saved = data ? cleanBillingEmails(data.value) : null;
  return saved && typeof saved !== "string" ? saved : DEFAULT_BILLING_EMAILS;
}

export async function saveBillingEmails(value: BillingEmailSettings) {
  const { error } = await createSupabaseAdminClient()
    .from("platform_settings")
    .upsert({ key: KEY, value, updated_at: new Date().toISOString() }, { onConflict: "key" });
  if (error) throw new Error(error.message);
}

const EVENTS = { before: "billing_reminder", due: "billing_due", overdue: "billing_overdue", locked: "billing_locked" } as const;

/**
 * Once a day: send each school whichever payment email it has reached, if that email is switched on.
 * Each goes once per due date; the date windows let a missed run catch up.
 */
export async function sendBillingEmails(today: string) {
  const admin = createSupabaseAdminClient();
  const settings = await loadBillingEmails();
  const { data: schools, error } = await admin
    .from("schools")
    .select("id, name, principal_email, status, trial_ends_at, next_invoice_date, monthly_fee_pkr, billing_cycle")
    .is("deleted_at", null)
    .neq("status", "Locked");
  if (error) throw new Error(error.message);
  const out = { sent: 0, failed: 0 };
  for (const s of schools ?? []) {
    const due = dueDay(s as BillingDates);
    if (!due || !s.principal_email) continue;
    const logout = logoutDay(due);
    const key: BillingEmailKey | null =
      today >= addDaysIso(due, -settings.remindDaysBefore) && today < due ? "before"
      : today === due ? "due"
      : today > due && today < logout ? "overdue"
      : today >= logout && today <= addDaysIso(logout, 2) ? "locked"
      : null;
    if (!key || !settings.emails[key].on) continue;
    const { data: done } = await admin
      .from("notification_logs")
      .select("id")
      .eq("school_id", s.id)
      .eq("event_type", EVENTS[key])
      .eq("payload->>dueDate", due)
      .neq("status", "failed")
      .limit(1);
    if (done?.length) continue;
    const vars = {
      school_name: s.name,
      amount: feeText({ monthlyFeePKR: s.monthly_fee_pkr, billingCycle: s.billing_cycle }),
      due_date: fdate(due),
      logout_date: fdate(logout),
    };
    const res = await sendEmailAndLog({
      to: s.principal_email,
      eventType: EVENTS[key],
      schoolId: s.id,
      schoolName: s.name,
      payload: { dueDate: due },
      custom: {
        subject: fillTemplate(settings.emails[key].subject, vars),
        text: fillTemplate(settings.emails[key].body, vars),
        fromName: settings.senderName || undefined,
        fromEmail: settings.senderEmail || undefined,
        replyTo: settings.replyTo || undefined,
      },
    });
    if (res.status === "failed") out.failed++;
    else out.sent++;
  }
  return out;
}
