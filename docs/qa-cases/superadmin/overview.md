### SUPERADMIN-OVERVIEW-001 · Billing chart y-axis ticks read "1 1 1 0 0" when all values are 0
- role: superadmin   - page: /super-admin   - tags: ui
- severity: cosmetic   - status: fixed, awaiting QA (2026-12-15)   - found: 2026-12-15   - verified: -
- preconditions: Supabase mode, schools exist but no invoices (no invoices table).
- expected: ticks 0, 1, 2 ... or a flat empty-state; actual: five ticks labelled 1,1,1,0,0 (rounding of a 0..1 range).
- evidence: shots/superadmin-sa-overview-1440-1.png

### SUPERADMIN-OVERVIEW-002 · "100% collection rate" / "100% collected" shown when PKR 0 is invoiced
- severity: cosmetic   - status: fixed, awaiting QA (2026-12-15)   - found: 2026-12-15
- expected: "-" or "No invoices yet" for 0/0; actual: Overview MRR card "100% collection rate", chart subtitle "(100% collected)", Revenue "100% of PKR 0 invoiced" next to MRR PKR 104,000 (KNOWN: no invoices table).

### SUPERADMIN-OVERVIEW-003 · Plans breakdown shows Starter "PKR 0/mo" while the Starter plan costs PKR 15,000
- severity: cosmetic   - status: fixed, awaiting QA (2026-12-15)   - found: 2026-12-15
- steps: Overview, "Subscription Plans Breakdown" with no Starter school. Expected plan list price (15,000) as for Growth/Enterprise rows; actual 0.

### RUN2 2026-12-15 status update
- Cases above marked "fixed, awaiting QA" were re-run in run 2: status verified (evidence in docs/progress/qa-superadmin-run2.md). Exceptions: see F-numbers there.

### SUPERADMIN-CONTRAST · Text contrast >= 4.5:1 (F2)
- role: superadmin   - page: all SA pages   - tags: ui
- severity: minor   - status: fixed, awaiting QA (2026-12-15 round 2)   - found: 2026-12-15   - verified: -
- steps: ux-checks superadmin.
- expected: 0 LOW-CONTRAST.
- regression: other roles legible (darker muted text).

### SUPERADMIN-OVERVIEW-PLAN-BREAKDOWN-TOTAL · Plan breakdown rows add up to the Total
- tags: data-truth, regression   - severity: minor   - status: fixed, awaiting QA (2026-12-16 round 3)   - found: 2026-12-16 (origin NEW)
- steps: with one Trial Growth school, one Active Growth school and one Active Enterprise school open Overview.
- expected: the card ("Active schools and monthly contract value by tier") counts the same schools as its Total. actual: Growth "2 schools (PKR 56,000)" + Enterprise "1 school (PKR 48,000)" but "Total: PKR 76,000 / mo" (rows count Trial, total does not). `SuperAdminOverview.tsx:156-170` planRows has no status filter, totalMonthly = Active+Grace+Locked.

## ROUND 3 FIX (developer, 2026-12-16)
- Plan breakdown rows exclude Trial schools like the Total; subtitle "Billing schools (trials excluded) ...". Re-verify: Growth/Enterprise rows add up to the Total with a Trial school present.

## SA-OV-R5-01 Monthly Revenue (MRR) value breaks over two lines on phones
- tags: layout, regression   - severity: cosmetic   - status: verified 2026-12-16 (fixed in design-fixes.css, `PKR 48,000` on one line at 360/375)   - found: 2026-12-16 (run 5, MISSED-EARLIER)
- steps: Overview at 360 or 375 with MRR `PKR 48,000`. expected: figure on one line like the other three cards. actual: "PKR" / "48,000", value height 78px at line-height 39px; the other three values are 39px.
- automation: `QA_EXTRA_ONLY=sa6-profile.cjs npm run qa:run -- --no-build`
