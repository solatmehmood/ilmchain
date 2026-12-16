### SUPERADMIN-REVENUE-NO-DUP-EXPORT · One Export control on Revenue
- role: superadmin   - page: /super-admin/revenue   - tags: ui
- severity: cosmetic   - status: fixed, awaiting QA (2026-12-15)   - found: 2026-12-15   - verified: -
- expected: exactly one button labelled Export ("Export Report (CSV)" in the page head); the ledger card "Export CSV" is removed (approved deviation from the locked design).

### RUN2 2026-12-15 status update
- Cases above marked "fixed, awaiting QA" were re-run in run 2: status verified (evidence in docs/progress/qa-superadmin-run2.md). Exceptions: see F-numbers there.

### SUPERADMIN-REVENUE-EMPTY · Revenue with no invoices shows an empty state (F6)
- role: superadmin   - page: /super-admin/revenue   - tags: ui
- severity: cosmetic   - status: fixed, awaiting QA (2026-12-15 round 2)   - found: 2026-12-15   - verified: -
- steps: Open Revenue with no invoices.
- expected: "No invoices yet." instead of chart, High/Low pills, Peak High/Flat pills.
- regression: Overview empty state unchanged.
