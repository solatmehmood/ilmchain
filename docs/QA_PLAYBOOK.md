# QA Playbook — everything a QA agent must know

Companion to `web/scripts/design-qa/README.md` (commands) and `.claude/agents/senior-qa.md` (role/report format).
Read `docs/ARCHITECTURE.md` first for how the app works. Goal: prove the app is an **exact copy** of `design-preview/<role>-locked.html`.

## 1. Setup
- App: `cd web && npm run dev` → `http://127.0.0.1:3010`. Check first whether a server is up (`curl -sI`). A `next start` on :3010 may be a STALE production build — if
  results look old, run your own dev server on another port from a copy (past rounds used :3011/:3012 with a copy under the session scratchpad).
- Never run `next build` while a dev server uses the same `web/.next` (build overwrites it → MODULE_NOT_FOUND 500s / ERR_CONNECTION_REFUSED mid-run). Lead builds after QA stops.
- Only stop processes you started. Browser: Chrome at `/usr/bin/google-chrome`, `playwright-core` (override `PLAYWRIGHT_CORE`).
- Run scripts from a scratch dir (e.g. `/tmp/ilmchain-qa/<role>`); they write diff files into the cwd. Env: `ROLE=<key>` (or `--role=`), default `superadmin`.
- Design side URL: `design-preview/<role>-locked.html?autologin=1` (file URL); render a page with `ui.page.<role>='<id>'; render()`.

## 2. Logins (verified in code 2026-12-12)
| ROLE | Login URL | Email / password |
|---|---|---|
| superadmin | `/login` | `owner@ilmchain.com` / `Ilmchain@2026` |
| group | `/beacons/login` | `principal@beacons.edu` / `Beacons@2026` |
| admin | `/beacons/login` | `admin.c1@beacons.edu` / `Beacons@2026` (campus 2: `admin.c2@beacons.edu`) |
| accountant | `/beacons/login` | `accounts.c1@beacons.edu` / `Beacons@2026` |
| teacher | `/beacons/login` | `sarah.ahmed@beacons.edu` / `Beacons@2026` |
| parent | `/beacons/login` | `imran.malik@family.pk` / `Beacons@2026` |
Old notes may list `owner@skolgrid.com`/`SkolGrid@2026` — the code (`mockData.ts`, `authService.ts`) is the truth. Roles/pages/routes/sub-views: `roles.cjs`.

## 3. Scripts (all in `web/scripts/design-qa/`)
| Script | Purpose | Useful env |
|---|---|---|
| `capture.cjs` | design reference DOM json + 1440×900 (`-d`) / 375×812 (`-m`) screenshots → `$QA_OUT/ref` | |
| `inventory.cjs` | design-only behaviour inventory (`inventory.md`, `inventory-<page>.json`): every action, overlay, toast, animation = dev checklist | `SETUP=` js to run first, `TAG=`, `PAGES=` |
| `strict.cjs` | per page, per region (`#content #sidebar .topbar #bnav #ticker`) tag+class+text+icon diff; `st-*.diff`, `st-sub-*.diff` | `SHOTS=1` (save app shots), `PAGES=`, `SUBS=0`, `SUBS=<name>` |
| `overlaydiff2.cjs` | same strict diff for every drawer/modal; case arrays `CASES`, `CASES_GROUP/ADMIN/ACCOUNTANT/TEACHER/PARENT` | `CASES=a,b`, `DESIGN_ONLY=1` (validate a new case), `MOBILE=1` (375px shots) |
| `anim.cjs` | running animations after nav, design vs app | |
| `smoke.cjs` → `smoke-<role>.cjs` | click-through steps incl. toast text + console/page errors (SA 28, group ~70, admin ~104/96, accountant 95, teacher 109, parent 78) | `TARGET=design` runs the same steps on the design (must be all OK), `GROUPS=` (not always honoured) |
| `formcheck.cjs` | design `formError()` parity per form: text, `.show` replay, `.invalid` marks + clear on input, scrolled into view, overlay stays open, last toast | `CASES=`, `DUMP=1` |
| `iconid.cjs` | icon identification helper | |
| `roles.cjs` | ROLES config (design file, login, page→route, sidebar labels, regions, sub-views) | |
Add a role: entry in `roles.cjs` `ROLES`, cases in `overlaydiff2.cjs`, `smoke-<role>.cjs` hooked in `smoke.cjs`, README section.

**Depth (mandatory, 2026-12-15):** `.claude/skills/_shared/qa-depth-checklist.md` — every control, API route, role×route matrix, security/IDOR, edge inputs and cross-role flow; report counts per section.

