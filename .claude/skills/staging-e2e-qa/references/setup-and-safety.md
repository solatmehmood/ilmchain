# Setup and safety (phase 0)

## Env file `web/.env.staging-full.local` (git-ignored by `.env*`, mode 600)
| Key | Use |
|---|---|
| `STAGING_URL` | `https://ilmchain-staging.vercel.app` (alias set by `npm run deploy:staging`; behind Vercel deployment protection) |
| `VERCEL_AUTOMATION_BYPASS_SECRET` | header `x-vercel-protection-bypass` on staging-origin requests only (lib.cjs routes it per origin; sending it to every origin breaks Google Fonts with CORS = harness artefact) |
| `STAGING_SUPABASE_URL`, `STAGING_SUPABASE_ANON_KEY` | API URL `https://<ref>.supabase.co` (not the dashboard link), publishable key: attacker-view tests |
| `STAGING_SUPABASE_SERVICE_ROLE_KEY` | secret key: seeding volume, SQL-equivalent reads, admin API (`generateLink`, createUser). Never to fix a failing check |
| `STAGING_SA_EMAIL`, `STAGING_SA_PASSWORD` | staging Super Admin |
| `STAGING_TEST_EMAIL_BASE` | owner's Gmail; test addresses are `<user>+stg-<tag>@gmail.com` |
| `STAGING_DB_URL` | Postgres session-pooler URI `postgresql://postgres.<ref>:<url-encoded-pw>@aws-…pooler.supabase.com:5432/postgres` (direct `db.<ref>` host is IPv6-only and unreachable here). Read-only use |
| `VERCEL_TOKEN` (optional) | read deploy/commit/logs |
Staging project ref today: `gopqygoeaywdxzyifbiw` (Singapore). Production ref: `unqdfdblohadjthyzfaz` (in `.env.production.local`; never use). If any value points at production, **stop**.

## Preflight checklist (all must pass or be reported)
1. `node scripts/staging-qa/preflight.cjs` → `PREFLIGHT OK` (URL+bypass, keys, bundle host, SA UI login, `mode: supabase`, no demo tenant, 0 console errors, latency + `x-vercel-id` region).
2. `node scripts/staging-qa/db-check.cjs` → `DB CHECK OK` (tables/functions/columns from every migration present, RLS on every table, unwrapped helper policies listed).
3. **Deployed commit = commit under test.** `npm run deploy:staging` uploads the working tree (Vercel is not git-connected). Record `git rev-parse --short HEAD`, `git status --short`, and the preview URL. Uncommitted changes in `web/` shipped ⇒ say so.
4. **Migration parity with production.** List applied versions on both (`select version from supabase_migrations.schema_migrations order by 1` if present; else column/table probes as `db-check` does). Production gets migrations in order, additive, before the code: `202612160001`, `170001`, `180001-3`, `190001-2`, `200001`, then deploy, `210001-2`, `220001`, `230001`, `240001-4`, `250001-2` (confirm against CLAUDE.md "Known open items"). Do not connect to production; ask the owner to run the query and paste the result.
5. **Dashboard settings** (cannot be read from code; ask the owner to confirm each): Auth password policy (min 8, letters+digits), Auth rate limits, Auth redirect URLs (staging + prod domain), SMTP/Brevo sender domain verified, `EMAIL_FROM`, Vercel env (`NEXT_PUBLIC_BACKEND=supabase`, keys, `NEXT_PUBLIC_APP_URL`, `GEMINI_API_KEY` if the assistant is in scope), Supabase backups/PITR on for production, PostgREST `max_rows`.
6. **Regions**: `vercel.json` `regions` vs DB region; record median API latency from `preflight`.
7. Clock: "today" is Asia/Karachi (`getAppToday()`); note the current PKT date and the academic-year context (April–March) in the report.

## Safety rules for scripts
- Every staging script starts with `L.guard('<name>')` (refuses localhost, production host/app, production ref inside `STAGING_DB_URL`).
- Writes go through `L.api` (real routes) or, for volume only, `L.serviceClient()`. Record every created id in `OUT/manifest.json` (`docs/qa-staging-<date>/run/`; no passwords or keys).
- Destructive/IDOR/rate-limit tests use throwaway records. Sweeps classify state-changing verbs (restore, mark paid, record payment, send, approve, promote, start year, delete, suspend) as destructive and skip them on seed data (lesson 2026-12-15).
- Never run two Playwright sweeps at once. Re-run a failing timing step once before logging it (known flakes: `QA_PLAYBOOK.md` §5).
- Rate-limited Supabase auth e-mail: use `generateLink`, not repeated Forgot Password sends.
