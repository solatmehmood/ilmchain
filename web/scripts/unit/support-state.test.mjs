import test from "node:test";
import assert from "node:assert/strict";
import { supportState } from "../../src/lib/support/history.ts";

const now = new Date("2027-01-02T12:00:00Z");
test("ended by Exit or sign-out", () => assert.equal(supportState({ ended_at: "2027-01-02T11:10:00Z", expires_at: "2027-01-02T12:30:00Z" }, now), "Ended"));
test("past its hour", () => assert.equal(supportState({ ended_at: null, expires_at: "2027-01-02T11:59:00Z" }, now), "Expired"));
test("still open", () => assert.equal(supportState({ ended_at: null, expires_at: "2027-01-02T12:30:00Z" }, now), "Active"));