**Also mandatory:** `web/scripts/qa-knowledge/layout-audit.cjs` (`ROLE=all`) and the rules in `.claude/skills/_shared/visual-and-truth-checks.md` (screens opened by eye, toast truth table, new-tenant journey, checks after the last edit, removed-lines review).

## 4. Classifying diffs
Every non-zero diff line is **DATA** (allowed) or **GAP** (must fix). Never say "match" without showing diff output.
- DATA: tenant/campus names and slug (`beacons`), dates, PKR amounts, ids (challan/receipt/feedback), row/card counts, class names (app Nursery-A vs design Prep-A,
  Class One-A…), empty-state branches when the app has no such rows (no PTM, no Ended class, no Notice rows, no Live class), nav count badges derived from data,
  bell items, session "Term 1/2/3" option list vs "First/Mid/Final Term" (admin `AdminOverlays.tsx` ~1029), grade badge tones, Merit % hint.
- Approved non-data diffs: `design-fixes.css` (CLAUDE.md allowed difference 6), Revenue "All Recent Months (6 mo)", password card on `?forcePasswordChange=1`, `m-head/m-body/m-foot` → `d-head/d-body/d-foot` (modal-as-drawer), "WhatsApp and email" instead of "SMS and email",
  Ilmchain brand mark/name + theme colours, no preview role select / "Switch role" quick-search entries, Exec app-only Complaints page + nav item, Admin app-only Attendance nav item,
  SA Change Password card, teacher app-only Students page, executive "Open billing" toast, removed "New Announcement" on Exec Overview/Campuses.
- GAP examples seen: missing `x` icon on Close, `&` vs `And` in th, missing `.invalid` marks, missing drawer autofocus, wrong toast tone/description (copy-link), toast id
  wording, missing validation with success toast, error text differing from design, error not replayed (type="button" → `requestSubmit`), `noValidate` missing.
- Intentional per-role differences: see `docs/modules/<role>.md` "Intentional differences / Known gaps". Parent: no voucher "Record payment".

## 5. Known harness flakes (not app bugs — confirm with one manual/re-run, then log "timing")
- SA `smoke` "cmdk quick search" waitForURL timeout after the 375px step.
- "Account Settings opens settings view" (4–6 s) and "logout" `waitForURL` 6 s on first-compile in group/accountant/teacher.
- Teacher smoke: "to-do row nav", "bell item", "agenda item → page", "feedback CSV" under load (navigation lands 1.5–4 s later); `ERR_NETWORK_CHANGED` chunk loads when another process runs.
- Parent smoke: "ptm: row → drawer, Esc closes" fails because the app has 0 PTMs (DATA).
- Two QA processes in parallel (strict + overlaydiff2) slow each other → timeouts; run roles one at a time.
- Design smoke reloads before every step (design keeps `ui.*` filter/view state across pages).
- Console: only `favicon.ico` 404 is expected (known open item).

## 6. Design bugs the app must NOT copy
- Teacher CSV buttons (`t-att-csv`, `t-diary-csv`, `t-oc-csv`, `t-ts-csv`, `t-marks-csv`, `t-fb-csv`, `t-ptm-csv`) call undefined `downloadCSV()` → pageerror in the design (design smoke "passes" on that).
  App downloads plain `.csv` and toasts "<Attendance|Daily Diary|Online Classes|Tests And Exams|Exam Marks|Feedback|Parent Meetings> CSV downloaded." (ok tone).
- Admin Edit fee button's `onclick` stopPropagation blocks the delegated handler in the design.
- Design p-overview "Next month" button times out in inventory (disabled at last month).
- Design Parent voucher "Record payment" opens the accountant payment form listing the whole school's challans (leak).
- Executive design cmp/cards blocks that the final definition doesn't render: not ported.

## 7. Behaviour checklist per page/overlay (beyond DOM)
Every design `data-action` works; toasts match text, tone, description and actions (Undo/View); keyboard (Esc closes drawer/menus, Ctrl/Cmd+K quick search, `/`);
empty states; filters; form validation error text + `.invalid`; overlay stays open on invalid input; tab order/focus (`focus` checks in rounds; drawer first field after 220 ms);
mobile 375×812 side-by-side no overflow; bnav + ticker diffs 0; no console/page errors; other roles still render (regression via baselines).
Also check: no SMS wording anywhere (`grep -ri sms`; a code comment in `NoticesPtmView.tsx` is tolerated), no preview role switcher, no raw hex in `src/components`
(`npm run lint:tokens`), `docs/modules/<role>.md` lists every button (missing doc = FAIL).

