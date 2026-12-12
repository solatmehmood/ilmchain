# Backend wiring (Supabase) — plan and handoff

Status: NOT STARTED (2026-12-12). Frontend is 100% mock (`authService.ts`, `*Store.tsx`, localStorage). Migrations, RLS, API routes and `apiGuard.ts` exist but the UI does not call them.
Rule: do not connect the keys in Vercel until phase 2 is done, otherwise `middleware.ts` activates and every portal URL redirects to `/login` (see `DEPLOYMENT.md`).

## HANDOFF (read first in a new session)
- Branch: `feat/supabase-backend` (NOT merged to `main`; `main` auto-deploys to Vercel prod in mock mode). Keys in `web/.env.local` (git-ignored) point to the DEV Supabase project; schema + grants already applied there (`supabase/cloud-setup.sql`, `migrations/202612120001_api_grants.sql`), demo users seeded (`web/scripts/supabase/seed-auth-users.mjs`).
- Mode switch: `NEXT_PUBLIC_BACKEND=supabase` + keys. Default (no flag) = mock. Test Supabase mode on a SECOND dev server so :3010 stays mock: `cd web && NEXT_DIST_DIR=.next-sb NEXT_PUBLIC_BACKEND=supabase NODE_ENV=development npx next dev --port 3011` (afterwards `git checkout web/tsconfig.json web/next-env.d.ts`, kill only that server).
- Done: auth for 6 roles (`supabase-auth-check.cjs` 33/33), DB-created school login (`supabase-login-check.cjs` 9/9), Super Admin data (`supabase-sa-check.cjs` 9/9). Pattern to copy for the next role: `lib/services/superAdminApi.ts` (API client + db->UI mapping) + store hydrates from API in supabase mode and writes through with rollback via re-sync (`superAdminStore.tsx` `syncFromDb` / `writeThrough`); keep store public API unchanged; guard fetch by role.
- Done since: Executive, School Admin, Accountant, Parent (see status log). NEXT: Teacher. Per role: write `supabase-<role>-check.cjs` (DB-verified persistence + reload), run mock-mode smoke (`ROLE=<role> smoke.cjs` must stay green), update this file + `docs/modules/<role>.md`, commit.
- Rules: never change dummy data/layout; ids map via `lib/supabase/idMap.ts` (`sch-N`/`cmp-N` <-> uuid); synthetic test rows must be cleaned up; do not put real data in the dev project.

## Phase 0 — Supabase project (manual, user)
1. supabase.com -> New project (region near users, save DB password).
2. SQL Editor: run in order `supabase/migrations/202612080001_core_schema.sql`, `...0002_rls_and_guards.sql`, `...0003_storage_buckets.sql`, then `supabase/seed.sql` (3 schools, campuses, session, discount rules, fee structures).
3. Settings -> API: copy URL, `anon` key, `service_role` key (secret).
4. `cp web/.env.example web/.env.local`; fill `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_APP_URL=http://127.0.0.1:3010`.
5. Auth -> Providers: email on; for demo turn "Confirm email" off or keep `email_confirm: true` (the script does).
6. Create demo users + profiles: `cd web && node --env-file=.env.local scripts/supabase/seed-auth-users.mjs` (7 users, same emails/passwords as the mock logins; idempotent).
7. Parent: add a `students` row and a `parent_students` link for `imran.malik@family.pk` (not in seed.sql yet — write `supabase/seed-demo-data.sql`).

## Phase 1 — Auth (one PR)
- `lib/services/authService.ts`: replace mock `authenticateSuperAdmin/SchoolUser` with `supabase.auth.signInWithPassword` + profile fetch; keep the exact error strings QA asserts (see ARCHITECTURE §4) and the order of checks (trial expired, lockout, school membership, role enabled, campus match).
- `AuthProvider`: session from Supabase (`onAuthStateChange`) instead of `ilmchain_auth_session_v1`; sign-out -> `/api/auth/signout`; keep "Signed out securely." toast.
- `middleware.ts` already enforces role-prefix, inactive, forced password change; verify with all 6 logins and cross-role URLs.
- Keep a mock fallback when `isSupabaseConfigured()` is false so local/demo mode still works.

