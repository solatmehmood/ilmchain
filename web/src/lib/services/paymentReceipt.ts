import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { redactPayloadForLog, renderNotificationTemplate, sendEmailNotification } from "@/lib/services/notificationService";

/** E-mails the guardian a receipt for a recorded fee payment. Never throws: the payment is already saved. */
export async function sendPaymentReceipt(p: {
  schoolId: string; campusId: string; studentId: string; receiptNo: string; amountPKR: number; remainingPKR: number;
}) {
  try {
    const admin = createSupabaseAdminClient();
    const [{ data: student }, { data: school }] = await Promise.all([
      admin.from("students").select("full_name, guardian_email").eq("id", p.studentId).eq("school_id", p.schoolId).maybeSingle(),
      admin.from("schools").select("name").eq("id", p.schoolId).maybeSingle(),
    ]);
    const to = student?.guardian_email?.trim().toLowerCase();
    if (!to) return;
    const payload = { studentName: student!.full_name, amountPKR: p.amountPKR, receiptNo: p.receiptNo, remainingPKR: p.remainingPKR };
    const mail = renderNotificationTemplate("payment_receipt", school?.name ?? "Your school", payload);
    const res = await sendEmailNotification({ to, subject: mail.subject, text: mail.text, html: mail.html });
    const { error } = await admin.from("notification_logs").insert({
      school_id: p.schoolId, campus_id: p.campusId, channel: "email", event_type: "payment_receipt", recipient: to,
      template_key: "payment_receipt", payload: redactPayloadForLog(payload), status: res.status, error_message: res.error ?? null,
    });
    if (error) console.error("Receipt e-mail log failed", error.message);
  } catch (e) {
    console.error("Receipt e-mail failed", (e as Error).message);
  }
}
