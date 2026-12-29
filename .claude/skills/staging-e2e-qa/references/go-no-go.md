# Go / No-Go gate (phase 9)

> Where this file differs, `CLAUDE.md` wins: no subscription plans or size limits, grace or read-only mode (rules 15, 16); no forced password change; no SMS; one Export button, CSV only; school/person columns left-aligned (rule 6).

## Severity
- **Blocker**: wrong money/figure, cross-tenant or cross-role data exposure or write, data loss, login/first-sign-in failure, a core flow that cannot complete, 5xx on a main path, unsafe migration order, secret exposure.
- **Major**: wrong non-money figure, validation gap that stores bad data, silent failure (success toast without saved row), unusable at a supported width, > 8 s page/API at seed volume, missing guard on a non-sensitive route.
- **Minor**: wording, spacing, contrast near threshold, non-blocking console warning, slow (2–8 s) route.
- **Cosmetic**: polish only. Known/accepted items carry an id from `docs/KNOWN_ISSUES.md` and are not new findings unless worse.

## Verdict rules
- **GO**: zero blockers, zero majors open, every phase `PASS` or `NOT RUN` with an owner-accepted reason, data intact, prod-readiness list complete.
- **GO WITH CONDITIONS**: zero blockers; majors listed with owner acceptance and a dated fix; conditions written (e.g. "apply migration X first").
- **NO-GO**: any blocker, any unrun mandatory phase (0–6), unverifiable deployed commit, or manifest mismatch.
- Never GO from a `PARTIAL` report. Never claim "verified" without the command output / evidence path next to it.

## Production-readiness checklist (each line: done / not done / owner-confirmed)
1. Commit under test = commit to deploy to production (hash, clean `git status`, tag/branch). Build gates on that commit: `npm run typecheck`, `npm run lint:tokens`, `NODE_ENV=production npx next build` (stop dev server first).
2. Migrations: full ordered list for production, each additive and re-runnable; applied on staging (db-check OK); production state read by the owner; run order = migrations that the *old* code needs before deploy, deploy, then those that the new code needs after (per CLAUDE.md notes, e.g. `200001` before code, `210001-2` after). Rollback note for each.
3. Production environment: separate Supabase project with **no demo/QA users or schools**, clean DB, `NEXT_PUBLIC_BACKEND=supabase`, keys, `NEXT_PUBLIC_APP_URL` = real domain, `EMAIL_FROM` on a verified sender domain (not a personal Gmail), Brevo/Resend key, `GEMINI_API_KEY` if the assistant ships, WhatsApp config decision, Vercel region = DB region, custom domain + SSL, Auth redirect URLs, password policy and rate limits set by hand in the production dashboard, backups/PITR on, first Super Admin bootstrap (`scripts/supabase/create-superadmin.mjs`, password rotated, not left in a file).
4. Data safety: backup/snapshot taken immediately before the migration; restore tested at least once on staging; no QA tooling pointed at production (`_guard.cjs`, `lib.cjs` guards intact).
5. Monitoring: Vercel logs/alerts, Supabase logs, error budget, a person watching the first hours; Brevo webhook reachable (`webhooks/brevo` accepts batches).
6. Known gaps accepted in writing by the owner (invoices table absent, plan "included features" not applied, WhatsApp, admin family links, earlier-month Executive filters, etc. — copy the current list from `docs/KNOWN_ISSUES.md`).
7. Support readiness: owner and client accounts, credential hand-over procedure (temporary passwords, first sign-in), client onboarding steps, guides content present.
8. Owner manual checks recorded: e-mail look/delivery of onboarding, credentials, reset, billing status (`email-check.cjs` is local-only; the owner confirms on staging).
9. Smoke script for day one on production after deploy: login each role, one read per portal, no writes except one clearly tagged test school the owner approves.

## Report skeleton (`docs/qa-staging-<date>/REPORT.md`)
```
VERDICT: GO | GO WITH CONDITIONS | NO-GO | PARTIAL   (one line, first line of the file)
Target: staging URL · commit <hash> (+ uncommitted files) · DB ref <ref> (region) · migrations (latest) · function region
Real-DB proof: preflight output, db-check output
Data created: schools, campuses, users by role, students, challans, payments (PKR sum), attendance rows, marks rows; real-path vs bulk-path
Phase results: 0..8 each `x/y` with failures
Findings: id · severity · role/page/API · steps · expected · actual · evidence path · KNOWN? · owner decision needed?
Calculation reconciliation tables (calculations.md §Output)
Toast truth table · screens opened by width · past-defect cases · NOT RUN list with reasons
Manifest diff (rows before/after security phase)
Performance table (median/p95)
Prod-readiness checklist (above) with status
Owner decisions required · fixes proposed (not applied without OK) · retest plan
```
Append to `docs/qa-cases/_lessons.md` (misses, false alarms, new rules) and update `docs/KNOWN_ISSUES.md`, `docs/QA_PLAYBOOK.md`, `docs/progress/` in the same task.

## After owner-approved fixes
Fix on its own branch, run typecheck/lint:tokens/build, `npm run deploy:staging` (only when asked), re-run the affected phases **and** the regression map for shared files (`QA_PLAYBOOK.md` §8), re-run preflight + db-check, re-count manifest, update the report with before/after evidence. Production deploy only on the owner's explicit instruction after staging is fully tested.