## Phase 2 — Per-role data (order: Super Admin -> Executive -> Admin -> Accountant -> Teacher -> Parent)
For each role: replace the role store's mock arrays with fetches to its `/api/<role>/*` routes (list in ARCHITECTURE §10), keep the store's public API unchanged so views/overlays do not change (layout is locked: never change dummy-data DOM/labels), keep optimistic updates + toast Undo (refs for latest state).
Per role: loading + error + empty states, reload persistence, double-submit guard, server-side school_id/campus_id validation.
| Role | Routes to wire | Store |
|---|---|---|
| Super Admin | `/api/super-admin/{plans,schools,schools/[id]}` | `superAdminStore` |
| Executive | `/api/executive/{campuses,issues,notices,overview,staff}` | `executiveStore`, `executiveCampus.ts` |
| Admin | `/api/admin/{classes,discount-rules,expenses-assets,students,whatsapp-config}` | `adminStore` |
| Accountant | `/api/accountant/{activities,challans,payments}` | `accountantStore` (shares discount rules with admin) |
| Teacher | `/api/teacher/{attendance,diary,exam-marks,online-classes,tests}` | `teacherStore` |
| Parent | `/api/parent/{children,feedback}` | `parentStore` |
Missing API routes (UI has the feature, no route yet): PTM, online-class links for parent, notices read for parent, report card. Add as needed.

## Phase 3 — Verify
- `ROLE=<role>` strict/overlaydiff2/smoke must stay at zero GAPs (data diffs are DATA).
- `role-module-qa` / `full-app-e2e-qa`: login matrix, role redirects, tenant/campus isolation (use Northfield/CedarHill-like second school seed), 401/403 API matrix, reload persistence.
- Re-baseline `docs/qa-specs` only for approved UI changes (data rows change labels).

## Phase 4 — Deploy
Add the 3 Supabase env vars + `NEXT_PUBLIC_APP_URL` in Vercel (Production + Preview), redeploy. Optional: Supabase integration from the Vercel Marketplace injects them.
Also: email provider key (`RESEND_API_KEY` or `BREVO_API_KEY`), `GEMINI_API_KEY` for SkolBuddy, WhatsApp config (`/api/admin/whatsapp-config`).

