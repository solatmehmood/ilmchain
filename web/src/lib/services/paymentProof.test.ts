import test from "node:test";
import assert from "node:assert/strict";
import { validateProofPath } from "./paymentProof.ts";

const S = "aaaaaaaa-1111-4111-8111-111111111111";
const C = "22222222-2222-4222-8222-222222222222";
const O = "33333333-3333-4333-8333-333333333333";

test("accepts a file under the caller's school and campus", () => {
  for (const ext of ["webp", "jpg", "png", "pdf"]) assert.equal(validateProofPath(`${S}/${C}/1766-1234.${ext}`, S, C), true);
});
test("rejects another campus or another school", () => {
  assert.equal(validateProofPath(`${S}/${O}/1-1.webp`, S, C), false);
  assert.equal(validateProofPath(`${O}/${C}/1-1.webp`, S, C), false);
});
test("rejects traversal, nesting, wrong extension and junk", () => {
  for (const p of [`${S}/${C}/../${O}/1.webp`, `${S}/${C}/a/b.webp`, `${S}/${C}/x.exe`, `${S}/${C}/x.webp.exe`, `${S}/${C}/`, `${S}/${C}`, "", `${S}/${C}/%2e%2e.webp`, `/${S}/${C}/1.webp`, `${S}/${C}/1.webp\n`]) {
    assert.equal(validateProofPath(p, S, C), false, JSON.stringify(p));
  }
});
test("is case-sensitive on ids so a lookalike cannot sneak in", () => {
  assert.equal(validateProofPath(`${S.toUpperCase()}/${C}/1.webp`, S, C), false);
});
