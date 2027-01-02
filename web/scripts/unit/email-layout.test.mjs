import test from "node:test";
import assert from "node:assert/strict";
import { emailLayout } from "../../src/lib/services/emailLayout.ts";

const mail = emailLayout({ brand: "A <B> School", title: "Reset password", body: ["Line one\nLine two"], rows: [["Amount", "PKR 500"], ["Portal", "https://x.test/login"]], button: { label: "Reset Password", url: "https://x.test/r?a=1&b=2" } });

test("a full document with brand, title, rows, button and fallback link", () => {
  for (const part of ["<!doctype html>", "Reset password", "Line one<br>Line two", "PKR 500", 'href="https://x.test/r?a=1&amp;b=2"', "Reset Password", 'href="https://x.test/login"']) assert.ok(mail.includes(part), part);
});
test("values are escaped", () => assert.ok(mail.includes("A &lt;B&gt; School") && !mail.includes("<B>")));
test("a link that is not http is never clickable", () => assert.ok(!emailLayout({ brand: "S", title: "T", body: [], button: { label: "Go", url: "javascript:alert(1)" } }).includes("href=")));
