# Staging E2E QA: handoff (read first in a new session)
Updated 2026-12-21. Branch `chore/staging-e2e-skill` (skill + scripts uncommitted; code under test is `fix/launch-accuracy` @ bd57086, already deployed to staging).

## State
- Phase 0 DONE and green: `cd web && npm run qa:staging:preflight` (PREFLIGHT OK), `npm run qa:staging:db` (DB CHECK OK: 38 tables, 34 functions, RLS on all; 1 unwrapped policy `plan_configs.plan_configs_read_all`), `npm run qa:staging:rls` (VACUOUS: tables empty, re-run after seeding).
- Staging = `https://ilmchain-staging.vercel.app`, Supabase ref `gopqygoeaywdxzyifbiw` (ap-southeast-1), functions in `dub1` (latency 0.4-1.1 s on empty lists). Env file `web/.env.staging-full.local` is complete (SA login, keys, session-pooler DB URL, test e-mail base `theatom147@gmail.com`, no inbox access: OTP/links via admin API).
- Staging DB is EMPTY except the Super Admin profile and the 3 `plan_configs` rows (prod-seed). 0 schools. Nothing seeded yet. Ledger initialised (1,887 rows, all OPEN) in `run/ledger.json`.
- Production is EMPTY (owner): no upgrade path to test; prod setup = all 24 migrations in order + `supabase/prod-seed.sql` + deploy + Super Admin bootstrap + dashboard settings.
- Staging was deployed from the working tree on 2026-12-21 (`npm run deploy:staging`, alias -> ilmchain-nkpjcrdjx-ilm-chain.vercel.app). Redeploy only if the owner asks.

## Next action (handoff, end of session 2026-12-22)
Owner stopped the run after phase 2. Phases 0 and 1 DONE (fixes deployed and re-tested). Phase 2 is PARTIAL: see `phase-2.md`.
FIRST in the new session: check that staging is fast again (`cd web && npm run qa:staging:preflight`; time a few `serviceClient().from('schools')` reads; P2-06 = Supabase REST/pooler bursts of 1-127 s). If still slow, do not sweep: tell the owner to check the Supabase dashboard (compute size, pooler) and wait.
Then re-run phase 2 for what is missing, ONE at a time (never in parallel), using `node scripts/staging-qa/p2-sweep.cjs <slug> <roleKey> <tag> [PAGES]` (timeout is now 3 h; results in `run/walk/<slug>-<tag>/controls-<role>.json`; a run without a `SUMMARY` line is incomplete):
- Al-Hira (alhira) and Roshan (roshan): `admin` (alhira-admin1, roshan-admin1: finish the pages after ad-complaints, use PAGES=), `accountant` (alhira-acct1, roshan-acct1: only ac-overview and ac-classes were reached; run the rest)
- Roshan: `parent` (roshan-fam1), `admin` roshan-admin2 and roshan-admin3 (other campuses), `accountant` roshan-acct2
- Al-Hira `parent` PAGES=settings (P2-04); Super Admin: `node scripts/staging-qa/p2-sweep.cjs alhira superadmin SA`
Role keys: group, admin, accountant, teacher, parent, superadmin. Then: operator-eye walk and first-use checks, judge screenshots, mark ledger rows with exact ids and evidence files, update `phase-2.md`, then phases 3, 4, 4b, 5, 6, 7, 8, 9, X.
Standing owner rules: fix found issues, `npm run deploy:staging`, re-test, continue without asking; collect owner questions in `open-questions.md` (answered after all phases, then fixes and a full re-test). Email budget 25, 19 used. Add data only; never delete.
`lib.cjs`/`ledger.cjs` pick the OLDEST `docs/qa-staging-*` folder with a ledger as the run folder, so all output stays in `docs/qa-staging-2026-12-21/run/`. `docs/qa-staging-2026-12-22/` holds only a leftover sweep copy and can be ignored.
Housekeeping still to do: `docs/modules/teacher.md` (teacher reads own class only); `docs/QA_PLAYBOOK.md` and `docs/qa-cases/_lessons.md` at the end of the run. (`SKILLS.md` updated 2026-12-22.)

## Owner decisions still open (do not block testing; they decide GO)
1. Must unpaid schools be locked automatically and billing reminders sent on their own? (code has no scheduler: candidate C2)
2. Receipt e-mail after each payment? (C3)  3. Absence alert to parents and e-mailed online-class link? (C3)
4. Production migration list: not needed (prod empty). `EMAIL_FROM` verified domain on prod/staging? Dashboard settings (password policy, rate limits, redirect URLs, backups) to be confirmed by the owner.

## Candidate findings to confirm (see `candidate-findings.md`): C1 trial hard-coded 15 days, C2 billing automation absent, C3 3 e-mail events never sent, C4 trial expiry day boundary, C5 lockout cache delay. Also: anon-executable RLS helper functions (hardening), region dub1 vs Singapore DB.

## Working mode (owner, 2026-12-21)
Run phase by phase. After each phase send a MINIMAL report + status (template in the skill, section "Phase gate"), save it as `phase-<n>.md`, then WAIT for the owner's "next". Report findings, do not fix until confirmed.

## Rules (from the owner)
Real database only, never mock. Add data only, never delete. Realistic figures. Never touch production. No inbox access. Report first, fix only after the owner confirms, deploy staging only when asked, production only after the owner says staging is fully tested. Reply in English.

## Log
- 2026-12-21: setup verified, skill + scripts built and hardened, ledger created, nothing tested beyond phase 0.

## 2026-12-22 resume (overrides "Next action" above)
- Owner chose a REDUCED phase 2 set: each role swept once, not per school/campus (`scripts/staging-qa/p2-chain.sh`; logs `run/logs/p2-chain-*.log`). Skipped runs (second school, admin2/admin3, accountant2) stay NOTRUN with this reason; a GO needs the owner to accept that gap. Isolation is still tested in phases 5-6.
- Branch `fix/staging-qa-findings` (uncommitted). Migration 202612260001 is local only; applying it to staging and deploying needs the owner's OK. Open owner questions: deploy, region, e-mails, billing lockout, trial length.
- Al-Hira parent full sweep results were overwritten by the settings canary; only the counts in phase-2.md remain.

## 2026-12-22 steps 7-8 done
Staging runs uncommitted code on top of f0bd6d1 (ilmchain-crkuo35xx), region sin1. Details: findings.md "Step 7-8" and "Review follow-up". Open: P2-06, P5-01, P5-02, CSP, P4-01, P1-01 not re-timed. Next: step 9 (owner manual pass). Production needs prod DB region check.

## 2026-12-25 state (session end)
Report: REPORT.md. Verdict PARTIAL. rows 1905 | OPEN 117 | PASS 1584 | FAIL 12 (blocker 0, major 6) | NA 105 | NOTRUN 87 (owner-accepted 0) | stale unreviewed 0
Build d85ffdb. Staging slow/down on 2026-12-25; do not start browser sweeps until owner checks the dashboard.
Next: API-only tests on stg-run-1224 (locked writes, trial/billing, soft delete, parallel payments; notification_logs 22 of 25), then Roshan sweeps, walk:owner:A, walk:teacher:A.
Uncommitted: report, scripts in web/scripts/staging-qa/, SKILLS.md, findings.md.

Later 2026-12-25: fixes on branch fix/staging-qa-final (uncommitted, not deployed). Next: owner OK to commit and deploy to staging, then re-test the FAIL rows.
