// node --test scripts/unit
import test from "node:test";
import assert from "node:assert/strict";
import { lateFineDue } from "../../src/lib/services/lateFine.ts";

const c = (o) => ({ total: 9000, paid: 0, fine: 0, dueDate: "2026-12-29", ...o });
test("overdue balance owes the campus late fine", () => assert.equal(lateFineDue(c({}), 500, "2027-01-02"), 500));
test("none on or before the due date", () => assert.equal(lateFineDue(c({}), 500, "2026-12-29"), 0));
test("none once a fine is already on the voucher", () => assert.equal(lateFineDue(c({ fine: 500, total: 9500 }), 500, "2027-01-02"), 0));
test("none when fully paid", () => assert.equal(lateFineDue(c({ paid: 9000 }), 500, "2027-01-02"), 0));
test("installments follow the next unpaid part", () => {
  const plan = { installments: [{ dueDate: "2026-12-29" }, { dueDate: "2027-01-20" }] };
  assert.equal(lateFineDue(c({ ...plan, paid: 4500 }), 500, "2027-01-02"), 0);
  assert.equal(lateFineDue(c({ ...plan, paid: 1000 }), 500, "2027-01-02"), 500);
});
