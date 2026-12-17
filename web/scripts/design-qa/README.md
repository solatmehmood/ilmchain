# Design QA scripts (exact-copy verification)

Compare the live app (`http://127.0.0.1:3010`, dev server running) against `design-preview/*-locked.html`.
Requires Chrome at `/usr/bin/google-chrome` and `playwright-core` (override path with `PLAYWRIGHT_CORE`).
Run from a scratch folder — scripts write their diff files into the current directory.

## Roles

Every script is role-aware. Select the role with `ROLE=<key>` (or `--role=<key>`); **default is `superadmin`**,
so the original Super Admin commands are unchanged. Role config (design file, login, page → route map, sidebar labels,
regions, sub-views) lives in `roles.cjs`.

| ROLE | Design | App login | Pages → routes |
|---|---|---|---|
| `superadmin` (default) | `super-admin-locked.html` | `/login` · `owner@ilmchain.com` / `Ilmchain@2026` | `sa-*` → `/super-admin/*` |
| `group` (Executive Principal) | `executive-principal-locked.html` | `/beacons/login` · `principal@beacons.edu` / `Beacons@2026` | `gp-overview` `/executive` · `gp-campus` `/executive/campuses` · `gp-staff` `/executive/staff` · `gp-finance` `/executive/finance` · `gp-ops` `/executive/ops` · `gp-notices` `/executive/notices` · `gp-guides` `/executive/guides` |
| `admin` (School Admin) | `school-admin-locked.html` | `/beacons/login` · `admin.c1@beacons.edu` / `Beacons@2026` | `ad-overview` `/admin` · `ad-setup` `/admin/setup` · `ad-students` `/admin/students` · `ad-siblings` `/admin/siblings` · `ad-online` `/admin/online` · `ad-tests` `/admin/test-schedule` · `ad-test-reports` `/admin/test-reports` · `ad-ptm` `/admin/ptm` · `ad-reports` `/admin/reports` · `ad-expenses` `/admin/expenses` · `ad-complaints` `/admin/complaints` · `ad-guides` `/admin/guides` (+ sub-view account-settings `/admin/settings`; app-only `/admin/attendance` smoke only) |
| `accountant` | `accountant-locked.html` | `/beacons/login` · `accounts.c1@beacons.edu` / `Beacons@2026` | `ac-overview` `/accountant` · `ac-classes` `/accountant/class-fees` · `ac-challans` `/accountant/challans` · `ac-collections` `/accountant/collections` · `ac-defaulters` `/accountant/defaulters` · `ac-guides` `/accountant/guides` (+ sub-views class-sheet, challans-structure, account-settings `/accountant/settings`; overlaydiff2 10 `ac-*` cases; smoke `smoke-accountant.cjs`; app-only `/accountant/[...slug]` smoke only) |
| `teacher` | `teacher-locked.html` | `/beacons/login` · `sarah.ahmed@beacons.edu` / `Beacons@2026` | `t-overview` `/teacher` · `t-attendance` `/teacher/attendance` · `t-diary` `/teacher/diary` · `t-online` `/teacher/online` · `t-tests` `/teacher/tests` · `t-marks` `/teacher/exams` · `t-feedback` `/teacher/feedback` · `t-ptm` `/teacher/ptm` · `t-guides` `/teacher/guides` (+ sub-views ov-tab-online/ptm/diary, account-settings `/teacher/settings`; overlaydiff2 `t-*` cases; smoke `smoke-teacher.cjs`; app-only `/teacher/students` smoke only) |
| `parent` | `parent-locked.html` | `/beacons/login` · `imran.malik@family.pk` / `Beacons@2026` | `p-overview` `/parent` · `p-fees` `/parent/fees` · `p-diary` `/parent/diary` · `p-online` `/parent/online` · `p-tests` `/parent/tests` · `p-report` `/parent/report-card` · `p-complaints` `/parent/complaints` · `p-ptm` `/parent/ptm` · `p-guides` `/parent/guides` (+ account-settings `/parent/settings`; overlaydiff2 `p-*` cases; smoke `smoke-parent.cjs`) |

Add a role: add an entry to `ROLES` in `roles.cjs`, cases to `overlaydiff2.cjs`, and a smoke file like `smoke-group.cjs`.

