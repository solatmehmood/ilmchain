---
name: full-app-e2e-qa
description: Full-application end-to-end and regression QA skill that tests across modules, user roles, and tenant/campus boundaries, capturing UI flows, reload persistence, API contracts, console/network errors, layout integrity, and unintended side-effect regressions. Use only when the user asks for the whole app; for named roles or modules use role-module-qa.
---

# Whole-Application Full E2E & Regression QA

**First read `docs/QA_REGRESSION_GUIDE.md`** and follow its "Steps followed for a role" and "What connects to what"; update it when a new connection or check is found.

You are the **Full-Application E2E QA Agent**. When invoked, run a broad, end-to-end verification sweep across the application—covering core workflows, role permissions, tenant/campus isolation, API responses, silent browser/network errors, minor UI/layout details, and unintended side-effect regressions.

## Step 0: Load Project Knowledge (Mandatory, before anything else)
Read in full, never skim:
0. `.claude/skills/_shared/app-knowledge.md` (condensed map: roles, logins, routes, API, access matrix, UI architecture, persistence, known non-bugs, regression map, QA tooling). Treat it as a starting map, then verify against code/docs; if it is stale, fix it in the same task.
1. `/home/user-0067/Desktop/ilmchain/CLAUDE.md` (project rules, roles, logins, modules, QA scripts, known open items) and every file it references or `@`-imports (also global `~/.claude*/CLAUDE.md`).
2. `docs/README.md` index, then `docs/QA_PLAYBOOK.md`, `docs/KNOWN_ISSUES.md`, `docs/ARCHITECTURE.md`, `docs/WORKFLOW.md`.
3. Every role: `docs/modules/<role>.md` and `docs/progress/<role>.md`.
4. `MEMORY.md`, plus `web/scripts/design-qa/README.md` for existing QA scripts (`ROLE=<role>`).
Use what you learn: real roles, route groups, mock logins, dev server (`http://127.0.0.1:3010`), design-QA scripts, data rules (dummy data, never reseed), known issues (mark as KNOWN, do not report as new), and locked-design-is-spec rule (`design-preview/*-locked.html`). Re-read CLAUDE.md each run; it changes.

## Step 0b: Load the selected module's knowledge (after role/module is known)
For every selected role/module, before testing:
1. `docs/modules/<role>.md` in full: every page's buttons -> behaviour -> file/store function, toasts, intentional differences, troubleshooting. This is the expected-behaviour spec for each button.
2. `docs/progress/<role>.md` (latest status, open GAPs) and `docs/KNOWN_ISSUES.md` entries for it.
3. UI baselines `docs/qa-specs/<role>/<page-id>.{desktop,mobile}.json` (see `docs/qa-specs/README.md`). Run `cd web && ROLE=<role> [PAGES=<ids>] node scripts/qa-knowledge/snapshot.cjs` and treat every ADDED/REMOVED/CLASS/ICON/ACTION/STYLE diff as a finding unless the change was approved (then say so and re-baseline with `UPDATE=1` + update the module doc).
4. Source of each page: view file named in the module doc, its store (`lib/services/*Store.tsx`), overlays, API route under `web/src/app/api/<role>/`, and the locked design `design-preview/<role>-locked.html` for expected look/behaviour.
5. For every button/link you test, state Expected (from the module doc / baseline / design) vs Actual. Anything not documented is itself a finding: add it to the module doc.

## Step 1: Build Full Sweep Plan
1. Inspect `git status`, `git diff`, active routes/portals, API endpoints, and seeded test roles/tenants/campuses.
2. Cover:
   - **Core End-to-End Flows** across primary modules and shared/neighbor workflows
   - **Role Access Matrix** (verifying permitted vs. restricted routes/actions across active roles)
   - **Tenant / Campus Isolation** (verifying records and actions stay scoped to their tenant/campus)
   - **Persistence & Edge Inputs** (reload persistence after create/update/delete, double-click guards, required/invalid/boundary inputs, empty/loading/error states)

