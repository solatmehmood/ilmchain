# Ilmchain App Knowledge for QA Skills (shared reference)

> Where this file differs, `CLAUDE.md` wins: no forced password change; one button named Export, CSV only; no subscription plans or read-only mode; page URL `/owner` replaces `/executive` (API, component and style names keep `executive`); Super Admin has no plans page or `plans`/`billing-rules` API.

Used by `role-module-qa` and `full-app-e2e-qa`. Condensed map of the app so QA starts informed.
Source of truth stays in `CLAUDE.md` and `docs/*`; if this file disagrees with code or docs, trust code, then docs, and fix this file.
Last verified: 2027-01-02.

## 1. Product
Multi-tenant, multi-campus, multi-session school SaaS. Public name Ilmchain (old name SkolGrid; `sg-*` DOM ids and `data-*` hooks stay).
App in `web/` (Next.js 15 App Router, React 19, TS). Dev server `cd web && npm run dev` -> `http://127.0.0.1:3010`.
Demo tenant "Beaconwood Academy", slug `beacons`, session 2026-27. Frozen demo date `DEMO_TODAY = 2026-12-08` (`lib/services/authService.ts`): overdue/trial logic uses it, not the real clock.
Default is mock mode; `NEXT_PUBLIC_BACKEND=supabase` (+ keys) uses the live DB. Feature guards on all school roles. Demo date applies to mock mode only; "today" is `getAppToday()` (Pakistan).

## 2. Roles, logins, home routes
| Role key | Role | Login URL | Email / password | Home |
|---|---|---|---|---|
| superadmin | Super Admin | `/login` | `owner@ilmchain.com` / `Ilmchain@2026` | `/super-admin` |
| group | School Owner | `/beacons/login` | `principal@beacons.edu` / `Beacons@2026` | `/owner` |
| admin | School Admin | `/beacons/login` | `admin.c1@beacons.edu` (campus 2: `admin.c2@beacons.edu`) / `Beacons@2026` | `/admin` |
| accountant | Accountant | `/beacons/login` | `accounts.c1@beacons.edu` / `Beacons@2026` | `/accountant` |
| teacher | Teacher | `/beacons/login` | `sarah.ahmed@beacons.edu` / `Beacons@2026` | `/teacher` |
| parent | Parent | `/beacons/login` | `imran.malik@family.pk` / `Beacons@2026` | `/parent` |
Other tenants (isolation tests): `it@northfield.edu.pk` / `Northfield@2026` (sch-2), `ops@cedarhill.ae` / `CedarHill@2026` (sch-3).
Login routes: `/login` (SA), `/[schoolSlug]/login`, `/[schoolSlug]/[campusSlug]/login` (e.g. `/beacons/campus-1/login`), plus `/reset-password`. `/` redirects to `/login`. All three login pages share `components/auth/LoginCard.tsx` (including the inline **Forgot password?** flow → `/api/auth/forgot-password` → `/reset-password`).
Refused: locked or 5 days unpaid, deleted school, inactive user, role off, wrong school or campus. Error strings are asserted by QA: keep verbatim. Support login: Super Admin > Schools > Roles (second address, `docs/modules/super-admin.md`).
Session in localStorage `ilmchain_auth_session_v1`. Auto sign-out when the school is locked; toast "Signed out securely."
`middleware.ts` (only active when Supabase env set): role must match portal prefix, else redirect to own home; inactive -> `/login`.

## 3. Pages (re-list with `find web/src/app -name page.tsx`)
`/` · `/[schoolSlug]/[campusSlug]/login` · `/[schoolSlug]/login` · `/accountant` · `/accountant/[...slug]` · `/accountant/challans` · `/accountant/class-fees` · `/accountant/collections` · `/accountant/defaulters` · `/accountant/guides` · `/accountant/payroll` · `/accountant/settings` · `/admin` · `/admin/[...slug]` · `/admin/alumni` · `/admin/attendance` · `/admin/complaints` · `/admin/exams` · `/admin/expenses` · `/admin/guides` · `/admin/online` · `/admin/promotion` · `/admin/ptm` · `/admin/reports` · `/admin/settings` · `/admin/setup` · `/admin/siblings` · `/admin/staff` · `/admin/students` · `/admin/syllabus` · `/admin/test-reports` · `/admin/test-schedule` · `/admin/timetable` · `/design-system` · `/login` · `/owner` · `/owner/[...slug]` · `/owner/alumni` · `/owner/campuses` · `/owner/complaints` · `/owner/finance` · `/owner/guides` · `/owner/notices` · `/owner/ops` · `/owner/results` · `/owner/settings` · `/owner/staff` · `/owner/students` · `/parent` · `/parent/[...slug]` · `/parent/attendance` · `/parent/complaints` · `/parent/diary` · `/parent/exams` · `/parent/feedback` · `/parent/fees` · `/parent/guides` · `/parent/online` · `/parent/ptm` · `/parent/remarks` · `/parent/report-card` · `/parent/settings` · `/parent/syllabus` · `/parent/tests` · `/parent/timetable` · `/reset-password` · `/super-admin` · `/super-admin/[...slug]` · `/super-admin/billing` · `/super-admin/deleted` · `/super-admin/features` · `/super-admin/guides` · `/super-admin/payments` · `/super-admin/revenue` · `/super-admin/schools` · `/super-admin/settings` · `/support/enter` · `/teacher` · `/teacher/[...slug]` · `/teacher/attendance` · `/teacher/diary` · `/teacher/exams` · `/teacher/feedback` · `/teacher/guides` · `/teacher/online` · `/teacher/promotion` · `/teacher/ptm` · `/teacher/settings` · `/teacher/students` · `/teacher/syllabus` · `/teacher/tests` · `/teacher/timetable`