## Super Admin (default)

```bash
mkdir -p /tmp/ilmchain-qa && cd /tmp/ilmchain-qa
S=$(git rev-parse --show-toplevel)/web/scripts/design-qa
node $S/capture.cjs        # design reference DOM + screenshots → $QA_OUT/ref (default /tmp/ilmchain-qa/ref)
node $S/strict.cjs         # pages: tag+class+text+icon diff per region (#content #sidebar .topbar #bnav)
node $S/overlaydiff2.cjs   # 11 drawers/modals: same strict diff
node $S/anim.cjs           # running animations per page (design vs app)
node $S/smoke.cjs          # 28 click-through interactions + console/page errors
```

## Executive Principal (`ROLE=group`)

```bash
mkdir -p /tmp/ilmchain-qa/group && cd /tmp/ilmchain-qa/group
export ROLE=group S=$(git rev-parse --show-toplevel)/web/scripts/design-qa
node $S/capture.cjs                    # → /tmp/ilmchain-qa/group/ref (7 pages, DOM json + -d 1440x900 / -m 375x812 png)
SHOTS=1 node $S/strict.cjs             # 7 pages × #content #sidebar .topbar #bnav #ticker, then campus sub-views
                                       #   (campus-explore + campus-sub-{students,staff,fees,expenses,attendance,results});
                                       #   SHOTS=1 also saves app-<page>-d/-m.png. PAGES=gp-overview,gp-campus limits pages,
                                       #   SUBS=0 skips sub-views, SUBS=campus-explore limits them.
node $S/overlaydiff2.cjs               # 15 executive drawers/modals (CASES=gs-add,gs-del limits;
                                       #   DESIGN_ONLY=1 dumps the design side only — use it to validate a new case)
node $S/anim.cjs                       # running animations after sidebar nav, 7 pages + re-entry
node $S/smoke.cjs                      # → smoke-group.cjs: 70 click-through steps (every design action + toast text)
TARGET=design node $S/smoke.cjs        # same steps on the locked design — must be 70/70; a design FAIL = broken case
node $S/inventory.cjs                  # design-only behaviour inventory → inventory.md + inventory-<page>.json
SETUP="sgExploreCampus('1-DHA')" TAG=explore PAGES=gp-campus node $S/inventory.cjs   # inventory a sub-view
```

`inventory.cjs` lists every `data-action` / `onclick` / `data-change` / `data-input` / `onchange` / `oninput` /
`form[data-submit]` in `#content` + `#ticker`, clicks each unique one on a fresh design load and records the effect
(page change, drawer/modal title + inner actions, toasts, menus, re-render, new actions that appear) plus the toast
strings reachable from the handler source and the page's entry animations. It is the developer's port checklist.

Allowed (not GAP) for `group`: app data (campus names/numbers, dates, tenant slug `beacons`, bell count) and the
user-approved app-only sidebar item **Complaints And Feedback** (`/executive/complaints`) after "Attendance And Issues".

## School Admin (`ROLE=admin`)

```bash
mkdir -p /tmp/ilmchain-qa/admin && cd /tmp/ilmchain-qa/admin
export ROLE=admin S=$(git rev-parse --show-toplevel)/web/scripts/design-qa
node $S/capture.cjs; node $S/inventory.cjs         # refs → /tmp/ilmchain-qa/admin/ref, inventory.md
SHOTS=1 node $S/strict.cjs                          # 12 pages × #content #sidebar .topbar #bnav #ticker + account-settings
node $S/overlaydiff2.cjs                            # 26 drawers/modals (CASES_ADMIN; all modals open as drawer — modal/m-* vs drawer/d-* is expected)
node $S/anim.cjs
node $S/smoke.cjs                                   # → smoke-admin.cjs (~104 steps; GROUPS=shell,setup,… limits). TARGET=design must be 93/93
```
Data-dependent steps skip with a `(DATA: …)` line. `ad-ptm-edit` / PTM smoke create a PTM first (app store has none).
`ad-edit-fee` deactivates the Accountant first (Edit fee shows only without an active Accountant); the design's own Edit fee
button cannot be clicked (its `onclick` stopPropagation blocks the delegated handler), so the case calls `A['edit-fee']` directly.

