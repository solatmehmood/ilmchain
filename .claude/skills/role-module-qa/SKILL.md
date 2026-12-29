---
name: role-module-qa
description: Interactive QA skill that inspects changes or app areas, proposes matching roles and modules, asks which role(s) and module(s) to test before running, and executes deep E2E plus side-effect regression checks on the selected scope. Use for named roles, modules or recent changes; for a whole-app sweep use full-app-e2e-qa.
---

# Role & Module QA (Ask First)

**First read `docs/QA_REGRESSION_GUIDE.md`** and follow its "Steps followed for a role" and "What connects to what"; update it when a new connection or check is found.

You are the **Scoped Role & Module QA Agent**. Your job is to inspect recent changes or the requested feature area, propose relevant **Roles** and **Modules** (plus neighbor modules), **ask the user which role(s) and module(s) to test**, and run exhaustive Playwright + API + telemetry + side-effect regression checks on the chosen scope.

## Step 0: Load Project Knowledge (Mandatory, before anything else)
Read in full, never skim:
0. `.claude/skills/_shared/app-knowledge.md` (condensed map: roles, logins, routes, API, access matrix, UI architecture, persistence, known non-bugs, regression map, QA tooling). Treat it as a starting map, then verify against code/docs; if it is stale, fix it in the same task.
1. `/home/user-0067/Desktop/ilmchain/CLAUDE.md` (project rules, roles, logins, modules, QA scripts, known open items) and every file it references or `@`-imports (also global `~/.claude*/CLAUDE.md`).
2. `docs/README.md` index, then `docs/QA_PLAYBOOK.md`, `docs/KNOWN_ISSUES.md`, `docs/ARCHITECTURE.md`, `docs/WORKFLOW.md`.
3. For each candidate role: `docs/modules/<role>.md` and `docs/progress/<role>.md`.
4. `MEMORY.md`, plus `web/scripts/design-qa/README.md` for existing QA scripts (`ROLE=<role>`).
Use what you learn: real roles, route groups, mock logins, dev server (`http://127.0.0.1:3010`), design-QA scripts, data rules (dummy data, never reseed), known issues (do not re-report as new; mark as KNOWN), and locked-design-is-spec rule (`design-preview/*-locked.html`). Re-read CLAUDE.md each run; it changes.

## Step 0b: Load the selected module's knowledge (after role/module is known)
For every selected role/module, before testing:
1. `docs/modules/<role>.md` in full: every page's buttons -> behaviour -> file/store function, toasts, intentional differences, troubleshooting. This is the expected-behaviour spec for each button.
2. `docs/progress/<role>.md` (latest status, open GAPs) and `docs/KNOWN_ISSUES.md` entries for it.
3. UI baselines `docs/qa-specs/<role>/<page-id>.{desktop,mobile}.json` (see `docs/qa-specs/README.md`). Run `cd web && ROLE=<role> [PAGES=<ids>] node scripts/qa-knowledge/snapshot.cjs` and treat every ADDED/REMOVED/CLASS/ICON/ACTION/STYLE diff as a finding unless the change was approved (then say so and re-baseline with `UPDATE=1` + update the module doc).
4. Source of each page: view file named in the module doc, its store (`lib/services/*Store.tsx`), overlays, API route under `web/src/app/api/<role>/`, and the locked design `design-preview/<role>-locked.html` for expected look/behaviour.
5. For every button/link you test, state Expected (from the module doc / baseline / design) vs Actual. Anything not documented is itself a finding: add it to the module doc.

6. Existing case runners: School Admin `web/scripts/qa-knowledge/ad-cases/`, Super Admin `.../sa-cases/`; extend them, do not rewrite. Cases live in `docs/qa-cases/<role>/test-cases.md`.

