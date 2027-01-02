import test from "node:test";
import assert from "node:assert/strict";
import { isOwnLogo } from "../../src/lib/config/logoUrl.ts";

const base = "https://abc.supabase.co";
test("an uploaded picture is accepted", () => {
  assert.equal(isOwnLogo("data:image/png;base64,AAAA", base), true);
  assert.equal(isOwnLogo(`${base}/storage/v1/object/public/logos/s1/a.webp`, base), true);
});
test("links to other sites are refused", () => {
  for (const u of ["https://example.com/t.png", "http://abc.supabase.co/storage/v1/object/public/logos/a.png", `${base}.evil.com/storage/v1/object/public/logos/a.png`, `${base}/storage/v1/object/public/avatars/a.png`, "data:text/html,x"])
    assert.equal(isOwnLogo(u, base), false, u);
});
test("no storage address configured: only uploaded pictures", () => assert.equal(isOwnLogo("/storage/v1/object/public/logos/a.png", ""), false));