## 4. API routes (`apiGuard.ts` `requireApiAuth`; unauthenticated 401, refused 403)
`academic-session` · `accountant/activities` · `accountant/challans` · `accountant/payments` · `accountant/payments/proof` · `accountant/payroll` · `accountant/payroll/rules` · `accountant/payroll/salaries` · `admin/attendance-summary` · `admin/branding` · `admin/class-subjects` · `admin/classes` · `admin/discount-rules` · `admin/expenses-assets` · `admin/families` · `admin/ptms` · `admin/session` · `admin/staff-attendance` · `admin/students` · `admin/students/import` · `admin/students/parent-logins` · `admin/subjects` · `admin/syllabus` · `admin/tests` · `admin/timetable` · `admin/whatsapp-config` · `alumni` · `auth/forgot-password` · `auth/me` · `auth/password` · `auth/signout` · `calendar` · `cron/billing-emails` · `executive/accountant-pay` · `executive/attendance` · `executive/campus-detail` · `executive/campuses` · `executive/expenses` · `executive/issues` · `executive/notices` · `executive/overview` · `executive/staff` · `mushir` · `notices` · `notify` · `parent/children` · `parent/feedback` · `promotion` · `public/school` · `schedule` · `storage/upload` · `super-admin/billing-emails` · `super-admin/billing-status-email` · `super-admin/guides` · `super-admin/guides/upload` · `super-admin/onboarding-email` · `super-admin/payments` · `super-admin/payments/[id]` · `super-admin/schools` · `super-admin/schools/[id]` · `super-admin/schools/[id]/campuses` · `super-admin/schools/[id]/credentials` · `super-admin/schools/[id]/users` · `super-admin/support/ticket` · `support/context` · `support/enter` · `teacher/attendance` · `teacher/diary` · `teacher/exam-marks` · `teacher/online-classes` · `teacher/student-feedback` · `teacher/syllabus-progress` · `teacher/test-marks` · `teacher/tests` · `ui-state` · `webhooks/brevo`

## 5. Access matrix expectations (what QA must verify)
- Each role reaches only its own prefix; other prefixes redirect to own home (with Supabase) or must not expose other roles' data.
- Tenant: a school user never sees another school's data; super admin has no `school_id`.
- Campus: campus admin/accountant/teacher scoped to own campus; Executive sees all campuses of own school; parent sees only own children and own family vouchers.
- Billing states: Trial, Active, Overdue (banner), Locked (signed out), Deleted. No plans or read-only.
- Roles enabled per school (`enabledRoles`): admin + teacher always; group/accountant/parent optional.

