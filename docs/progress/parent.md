# Parent port — progress / handoff

Any session or agent resuming: read this file, then CLAUDE.md, then `.claude/agents/senior-*.md`, then `docs/modules/teacher.md` (latest reference port), `docs/modules/accountant.md`, `docs/modules/school-admin.md`.
Agents MUST update this file at every checkpoint.

**STATUS (dev, 2026-12-11): ROUND 1 + 2 + 3 PORTED — shell, 9 pages (overview, fees, diary, online, tests, report, complaints, ptm, guides) + account settings + all overlays (voucher, receipt, diary-view, fb-view, add-parent-cf, ptm-view, oc-view, ts-view, export). typecheck clean, lint:tokens OK. dev self-diff: strict = DATA only (+ fixed `&`→`And` in th). READY FOR QA. Dev server for my self-checks: :3011 (copy in scratchpad); :3010 is the lead's `next start` (stale vs my code — QA must run against a fresh build/dev).**

## Scope
Design `design-preview/parent-locked.html` → app role `parent`, routes `web/src/app/(portal)/parent/*`, components `web/src/components/parent/*` (legacy views may exist — replace with exact ports).
Login: `/beacons/login` with the `parent` mock profile (`web/src/lib/services/authService.ts`, password `Beacons@2026`).
Read NAV/BNAV/quick actions/GUIDE_VIEWS from the design first and record them here.

## Rules (user)
- Exact layout copy; app dummy data kept — never change/reseed; verify layout only.
- All modals open as right-side drawer (`DesignModal` → `DesignDrawer`).
- Shared shell: add `ROLE_SHELL.parent` config only; base `design.css` + `design-parent.css` (diff vs super-admin `<style>`).
- Ilmchain theme: add `parent` to `ROLES` in `web/scripts/theme/build-ilmchain-theme.cjs`, run it, add imports in layout (see CLAUDE.md).
- No SMS wording. No commits. No `next build` (lead runs it). Don't kill processes you didn't start.
- Design `toast()` runs pluralFix — wrap count toasts in `pf()`.
- Design `formError()` marks `.invalid` — use shared kit `FormError`/`markInvalidFields`; foot buttons that aren't `type=submit` must `requestSubmit()` and forms need `noValidate`.
- Design bugs (undefined handlers → pageerror): app must not copy the error; QA decides, log it.
- Autonomous decisions: decide open questions yourself, log here.

## Plan
Pipeline: dev builds round N while QA verifies N−1. Round 1 = shell + Overview + first pages. Round 2 = remaining pages. Round 3 = overlays. Then GAP fixes → QA PASS (incl. formcheck.cjs, invalid marks, focus, toasts). Docs: `docs/modules/parent.md`.

