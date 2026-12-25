/** The payment emails: when each goes out and what it says. Edited on Billing And Lockout Rules. */
export const BILLING_EMAIL_KEYS = ["before", "due", "overdue", "locked"] as const;
export type BillingEmailKey = (typeof BILLING_EMAIL_KEYS)[number];

export interface BillingEmailSettings {
  /** How many days before the due date the reminder goes out. */
  remindDaysBefore: number;
  /** "" = the platform's own name / address. */
  senderName: string;
  senderEmail: string;
  replyTo: string;
  emails: Record<BillingEmailKey, { on: boolean; subject: string; body: string }>;
}

export const MAX_REMIND_DAYS = 14;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const sign = "\n\nIlmchain Billing Team";

export const DEFAULT_BILLING_EMAILS: BillingEmailSettings = {
  remindDaysBefore: 2,
  senderName: "",
  senderEmail: "",
  replyTo: "",
  emails: {
    before: { on: true, subject: "{{school_name}}: payment due on {{due_date}}", body: "Assalam-o-Alaikum,\n\nThe Ilmchain payment for {{school_name}} ({{amount}}) is due on {{due_date}}. Please pay by then." + sign },
    due: { on: false, subject: "{{school_name}}: payment due today", body: "Assalam-o-Alaikum,\n\nThe Ilmchain payment for {{school_name}} ({{amount}}) is due today, {{due_date}}." + sign },
    overdue: { on: true, subject: "{{school_name}}: payment overdue", body: "Assalam-o-Alaikum,\n\nThe payment of {{amount}} for {{school_name}} was due on {{due_date}} and has not been received. If it is not paid, everyone at your school will be signed out on {{logout_date}}." + sign },
    locked: { on: false, subject: "{{school_name}}: sign-in stopped", body: "Assalam-o-Alaikum,\n\nThe payment of {{amount}} due on {{due_date}} has not been received, so sign-in for {{school_name}} stopped on {{logout_date}}. It returns as soon as the payment is recorded." + sign },
  },
};

export const fillTemplate = (text: string, vars: Record<string, string>) => text.replace(/\{\{(\w+)\}\}/g, (all, k: string) => vars[k] ?? all);

/** Returns the settings, or a message saying what is wrong. */
export function cleanBillingEmails(input: unknown): BillingEmailSettings | string {
  const s = input as Partial<BillingEmailSettings> | null;
  if (!s || typeof s !== "object" || !s.emails) return "Email settings are required.";
  const days = s.remindDaysBefore;
  if (typeof days !== "number" || !Number.isInteger(days) || days < 1 || days > MAX_REMIND_DAYS) return `Reminder days must be a whole number from 1 to ${MAX_REMIND_DAYS}.`;
  const address = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const senderName = address(s.senderName);
  if (senderName.length > 60 || /[<>"\r\n]/.test(senderName)) return "Sender name: at most 60 characters, without quotes or angle brackets.";
  const senderEmail = address(s.senderEmail);
  const replyTo = address(s.replyTo);
  for (const [v, label] of [[senderEmail, "sender"], [replyTo, "reply-to"]] as const)
    if (v && (v.length > 254 || !EMAIL_RE.test(v))) return `Enter a valid ${label} email address, or leave it empty.`;
  const emails = {} as BillingEmailSettings["emails"];
  for (const k of BILLING_EMAIL_KEYS) {
    const e = s.emails[k];
    if (!e || typeof e.on !== "boolean" || typeof e.subject !== "string" || typeof e.body !== "string" || !e.subject.trim() || !e.body.trim())
      return "Each email needs a subject and a message.";
    if (e.subject.length > 200) return "A subject can be at most 200 characters.";
    if (e.body.length > 4000) return "A message can be at most 4,000 characters.";
    emails[k] = { on: e.on, subject: e.subject, body: e.body };
  }
  return { remindDaysBefore: days, senderName, senderEmail, replyTo, emails };
}
