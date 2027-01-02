import { createClient } from "@supabase/supabase-js";
import { getSupabasePublicEnv } from "./env";

let client: ReturnType<typeof createClient> | null = null;

/**
 * Browser client for the few things done in the page: checking a password, a reset link, a signed upload.
 * It keeps nothing: a session lives in memory until /api/auth/session turns it into the hidden cookie.
 */
export function createSupabaseBrowserClient() {
  const { url, anonKey } = getSupabasePublicEnv();
  client ??= createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
  return client;
}
