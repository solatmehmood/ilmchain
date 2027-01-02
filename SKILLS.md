# Skills Index

Update this file whenever a skill is added, renamed or removed.

## Invocable skills (`.claude/skills/<name>/SKILL.md`)

| Skill | Purpose |
|---|---|
| `role-module-qa` | Reads CLAUDE.md + docs, proposes roles/modules, asks which to test, then deep E2E + side-effect regression on the chosen scope |
| `full-app-e2e-qa` | Whole-app E2E + regression sweep: all roles, tenant/campus isolation, reload persistence, telemetry, layout |
| `staging-e2e-qa` | Release gate on the hosted STAGING stack (real Supabase, never mock/prod): seeds two realistic schools from scratch, walks every role, cross-portal sync, SQL calculation reconciliation, API matrix, security/isolation, UI/layout/perf, ends with GO / NO-GO. References in `.claude/skills/staging-e2e-qa/references/` (setup-and-safety, seed-spec, phases-checklist, calculations, security-api, go-no-go) |
| `write-test-cases` | Same case format and full coverage checklist for every role; update cases on every feature, change or bug |

## Shared knowledge (loaded by both QA skills)

| File | Purpose |
|---|---|
| `.claude/skills/_shared/app-knowledge.md` | Condensed app map: roles, logins, routes, API, access matrix, UI, persistence, known non-bugs, regression map. Keep current when app changes |

| `docs/qa-specs/<role>/*.json` + `web/scripts/qa-knowledge/snapshot.cjs` | Per-page UI baselines (every button/link/input: label, class, icon, attrs, computed style) and the diff tool. Re-baseline with `UPDATE=1` only after approved UI changes |
| `.claude/skills/_shared/visual-and-truth-checks.md` | Mandatory visual, success-message, new-tenant and after-fix checks used by both QA skills |
| `.claude/skills/_shared/qa-depth-checklist.md` | Mandatory depth procedure for both QA skills and `senior-qa`: control enumeration, role×route matrix, direct API tests, security/IDOR, edge inputs, cross-role flows, telemetry, layout, a11y |
| `web/scripts/qa-knowledge/layout-audit.cjs` | Finds clipped tables/labels, zigzag columns, icon/text overlap, crowded chart labels at six widths |

## Reference skill docs (`skills/*.md`, read manually)

| File | Purpose |
|---|---|
| `skills/design-auditor.md` | Senior UI/UX design audit workflow |
| `skills/domain-workflows.md` | Domain workflows blueprint |
| `skills/frontend-developer.md` | Frontend engineering and coding standards |
| `skills/qa-and-regression.md` | QA and regression standards, mandatory test scenarios |
| `skills/qa-module.md` | Module-level QA audit workflow |
| `skills/ui-design-standards.md` | UI design standards, core aesthetic |

## Agents (`.claude/agents/`)

| Agent | Purpose |
|---|---|
| `senior-developer` | Modes ANALYZE / IMPLEMENT / FIX: asks questions before coding, builds only the approved plan, fixes QA triage reports; never commits or deploys |
| `senior-qa` | Modes ANALYZE / TRIAGE / TEST-VERIFY: full QA (controls, flows, API, security, layout), reproduces bugs, root cause + impact map, writes `docs/qa-cases/`; read-only on app source |
| `senior-deployer` | Pre-deploy gates + staging deploy + smoke test; never production, never destructive DB commands |

## QA scripts and generated docs (2026-12-15)
| Path | Purpose |
|---|---|
| `web/scripts/qa-knowledge/controls-sweep.cjs` | Enumerates and exercises every control, drawer and form per page; prints enumerated/exercised/skipped counts |
| `docs/qa-cases/_lessons.md` | QA learning loop: misses, false alarms, generalised rules, per-run metrics. `senior-qa` reads it first, appends last |
| `web/scripts/qa-knowledge/ux-checks.cjs` | Operator-experience scan (duplicates, contrast, opacity, card alignment, floating buttons, Add/Edit parity, prefilled defaults, bell read state, ENUM-ZERO); `SELFTEST=1` seeded faults |
| `web/scripts/qa-knowledge/email-check.cjs` | Read-only email delivery check: joins local `notification_logs` with Brevo delivery events; flags bounces, missing events, failed/queued, expected emails not sent |
| `web/scripts/qa-knowledge/_guard.cjs` | Refuses to run QA scripts against production or an un-approved Supabase |
| `web/scripts/qa-knowledge/dependency-map.cjs` | Generates `docs/DEPENDENCY_MAP.md`; `--query <file>` prints impact of one file |
| `docs/qa-cases/` | Reusable test cases per role/module, written and re-run by senior-qa |

