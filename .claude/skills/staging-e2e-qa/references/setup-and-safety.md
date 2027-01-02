# Setup and safety (phase 0)

## Env file `web/.env.staging.local` (git-ignored by `.env*`, mode 600)
| Key | Use |
|---|---|
| `STAGING_URL` | `https://ilmchain-staging.vercel.app` (alias set by `npm run deploy:staging`; behind Vercel deployment protection) |
| `VERCEL_AUTOMATION_BYPASS_SECRET` | header `x-vercel-protection-bypass` on staging-origin requests only (lib.cjs routes it per origin; sending it to every origin breaks Google Fonts with CORS = harness artefact) |
| `STAGING_SUPABASE_URL`, `STAGING_SUPABASE_ANON_KEY` | API URL `https://<ref>.supabase.co` (not the dashboard link), publishable key: attacker-view tests |
| `STAGING_SUPABASE_SERVICE_ROLE_KEY` | secret key: seeding volume, SQL-equivalent reads, admin API (`generateLink`, createUser). Never to fix a failing check |
| `STAGING_SA_EMAIL`, `STAGING_SA_PASSWORD` | staging Super Admin |
| `STAGING_TEST_EMAIL_BASE` | owner's Gmail; test addresses are `<user>+stg-<tag>@gmail.com` |
| `STAGING_DB_URL` | Postgres session-pooler URI `postgresql://postgres.<ref>:<url-encoded-pw>@aws-…pooler.supabase.com:5432/postgres` (direct `db.<ref>` host is IPv6-only and unreachable here). Read-only use |
| `CRON_SECRET` (optional) | without it the billing e-mail job cannot be run: NOTRUN |
| `VERCEL_TOKEN` (optional) | read deploy/commit/logs |
Staging project ref today: `gopqygoeaywdxzyifbiw` (Singapore). Production ref: `unqdfdblohadjthyzfaz` (in `.env.prod.local`; never use). If any value points at production, **stop**.

## Preflight checklist (all must pass or be reported)
1. `node scripts/staging-qa/preflight.cjs` → `PREFLIGHT OK` (URL+bypass, keys, bundle host, SA UI login, `mode: supabase`, no demo tenant, 0 console errors, latency + `x-vercel-id` region).
2. `node scripts/staging-qa/db-check.cjs` → `DB CHECK OK` (tables/functions/columns from every migration present, RLS on every table, unwrapped helper policies listed).
3. **Deployed commit = commit under test.** A push to `dev` deploys staging through CI (`.github/workflows/ci.yml`); CI does not re-point `ilmchain-staging-support.vercel.app`, `npm run deploy:staging` points both. Record `git rev-parse --short HEAD`, `git status --short`, and that both addresses serve the same deployment. Never push to `dev` during a run.
4. **Migration parity with production.** List applied versions on both (`select version from supabase_migrations.schema_migrations order by 1` if present; else column/table probes as `db-check` does). Production is a new project: apply every file of `supabase/migrations` in name order (latest `202612480001_support_sessions.sql`); see `docs/OPEN_ITEMS_LOG.md`. Do not connect to production.
5. **Dashboard settings** (cannot be read from code; ask the owner to confirm each): Auth password policy (min 8, letters+digits), Auth rate limits, Auth redirect URLs (staging + prod domain), SMTP/Brevo sender domain verified, `EMAIL_FROM`, Vercel env (`NEXT_PUBLIC_BACKEND=supabase`, keys, `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_SUPPORT_URL`, `CRON_SECRET`, `EMAIL_FROM`), Supabase backups/PITR on for production, PostgREST `max_rows`.
6. **Regions**: `vercel.json` `regions` vs DB region; record median API latency from `preflight`.
7. Clock: "today" is Asia/Karachi (`getAppToday()`); note the current PKT date and the academic-year context (April–March) in the report.

## Safety rules for scripts
- Every staging script starts with `L.guard('<name>')` (refuses localhost, production host/app, production ref inside `STAGING_DB_URL`).
- Writes go through `L.api` (real routes) or, for volume only, `L.serviceClient()`. Record every created id in `OUT/manifest.json` (`docs/qa-staging-<date>/run/`; no passwords or keys).
- Destructive/IDOR/rate-limit tests use throwaway records. Sweeps classify state-changing verbs (restore, mark paid, record payment, send, approve, promote, start year, delete, suspend) as destructive and skip them on seed data (lesson 2026-12-15).
- Never run two Playwright sweeps at once. Re-run a failing timing step once before logging it (known flakes: `QA_PLAYBOOK.md` §5).
- Rate-limited Supabase auth e-mail: use `generateLink`, not repeated Forgot Password sends.
