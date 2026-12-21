# Staging E2E QA: handoff (read first in a new session)
Updated 2026-12-21. Branch `chore/staging-e2e-skill` (skill + scripts uncommitted; code under test is `fix/launch-accuracy` @ bd57086, already deployed to staging).

## State
- Phase 0 DONE and green: `cd web && npm run qa:staging:preflight` (PREFLIGHT OK), `npm run qa:staging:db` (DB CHECK OK: 38 tables, 34 functions, RLS on all; 1 unwrapped policy `plan_configs.plan_configs_read_all`), `npm run qa:staging:rls` (VACUOUS: tables empty, re-run after seeding).
- Staging = `https://ilmchain-staging.vercel.app`, Supabase ref `gopqygoeaywdxzyifbiw` (ap-southeast-1), functions in `dub1` (latency 0.4-1.1 s on empty lists). Env file `web/.env.staging-full.local` is complete (SA login, keys, session-pooler DB URL, test e-mail base `theatom147@gmail.com`, no inbox access: OTP/links via admin API).
- Staging DB is EMPTY except the Super Admin profile and the 3 `plan_configs` rows (prod-seed). 0 schools. Nothing seeded yet. Ledger initialised (1,887 rows, all OPEN) in `run/ledger.json`.
- Production is EMPTY (owner): no upgrade path to test; prod setup = all 24 migrations in order + `supabase/prod-seed.sql` + deploy + Super Admin bootstrap + dashboard settings.
- Staging was deployed from the working tree on 2026-12-21 (`npm run deploy:staging`, alias -> ilmchain-nkpjcrdjx-ilm-chain.vercel.app). Redeploy only if the owner asks.

## Next action
Phase 1: create School A "Al-Hira Grammar School" (Growth, 1 campus) and School B "Roshan Education Network" (Enterprise, 3 campuses) through the Super Admin UI, then the rest of `references/seed-spec.md`. Then phases 2-9 in order, ticking the ledger as you go.

## Owner decisions still open (do not block testing; they decide GO)
1. Must unpaid schools be locked automatically and billing reminders sent on their own? (code has no scheduler: candidate C2)
2. Receipt e-mail after each payment? (C3)  3. Absence alert to parents and e-mailed online-class link? (C3)
4. Production migration list: not needed (prod empty). `EMAIL_FROM` verified domain on prod/staging? Dashboard settings (password policy, rate limits, redirect URLs, backups) to be confirmed by the owner.

## Candidate findings to confirm (see `candidate-findings.md`): C1 trial hard-coded 15 days, C2 billing automation absent, C3 3 e-mail events never sent, C4 trial expiry day boundary, C5 lockout cache delay. Also: anon-executable RLS helper functions (hardening), region dub1 vs Singapore DB.

## Rules (from the owner)
Real database only, never mock. Add data only, never delete. Realistic figures. Never touch production. No inbox access. Report first, fix only after the owner confirms, deploy staging only when asked, production only after the owner says staging is fully tested. Reply in English.

## Log
- 2026-12-21: setup verified, skill + scripts built and hardened, ledger created, nothing tested beyond phase 0.
