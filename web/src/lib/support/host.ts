/**
 * Super Admin support login runs on a second address of the same app (NEXT_PUBLIC_SUPPORT_URL).
 * One address holds one login, so the Super Admin stays signed in on the first. Safe for client and server.
 */
export function supportUrl(): string | null {
  return process.env.NEXT_PUBLIC_SUPPORT_URL?.trim().replace(/\/+$/, "") || null;
}

export function isSupportHost(host: string | null | undefined): boolean {
  const url = supportUrl();
  return Boolean(url && host && new URL(url).host === host);
}

/** On the support address a sign-out ends only that session: the real user stays signed in elsewhere. */
export function signOutScope(host: string | null | undefined): { scope: "local" } | undefined {
  return isSupportHost(host) ? { scope: "local" } : undefined;
}