## Tool-neutral entry
`AGENTS.md` (repo root) is the entry for any LLM/tool: reading order, role files, safety rules, npm commands (`qa:sweep`, `qa:api`, `qa:email`, `qa:layout`, `qa:map`) and the report contract. Keep it in sync when agents, scripts or rules change.
- `web/scripts/qa-knowledge/element-inventory.cjs` (`npm run qa:inventory`): deterministic row inventory per role (controls, fields, numbers, drawers). `qa-gate.cjs` (`npm run qa:gate`): refuses COMPLETE until all rows filled, 5 field checks present, 3 passes with last two clean; flags MISSED-EARLIER in round 2+.
- `web/scripts/qa-knowledge/qa-fuzz.cjs` (`npm run qa:fuzz`, targets in `fuzz-targets/<role>.json`) and `qa-auto.cjs` (`npm run qa:auto`): scripted bad-input fuzzer and one-command parallel QA pass.
- `web/scripts/qa-knowledge/qa-db.cjs` (`npm run qa:db`: snapshot/restore/verify local DB, public+auth, tested) and `qa-run.cjs` (`npm run qa:run`: snapshot, prod build + private server, qa:auto, restore).

- `web/scripts/staging-qa/` (staging skill tooling; env `web/.env.staging.local`): `lib.cjs` (guard refusing prod/local, bypass header per origin, UI login, API helper, service/anon clients, `+stg-` e-mails), `preflight.cjs` (`npm run qa:staging:preflight`: real-DB proof, bundle host, SA login, latency, region), `db-check.cjs` (`npm run qa:staging:db`: tables/functions/columns/RLS vs `supabase/migrations`, read-only via `STAGING_DB_URL`), `rls-probe.cjs` (`npm run qa:staging:rls`: anon attacker-view reads, anon RPC, write grants, buckets, optional cross-tenant JWT), `ledger.cjs` (`npm run qa:staging:ledger -- <init|status|list|mark|resolve-stale|gate|report>`: ~1,800-row coverage ledger in `docs/qa-staging-<date>/run/` and the GO/NO-GO gate). References also include `extra-checks.md`. Phase 1-2 scripts (2026-12-22): `users.cjs` (credential store + first sign-in + session), `seed-school-ui.cjs`, `p1-dup-api|first-signin|staff|seed-base|activity|cap-setup|cap-tests|modules|modules2|sanity|retest.cjs` (seed, bulk activity and fix re-tests through the real APIs), `controls-sweep-stg.cjs` (staging copy of `qa-knowledge/controls-sweep.cjs`; needs `SWEEP_EMAIL/SWEEP_PW/SWEEP_LOGIN`), `p2-sweep.cjs <slug> <roleKey> <tag> [PAGES]` (runs the sweep for one seeded user; output in `run/walk/<slug>-<tag>/`), `p2-peek.cjs <slug> <tag> <path> <shot>` (open one page, screenshot, text + control count).
- `web/scripts/staging-qa/` security additions (2026-12-22): `api-grid.cjs` (every API method × role; `--mark` fills the ledger), `sec-rls.cjs` + `sec-rls-control.cjs` (school/campus/family isolation via PostgREST), `sec-api.cjs` (foreign ids, uploads, headers, sign-out), `sec-accounts.cjs` (no-profile, forced-password and deactivated accounts).  `recon.cjs` + `recon2.cjs` (money on API and screens vs raw rows).
- `web/scripts/staging-qa/` full-run additions (2026-12-22): `walk.cjs` (every page × role × school, 6 widths, page access guards), `api-input.cjs` (bad input on every API method; note: an over-long `name` IS accepted by `PATCH /api/auth/me`, restore the user after), `exports.cjs` (CSV/PDF/Print buttons), `lifecycle.cjs` (locked/trial/feature-off on the throwaway school), `sync.cjs` (add-only cross-role sync). Write flows (2026-12-23, throwaway school): `flows.cjs`, `auth.cjs`, `promo.cjs` (starts a new year: irreversible), `a11y-slow.cjs`, `dates.cjs`.
- `web/scripts/staging-qa/run5/` (5-day real-user run, 2026-12-29): `common.cjs`, `plan.cjs`, `students.cjs`, `d1-*.cjs` (schools, owners, setup, teachers, students, academics, sweep), `explore*.cjs`, `retest-day1.cjs` (local DB). Logins in git-ignored `web/.env.staging.local`.
- `web/scripts/staging-qa/` final-run additions (2026-12-24/25): `setup-throwaway.cjs`, `fixes.cjs` (re-test of fixed findings), `db-rls-probe.cjs`, `db-func-probe.cjs`, `bucket-probe.cjs`, `pages-extra.cjs`, `sec-campus.cjs` (API campus isolation), `http-checks.cjs` (public fields, 404, robots, titles, redirects, bad cookie), `revoked-page.cjs` + `revoked-control.cjs` (page after session revocation), `sweep-followup.cjs` (re-check of button sweep findings).
- `web/scripts/staging-qa/final-verify.cjs`: re-test of the 2026-12-25 fixes on staging.
- `web/scripts/staging-qa/state-tests.cjs`: billing states, locked-school writes, soft delete/restore and parallel money writes on `stg-run-1224`.

- Staging runners (`web/scripts/staging-qa/`): `support-login-stg.cjs`, `billing-state.cjs`, `cross-school.cjs`, `lifecycle-e2e.cjs`.

Release check scripts (2027-01-02), `web/scripts/qa-knowledge/` (local, temporary school): release-walk, httponly, csp-login, session-gate, parent-proof, campus-admin, money-screen, due-checks, billing-job, newyear-e2e. `web/scripts/staging-qa/`: gate-check, post-deploy, proof-stg.
