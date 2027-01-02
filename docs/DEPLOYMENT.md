# Deployment — Vercel project setup for `web/`

Goal: every push to `main` on GitHub deploys `web/` to Vercel production; other branches get preview URLs.
Status (2026-12-14): without `NEXT_PUBLIC_BACKEND=supabase` a deploy is the mock demo app with demo logins. With it, the app uses Supabase (gaps: `progress/backend.md`). Demo passwords are in the repo and client bundle, so production needs its own Supabase project with no demo users. Vercel project: `ilmchain-app` (team `ilm-chain`), production URL `https://ilmchain-app.vercel.app`; `marketing` is a separate project.

## Release flow (user, 2026-12-15): local, then staging, then production
Run from `web/`. Each step only after the owner confirms.
Branches (owner, 2026-12-29): `dev` holds staging code, `main` holds production code. Deploy staging from `dev` and production from `main`; `main` moves only after the owner says staging is fully tested.
1. Local: `npm run db:start` (Supabase in Docker: migrations + `prod-seed.sql`), then `npm run dev:local` (http://localhost:3011, keys in `web/.env.local`; data survives `npm run db:stop`).
2. Staging: `npm run deploy:staging` (https://ilmchain-staging.vercel.app, Vercel Preview env, cloud test database, behind Vercel sign-in).
3. Production: `npm run deploy:prod` (https://ilmchain-app.vercel.app, `ilmchain-prod` database).
Deploys upload the working folder, so commit what you deploy. Vercel is not connected to git.
A push to `dev` deploys staging by itself (`.github/workflows/ci.yml`, after typecheck, lint:tokens and build pass; needs repo secrets `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`). Production and database migrations stay manual.

## One-time setup (Vercel dashboard)
1. Push the repo to GitHub (`git push origin main`; remote `https://github.com/solatmehmood/skolgrid.git`).
2. Vercel -> Add New -> Project -> import the GitHub repo (authorize the Vercel GitHub app for it).
3. **Root Directory = `web`** (the Next.js app is not at the repo root). Framework preset: Next.js (auto-detected).
4. Build settings (defaults): install `npm install`, build `next build`, output default. Node.js 22.x or newer.
5. Environment Variables (Production + Preview), names from `web/.env.example`:
   - `NEXT_PUBLIC_BACKEND=supabase` (required for real auth/data; omit for the mock demo)
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (public)
   - `SUPABASE_SERVICE_ROLE_KEY` (secret, server only, never `NEXT_PUBLIC_`)
   - `NEXT_PUBLIC_APP_URL` (the production URL / custom domain)
   - `RESEND_API_KEY` or `BREVO_API_KEY`, `EMAIL_FROM`
   - `GEMINI_API_KEY`
   Without the flag and Supabase keys the app runs in mock/preview mode (`isSupabaseConfigured()` false; middleware passes through).
6. Settings -> Git: Production Branch = `main`.
7. Deploy. Later: Settings -> Domains to attach a custom domain.

## Support login address
Each environment needs a second domain on the same Vercel project, set as `NEXT_PUBLIC_SUPPORT_URL` before the build; `NEXT_PUBLIC_APP_URL` must be the address Super Admin uses. Staging: `ilmchain-staging-support.vercel.app`, re-pointed by `deploy:staging`, **not yet by CI** (the workflow change needs a token with `workflow` scope): after a CI deploy run `vercel alias set <deployment> ilmchain-staging-support.vercel.app`. Pass Vercel sign-in once on it. Keep Supabase "single session per user" off.

## Function region
`web/vercel.json` `regions` must match the Supabase database region (staging is Singapore, so `sin1`). The file is shared by staging and production: check the production database region before a production deploy.

## Separate projects
`landing/` (Next.js) and `marketing/` (static HTML) are not part of the `web` project. Create one Vercel project each with Root Directory `landing` or `marketing`.

## Before relying on a production deploy
- Run locally from `web/`: `npm run typecheck`, `npm run lint:tokens`, `NODE_ENV=production npx next build` (stop the dev server first; build and dev share `web/.next`).
- Apply `supabase/migrations/*.sql` to the Supabase project before enabling real auth.
- `web/.next`, `*.tsbuildinfo`, `.env*` are git-ignored; never commit secrets.

## CLI alternative
`npm i -g vercel`, then in `web/`: `vercel link`, `vercel env pull` (sync env), `vercel --prod` (manual deploy), `vercel git connect` (link repo).

## Troubleshooting
- 404 / "no Next.js detected": Root Directory is not `web`.
- Build fails on types: run `npm run typecheck` locally first.
- Login redirect loops after adding Supabase keys: `middleware.ts` becomes active (role-prefix checks); confirm profiles exist and migrations are applied.
- Console `favicon.ico` 404 is a known open item.

## Database migrations per release
Deploys do not touch the database. A new file in `supabase/migrations/` must be run in the target project's Supabase SQL Editor (staging first).
- `202612160001_profile_reactivation_guard.sql`: applied to staging by the owner on 2026-12-16. **Not applied to production.**

## Production stack (2027-01-02)
Database: Supabase Mumbai (`ap-south-1`), all migrations applied, public signup off. App region: `npm run deploy:prod` uses `web/vercel.prod.json` (`bom1`); staging stays `sin1` (`vercel.json`). First production deploy 2027-01-02 (`main` 589afc0); support domain `ilmchain-app-support.vercel.app` is on the project. `supabase/prod-seed.sql` (subscription plans) is obsolete; do not run it.