## Status log (newest first)
- 2026-12-12 QA ROUND 1-3 VERDICT: **PASS (0 GAP)** against snapshot copy of web/ on :3012 (QA's own dev server; dev's :3011 died, lead's :3010 is stale `next start`). Re-run if dev changes code.
  - strict SHOTS=1: 9 pages x 5 regions + account-settings: all diffs DATA (crumb campus/tenant, dates, fees, attendance, rows; sidebar PTM nav-count missing = no PTMs in app; brand Ilmchain = approved theme; preview role select not ported). bnav 0, ticker 0 on all 9.
  - overlaydiff2 MOBILE=1 (16 cases): diffs only m-/d- class (modal->drawer, approved) + DATA. 7 cases not exercisable (app data has no Notice diary row, live/ended online class, PTM rows): p-diary-notice, p-oc-live, p-oc-ended, p-ptm-upcoming, p-ptm-past (APP ACTION FAIL = DATA); branches unverified by DOM (code review only).
  - DECISION voucher "Record payment" (ac-pay): design opens the Accountant payment form listing ALL school challans (other families' names/balances; verified in design) = data leak + parent cannot pay a school ledger. Dev omission ACCEPTED as app-only exception (4). Only non-data diff left in p-voucher-due: missing `button.btn "Record payment"` in foot. Not a GAP.
  - anim: design vs app differ only by `transition:color` on nav-item/nav-tile (harness captures sidebar transition; no keyframes missing) and live card animations (DATA, no live class). smoke-parent app 77/78 (only `ptm: row -> drawer` fails = no PTM data; design 75/75); 0 page errors; only favicon 404 (known). formcheck p-cf: TOTAL DIFF 0 (error text, .invalid marks, replay, clear-on-input). focus: tab order identical except design-only preview select; Esc/Tab leave behaviour same. Toast DOM identical (title/desc/progress; `t-x` lacks data-action only). typecheck clean, lint:tokens OK, no SMS, no raw hex in components/parent, docs/modules/parent.md present.
  - Accountant regression (dev refactor of AccountantOverlays): overlaydiff2 10 cases run; ac-pay/ac-customize/ac-activity diffs byte-identical to prior baseline; ac-receipt/ac-voucher/others diffs DATA + m/d only; accountant smoke 95/95, 0 errors.
  - QA tooling: added `formcheck.cjs` parent case (p-cf). Scratch: /tmp/ilmchain-qa/parent (st-*.diff, ov-*.diff, smoke.log, anim.log), /tmp/ilmchain-qa/acc-reg, focus.cjs, recpay.cjs.
  - Open (non-blocking): PTM/live-class/notice branches need seeded data to verify DOM; lead should do a final visual look at app-p-*-d/-m.png vs ref/*.png.
- 2026-12-11 DEV rounds 1–3 (single pass): shell + 9 pages + settings + overlays ported. See "Dev notes" below. Next: QA verification; dev fixes GAPs from this file.
- 2026-12-11 QA phase 1 DONE (no app verification yet; waiting for dev round 1 signal).
  - Design refs: `/tmp/ilmchain-qa/parent/ref` (9 pages `<id>.json` + `-d` 1440x900 / `-m` 375x812 png). Inventory: `/tmp/ilmchain-qa/parent/inventory.md` + `inventory-<page>.json` (dev port checklist: every action, drawers/modals, toasts, animations).
  - QA scripts added (dev: do NOT re-add): `roles.cjs` `parent` entry, `overlaydiff2.cjs` `CASES_PARENT` (16 cases, all validated on design via DESIGN_ONLY=1), `smoke-parent.cjs` (75 steps; `TARGET=design` = 75/75, 0 errors), `smoke.cjs` hook.
  - ROUTE DECISION (QA, binding unless dev objects here): `p-overview /parent` · `p-fees /parent/fees` · `p-diary /parent/diary` · `p-online /parent/online` · `p-tests /parent/tests` · `p-report /parent/report-card` · `p-complaints /parent/complaints` · `p-ptm /parent/ptm` · `p-guides /parent/guides` · account settings `/parent/settings`. Legacy `/parent/exams` and `/parent/feedback` and `/parent/attendance` exist: replace/redirect (not in design nav).
  - App login: `imran.malik@family.pk` / `Beacons@2026` (mockData.ts parent profile) via `/beacons/login`.
  - Design facts: sidebar labels (after titleFix) My Children, Fees And Receipts, Daily Diary And Notices, Online Classes, Tests And Results (design NAV already "And"), Report Card, Complaints And Feedback, Parent Meetings, How To Use; BNAV p-overview/p-fees/p-diary (+More); quick action "Submit complaint or feedback" -> `add-parent-cf`; has `#ticker` + `.child-bar` (`cb-kid` tabs, `pick-child`); GUIDE_VIEWS parent [203,48]; design NAV items carry feature flags `f:` (fees, diary, online, testsched, exams, complaints, ptm, guides); p-complaints write actions blocked in read-only lockout (`Action blocked — read-only lockout`).
  - Design behaviours to port beyond the obvious: p-fees Export modal "Download Fee Statement", Download PDF toast `PDF Opened` + popup, voucher modal (`Fee Voucher · <child>`, Record Payment only on Due, Print Voucher), receipts tab; p-report Print + Download PDF + Class Position -> p-tests; p-complaints Send Message drawer `Submit Complaint Or Feedback` (form `save-feedback`, toast `CF-xxxx Submitted` / `Status: Open.`, form-error `Add a subject and details.`).
  - Baselines of other roles (pre-parent regression): `/tmp/ilmchain-qa/baseline-p1-<role>` (strict.log + diffs), run in background; older `baseline-r5-<role>` also kept.
- 2026-12-11 — Started on user go-ahead ("start parent"). Teacher closed: QA PASS round 5c, build OK.

## Next action
QA: wait for dev signal 'round 1 ready', then run strict/overlaydiff2/anim/smoke/formcheck + typecheck + lint:tokens with ROLE=parent from /tmp/ilmchain-qa/parent and log GAPs here.
(prior) Dev: inventory design pages, add `ROLE=parent` entry to QA `roles.cjs` if QA hasn't, port shell + round 1. QA: capture design refs, inventory, `smoke-parent.cjs`, CASES_PARENT in overlaydiff2.

## Dev notes (inventory, decisions, derivations)
**Inventory (design NAV/BNAV/quick actions/guides)**
- NAV.parent (side-label "Parent / Student", no groups, feature gates `f`): p-overview "My Children" · p-fees "Fees & Receipts" (fees) · p-diary "Daily Diary & Notices" (diary) · p-online "Online Classes" (online) · p-tests "Tests And Results" (testsched) · p-report "Report Card" (exams) · p-complaints "Complaints & Feedback" (complaints) · p-ptm "Parent Meetings" (ptm) · p-guides "How To Use" (guides). Portal feature off → no pages + side-note "Parent Portal is turned off for this school.".
- BNAV.parent = p-overview, p-fees, p-diary (+More; SHORT: Children / Fees / Diary). NAV_COUNT: p-fees = unpaid challans of the shown child (amber), p-ptm = upcoming meetings (amber).
- Quick actions: only "Submit complaint or feedback" → `add-parent-cf` (no preview role switch). Bell = notifications() parent branch (fee due + 2 latest diary items).
- GUIDE_VIEWS.parent = [203, 48]; shared `SuperAdminGuidesView viewer="parent"` (guide module ids fixed in `shellStore.tsx`: p-feedback → p-complaints).
- CHILD_PAGES (child bar after `.page-head`, only with 2+ children): p-overview, p-fees, p-diary, p-report, p-online, p-tests. injectExport (Export button first in `.page-actions`): p-overview=childatt (1 option → direct CSV), p-fees=pfees (2 options → export drawer), p-diary=diary, p-complaints=mycf.
- Design CSS: parent `<style>` blocks are byte-identical to teacher-locked → `design-parent.css` = copy of `design-teacher.css` (+ header). Theme: `parent` added to `ROLES` in the generator (ran), layout imports done.

**Files**: `components/parent/{pcUi,pcKit,parentShellConfig,ParentOverlays,ParentOverview,ParentFeesView,ParentDiaryView,ParentOnlineView,ParentTestsView,ParentReportCardView,ParentComplaintsView,ParentPtmView,ParentGuidesView,ParentAccountView}.tsx`, `styles/design-parent.css` (+ generated `theme-ilmchain-parent.css`), `lib/design/pcMarkup.ts`, `app/(portal)/parent/{layout,tests,complaints,ptm,...}`. Shell registration: `DesignShell.tsx` ROLE_SHELL.parent, `PortalShell.tsx` prefix `/parent`, `navigation.ts` parent block rewritten to design NAV. Shared edits: `parentStore.tsx` (exports of seed consts, `sendMessage` returns the new id `CF-1007…`, optional `category`/`childId`), `accountantStore.tsx` (`export INITIAL_PAYMENTS`), `AccountantOverlays.tsx` (`ReceiptDoc` + `VoucherDoc` exported with a narrow `FeeDocCtx`; accountant output unchanged — re-run accountant overlaydiff2 `ac-receipt` / `ac-voucher*` to confirm).
- Legacy `/parent/exams`, `/parent/feedback`, `/parent/attendance` now `redirect()` to `/parent/tests`, `/parent/complaints`, `/parent`. Old components `ParentAttendanceView/ParentExamsView/ParentFeedbackView/ChildSwitcher` are unused (not deleted).

**Derivations (app data never changed; display shape only)**
- Attendance: `CHILD_ATTENDANCE` Present/Late/Absent → P/L/A; pct = (P+L)/total. Calendar month range Oct–Dec 2026, today = DEMO_TODAY 2026-12-08.
- Fees: challans = `CHILD_CHALLANS` (parentStore); receipts = accountant `INITIAL_PAYMENTS` of the family's students; cTotal/cBal/cStatus/isOverdue from `acUi`.
- Diary: type Homework, no due date, posted by the class teacher (name from online sessions). Online: 40 min, platform from the link (Zoom / Google Meet); no join logs → past classes read "Absent". Tests: kind from title, 09:00, 20 min, score from "23 / 25", class average = the child's own % (app has no class average).
- Report card: app card is held under "First Term" (design default term); "Mid-Term" shows Pending rows. Marks split 70:30 (written/practical). Subjects = the app card rows (design uses 6 fixed SUBJECTS).
- Complaints: store message → type Complaint/Feedback, category "General" (or the chosen one for new messages), reply → one thread message by "Administration". New messages: `store.sendMessage` (`CF-1007…`), `childId`.
- PTMs: the app has none → empty states (nav count 0); rows/drawer implemented for when meetings exist.

**Intentional diffs / open decisions (QA decides)**
1. Voucher foot: design shows **Record payment** (`ac-pay`, data-write) on a Due voucher; its handler opens the accountant payment form listing every challan in the school (cross-family leak) and writes accountant data. NOT ported (parent cannot record payments); button omitted. If QA insists, say so here and dev adds a family-scoped version.
2. Design p-online/p-tests rows read design seed data only; layout identical, counts differ (DATA).
3. No Export button on p-report/p-ptm/p-online/p-tests (as in the design).
4. Design `data-write` lockout guard: `guard()` blocks Send Message (`add-cf`); read-only overlays stay open while locked.
