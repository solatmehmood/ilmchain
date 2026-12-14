/** Fee reminder emails (accountant Class Fees + Defaulters). Reports what really happened, never assumes delivery. */

export type ReminderStatus = "sent" | "queued" | "failed" | "none";

export async function sendFeeReminder(
  email: string | undefined,
  eventType: "fee_voucher" | "overdue_reminder",
  payload: Record<string, unknown>
): Promise<ReminderStatus> {
  if (!email) return "none";
  try {
    const res = await fetch("/api/notify", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ channel: "email", event_type: eventType, recipient: email, payload }),
    });
    const j = (await res.json().catch(() => null)) as { status?: ReminderStatus } | null;
    return j?.status ?? "failed";
  } catch {
    return "failed";
  }
}

export function reminderSummary(statuses: ReminderStatus[]) {
  const count = (k: ReminderStatus) => statuses.filter((x) => x === k).length;
  const [sent, queued, failed, none] = [count("sent"), count("queued"), count("failed"), count("none")];
  const parts = [
    sent ? `${sent} reminder email${sent === 1 ? "" : "s"} sent` : "",
    queued ? `${queued} queued — email service not connected yet` : "",
    failed ? `Email failed for ${failed} guardian${failed === 1 ? "" : "s"}` : "",
    none ? `No guardian email on file for ${none} student${none === 1 ? "" : "s"}` : "",
  ].filter(Boolean);
  return { text: parts.join(" · ") || "No unpaid vouchers to remind", ok: !failed && !none };
}