## Accountant (`ROLE=accountant`)

```bash
mkdir -p /tmp/ilmchain-qa/accountant && cd /tmp/ilmchain-qa/accountant
export ROLE=accountant S=$(git rev-parse --show-toplevel)/web/scripts/design-qa
node $S/capture.cjs; node $S/inventory.cjs         # refs → /tmp/ilmchain-qa/accountant/ref, inventory.md
SETUP="ui.acCls='Class One-A';ui.acView='sheet';ui.acSt='all';render()" TAG=sheet PAGES=ac-classes node $S/inventory.cjs
SETUP="ui.chTab='structure';render()" TAG=structure PAGES=ac-challans node $S/inventory.cjs
SHOTS=1 node $S/strict.cjs                          # 6 pages × 5 regions + class-sheet, challans-structure, account-settings
node $S/overlaydiff2.cjs                            # 10 ac-* cases (modal/m-* vs drawer/d-* expected)
node $S/anim.cjs
node $S/smoke.cjs                                   # → smoke-accountant.cjs (95 steps app; TARGET=design must be 92/92)
```
Design smoke reloads the design before every step (design keeps `ui.*` filter/view state across pages).
Reminder toasts: design "SMS and email", app "WhatsApp and email" (no-SMS rule) — regex accepts both.

## Teacher (`ROLE=teacher`)

```bash
mkdir -p /tmp/ilmchain-qa/teacher && cd /tmp/ilmchain-qa/teacher
export ROLE=teacher S=$(git rev-parse --show-toplevel)/web/scripts/design-qa
node $S/capture.cjs; node $S/inventory.cjs         # refs → /tmp/ilmchain-qa/teacher/ref, inventory.md
SHOTS=1 node $S/strict.cjs                          # 9 pages × 5 regions + ov-tab-online/ptm/diary + account-settings
MOBILE=1 node $S/overlaydiff2.cjs                   # CASES_TEACHER (+ 375px overlay screenshots ov-*-m.png)
node $S/anim.cjs
node $S/smoke.cjs                                   # → smoke-teacher.cjs; TARGET=design must be all OK
```
Design bug: teacher CSV buttons call undefined `downloadCSV()` (pageerror) — the design smoke passes on that error; the app must download + toast.
Overlay cases pick rows by state (Homework/Notice diary, Ended/Scheduled class, Upcoming/Completed PTM, feedback with replies).

## Form errors (`formcheck.cjs`, every role)

```bash
cd /tmp/ilmchain-qa && ROLE=admin node $S/formcheck.cjs     # CASES=ad-exp,ad-test limits; DUMP=1 prints each overlay's field labels
```
Design `formError()` parity per form: message text, `.show` replay on a same-message re-submit (MutationObserver on `.form-error`),
`.invalid` on empty required fields (`.field` whose `.lbl` has `<i>`), mark removed on the next input, error scrolled into view,
overlay still open (invalid input not saved), last toast + document-wide `.invalid` count (toast-path forms). Steps: `[]` = submit
defaults, `[[label, value], …]` = set fields by label then submit (`'@dup'` = first staff email, upper-cased). Replaces the lost
scratch scripts `invalid.cjs` / `fe.cjs` (QA round 5, 2026-12-11). Prints `SAME`/`DIFF` per step and `TOTAL DIFF n`.

## Reading results

Every non-zero diff must be classified as **DATA** (app mock data differs — allowed)
or **GAP** (markup, class, icon, label, order, behaviour — must be fixed). `st-*.diff` / `st-sub-*.diff` / `ov-*.diff` hold details.

## Parent (`ROLE=parent`)

```bash
mkdir -p /tmp/ilmchain-qa/parent && cd /tmp/ilmchain-qa/parent
export ROLE=parent S=$(git rev-parse --show-toplevel)/web/scripts/design-qa
node $S/capture.cjs; node $S/inventory.cjs         # refs -> /tmp/ilmchain-qa/parent/ref, inventory.md
SHOTS=1 node $S/strict.cjs                          # 9 pages x 5 regions + account-settings
MOBILE=1 node $S/overlaydiff2.cjs                   # CASES_PARENT (16)
node $S/anim.cjs
node $S/smoke.cjs                                   # -> smoke-parent.cjs (75 steps); TARGET=design must be 75/75
```


