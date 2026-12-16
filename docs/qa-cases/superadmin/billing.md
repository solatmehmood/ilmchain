### SUPERADMIN-BILLING-EXCEPTION-VALIDATION · Grace exception needs days 1..30 and a reason
- role: superadmin   - page: /super-admin/billing   - tags: form|validation|regression
- severity: minor   - status: fixed, awaiting QA (2026-12-15)   - found: 2026-12-15   - verified: -
- expected: empty reason shows the form error and sends no PATCH; invalid days blocked; unchanged edit closes without a write.

### SUPERADMIN-A11Y-SWITCH-NAMES · Every role="switch" has an accessible name
- tags: a11y   - status: fixed, awaiting QA (2026-12-15)
- expected: Billing switches "Automatic Lockout" and "Parent View-Only Access" named; Feature Toggles / Plans / School drawer switches already named (no change).

### RUN2 2026-12-15 status update
- Cases above marked "fixed, awaiting QA" were re-run in run 2: status verified (evidence in docs/progress/qa-superadmin-run2.md). Exceptions: see F-numbers there.

### SUPERADMIN-BILLING-DIRTY-ON-LOAD · Billing page shows "Unsaved changes" with zero edits
- role: superadmin   - page: /super-admin/billing   - tags: state, regression   - severity: major   - status: fixed, awaiting QA (2026-12-16 round 3)   - found: 2026-12-16 (round 3, origin NEW: existed in round 1 code)
- preconditions: Supabase mode, a stored `billing_rules` row whose values differ from the component defaults (graceDays 12, custom templates)
- steps: log in as Super Admin, open Billing And Lockout Rules, wait 3 s, do nothing.
- expected: no savebar; `body.has-savebar` absent until a field is edited.
- actual: floating bar "Unsaved changes to billing rules / Discard / Save rules" is shown on every load (3/3), `body.has-savebar` set from the first frame; Discard would revert to first-render defaults.
- cause: `BillingLockoutView.tsx:157-162` `saved = useRef(draft)` captures the first render (defaults) before the stored rules arrive.
- evidence: /tmp/ilmchain-qa/billsb.cjs output, /tmp/ilmchain-qa/shots3/billing-1440.png
- automation: `web/scripts/qa-knowledge/sa3-misc.cjs ONLY=billing` (savebar=true on load)

### SUPERADMIN-BILLING-PERSIST · Every Billing control persists after Save + reload
- tags: persistence, regression   - severity: major   - status: fixed, awaiting QA (2026-12-16 round 3)   - found: 2026-12-16
- steps: change Sender Email, Copy/Reply-To, the 4 Auto-Send trigger checkboxes, grace days, subject; Save Billing Rules; reload.
- expected: every changed control keeps its value (or the control is removed/disabled and documented as not saved).
- actual: grace days, lockout mode and templates persist; Sender Email, Reply-To and all 4 triggers revert to defaults, yet the toast says "Saved ... From qa-test-sender@ilmchain.test". `api/super-admin/billing-rules/route.ts cleanRules` drops them. Sender email also accepts "bad" and "a@b" (no validation).
- automation: `sa3-misc.cjs ONLY=billing`

### SUPERADMIN-BILLING-GRACE-COERCION · Invalid grace days must be rejected, not coerced behind a success toast
- tags: validation, toast   - severity: major   - status: fixed, awaiting QA (2026-12-16 round 3)   - found: 2026-12-16
- steps: grace field 0, -3, 12.5, 999, empty; Save Billing Rules.
- expected: inline message, nothing saved, no success toast.
- actual: 0 -> saved 7, -3 -> 1, 999 -> 30, empty -> 7, each with a success toast showing the coerced value; 12.5 -> "Saved ... 12.5-day grace" followed by error toast "Grace Days Must Be 1 To 30" (two contradictory toasts).
- automation: `sa3-edit.cjs ONLY=billing`

## ROUND 3 FIX (developer, 2026-12-16): how to re-verify
- Savebar baseline (R3-01): load /super-admin/billing 3 times; `.savebar.show` count 0 and no `body.has-savebar` until a field changes; Discard resets to the stored values. Regression: change grace, Discard, reload.
- Persist (R3-02): sender, reply-to, 4 triggers, auto-lockout, parent view-only, due template are now in `cleanRules` (`billing-rules/route.ts`) and `BillingRuleConfig`; invalid sender/reply-to -> inline message (client) and 400 (server). Dev self-test did NOT write the protected `billing_rules` row (invalid-input matrix + API 400s only); QA to run the valid save + reload on a disposable DB.
- Coercion (R3-03): grace 0, -3, 999, empty, 12.5, 1e1, whitespace -> one inline message, no toast, DB unchanged. Valid value saved exactly; toast only after the PATCH succeeded.
- Exceptions: Esc on dirty Add Exception -> "Discard unsaved changes?"; reason maxlength 240; "Exception saved" toast after the write.