## 8. Regression map (what to re-run when a shared file changes)
- `design/kit.tsx`, `ShellFrame.tsx`, `DesignShell.tsx`, `toasts.ts`, `charts.ts` → strict + overlaydiff2 + smoke for ALL six roles vs baselines.
- `accountant/AccountantOverlays.tsx` (exports `ReceiptDoc`, `VoucherDoc`, reused by Parent) → `ROLE=accountant overlaydiff2` (`ac-receipt`, `ac-voucher*`, `ac-pay`, `ac-customize`, `ac-activity`) + accountant smoke 95/95 + formcheck.
- `accountantStore.tsx` (exports `INITIAL_PAYMENTS`) → accountant + parent fees.
- `styles/design*.css` re-copied → re-run `node scripts/theme/build-ilmchain-theme.cjs`, then strict all roles.
- `ilmchain-palette.css` edits are colour only: only visual spot check needed.
- `navigation.ts` / `PortalShell.tsx` → sidebar/bnav regions on all roles.

## 9. Evidence conventions
Save logs/diffs under `/tmp/ilmchain-qa/<role>/` (`st-*.diff`, `ov-*.diff`, `ov.log`, `smoke.log`, `anim.log`, screenshots `app-<page>-d/-m.png` vs `ref/*.png`).
Write the verdict line at the TOP of `docs/progress/<role>.md` status log, format in `senior-qa.md`. A verdict can be corrected later (Teacher PASS was reversed by GAP-T4 — a PASS
is only final after the form-error and focus checks).


## Functional sweep tools (2026-12-15)
`web/scripts/qa-knowledge/controls-sweep.cjs` (every control/form), `dependency-map.cjs` (impact of a change, output `docs/DEPENDENCY_MAP.md`), test cases in `docs/qa-cases/`. QA agents run these first, read their `COUNTS`, and record new bugs as cases. Safe database for Supabase-mode tests: local Docker (`npm run db:start`, `npm run dev:local`, :3011).

## One-command role QA (Supabase, local)
From `web/`: `npm run qa:run` (role defaults to Super Admin; `ROLE=<role>` otherwise). Backs up the local DB, builds, runs inventory + UX + layout + fuzz on :3013, then deletes only the QA-created schools (`qa-` slug or `QA-Test` name) and their users, about 9 minutes. It never truncates or reloads the database: the owner tests on the same one. A script that edits rows outside its own QA schools must put them back itself.
Re-check one fix: `QA_EXTRA_ONLY=<script>.cjs npm run qa:run` (add `-- --no-build` only if no app code or CSS changed since the last build). Read every child's exit code: a crashed check is not a pass.

## Pre-production QA rules (owner, 2026-12-16)
- One role at a time. Test only the role in scope, even if a fix touches shared code; note cross-role impact for that role's own turn.
- Do not test email delivery; the owner tests it by hand. Test everything else in the role, including Forgot/Reset Password without delivery.
- Cycle per role: test, fix, re-test locally, commit and deploy to staging when the owner asks. No production deploy until the owner says so.
- A new migration must be applied to the staging database (owner, SQL Editor) for the deployed code to work; say so before or with the deploy.
- Reference implementation of a role run: `web/scripts/qa-knowledge/ex-setup.cjs` + `ex-fixes.cjs`, `ex-more.cjs`, `ex-rest.cjs`, `ex-sec.cjs`; report `docs/progress/qa-executive-run1.md`.
- Stored `docs/qa-specs` baselines can be stale: compare against a clean build of HEAD before calling a UI diff a regression.

## Staging release gate (2026-12-21)
Skill `staging-e2e-qa` (`.claude/skills/staging-e2e-qa/`) is the procedure for the hosted staging stack: real Supabase only, add-only data (never delete), two seeded schools (single and 3-campus), SQL reconciliation of every figure, API and security matrices, GO / NO-GO. Env file `web/.env.staging-full.local` (git-ignored); start with `cd web && npm run qa:staging:preflight && npm run qa:staging:db`. Playwright against staging needs the Vercel bypass header on the staging origin only (`scripts/staging-qa/lib.cjs`). Staging facts: project ref `gopqygoeaywdxzyifbiw` (ap-southeast-1), functions pinned to `dub1` in `vercel.json` (latency finding), DB URL must be the session-pooler string (direct host is IPv6-only).

## Module case runners (database mode, local)
- School Admin: `web/scripts/qa-knowledge/ad-cases/` (one `.cjs` per module; `rebuild.sh <copy>` serves a production build on :3012; `APP_URL` and `SA_OUT` set the target and output; `report.cjs` writes results into the case file). Run `promotion.cjs` last: it starts a new year on the QA school.
- Super Admin: `web/scripts/qa-knowledge/sa-cases/run.sh smoke|full`.
