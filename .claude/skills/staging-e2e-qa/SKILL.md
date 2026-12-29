---
name: staging-e2e-qa
description: Release-gate QA on the hosted STAGING stack (real Supabase DB, never mock, never production). Creates two realistic schools from scratch (single-campus and multi-campus), then verifies every portal, cross-portal sync, calculations against SQL, every API, security/tenant isolation, UI and layout, and ends with a GO / NO-GO for production. Use before any production deploy, after any migration, and whenever the user says "test on staging", "go-live check", "end to end on staging" or "can we deploy to prod".
---

# Staging E2E QA — the production go/no-go gate

> Where this file differs, `CLAUDE.md` wins: no subscription plans or size limits, grace or read-only mode (rules 15, 16); no forced password change; no SMS; one Export button, CSV only; school/person columns left-aligned (rule 6).

**First read `docs/QA_REGRESSION_GUIDE.md`** and follow its "Steps followed for a role" and "What connects to what"; update it when a new connection or check is found.

Purpose: prove, on the real hosted database, that Ilmchain is safe to hand to a paying client. Output is a signed **GO / NO-GO** with evidence. Nothing here is "close enough": an unrun check is `NOT RUN`, never `PASS`.

This skill sits on top of `full-app-e2e-qa` (depth procedure), `role-module-qa` (per-role depth) and `senior-qa` (report discipline). Their rules still apply; this skill adds what only a hosted run can prove: real auth + email wiring, hosted RLS/timing, deploy parity, seeding through the real product, calculation reconciliation against SQL, and migration/config parity with production.

## Start here (new session, nothing else needed)
1. Read `docs/qa-staging-*/progress.md` (newest folder) and the memory note `staging-e2e-setup`; then `cd web && node scripts/staging-qa/ledger.cjs status`. If a ledger and progress file exist, **resume** from the next action; never re-seed or restart from zero.
2. Run `npm run qa:staging:preflight` and `npm run qa:staging:db`; both must pass. If `web/.env.staging-full.local` is missing or incomplete, stop and ask the owner for the missing keys (list in `references/setup-and-safety.md`).
3. Read `references/business-rules.md` (candidate findings C1–C5), the owner's open decisions in `progress.md`, then continue with the phase table below.
4. Update `progress.md` and the ledger at the end of every phase, send the minimal phase report, and wait for the owner's "next" (see Phase gate).

## Hard rules (a violation invalidates the run)
1. **Real database only.** Every run starts with `node scripts/staging-qa/preflight.cjs` (cd `web/`). It must print `PREFLIGHT OK`: app = staging URL, deployed bundle uses the staging Supabase project, API says `mode: supabase`, no demo tenant. Mock mode results are worthless here. Production host/app/DB ⇒ the scripts refuse (`lib.cjs guard`).
2. **Never delete or overwrite staging data.** Add only. Tag everything the run creates (`QA-STG` in names, e-mails `<base>+stg-<tag>@gmail.com`). Delete/IDOR/destructive security tests run only against **throwaway records created for that test**, never the realistic seed. After the security phase compare row counts with the seed manifest (`OUT/manifest.json`). Never run `qa-db.cjs restore`, `qa:run` cleanup or any `qa-` slug purge against staging.
3. **Realistic figures everywhere** (PKR fee tiers, real class names, plausible salaries, 25-45 students per section, Pakistani names, +92 phones, school-year April–March). Volumes must exceed the PostgREST 1000-row cap (monthly attendance and exam marks per school > 1000 rows) or paging bugs stay hidden, but need not be larger: every API call costs about 0.5–1 s (Dublin → Singapore), so run API-driven seeding with a pool of 8 and use service-role inserts for raw volume once the real path is proven.
4. **Create through the product, then scale with SQL.** School, owner, admins, staff, first students, families, challans, payments, attendance and marks are created through the real UI/API paths at least once each (that also proves the temp-password and first-sign-in flows). Bulk volume may then use service-role inserts; the report must say which rows came from which path.
5. **Email**: do not read any inbox. Get OTPs/reset links with the admin API (`auth.admin.generateLink`), temp passwords from API responses (or set via admin API and say so). The owner checks email look/delivery by hand; the run only verifies that each flow *triggers* the send (`notification_logs`, provider response) and counts sends (stay under 25; ask before more).
6. **One role in scope at a time for fixes, all roles for verification.** Fixing is a separate step: report first, fix only what the owner confirms, then re-test and redeploy staging. Never deploy production. `npm run deploy:staging` only when the owner asks.
7. **Evidence is newer than the last code edit.** If the deployed code changes mid-run, re-run the affected phases and say which.
8. **No verdict without the ledger.** `ledger.cjs gate` output is quoted in every report; no OPEN rows, no unexplained NOTRUN, no deleted rows.
9. **Failure honesty**: a check that errors (script crash, timeout, `enumerated 0`, empty result where data exists) is a tool failure to fix and re-run, never a pass; read every child's exit code.
10. Secrets never printed. Env file: `web/.env.staging-full.local` (see `references/setup-and-safety.md`).

