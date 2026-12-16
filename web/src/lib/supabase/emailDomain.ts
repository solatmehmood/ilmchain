import { promises as dns } from "dns";
import { isDryRunRecipient } from "@/lib/supabase/emailDryRun";

const DEAD = new Set(["ENOTFOUND", "ENODATA"]);
const TIMEOUT_MS = 3000;

/** Resolve with a hard timeout; a timeout counts as "unknown", never as a dead domain. */
function withTimeout<T>(p: Promise<T>): Promise<T> {
  return Promise.race([p, new Promise<never>((_, rej) => setTimeout(() => rej(Object.assign(new Error("timeout"), { code: "ETIMEOUT" })), TIMEOUT_MS))]);
}

/**
 * Server-side deliverability check for the principal email: the domain must have MX (or A/AAAA) records.
 * Returns an error message only when DNS says the domain does not exist; DNS failures and timeouts never block.
 */
export async function checkEmailDomain(email: string): Promise<string | null> {
  const domain = email.split("@")[1]?.toLowerCase();
  if (!domain) return "Enter a valid email address.";
  if (isDryRunRecipient(email) && domain.endsWith("test")) return null; // QA dry-run address (never in production)
  const dead = (e: unknown) => DEAD.has((e as { code?: string }).code ?? "");
  try {
    const mx = await withTimeout(dns.resolveMx(domain));
    if (mx.some((m) => m.exchange)) return null;
    // A null MX ("0 .", RFC 7505) says the domain accepts no email; no A/AAAA fallback applies.
    if (mx.length) return `The email domain "${domain}" cannot receive email. Check the address.`;
  } catch (e) {
    if (!dead(e)) return null;
  }
  try {
    const a = await withTimeout(dns.resolve4(domain));
    if (a.length) return null;
  } catch (e) {
    if (!dead(e)) return null;
  }
  return `The email domain "${domain}" cannot receive email. Check the address.`;
}
