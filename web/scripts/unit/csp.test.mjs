import test from "node:test";
import assert from "node:assert/strict";
import { contentSecurityPolicy } from "../../src/lib/config/csp.ts";

const scripts = (csp) => csp.split("; ").find((d) => d.startsWith("script-src"));
test("inline scripts need the page's own code", () => {
  const s = scripts(contentSecurityPolicy({ nonce: "abc", supabaseUrl: "https://x.supabase.co", env: "production" }));
  assert.ok(s.includes("'nonce-abc'") && !s.includes("unsafe-inline") && !s.includes("unsafe-eval"), s);
});
test("only the app's database may receive data", () => {
  const csp = contentSecurityPolicy({ nonce: "a", supabaseUrl: "https://x.supabase.co/", env: "production" });
  assert.ok(csp.includes("connect-src 'self' data: blob: https://x.supabase.co wss://x.supabase.co;"), csp);
  assert.ok(!csp.includes("vercel.live"));
});
test("development and preview extras", () => {
  assert.ok(scripts(contentSecurityPolicy({ nonce: "a", supabaseUrl: "", env: "development" })).includes("'unsafe-eval'"));
  assert.ok(contentSecurityPolicy({ nonce: "a", supabaseUrl: "", env: "preview" }).includes("https://vercel.live"));
});