## Coverage ledger: nothing is skipped silently (mandatory)
The checklists are prose; the ledger makes them countable. `cd web && node scripts/staging-qa/ledger.cjs init` (needs `STAGING_DB_URL`) turns into ONE row each (about 1,800 rows): every checklist line of this skill and its references (long bullets split at `;`), every page × owning role × school, a guard row per page (other roles/anonymous refused), every API method (bad-input row) and every API method × {anonymous + 6 roles} cell with the expected allow/deny derived from the route's `allowedRoles`, every table / policy / function / trigger / storage bucket, every migration, every role walk and cross-tenant row per school and per campus of School B, and every layout width per role.
- Ledger lives in `docs/qa-staging-<date>/run/` (durable, no secrets: never write passwords or keys into it or the manifest). `status`, `list [kind|stale] [status]`, `report` show progress. Re-run `init` after any commit/migration: new routes/tables appear as OPEN, statuses are kept (ids come from the text), a **shrinking** kind or a missing DB URL makes `init` refuse (`--accept-shrink "<reason>"` only if truly intended), and resolved rows whose source changed become **stale** and block the gate until `resolve-stale` reviews them.
- `mark <exact id> PASS "<evidence>"`: PASS needs the **exact** id (no wildcard) and evidence that names an existing non-empty file (saved command output, response body, SQL result, screenshot) or includes the row id. `NA`/`NOTRUN`/`FAIL` may use `prefix*`; `NA`/`NOTRUN` need a real reason, `FAIL` needs `--sev`.
- **Definition of PASS**: executed against staging in this run, evidence file newer than the last deploy, UI screenshots opened and judged. Reading code, "looks fine", inference from a similar page, an earlier build, or a probe on an empty table is NOT a PASS (the RLS probe prints `VACUOUS` for tables with no rows: do not mark `table:`/`policy:` rows from such a run; re-run after seeding with `PROBE_JWT` + `PROBE_SCHOOL_ID` for a user of each school).
- `gate` computes the verdict: any OPEN, any NOTRUN of **any kind** without `--owner-accepted "<where the owner agreed>"` (use only a real owner message), any unreviewed stale row, or a shrunk ledger ⇒ `PARTIAL`; any blocker ⇒ `NO-GO`; majors ⇒ `GO WITH CONDITIONS`; else `GO`. Quote its output in the report. **No verdict is stated without running it.** Never delete rows or edit `ledger.json` by hand to pass the gate.
- The API cell rows are meant to be marked by a script, not by hand: write `staging-qa/api-grid.cjs` (logs in as each role once, loops routes × methods, saves one JSON per route under `run/api/`, then marks each cell with its saved file).