## Functional QA scripts (`web/scripts/qa-knowledge/`)
- `controls-sweep.cjs` — `ROLE=<role|all> [PAGES=..] [DESTRUCTIVE=1] [SUBMIT=1] [MAX=400] node web/scripts/qa-knowledge/controls-sweep.cjs`. Enumerates every visible control (content + topbar), clicks each, sweeps every drawer/modal (bad input per field, empty submit, Esc), checks telemetry and a11y. Prints `COUNTS` (enumerated · exercised · skipped · no-effect) per page and a `SUMMARY`; writes `$OUT/controls-<role>.json`. Exit 1 on any FINDING. Findings: NO-EFFECT, CLICK-BLOCKED, LINK-NO-NAV, EMPTY-WRITE, EMPTY-ACCEPTED, ESC-NOT-CLOSING, XSS-EXEC, TELEMETRY, BROKEN-IMG, CONFIRM-MISSING, NOT-COMPLETE; INFO: A11Y-NONAME, A11Y-FIELD-NOLABEL, NO-MAXLENGTH, EMPTY-NO-MESSAGE.
- `_guard.cjs` — shared guard: local APP_URL only (`ALLOW_REMOTE=1` to override), refuses the production Supabase host, requires `QA_ALLOW_SUPABASE=1` when `NEXT_PUBLIC_BACKEND=supabase`.
- `dependency-map.cjs` — `node web/scripts/qa-knowledge/dependency-map.cjs [--query src/…]` regenerates `docs/DEPENDENCY_MAP.md`.
- Self-test: `SELFTEST=1 ROLE=accountant PAGES=ac-defaulters MAX=120 node web/scripts/qa-knowledge/controls-sweep.cjs` injects a dead button and a covered button; the run must report `NO-EFFECT` for "QA Dead Button" and `CLICK-BLOCKED` for "QA Covered Button". Re-run it after editing the script. Levels: FINDING fails the run; VERIFY (stat card, may be a no-op) and INFO do not.
- `api-matrix.cjs` — `[ROUTES=prefix,prefix] node web/scripts/qa-knowledge/api-matrix.cjs`: discovers every `route.ts`, calls each as anonymous and as the 6 roles, checks 5xx, access control, empty/malformed bodies, secrets in responses; writes `$OUT/api-matrix.md`. Mock mode downgrades access-control results to INFO; use the local Docker DB (Supabase mode) for the real result.

### email-check.cjs (provider delivery check)
`node scripts/qa-knowledge/email-check.cjs [--minutes=60] [--to=substr] [--expect=credentials,billing_status,password_reset]` — read-only. Joins local `notification_logs` with Brevo delivery events; FINDING on bounce, no event, failed/queued or an expected email not sent. Refuses a non-local DB. Needs `BREVO_API_KEY` in `web/.env.local`.

### ux-checks.cjs (operator-experience, read-only)
`ROLE=<role|all> [PAGES=ids] node scripts/qa-knowledge/ux-checks.cjs` (npm `qa:ux`). Catches what the owner finds by hand: ENUM-ZERO, DUPLICATE-CONTROL (e.g. two Export buttons), LOW-CONTRAST (aggregated per colour pair), LOW-OPACITY, UNEQUAL-CARDS, FLOATING-ACTION, FORM-PARITY and EDIT-READONLY (Add vs Edit drawer of one entity, opened via Add button and row -> Edit), PREFILLED-DEFAULT (VERIFY), BELL-NOT-READ. Opens drawers, never submits. `SELFTEST=1` injects seeded faults that must be reported. Not covered here (needs writes, done by QA per checklist s12): toast count per action, KPI change-then-revert, derived fields (name -> slug), post-login landing per profile state.

## Completeness (element-inventory + qa-gate)
`npm run qa:inventory` (ROLE, APP_URL, QA_ALLOW_SUPABASE=1; read-only, never submits) writes `docs/progress/qa/inventory-<role>.json|md`. `node scripts/qa-knowledge/qa-gate.cjs --role=<role> --init` creates `results-<role>.json`; QA fills every row; `npm run qa:gate -- --role=<role>` exits 0 only for COMPLETE. Round 2+: set `round`, re-inventory and diff; MISSED-EARLIER findings fail the gate.