## 6. Shared UI architecture (what to expect in the DOM)
One shell `components/design/DesignShell.tsx` (+ `ShellFrame.tsx`), role-config driven (`components/<role>/<role>ShellConfig.tsx`). Shared kit `design/kit.tsx`, charts `lib/design/charts.ts`, toasts `lib/design/toasts.ts`, quick search `design/QuickSearch.tsx` (Ctrl/Cmd+K `#cmdk`). Icons verbatim design icon set (no lucide in ported roles).
Regions to inspect: `#content`, `#sidebar`, `.topbar`, `#bnav` (mobile bottom nav), `#ticker` (school roles). Body classes `side-open`, `side-collapsed`, `has-savebar`.
All form/detail modals open as right-side drawer (`DesignModal` -> `DesignDrawer`; classes `d-head/d-body/d-foot`), except Super Admin destructive/status **confirmation popups** (Delete School, Delete Forever, Delete Campus, Change Billing Status) which intentionally render as compact `420px` centered Yes/No popups (`ModalAsDrawerContext.Provider value={false}`, no type-to-confirm). Esc closes drawers/modals/menus. Drawer autofocuses first input after 220 ms. Left sidebar extends full viewport height (`bottom: 0`) across all six roles via `design-fixes.css`.
Forms: `noValidate`, error via `FormError` / `markInvalidFields` (`.show` replay, `.invalid` on empty required fields, scroll into view); `type="button"` foot buttons call `form.requestSubmit()`; overlay stays open on invalid input.
Toasts: design DOM, tones ok/info/warn/err, optional actions (Undo/View). Button label post-processing: `&` -> `And` only inside table-header/title selectors; Cancel/Close get `x` icon; plural fix.
Theme: Ilmchain forest green / ivory / brass via `styles/ilmchain-palette.css`; per-role CSS `design-<role>.css`; generated `theme-ilmchain*.css`. No raw hex in `src/components` (`npm run lint:tokens`).
Hard content rules: NO "SMS" wording anywhere (email + WhatsApp only); no preview role switcher; no "Switch role" quick-search entries; brand text "Ilmchain".
Data rule: app data is dummy. Never reseed or change data to make a check pass; classify data-dependent diffs as DATA.
CSV exports download as plain `.csv`; a `.zip` download is a bug. Toast text on export e.g. "<Attendance|Daily Diary|Online Classes|Tests And Exams|Exam Marks|Feedback|Parent Meetings> CSV downloaded."

## 7. Intentional differences / do NOT report as bugs
- Parent voucher "Record payment" not ported (cross-family data leak in design).
- Executive app-only Complaints page; Admin app-only Attendance; Teacher app-only Students; Accountant app-only Staff Payroll (`/accountant/payroll`) + `[...slug]` placeholder; Change Password card (`design/ChangePasswordCard.tsx`: SA settings always, other roles only on `?forcePasswordChange=1`); `styles/design-fixes.css` (approved visual fixes, imported last).
- Executive declutter (owner, 2026-12-16): no stat cards on Campus Selector, no School Admins strip on Staff Directory, tabs on Fees And Expenses and Attendance And Issues, no defaulters sample. Executive and School Admin show `OpEx` / `CapEx` as "Running costs" / "One-time purchases".
- Students module label "Students & Admissions" vs design "Parent Portal" (kept, owner 2026-12-31).
- Approved app-only differences: CLAUDE.md "Golden rule" items and `docs/modules/<role>.md`.
- Zero expected console errors (`favicon.ico` 404 is resolved). Any `console.error` / `pageerror` = finding.
- Data-dependent states the app cannot show (no Notice rows, no live/ended online class at demo time, 0 PTMs for parent/teacher/admin until created, teacher completed-test per-student stats show "—").
- Harness flakes (re-run once before reporting): SA cmdk quick search after 375px step; Account Settings / logout `waitForURL` on first compile; parallel QA runs time out; `ERR_NETWORK_CHANGED` chunk loads.
- Design bugs the app must not copy: teacher CSV buttons call undefined `downloadCSV` in the design; admin Edit-fee stopPropagation; parent voucher payment leak.

## 8. State and persistence map (for reload tests)
Mock mode only; in Supabase mode persistence is the DB (gaps per role in `docs/modules/*.md`).
Persisted in localStorage: `ilmchain_auth_session_v1`, `ilmchain_schools_state_v1`, `ilmchain_sa_extra_schools_v1`, `ilmchain_sa_deleted_v1`, `ilmchain_sa_plans_v1`, `ilmchain_sa_rules_v1`, `ilmchain_bg_color_v1`, `ilmchain_video_guides_v2`, `ilmchain_ad_discount_rules_v1` (SHARED by admin and accountant), `ilmchain_staff_attendance_v1` (SHARED by admin attendance and accountant payroll), `ilmchain_ad_students_v1`, `ilmchain_ad_staff_v1`, `ilmchain_ex_*_v1` (executive).
Session-only (lost on reload, expected): admin/teacher PTMs, expenses and other writes not in the list above. When unsure, check `docs/modules/<role>.md` and `docs/ARCHITECTURE.md` section 5 before calling it a bug.
Stores: `superAdminStore` (all portal routes), `shellStore` (root), `adminStore`, `accountantStore` (exports `INITIAL_PAYMENTS`), `executiveStore`, `teacherStore`, `parentStore`. Fee logic: challan `dueDate < DEMO_TODAY` = Overdue.

