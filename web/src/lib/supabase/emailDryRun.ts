/**
 * QA dry-run: mail to a `.test` recipient (RFC 2606 reserved, can never receive mail), or to anyone while
 * EMAIL_DRY_RUN=1, is not handed to the email provider. Both are ignored in production.
 */
let warned = false;

function isProduction(): boolean {
  return process.env.NODE_ENV === "production" || process.env.VERCEL_ENV === "production";
}

/** True for a `.test` address (also `x@sub.example.test`). */
function isTestDomainRecipient(email: string): boolean {
  const domain = email.trim().toLowerCase().split("@")[1] ?? "";
  return domain === "test" || domain.endsWith(".test");
}

export function isDryRunRecipient(email: string): boolean {
  const forced = process.env.EMAIL_DRY_RUN === "1";
  if (isProduction()) {
    if (forced && !warned) {
      warned = true;
      console.warn("EMAIL_DRY_RUN is ignored in production.");
    }
    return false;
  }
  return forced || isTestDomainRecipient(email);
}