## Super Admin run 3 scripts (`web/scripts/qa-knowledge/`)
`sa3-vis.cjs` (9 pages x 8 widths, overflow and text-overlap), `sa3-edit.cjs` (element-matrix bad inputs, restores data), `sa3-forced.cjs` (forced-password users), `sa3-misc.cjs`, `sa3-api.cjs` (invalid-body matrix, role gates), `sa3-webhook.cjs` (private server on :3012 with a throwaway secret), `sa3-extra.cjs` (bell, Esc-dirty, geometry, demo-leak observer, links, campuses, offline), `sa3-kbd.cjs` (keyboard walk, drawer focus containment). `sa3-add.cjs` is NOT RUN (permission system blocked the real Add School).

- (qa-knowledge, SA run 4) `sa4-ui.cjs` (Edit drawer reasons, Tab trap, Features OFF contrast), `sa4-campus.cjs` (campus delete UI: students/staff/empty/last), `sa4-save.cjs` (Exception + Settings valid save + reload), `sa4-roles.cjs` (other-role shared-file regression). Run write flows with `QA_EXTRA_ONLY=<script>.cjs npm run qa:run -- --no-build` (snapshot + restore).
- (qa-knowledge, SA run 5) `sa6-verify.cjs` (round-4 fixes + ripple on all six roles, mail and password POSTs intercepted), `sa6-pill.cjs` (Trial pill height, 12 laptop widths). Run only via `QA_EXTRA_ONLY=<script>.cjs npm run qa:run`.
- (qa-knowledge, SA run 5) `sa6-profile.cjs` (non-SA profile save via UI, SA MRR wrap at 360/375, collapsed sidebar at 768).

- (qa-knowledge, SA 2026-12-16) `sa7-verify.cjs` (campus form fields, campus delete copy, Add School length limits, students minimum 0). Run only via `QA_EXTRA_ONLY=sa7-verify.cjs npm run qa:run`.

## Executive Principal Supabase QA (`web/scripts/qa-knowledge/`, 2026-12-16)
`ex-setup.cjs` (two QA-Test tenants with known figures, writes `$SA_OUT/ex.json`), `ex-walk.cjs` (read-only walk of every page and tab), `ex-flows.cjs` (UI write flows with DB read-back), `ex-sec.cjs` (role grid, tenant isolation, feature and lockout guards, password, logout). Local DB only; wrap in `qa-db.cjs snapshot` / `restore`. Blank `BREVO_API_KEY` and `RESEND_API_KEY` on the server under test: `next start` ignores the email dry-run.

Also: `ex-fixes.cjs` (regression checks for every QA run 1 fix) and `ex-more.cjs` (uploads, CSV contents, offline, session expiry, deep link, other-role smoke). Both take `STEPS=<regex>` and need a fresh `ex-setup.cjs` fixture.

`ex-rest.cjs`: Executive forgot/reset password (no delivery), avatar validation, forced password change, keyboard, bad input.

## School Admin Supabase QA (`web/scripts/qa-knowledge/`, 2026-12-16)
`ad-setup.cjs` (QA-Test tenants with known figures, writes `$SA_OUT/ad.json`), `ad-walk.cjs` (read-only walk of all 15 pages, `WHO=adminNew SLUG=qa-test-admin-new` for the empty school), `ad-dump.cjs` (fields of each drawer, never submits), `ad-flows.cjs` (UI write flows with DB read-back), `ad-sec.cjs` (role grid, campus and tenant isolation, feature and lockout guards, auth), `ad-more.cjs` (attendance alerts, CSV, exams print, XSS, offline, deep link, password), `ad-fixes.cjs` (asserting regression checks for run 1 blockers and majors, fresh fixture, `STEPS=<regex>` to limit), `ad-verify.cjs` (isolation positive controls, session edit, form errors, staff status, login messages). `ad-flows`/`ad-more` print `OBS` lines that QA judges; they do not pass or fail by themselves. Local DB only; wrap in `qa-db.cjs snapshot` / `restore`; blank `BREVO_API_KEY` and `RESEND_API_KEY` on the server under test. Report: `docs/progress/qa-admin-run1.md`.