## 9. Regression map: shared file changed -> re-test
- `design/kit.tsx`, `ShellFrame.tsx`, `DesignShell.tsx`, `toasts.ts`, `charts.ts`: ALL six roles (pages, drawers, smoke).
- `accountant/AccountantOverlays.tsx` (`ReceiptDoc`, `VoucherDoc` reused by Parent) or `accountantStore.tsx`: accountant + parent fees.
- `styles/design*.css` re-copied: rerun `node web/scripts/theme/build-ilmchain-theme.cjs`, then all roles.
- `ilmchain-palette.css`: colour only, visual spot check.
- `lib/config/navigation.ts`, `PortalShell.tsx`: sidebar/bnav on all roles.
- `auth/LoginCard.tsx`, `api/auth/forgot-password`, `(auth)/reset-password`: all three login pages (`/login`, `/[schoolSlug]/login`, `/[schoolSlug]/[campusSlug]/login`) + Forgot Password flow.
- `styles/design-fixes.css`: all six roles (full-height sidebar, crest logo sizing, feature tile icons, highlighted school row, uniform `36px` `.page-actions` button alignment, `40px` `.d-foot/.m-foot` footer buttons, `.row-acts/.act-cell` centering).
- `authService.ts`/`middleware.ts`/`apiGuard.ts`: login matrix, role redirects, tenant/campus isolation.
- `notificationService.ts`: no SMS channel, email (`Arial, Helvetica, sans-serif`) + WhatsApp only (onboarding, billing status, password reset).

## 10. Existing QA tooling (`web/scripts/design-qa/`, details in its README + `docs/QA_PLAYBOOK.md`)
Run from a scratch dir, e.g. `/tmp/ilmchain-qa/<role>`, with `ROLE=<superadmin|group|admin|accountant|teacher|parent>`. Chrome `/usr/bin/google-chrome` + `playwright-core`.
`scripts/qa-knowledge/layout-audit.cjs` (clipping, alignment, overlap at 6 widths; rules in `.claude/skills/_shared/visual-and-truth-checks.md`), `scripts/qa-knowledge/supabase-teacher-security-check.cjs` (Teacher API contract, validation, RBAC, ownership, campus isolation, lockout), `scripts/qa-knowledge/teacher-ui-flow-check.cjs` (Teacher routes, UI, `Export CSV`/`Export PDF` button naming & alignment, flows), `scripts/qa-knowledge/supabase-parent-security-check.cjs` (Parent API contract, RBAC, child/family & reporter isolation, lockout), `scripts/qa-knowledge/parent-ui-flow-check.cjs` (Parent routes, legacy redirects, UI, alignment, flows), `capture.cjs` (design reference), `inventory.cjs` (design behaviour inventory), `strict.cjs` (page tag/class/text/icon diff), `overlaydiff2.cjs` (drawers/modals), `anim.cjs`, `smoke.cjs` -> `smoke-<role>.cjs` (click-through + console errors; counts SA 30, group ~70, admin ~104, accountant 95, teacher 107, parent 78), `formcheck.cjs` (form-error parity), `roles.cjs` (role config).
Also: `npm run typecheck`, `npm run lint:tokens`, `NODE_ENV=production npx next build` (stop dev server first, restart after; build kills dev server on same `.next`).
Diff classification: every non-zero diff line is DATA (allowed) or GAP (fix). Never say "match" without diff output. Only stop processes you started. Design side: `design-preview/<role>-locked.html?autologin=1`.
Evidence goes under `/tmp/ilmchain-qa/<role>/` (diffs, logs, screenshots).

## 11. Where to read more (by question)
- How does X work: `docs/ARCHITECTURE.md`. How is work done: `docs/WORKFLOW.md`. How to verify: `docs/QA_PLAYBOOK.md`. Open items/traps: `docs/KNOWN_ISSUES.md`.
- Per page buttons -> behaviour -> file/store function, toasts, gaps: `docs/modules/<super-admin|school-owner|school-admin|accountant|teacher|parent>.md`. History: `docs/progress/<role>.md`.
- Product/security spec: `ILMCHAIN_BIBLE.md`. Locked UI spec: `design-preview/<role>-locked.html`. DB: `supabase/migrations/*.sql`.
- Old BUG matrices (historical, not current method): `skills/qa-and-regression.md`.

## Changes from Executive QA (2026-12-16)
- New routes: `GET /api/executive/campus-detail` (group only), `GET /api/notices` (teacher, accountant, parent; audience filtered; feeds their bell via `lib/services/useSchoolNotices.ts`).
- DB: `staff_attendance` table, `profiles.on_leave` (leave status; `is_active` is login access). Migration `202612160001`.
- Middleware sets cookie `ilm_school` (school slug) so an expired session returns to the school's own login with `?next=`.
- One-campus schools are not gated by Multi-Campus Oversight (`lib/supabase/schoolFeatures.ts`).

## Changes from School Admin QA run 2 (2026-12-26)
- Case runners: `web/scripts/qa-knowledge/ad-cases/` (see `docs/QA_PLAYBOOK.md`, "Module case runners").
- Expected behaviour: "Rules confirmed in QA run 2" in `docs/modules/school-admin.md` (tuition-only concession, sibling name+phone, Incomplete results, syllabus covered/total, future dates refused).