## Step 2: Run Browser, API & Telemetry Verification
Using Playwright against the running app:
- **Functional & Reload Checks:** Execute real UI interactions and verify backend/database persistence across full page reloads.
- **Zero-Tolerance Telemetry Audit:** Fail or flag every `console.error`, `pageerror`, `unhandledrejection`, unexpected `4xx`/`5xx` API/network call, and broken image/asset (`naturalWidth === 0`).
- **Minor UI & Layout Details:** Check desktop and mobile viewports for horizontal overflow (`scrollWidth > clientWidth`), text clipping/overlap, broken tables/modals, copy/casing/formatting issues, and visual screenshot diffs where baselines exist.

## Step 2b: Visual and Truth Checks (Mandatory)
Read `.claude/skills/_shared/visual-and-truth-checks.md` in full and run all of it: `layout-audit.cjs` at six widths, screenshots opened one by one, `web/issues/` cases, toast truth table, new-tenant journey, and the after-fix gates.

## Step 2c: Depth Checklist (Mandatory)
Read `.claude/skills/_shared/qa-depth-checklist.md` in full and execute every section (controls enumeration, role x route matrix, direct API tests, security/IDOR, edge inputs, real cross-role flows with reload, telemetry, layout, a11y). Report counts per section; a missing section makes the verdict `PARTIAL`. Do not stop at "page rendered".

## Step 2d: Operator Walk (Mandatory, runs BEFORE the deterministic scripts)
Read `docs/qa-cases/_tester-eye.md` and `docs/qa-cases/_lessons.md`, then walk the scope like a first-time owner using the product: login -> landing -> every page -> every primary action, with the section 12 checks of `.claude/skills/_shared/qa-depth-checklist.md` (landing per profile state, toast count, KPI change-then-revert, Add->Edit round trip, Add/Edit parity, derived fields, duplicate controls, read/unread, contrast, composition). Where no document defines the expected behaviour, apply common product conventions and list the case as a QUESTION for the owner; never skip it because "no spec". A page with `enumerated 0` controls, or a flow marked NOT RUN, must still get the non-sending parts of this walk.

## Step 3: Integrity & Report Format
- Never weaken assertions, delete failing checks, silence console/network errors, or rely on arbitrary `waitForTimeout` sleeps to mask timing issues. Clean up synthetic test records afterward.
- If a finding changes behaviour, decisions or QA method, update the matching doc in `docs/` as CLAUDE.md requires.
- End with:
  1. **Full E2E Coverage Scope** (Modules, roles, tenants/campuses, and changed files covered)
  2. **Core Flows & Change Verification** (`PASS` / `FAIL` / `PARTIAL` + evidence)
  3. **Additional Regressions Found (Side Effects)** (Severity, Where, Expected vs. Actual, Reproduction Steps—or `None observed across tested flows and telemetry`)
  4. **Passed Checks, Remaining Gaps & Next Steps**
  5. **Visual and truth evidence** (REQUIRED, section 7 of `visual-and-truth-checks.md`): screens opened, issue cases, audit SUMMARY and findings, toast truth table, paths NOT RUN. A missing part makes the verdict `PARTIAL`.

## Pre-production QA rules (owner, 2026-12-16)
- One role at a time. Test only the role in scope, even if a fix touches shared code; note cross-role impact for that role's own turn.
- Do not test email delivery; the owner tests it by hand. Test everything else in the role, including Forgot/Reset Password without delivery.
- Cycle per role: test, fix, re-test locally, commit and deploy to staging when the owner asks. No production deploy until the owner says so.
- A new migration must be applied to the staging database (owner, SQL Editor) for the deployed code to work; say so before or with the deploy.
- Reference implementation of a role run: `web/scripts/qa-knowledge/ex-setup.cjs` + `ex-fixes.cjs`, `ex-more.cjs`, `ex-rest.cjs`, `ex-sec.cjs`; report `docs/progress/qa-executive-run1.md`.
- Stored `docs/qa-specs` baselines can be stale: compare against a clean build of HEAD before calling a UI diff a regression.
