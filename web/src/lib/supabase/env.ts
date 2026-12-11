/**
 * Supabase backend is ON only when BOTH the flag NEXT_PUBLIC_BACKEND=supabase and valid keys are set.
 * Keys alone keep the app in mock mode (local demo, QA scripts, Vercel without the flag).
 */
/** Public (browser-safe) key: legacy "anon" key or the newer "publishable" key. Literal env reads so Next inlines them. */
function publicKey(): string {
  return process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "";
}

export function isSupabaseConfigured(): boolean {
  if (process.env.NEXT_PUBLIC_BACKEND !== "supabase") return false;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const anon = publicKey();
  return (
    (url.startsWith("https://") || url.startsWith("http://127.0.0.1") || url.startsWith("http://localhost")) &&
    !url.includes("YOUR_PROJECT_REF") &&
    anon.length > 20 &&
    !anon.includes("YOUR_SUPABASE_ANON_KEY")
  );
}

export function getSupabasePublicEnv(): { url: string; anonKey: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = publicKey();
  if (!url || !anonKey) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY (or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)."
    );
  }
  return { url, anonKey };
}

export function getSupabaseServiceRoleKey(): string {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) {
    throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY (server-only).");
  }
  return key;
}
