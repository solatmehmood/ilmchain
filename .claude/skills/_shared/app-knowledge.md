# Ilmchain App Knowledge for QA Skills (shared reference)

> Where this file differs, `CLAUDE.md` wins: no forced password change; one button named Export, CSV only; no subscription plans or read-only mode; page URL `/owner` replaces `/executive` (API, component and style names keep `executive`); Super Admin has no plans page or `plans`/`billing-rules` API.

Used by `role-module-qa` and `full-app-e2e-qa`. Condensed map of the app so QA starts informed.
Source of truth stays in `CLAUDE.md` and `docs/*`; if this file disagrees with code or docs, trust code, then docs, and fix this file.
Last verified: 2026-12-15.

## 1. Product
Multi-tenant, multi-campus, multi-session school SaaS. Public name Ilmchain (old name SkolGrid; `sg-*` DOM ids and `data-*` hooks stay).
App in `web/` (Next.js 15 App Router, React 19, TS). Dev server `cd web && npm run dev` -> `http://127.0.0.1:3010`.
Demo tenant "Beaconwood Academy", slug `beacons`, session 2026-27. Frozen demo date `DEMO_TODAY = 2026-12-08` (`lib/services/authService.ts`): overdue/trial logic uses it, not the real clock.
Frontend uses MOCK auth + data by default; setting `NEXT_PUBLIC_BACKEND=supabase` (+ keys) switches all 6 roles to live Supabase DB (see `docs/progress/backend.md`, verified 385/385 E2E/Security/UI PASS on production build 2026-12-15). In mock mode, reload persistence only holds for localStorage-backed state; in Supabase mode, core writes persist to DB except remaining partial gaps (Executive `campusStats`, SA plan feature switches & DB invoices, Accountant reminders, Teacher/Parent PTMs).
Route-level FeatureGuards are active on all 5 school roles (`AdminFeatureGuard`, `AccountantFeatureGuard`, `TeacherFeatureGuard`, `ParentFeatureGuard`, `ExecutiveFeatureGuard`). In Supabase mode: `#ticker` suppresses hardcoded Beaconwood events on non-Beaconwood tenants, `TenantNotFoundCard` hides `Open Beaconwood Login`, and `ShellFrame` topbar date chip + `schoolBanner` Grace copy use the real current date/month.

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
Login checks, in order: format, trial expired, force-signout lockout, user belongs to school, role enabled for school, campus slug matches user's `campus_id`. Error strings are asserted by QA: keep verbatim.
Session in localStorage `ilmchain_auth_session_v1`. Auto sign-out on expired trial or Locked+force_signout; toast "Signed out securely."
`middleware.ts` (only active when Supabase env set): role must match portal prefix, else redirect to own home; inactive -> `/login`; `must_change_password` -> `<home>/settings?forcePasswordChange=1`.

## 3. Routes per role (`web/src/app/(portal)/<group>/`)
Every role also has a `[...slug]` catch-all (placeholder/redirect). Settings = Account Settings.
- **Super Admin** `/super-admin`: (overview), `revenue`, `schools`, `plans`, `features`, `billing`, `deleted`, `guides`, `settings`
- **Executive** `/executive`: (overview), `campuses`, `staff`, `finance`, `ops`, `complaints` (app-only), `notices`, `guides`, `settings`
- **Admin** `/admin`: (overview), `setup`, `students`, `siblings`, `attendance` (app-only), `online`, `test-schedule`, `test-reports`, `exams` (app-only), `ptm`, `reports`, `expenses`, `complaints`, `guides`, `settings`
- **Accountant** `/accountant`: (overview), `class-fees`, `challans`, `collections`, `defaulters`, `payroll` (app-only), `guides`, `settings`
- **Teacher** `/teacher`: (overview), `attendance`, `diary`, `online`, `tests`, `exams` (design "marks"), `students` (app-only), `feedback`, `ptm`, `guides`, `settings`
- **Parent** `/parent`: (overview), `fees`, `diary`, `online`, `tests`, `report-card`, `complaints`, `ptm`, `guides`, `settings`. Legacy `/parent/exams` -> `/parent/tests`, `/parent/feedback` -> `/parent/complaints`, `/parent/attendance` -> `/parent`.
Other pages: `/design-system`, `/reset-password`, `/` .

## 4. API routes (`web/src/app/api/*`, guarded by `lib/supabase/apiGuard.ts` `requireApiAuth`)
`auth/{me,password,signout,forgot-password}`, `super-admin/{plans,schools,schools/[id],schools/[id]/campuses (POST/PATCH/DELETE),billing-rules,guides,onboarding-email,billing-status-email}`, `executive/{campuses,issues,notices,overview,staff,expenses}`, `admin/{classes,discount-rules,expenses-assets,students,tests,ptms,whatsapp-config}`, `accountant/{activities,challans,payments,payroll,payroll/salaries}`, `teacher/{attendance,diary,exam-marks,online-classes,tests}`, `parent/{children,feedback}`, `notify`, `mushir`, `storage/upload`.
Expected guard codes: unauthenticated 401; inactive/role not allowed/`must_change_password`/deleted/expired trial/force-signout 403; Supabase not configured -> mock reads allowed if `allowMockRead`, else 503; `Locked` school blocks writes when `requireWritable`. In mock mode the frontend does not call these (Supabase mode does), so mock-mode API contract checks = direct calls (role matrix, 401/403/validation 400), not UI traffic.

## 5. Access matrix expectations (what QA must verify)
- Each role reaches only its own prefix; other prefixes redirect to own home (with Supabase) or must not expose other roles' data.
- Tenant: a school user never sees another school's data; super admin has no `school_id`.
- Campus: campus admin/accountant/teacher scoped to own campus; Executive sees all campuses of own school; parent sees only own children and own family vouchers.
- Billing states: Trial (expired = force sign-out), Active, Locked (blur/readonly, writes blocked; `lockoutMode=force_signout` signs out), Deleted.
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
- Term options "Term 1/2/3" vs design "First/Mid/Final Term" (admin overlays).
- Students module label "Students & Admissions" vs design "Parent Portal" (awaiting user decision).
- Super Admin approved enhancements (2026-12-13): onboarding email sent directly via Brevo/Resend (thank-you message + Principal/Admin credentials in `Arial, Helvetica, sans-serif`, no credentials card popup); billing status changes automatically email the principal (`/api/super-admin/billing-status-email`); `Schools & Billing` has **Joining Date** column (`createdAt`); `Add/Edit School` include **School Address** + auto-scaled **School Logo** (`34×34` crest, `object-fit: contain`), full-name subdomain auto-fill (3–48 chars), and **Edit School** Billing Status cards; `Campuses` tab has a **Delete** button (disabled when 1 campus remains); `Revenue & Growth` has a single custom Month & Year calendar popover (`Select month & year` placeholder); `Overview` `Renew / Bill` highlights the target school via `?highlight=<id>`; compact centered Yes/No confirmation popups (`420px`) for delete & billing status changes; shared **Forgot Password** flow in `LoginCard.tsx` + `/reset-password`; full-height left sidebar across all roles; centered `.sg-ft-info > .h-ic` feature icons.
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