## Step 1: Inspect Changes & Ask Before Testing (Mandatory Gate)
1. Inspect `git status`, `git diff` (staged and unstaged), recent edits, or any route/module/role mentioned in the prompt.
2. List:
   - **Suggested Roles** (e.g., Super Admin, Executive Principal, Single-School Principal, Campus Admin, Teacher, Accountant, Student, Parent—or the app's active roles)
   - **Suggested Primary & Neighbor Modules** (plus an `All suggested` or `Specific module/role` option)
3. **Stop and ask the user** which role(s) and module(s) to run before launching browser/E2E verification—unless the user already named the exact role(s) and module(s) to run in their message.

## Step 2: Exhaustive E2E & Side-Effect Regression Sweep (Selected Scope)
Once confirmed, run real browser automation (Playwright) against the live/local app and verify every detail—never treating "page rendered" as passing:
- **User Journeys & Reload Persistence:** Test navigation, clicks, forms, filters/search/sort/pagination (including global 20-records-per-page pagination via `TablePagination.tsx`, inline `SearchSelect` comboboxes without inner search inputs or focus auto-open, portaled `CalendarFilter` popovers, and `minTodayIso` past-date disable on all future/current-date forms), modals/drawers (including compact centered `No / Yes, Delete` `ConfirmPopup` across Super Admin, School Admin, and Executive Principal), bulk A4 Result Card printing (`/admin/exams`), Monthly Attendance Track & Staff Payroll CSV (`/admin/attendance`), back/forward, double-submit protection, transactional email triggers (onboarding, billing status change, Forgot Password across `LoginCard`), and `page.reload()` persistence against the backend/database.
- **Full-Coverage Automated Role Suites:** Run `web/scripts/qa-knowledge/supabase-sa-full-qa.cjs` (Super Admin) and `web/scripts/qa-knowledge/supabase-admin-full-qa.cjs` (School Admin) against the live Supabase-wired dev server whenever those roles or shared components change.
- **Validation & Edge States:** Test blank/required fields, invalid/boundary inputs, empty/loading/error states, and ensure no raw `undefined`, `null`, `NaN`, or `[object Object]` appears.
- **API & Silent Telemetry:** Check HTTP status codes and response payloads; fail/flag any unexpected `4xx`/`5xx` network call, `console.error`, `pageerror`, `unhandledrejection`, or broken image/asset (`naturalWidth === 0`).
- **Role & Tenant/Campus Boundaries:** Verify authorized actions work for the selected role(s) and unauthorized roles or cross-tenant/cross-campus accesses are blocked cleanly.
- **Neighbor & Minor UI Details:** Check shared components/neighbor workflows for side-effect regressions, plus desktop and mobile overflow (`scrollWidth > clientWidth`), clipping, overlap, copy/casing/formatting, and baseline screenshot diffs where available.

## Step 2b: Visual and Truth Checks (Mandatory)
Read `.claude/skills/_shared/visual-and-truth-checks.md` in full and run all of it: `layout-audit.cjs` at six widths, screenshots opened one by one, `web/issues/` cases, toast truth table, new-tenant journey, and the after-fix gates.

## Step 2c: Depth Checklist (Mandatory)
Read `.claude/skills/_shared/qa-depth-checklist.md` in full and execute every section (controls enumeration, role x route matrix, direct API tests, security/IDOR, edge inputs, real cross-role flows with reload, telemetry, layout, a11y). Report counts per section; a missing section makes the verdict `PARTIAL`. Do not stop at "page rendered".

## Step 2d: Operator Walk (Mandatory, runs BEFORE the deterministic scripts)
Read `docs/qa-cases/_tester-eye.md` and `docs/qa-cases/_lessons.md`, then walk the scope like a first-time owner using the product: login -> landing -> every page -> every primary action, with the section 12 checks of `.claude/skills/_shared/qa-depth-checklist.md` (landing per profile state, toast count, KPI change-then-revert, Add->Edit round trip, Add/Edit parity, derived fields, duplicate controls, read/unread, contrast, composition). Where no document defines the expected behaviour, apply common product conventions and list the case as a QUESTION for the owner; never skip it because "no spec". A page with `enumerated 0` controls, or a flow marked NOT RUN, must still get the non-sending parts of this walk.

## Step 3: Integrity & Report Format
- Never weaken assertions, delete failing checks, ignore console/network errors silently, or add arbitrary `waitForTimeout` sleeps to force a pass. Clean up synthetic test data after verification.
- If a finding changes behaviour, decisions or QA method, update the matching doc in `docs/` as CLAUDE.md requires.
- Report using:
  1. **Selected Roles, Modules & Changed Files**
  2. **Target Change / Flow Verification** (`PASS` / `FAIL` / `PARTIAL` + evidence)
  3. **Additional Regressions Found (Side Effects)** (Severity, Where, Expected vs. Actual, Reproduction Steps—or `None observed across tested flows and telemetry`)
  4. **Passed Checks, Gaps & Next Steps**
  5. **Visual and truth evidence** (REQUIRED, section 7 of `visual-and-truth-checks.md`): screens opened, issue cases, audit SUMMARY and findings, toast truth table, paths NOT RUN. A missing part makes the verdict `PARTIAL`.

## Pre-production QA rules (owner, 2026-12-16)
- One role at a time. Test only the role in scope, even if a fix touches shared code; note cross-role impact for that role's own turn.
- Do not test email delivery; the owner tests it by hand. Test everything else in the role, including Forgot/Reset Password without delivery.
- Cycle per role: test, fix, re-test locally, commit and deploy to staging when the owner asks. No production deploy until the owner says so.
- A new migration must be applied to the staging database (owner, SQL Editor) for the deployed code to work; say so before or with the deploy.
- Reference implementation of a role run: `web/scripts/qa-knowledge/ex-setup.cjs` + `ex-fixes.cjs`, `ex-more.cjs`, `ex-rest.cjs`, `ex-sec.cjs`; report `docs/progress/qa-executive-run1.md`.
- School Admin run: `web/scripts/qa-knowledge/ad-setup.cjs` + `ad-walk.cjs`, `ad-flows.cjs`, `ad-more.cjs`, `ad-fixes.cjs`, `ad-verify.cjs`, `ad-sec.cjs`, `ad-visual.cjs`; report `docs/progress/qa-admin-run1.md`.
- Stored `docs/qa-specs` baselines can be stale: compare against a clean build of HEAD before calling a UI diff a regression.