## Long-run discipline (context and time drift)
- `OUT` = `docs/qa-staging-<date>/run/` (durable; override `STG_OUT`). Keep `ledger.json`, `manifest.json` (ids, roles, e-mails, counts; **never passwords or keys**), `results.log`, screenshots, SQL and per-route JSON there, plus `progress.md` and the report one level up, so a lost session or compaction never loses state. Commit only when the owner asks.
- After each phase: `ledger.cjs status`, write `docs/qa-staging-<date>/progress.md` (phase done, rows resolved, created ids, next action, deployed commit, time), then continue. A resumed session starts by reading that file, `ledger.cjs status`, and `manifest.json`: never re-seed, never restart from zero.
- Phases 2, 3 and 7 are the long ones: do them role by role and school by school, ticking ledger rows as you go, not at the end. UI, security and flow checks are interleaved by role (walk → sync → sec → layout for one role before the next), so running out of time leaves whole roles fully verified instead of every role half verified.
- Order of risk if time is short: auth/first sign-in → money (challans, payments, payroll) → tenant/campus isolation and RLS → attendance/marks → parent view → UI/layout. Whatever is not reached is marked NOTRUN with that reason; the verdict becomes `PARTIAL`.

## What is automated vs procedural (be honest in the report)
| Automated and tested on staging | Procedural (run by hand or with scripts written during the run, saved to `web/scripts/staging-qa/`) |
|---|---|
| `preflight.cjs` (real-DB proof, bundle host, SA login, latency/region) · `db-check.cjs` (schema/RLS/functions parity, unwrapped policies) · `rls-probe.cjs` (anon read of every table, anon RPC, write grants, buckets, optional cross-tenant JWT read) · `ledger.cjs` (coverage + gate) | seeding (phase 1), role walks, sync matrix, SQL reconciliation, API role grid, IDOR/escalation, XSS/CSV/upload tests, layout/UX/a11y, failure injection, load, timezone, e-mail rendering. Existing local-only scripts in `qa-knowledge/` are the templates; port them to `lib.cjs` guards. Every script written during a run is saved and listed in `SKILLS.md` |

## Phase gate: report, then wait (owner rule, 2026-12-21)
Run ONE phase at a time. At the end of each phase STOP and send the owner a **minimal phase report**, then wait for an explicit "next" before starting the following phase. Never chain phases on your own.
Minimal phase report (about 15 lines, in chat, and saved as `docs/qa-staging-<date>/phase-<n>.md`):
```
PHASE <n> <name>: DONE | PARTIAL | BLOCKED          time spent: <h>
Done: <what was run, counts x/y>      Not run: <items + reason>
Ledger: <ledger.cjs status totals: OPEN/PASS/FAIL/NA/NOTRUN for this phase's kinds>
Findings: <n blocker / n major / n minor> — one line each: id, severity, role/page/API, what is wrong
Data created: <schools/users/rows> (all tagged, nothing deleted)
Needs from owner: <decisions or inputs, or "none">
Next phase: <n+1 name> — waiting for your "next"
```
After the report: update `progress.md`, `ledger.cjs status`, and stop. Findings found in a phase are reported, not fixed, until the owner confirms (fixes are a separate step). If the owner says "next", start the next phase; if they ask to re-run or dig into something, do that first.

## Phases (do in order; report counts `x/y` per phase)
| # | Phase | Details |
|---|---|---|
| 0 | Preflight | `preflight.cjs`, `db-check.cjs` (schema/RLS/function parity vs `supabase/migrations`), deployed commit, function region vs DB region, env/dashboard settings. `references/setup-and-safety.md` |
| 1 | Seed from scratch | Super Admin creates School A (1 campus) and School B (3 campuses) through the UI; all roles get logins through real flows; volumes and manifest. `references/seed-spec.md` |
| 2 | Per-role walk | Every page, control, drawer, form, state per role per school, reload persistence. Use `controls-sweep`, `element-inventory`, `qa:gate`, operator walk (`docs/qa-cases/_tester-eye.md`). `references/phases-checklist.md` §A |
| 3 | Cross-portal sync | Every write checked in every other portal, then edit/delete/undo and re-check. §B |
| 4 | Calculations | Recompute every figure from SQL and compare to every screen/export/print. `references/calculations.md` |
| 4b | Business rules and time logic | Trial/plan expiry, billing state machine, grace/lockout, plan limits, every e-mail/WhatsApp event, fee due/fine timing, calendar/promotion, payroll lifecycle, credential timing — changed by editing state/dates on a throwaway school. `references/business-rules.md` (candidate findings C1–C5 to confirm first) |
| 5 | API | Every `src/app/api/**/route.ts` × every method × every role + bad input + concurrency. `references/security-api.md` §1 |
| 6 | Security | Tenant/campus isolation, IDOR, escalation, RLS via anon key, auth flows, XSS/CSV injection, uploads, secrets, headers, rate limits. `references/security-api.md` §2 |
| 7 | UI, layout, perf | 6 widths + past-defect cases, screenshots judged by the rubric, a11y, print/PDF/CSV, slow network, console/network errors, timings at seed volume. §C |
| 8 | Time and edges | Month/year rollover (Apr session, Jan), PKT "today", promotion + alumni, date-shifted checks. §D |
| 9 | Report + gate | Self-audit (`extra-checks.md` X13), `ledger.cjs gate`, `references/go-no-go.md` checklist ⇒ GO / NO-GO. Update docs, `_lessons.md`. |
| X | Extra checks | Credentials/sessions/identity, e-mail+WhatsApp content, AI assistant, browser/timezone matrix, plan×feature×role, failure injection, load, supply chain, deployment/ops, privacy, content sweep, change-based regression. `references/extra-checks.md` and `references/business-rules.md` (spread across phases 2–9; all rows must be resolved) |

