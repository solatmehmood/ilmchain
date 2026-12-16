### SUPERADMIN-PLANS-001 · PATCH /api/super-admin/plans: huge fee gives 500, tier-only body gives 200
- role: superadmin   - page: /super-admin/plans   - tags: api|validation
- severity: minor   - status: fixed, awaiting QA (2026-12-15)   - found: 2026-12-15   - verified: -
- steps: PATCH `{"tier":"Starter","monthly_fee_pkr":1e20}`; PATCH `{"tier":"Growth"}`.
- expected: 400 for the overflow; 400 "No fields to update" for tier-only.
- actual: 500 `value "100000000000000000000" is out of range for type integer`; tier-only returns 200 and bumps `updated_at` (QA run changed Growth.updated_at; content unchanged).
- automation: sa-api.cjs section 6

### RUN2 2026-12-15 status update
- Cases above marked "fixed, awaiting QA" were re-run in run 2: status verified (evidence in docs/progress/qa-superadmin-run2.md). Exceptions: see F-numbers there.

### SUPERADMIN-PLANS-SAVE-TOAST · Invalid plan values: no "saved" toast, friendly messages, no silent coercion
- tags: validation, toast, regression   - severity: major   - status: fixed, awaiting QA (2026-12-16 round 3)   - found: 2026-12-16 (origin NEW)
- steps: Plans > Starter: Student Limit 0 / -1 / 1000001 / 12.5, price 1e15, price 12.5, price empty; Save Starter Plan.
- expected: one inline/toast error in friendly words, no "saved" toast, nothing persisted; empty price must not become PKR 0.
- actual: "Starter Plan Saved" toast first, then a second error toast with the raw field name ("Student_limit Must Be A Whole Number From 1 To 1,000,000, Or Null", "Monthly Fee (PKR) Is Too Large"); price "" is saved as 0 and 12.5 is saved (rounded) with a success toast.
- automation: `sa3-edit.cjs ONLY=plans`

## ROUND 3 FIX (developer, 2026-12-16): how to re-verify
- Price: -1, 1e15, 12.5, empty, 100000001; limit: 0, -1, 1000001, 12.5, 1e15 -> one inline message, no toast, `plan_configs` unchanged. API: strings, decimals, 0 limit, tagline >240 -> 400 with friendly text (no `Student_limit` raw names). Valid save: toast only after the PATCH (QA, disposable DB; dev self-test did not write `plan_configs`).