## Status log (newest first)
- 2026-12-12: Phase 2 Parent DONE (dev project). `parentStore.tsx` hydrates (role `parent`) via `parentApi.ts` from `/api/parent/{children,feedback}` and writes complaints through; children route now also returns tests, receipts and online teacher name; mock mode unchanged (`smoke-parent.cjs` 77/78, the known `ptm: row` no-data failure). Seed `seed-parent-data.mjs` (after `seed-demo-data.mjs`). `supabase-parent-check.cjs` 12/12. Not persisted: complaint category/child, per-student test scores, PTMs, online join logs. No production build run.
- 2026-12-12: Phase 2 Accountant DONE (dev project). `accountantApi.ts` + `accountantStore.tsx` hydrate (role `accountant` only) students, fee structures, rules, monthly activities, challans, payments; writes run through an ordered queue that reloads when empty. UI challan id = `challan_no` (uuid kept in a ref), payment id = `receipt_no`. API changes: challans POST takes `grades[]`, `apply_discounts`, `extra_label`, `extra_amount_pkr`; activities has `DELETE ?id=`; payments POST accepts `receipt_no` (`RC-` + time digits in Supabase mode, unique per school); discount-rules PATCH allows `accountant` with a profile-scoped service-role write (RLS allows only group/admin). Rules: Supabase mode never adds or removes an activity charge on a Paid challan; generated discounts come from each student's concession in the DB. Seed adds 5 challans + 3 payments. `supabase-accountant-check.cjs` 13/13, admin check 15/15, mock accountant smoke 95/95. Not persisted: fee reminders (`markReminded`, no email/WhatsApp sent) and the session activity log. Generated challan numbers are `CH-YYYYMM-…` and replace the temporary ones after reload.
- 2026-12-12: Phase 2 School Admin DONE (dev project). `adminStore.tsx` hydrates (role `admin` only) from `/api/admin/{discount-rules,classes,students,expenses-assets}` + `/api/executive/issues` and writes through (`adminApi.ts`); creates re-sync to swap temp ids for DB ids; mock mode unchanged. Demo rows seeded by `web/scripts/supabase/seed-demo-data.mjs` (same as `supabase/seed-demo-data.sql`; Imran Malik linked to ST-2601/2604). `classes` GET now returns `teacher_name`. E2E `qa-knowledge/supabase-admin-check.cjs` 15/15 (rules, class fee API, expense, asset, complaint reply, admit student, reload). Student `id` = admission no, uuid in `dbId`; fee total edit moves tuition only (activity/computer kept). NOT persisted (local only): staff, tests, online classes, session-only page ext (class add/edit, events, PTM, profile); `attendancePct` fixed 100; guardian email not sent on admit (would create a real auth user); class teachers Sana/Kamran show blank (no profiles seeded); Edit Fee UI button hidden while an Accountant exists (design rule).
- 2026-12-12: Phase 2 Executive DONE (dev project). `executiveApi.ts` + `executiveStore.tsx` (`syncFromDb`/`writeThrough`, same pattern as SA) wire staff, notices, issues; mock mode unchanged (`ROLE=group smoke.cjs` 74/74). API fixes: notices POST now accepts the UI audience values (`Parents & Staff|All Staff|Parents Only`; was All/Parents/Teachers/Staff -> every UI notice would 400); staff route now reads/writes `assignment`, PATCH accepts `full_name/phone/assignment`, new `DELETE ?id=` (profile + auth user). Mapping: role admin/accountant/teacher <-> School Admin/Accountant/Teacher; `is_active=false` <-> "On Leave". `supabase-executive-check.cjs` 8/8 (issue reply via UI; notice + staff via session API; DB + reload verified). Not persisted (stay local, no column/route): campus info edits (`updateCampusInfo`), added expenses, `campusStats` (static dummy), session name. Notes: Add-staff gets a temp id then resyncs to the DB uuid (a follow-up edit within ~1s may hit the temp id -> error toast + resync); staff Undo-after-delete re-creates the account (new id + new temp password); no email sent for new staff yet.
- 2026-12-12: DB-created school login DONE: public `/api/public/school?slug|id` (no email/fees/limits, rate limited, deleted hidden), `useLoginSchool` hook on login pages, AuthProvider loads the signed-in user's school from the DB. `supabase-login-check.cjs` 9/9; auth 33/33 and mock-mode executive smoke (74 OK) still pass.
- 2026-12-12: Phase 2 Super Admin DONE (dev project). `superAdminStore.tsx` hydrates from `/api/super-admin/{schools,plans}` and writes through (`superAdminApi.ts`) when `NEXT_PUBLIC_BACKEND=supabase`; mock mode unchanged (smoke 28/28). Fixed API bug: school POST `discount_rules` insert hit RLS (now service-role client). E2E `web/scripts/qa-knowledge/supabase-sa-check.cjs` 9/9 (create, campus + principal provisioned, reload, edit, soft delete, Deleted page, purge, plans list). Not yet persisted (local only): billing rules, campus feature overrides, school slug edits, invoices/activity log, revenue series; student/staff counts show 0 until students module is wired. Gap: schools created in the DB cannot sign in yet (login pages look the school up in the mock list; anon cannot read `schools`) — needs a public sanitized school-by-slug endpoint. Toast "credentials sent" is design copy; no email is sent until `/api/notify` is wired.
- 2026-12-12: Phase 1 auth DONE (flag-gated, 33/33 `supabase-auth-check.cjs`).
- 2026-12-12: plan written; seed script `web/scripts/supabase/seed-auth-users.mjs` added. Next: user completes Phase 0.
