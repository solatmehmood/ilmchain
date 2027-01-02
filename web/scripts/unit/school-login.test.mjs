import test from "node:test";
import assert from "node:assert/strict";
import { schoolLoginPath } from "../../src/lib/config/schoolLogin.ts";

test("a school address keeps the page the person asked for", () => assert.equal(schoolLoginPath(" Green-Valley ", "?next=%2Fadmin%2Fstudents"), "/green-valley/login?next=%2Fadmin%2Fstudents"));
test("a pasted full address works", () => assert.equal(schoolLoginPath("https://ilmchain-app.vercel.app/green-valley/login", ""), "/green-valley/login"));
test("anything else is refused", () => { for (const v of ["", "a", "../x", "green valley", "super-admin", "login", "//evil.com"]) assert.equal(schoolLoginPath(v, ""), null, v); });