Run order inside a phase: operator walk first (like a first-time owner), then deterministic scripts, then adversarial inputs. Never run two browser sweeps in parallel (load causes false timeouts).

## Existing tools to reuse (all in `web/scripts/`)
`staging-qa/{lib,preflight,db-check}.cjs` (this skill) · `qa-knowledge/{controls-sweep,element-inventory,qa-gate,qa-fuzz,ux-checks,layout-audit,api-matrix,email-check,launch-seed,launch-pay,launch-flows,launch-flows2,launch-probe,launch-sec,launch-walk,schedule-live-check,payment-proof-live-check}.cjs` — most are written for the local Docker DB (`sa-lib.cjs` aborts on non-local hosts and `_guard.cjs` refuses remote): **copy the logic into `staging-qa/` scripts that import `lib.cjs`**, never weaken those guards. Save new reusable checks in `web/scripts/staging-qa/` and list them in `SKILLS.md`.

## Known facts to check first (found 2026-12-21, verify they still hold)
- `vercel.json` region is `sin1` since 2026-12-22 to match the staging DB (`ap-southeast-1`); `dub1` made API calls 3-4x slower. Check the prod DB region matches before go-live.
- `plan_configs.plan_configs_read_all` policy still calls `auth.uid()` unwrapped (minor perf).
- 12 RLS helper functions (`sg_role()`, `sg_school_id()`, `sg_is_school_writable(uuid)`, `sg_assert_schedule_ok(...)` …) are executable by `anon` through `/rest/v1/rpc`; probe returned only null/false/empty (hardening: revoke from `anon` after confirming no anon policy needs them). Public buckets: `logos`, `avatars` only.
- Open owner decisions from `docs/qa-launch-2026-12-18/REPORT.md` §12 (asset amount per unit, Net Surplus incl. payroll, Partial vs Overdue, teacher own-class posting) — verify the shipped behaviour matches and list any still undecided.
- Previous launch run did **not** cover: Timetable/Syllabus, promotion confirm + Start New Year, print/PDF, 1920px, date-shifted run, slow network/offline, a11y, Super Admin forced-password flow, hosted timings, WhatsApp. They are mandatory here.

## Report (write incrementally to `docs/qa-staging-<date>/REPORT.md`, plus per-phase files)
Sections: verdict line · target (URL, commit, DB project ref, migration list) · real-DB proof · data created (counts, paths) · per phase counts and results · findings table (id, severity blocker/major/minor/cosmetic, role, steps, expected, actual, evidence path) · toast truth table · screens opened by width · NOT RUN + reason · manifest diff (data intact) · prod-readiness checklist · lessons appended to `docs/qa-cases/_lessons.md`. A missing part makes the verdict `PARTIAL`, and `PARTIAL` is never GO.

## After the run
Update `docs/KNOWN_ISSUES.md`, `docs/QA_PLAYBOOK.md` (staging section), `docs/progress/` and `SKILLS.md`; promote every new miss into a script or a checklist line here. Keep this skill current: when the app gains a role, route, API, migration or rule, add it to the references in the same task.
