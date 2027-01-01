# Ilmchain / SkolGrid — Architecture & Logic (master knowledge base)

> Read this first, then `docs/WORKFLOW.md` (how work is done), `docs/QA_PLAYBOOK.md` (how it is verified),
> `docs/KNOWN_ISSUES.md` (open items / traps), then the role doc `docs/modules/<role>.md` for the page you touch.
> Written 2026-12-12 after all six roles were ported. Facts below were read from the code on that date;
> items marked **(unverified)** were not re-checked.

## Ended session (2027-01-01)
Any 401 from `/api/*` (except `/api/auth/password`) signs the user out once with "Your session ended. Sign in again.": API clients call `sessionEnded()` (`lib/services/sessionEnded.ts`), and `AuthProvider` also watches `window.fetch` for panels that fetch directly. An unreachable Auth server answers 503, not 401.

## 1. What the product is

Multi-tenant, multi-campus, multi-session school management SaaS. Six roles: Super Admin (platform owner),
School Owner (`group`), School Admin (`admin`), Accountant, Teacher, Parent/Student.
Spec: `ILMCHAIN_BIBLE.md` (product/security spec, older, uses SkolGrid name). Running log: `MEMORY.md` (repo root, 55 KB, older phases).

**Naming trap:** the product was SkolGrid and is now publicly **Ilmchain**. Repo dir is `ilmchain/` (renamed from `skolgrid/`), `package.json` name is
`ilmchain-web`, UI brand text/`BRAND_NAME` = "Ilmchain", emails/storage keys use `ilmchain`. Old docs, DB comments, some identifiers
(`sg-*` DOM ids, `shadow-sg-lg`, `Mushir`) still say SkolGrid/sg. Both are the same product. Never rename `sg-*` ids casually:
QA scripts and the locked design use them.

Demo tenant: school "Beaconwood Academy", slug `beacons`, campuses Campus 1 — DHA / Campus 2 — Clifton / … (mock). Active session 2026–27.
Demo "today" is frozen: `DEMO_TODAY = "2026-12-08"` (`lib/services/authService.ts`). Trial/overdue/date logic uses it, not the real clock.

## 2. Tech stack

Next.js 15 App Router, React 19, TypeScript, Tailwind 3 (only legacy/unported surfaces + login), Supabase (`@supabase/ssr`, `supabase-js`),
lucide-react (legacy only — ported roles use the design's own icon set). Dev server `npm run dev` → port **3010**
(`NODE_ENV=development next dev --port 3010`). `npm start` also port 3010 (a stale `next start` on :3010 serves an OLD build — QA must not trust it).
Scripts: `typecheck` (`tsc --noEmit`), `lint:tokens` (`scripts/check-tokens.mjs`: no raw hex in `src/components`; `src/styles/tokens.css` exempt),
`verify` = both. `.env.example`: Supabase URL/anon/service keys, `NEXT_PUBLIC_APP_URL`, `RESEND_API_KEY`/`BREVO_API_KEY`, `EMAIL_FROM`, `GEMINI_API_KEY`.

## 3. Repo map

```
CLAUDE.md                  binding project rules (read by agents)
ILMCHAIN_BIBLE.md  MEMORY.md   spec + older running log
design-preview/*-locked.html   THE SPEC for UI (one per role, ~1 MB each). index.html = overview. Never edit.
reference/ilmchain-claude-mockup.html   original mockup (login visual)
skills/*.md                older per-skill notes (ui standards, domain workflows, qa-and-regression 90 KB with BUG-xxx matrices)
docs/modules/<role>.md     per-role knowledge base (buttons → behaviour → file/store function, toasts, gaps)
docs/progress/<role>.md    per-role handoff logs (status log newest first)
marketing/ landing/ logo/  public Ilmchain marketing site (separate from app; banned colours, fonts — see memory)
supabase/migrations/       3 SQL files (schema, RLS+guards, storage buckets) — see §9
web/                       the app
  src/app/(auth)            login pages (+ layout importing theme-ilmchain-login.css)
  src/app/(portal)/<role>   role route groups, each with layout.tsx + pages + [...slug] catch-all
  src/app/api/*             route handlers (see §10)
  src/components/design     SHARED shell + kit (ShellFrame, DesignShell, kit, QuickSearch, Icon, icons)
  src/components/<role>     role views/overlays/kit/ui-state/shell-config
  src/components/layout,ui,shared,auth   legacy Tailwind shell/UI (AppShell etc.) + auth provider
  src/lib/services          mock data + per-role stores (React context) + authService + notificationService + assistantEngine
  src/lib/design            charts.ts, toasts.ts, markup.ts, <role>Markup.ts (ac/tc/pc)
  src/lib/config/navigation.ts   NAV items per role, bottom-nav ids, ticker events
  src/lib/supabase          env.ts, client/server/admin, apiGuard.ts
  src/lib/types/domain.ts   domain types
  src/styles                design.css (verbatim SA design CSS), design-<role>.css, theme-ilmchain*.css (generated), ilmchain-palette.css, tokens.css
  scripts/design-qa         QA harness (see QA_PLAYBOOK)
  scripts/theme             build-ilmchain-theme.cjs
```
Legacy leftovers still in `components/parent/` (ChildSwitcher…) and the
Tailwind `AppShell` are not used by ported routes. Legacy routes `/parent/exams`, `/parent/feedback`, `/parent/attendance` redirect to
`/parent/tests`, `/parent/complaints`, `/parent`.

## 4. Access, auth and tenancy (frontend mock + backend ready)

### Mock auth (what runs today)
- `lib/services/authService.ts`: `AUTH_USERS` directory (profiles from `mockData.ts` + extra admins), `authenticateSuperAdmin`,
  `authenticateSchoolUser`, role labels, `ROLE_HOME_ROUTE` (`/super-admin`, `/owner`, `/admin`, `/accountant`, `/teacher`, `/parent`).
- Session in `localStorage` key `ilmchain_auth_session_v1` (`AuthSession {user, loginOriginPath, keepSignedIn, signedInAt}`);
  tenant billing/branding overrides in `ilmchain_schools_state_v1`. `AuthProvider` (root layout) hydrates both, exposes `useAuth()`.
- Credentials (verified in code 2026-12-12): Super Admin `owner@ilmchain.com` / `Ilmchain@2026` at `/login`.
  School users at `/beacons/login` (or `/beacons/campus-1/login`), password `Beacons@2026`:
  `principal@beacons.edu` (group), `admin.c1@beacons.edu` and `admin.c2@beacons.edu` (admin, campus 1 / 2), `accounts.c1@beacons.edu`
  (accountant), `sarah.ahmed@beacons.edu` (teacher), `imran.malik@family.pk` (parent). Other tenants: `it@northfield.edu.pk`
  (`Northfield@2026`, sch-2), `ops@cedarhill.ae` (`CedarHill@2026`, sch-3).
  (CLAUDE.md was corrected to these values; very old notes in MEMORY.md/skills may still show `owner@skolgrid.com`/`SkolGrid@2026`.)
- Login order (`authenticateSchoolUser`): format check → trial expired → force-signout lockout → user must exist and belong to the school →
  role must be enabled for that school (`isRoleEnabledForSchool`: admin+teacher always; group/accountant/parent per `enabledRoles`) →
  if a campus slug is in the URL: campus must exist and user's `campus_id` must match. Super Admin signing in at a school URL, or a school
  user at `/login`, gets a pointer error. Error strings are asserted by QA — keep verbatim.
- Auto sign-out: `AuthProvider` effect signs out non-superadmin when the active school's trial expired (`isSchoolTrialExpired`) or it is
  `Locked` with `lockoutMode=force_signout`; returns to `loginOriginPath`. `signOut()` toasts "Signed out securely." (info).
- `updateProfileSelf` can change only name/phone/avatar — role, school_id, campus_id are forced back to the session's values.
- `LockoutGate.tsx` `BillingBannerAndGate`: Grace → amber banner; Trial → blue banner "15-Day Free Trial"; `Locked`+`blur` → red
  "Read-Only Lockout" banner, children rendered blurred (`pointer-events-none blur-[4px]`) behind a card with Logout. The design-shell roles
  express lockout via `ShellFrame locked` → `body.is-locked`, and design toast "Action blocked — read-only lockout" on writes.

### Billing states (`BillingState`)
`Trial` (15 days, then login blocked) · `Active` · `Grace` (full access + banner) · `Locked` with `LockoutMode` `blur` (read-only) or
`force_signout` (blocked). Per-school `graceOverride`, `billingCycle` (monthly or yearly; `monthlyFeePKR` is the amount per cycle; the `plan` field is unused), `enabledRoles`, `features` (14 `FeatureKey`s:
campuses, students, siblings, attendance, online, diary, testsched, testreports, exams, fees, expenses, ptm, complaints, guides),
campuses[] each with own `features`. Nav items carry an optional `featureKey` used to hide/mark modules.

### Real auth (built, not wired to the UI)
`middleware.ts` (matcher: the six portal prefixes + `/login`): if Supabase env not configured → pass through (this is the local preview mode).
Otherwise: no user → `/login`; load `profiles` (role, school_id, is_active, must_change_password); inactive → sign out; wrong role for the
portal prefix → redirect to that role's home; non-superadmin: load school, **deleted / trial expired / Locked+force_signout → sign out and
redirect to `/<slug>/login?reason=deleted|trial_expired|locked`**; `must_change_password` → force `<home>/settings?forcePasswordChange=1`.
`/login` while signed in → redirect to home. API routes use `requireApiAuth` (§10).

## 5. Data layer today (all mock, client-side)

`lib/services/mockData.ts`: `ACADEMIC_SESSIONS` (2026–27 default, 2025–26, 2027–28), `MOCK_SCHOOLS` (3 tenants), `MOCK_PROFILES` per role,
`MOCK_STUDENTS`, `MOCK_CHALLANS`, `MOCK_NOTIFICATIONS`. Per-role stores are React contexts providing state + mutators:

| Store | Provider mounted by | Notes |
|---|---|---|
| `superAdminStore` | `(portal)/layout.tsx` (all portal routes) | schools (extra + deleted), billing rules, revenue series, `FEATURE_CATALOG`; keys `ilmchain_sa_extra_schools_v1`, `_sa_deleted_v1`, `_sa_plans_v1`, `_sa_rules_v1` |
| `shellStore` (`ShellProvider`) | root layout | bell notifications, background colour (`ilmchain_bg_color_v1`), video guides (`ilmchain_video_guides_v2`, 26 default guides vg-1xx SA, 15x group, 20x admin, 30x accountant, 40x teacher, 50x parent) |
| `adminStore` | admin layout | classes/sections, staff, students, online logs, tests, expenses, assets, issues; keys `ilmchain_ad_discount_rules_v1`, `_ad_students_v1`, `_ad_staff_v1` |
| `accountantStore` | accountant layout | class fee rules, monthly activities, challans, payments (`INITIAL_PAYMENTS` exported), discount rules (SAME key `ilmchain_ad_discount_rules_v1` as admin → they share), reminders |
| `executiveStore` | executive layout | staff, notices, issues, campus overrides, expenses; keys `ilmchain_ex_*_v1`; `useGpCampuses()` view model in `executiveCampus.ts` |
| `teacherStore` | teacher layout | attendance, diary, online classes, tests, feedback; `addFeedback` returns the new id |
| `parentStore` | parent layout | children, per-child attendance/diary/online/tests/report cards/challans, messages |

Rules (user decisions): **app data is dummy — never change or reseed data during a port; only layout is verified.**
Many role writes are **session-only** (state in memory, lost on reload — e.g. admin PTMs, teacher PTMs). A QA step that reloads wipes them.
"Today" = `DEMO_TODAY`. Store callbacks must read the latest state through refs (toast Undo fires later).
`localStorage` is also used by guides (uploaded video metadata) and bg colour.

### Fee logic (accountantStore, mirrored by parent views)
`challanTotal = max(0, tuition + activity + computer + Σ extraCharges − discountAmount + fine)`; `challanBalance = max(0, total − paid)`;
`deriveStatus`: paid ≥ total → Paid; 0 < paid → Partial; dueDate < "2026-12-08" → Overdue; else Unpaid.
Discount types: None, Sibling, Merit, Teacher Child, Reference, Custom (`FeeDiscountType`). `DiscountRuleConfig` per school+campus:
sibling 2nd child %, 3rd+ %, teacher-child %, merit default %, reference default/max %, custom max %, `requireReasonForCustomAndRef`.
Custom/Reference discounts require a reason. Challan extras (e.g. Sports Week) and 2–3 installments (`InstallmentPlanItem`).
Accountant owns fee structures/challans when the Accountant role is ON; when OFF, School Admin's Class Fee Setup unlocks
(admin "Edit fee" only visible without an active Accountant).

## 6. Shared design system (the core of the port method)

**Golden rule:** `design-preview/<role>-locked.html` is the spec. App must be an exact copy: same DOM tags, classes, icons, text, order,
animations, behaviour. Allowed differences only: data; preview-only chrome (role-switch select, "Switch role" quick-search entries);
no SMS wording (email + WhatsApp only); user-approved app-only items; **all modals open as the right-side drawer** (user 2026-12-11).

### Shell
`components/design/DesignShell.tsx` — `ROLE_SHELL` map role → config hook. `ShellFrame.tsx` renders the whole chrome:
`header.topbar` (menu toggle, brand mark, bell menu with Mark All Read / per-item Read, date chip from DEMO_TODAY, profile menu →
Account Settings / Logout), `aside.sidebar` (tenant pill, `nav-list` with sliding `nav-ind` indicator, `nav-tile tn-0..5` colours,
`nav-count`), `.scrim`, `main.main > [#ticker] #content`, `.toasts#toasts`, `nav.bnav` (3 ids + More). It also: guards session/role
(wrong role → its own home; no session → `/login`), closes menus/mobile sidebar on route change, replays `.view-enter` on `#content`
(removed after 1300 ms), installs chart tooltips, routes `useToast()` through the design toast DOM (`setDesignToastSink`), toggles
`body.is-locked`, handles Esc + outside click. ShellFrame opt-in props: `navGroups` (grouped nav, no `.side-label`), `shortLabels`
(bnav short-label overrides per role), `appOnlyNavIds` (skipped when numbering `tn-i`), `ticker`, `banner`, `extras`, `locked`.
A shell fix must apply to every role at once. New role = add config only (`<role>ShellConfig.tsx` + entry in `ROLE_SHELL`), never a copied shell.
`components/layout/PortalShell.tsx`: every one of the six prefixes bypasses legacy `AppShell` (any other path would still use it).
Bottom-nav ids: `MOBILE_BOTTOM_NAV_IDS` in navigation.ts. `SHORT` label map (with `&`→`And` variants) in ShellFrame.

### Kit (`components/design/kit.tsx`) — extend, never fork
`PageHead`, `Stat` (+`CountUpText` 1 s count-up; `noCount`), `Badge` (kind map), `PlanBadge`, `Tween` (700 ms ease-out count-up keyed by `k`),
`Chart` (hosts SVG string from `charts.ts`), `HeadTitle` (picks the icon tile by title regex; replaces ` & ` with ` And `),
`DesignModal` (renders as `DesignDrawer` when `ModalAsDrawerContext` = true, the default, with `noAutofocus`), `DesignDrawer`
(portal to body; `entering` class 700 ms; **after 220 ms autofocuses first `.d-body input:not([type=hidden]):not([readonly]), textarea`**),
`EmptyState`, `Field` (label/req `<i>*</i>`/hint/`ic` inp-wrap/`div`/`style`), `DateWrap`, `markInvalidFields(form)`, `FormError({msg, cls})`.
Role kits: `executive/gpKit.tsx`, `admin/adKit.tsx`, `accountant/acKit.tsx`, `teacher/tcKit.tsx`, `parent/pcKit.tsx` (+ per-role `*Ui.tsx` for UI state/derivations and `*Overlays.tsx`).
Other shared: `Icon.tsx`/`icons.ts` (verbatim design ICONS — no lucide in ported roles), `QuickSearch.tsx` (Ctrl/Cmd+K `#cmdk`), `schoolChrome.tsx`, `modIcons.ts`,
`lib/design/charts.ts` (`colChart`, `lineChart`, tooltips, `usd`→"PKR n", `fdate`, `monthLabel`, `addDays`, `daysBetween`), `toasts.ts`
(`designToast(title, tone, detail, action{label,onClick,icon})`, `layoutToasts`, `dismissToast`), `markup.ts` (brand mark SVG, `BRAND_NAME`,
`avatarTone`, `dateChipLabel`, `initials`, `crestSVG`, accent presets, default accent `#162B4D`; raw hex allowed outside `src/components`),
`acMarkup/tcMarkup/pcMarkup.ts` (per-role inline-hex markup).

### Form errors (design `formError()` parity — learned in Teacher QA, GAP-T4/T5/T5b)
Use `FormError`/`markInvalidFields`: shows `.form-error.show` (replayed on a same-message re-submit), adds `.invalid` (red border + shake) to every
empty required field (`.field` whose `.lbl` contains `<i>`, `+92` prefix stripped), removes the mark on next input, scrolls the error into view
(`block:'nearest', smooth`). Replay needs a real `submit` event: foot buttons that are `type="button"` must call `form.requestSubmit()`,
**and the form must have `noValidate`** (otherwise the browser's native required check blocks the submit and no error shows).
Error strings are copied verbatim from the design handler.

### Design post-processors to reproduce
`iconizeButtons()` (BTN_IC / FORM_IC / Cancel|Close → `x` icon — every Close/Cancel needs the `x` svg), `headIcons()`, `titleFix()` (`&`→`And` **only inside `TC_SEL`**
elements — headings, th, buttons, labels; not arbitrary text), `pluralFix()` (also on every `toast()`: wrap count toasts in `pf()`), `toneAvatars()`, `injectExport()`
(page Export button → toast "Report Exported — <file> · N rows" or an Export modal on attendance/marks pages).
Always port the **final** `P['<page>']` definition (later script blocks patch earlier ones).

### CSS
`design.css` = verbatim `<style>` of super-admin-locked.html (234 KB). Never hand-edit; re-copy. Each role loads only its own layout CSS.
`design-<role>.css` holds ONLY that role's diff vs SA (e.g. teacher `.marks-in`, `.modal/.drawer input[type=url]`, `.search`).
Role layout import order: `design.css`, `design-<role>.css`, `theme-ilmchain.css`, `theme-ilmchain-<role>.css`, `ilmchain-palette.css`.
Super Admin: `design.css`, `theme-ilmchain.css`, `ilmchain-palette.css` only. Login pages: `(auth)/layout.tsx` → `theme-ilmchain-login.css` + palette.
Colours are CSS vars only (`design.css` vars, `styles/tokens.css`); `npm run lint:tokens` enforces no raw hex in `src/components`.

### Ilmchain colour theme (user 2026-12-11; approved difference from the locked design)
Forest green / ivory / brass over the locked design without editing `design.css`. Edit colours in **one file**: `styles/ilmchain-palette.css`
(`--navy #0F3D2E`, `--blue #1E6B52`, `--gold #9C7A2C`, `--bg #F7F5EF`, status colours, `--ic-*`). `theme-ilmchain*.css` are GENERATED by
`node web/scripts/theme/build-ilmchain-theme.cjs` (postcss; re-run after re-copying design CSS or adding a role to `ROLES`; never hand-edit).
Charts: `charts.ts` `SER` (#162B4D/#2563EB/#C9D8F5) are recoloured by attribute-selector CSS in the theme, so `charts.ts` is unchanged.
`login-bg.jpg` is not recoloured. New role checklist: add to `ROLES`, run generator, add the 3 imports to the layout.

## 7. Roles, routes and nav (source: `lib/config/navigation.ts`)

| Role | Home | Pages (route) | Design ids | App-only |
|---|---|---|---|---|
| Super Admin | `/super-admin` | revenue, schools, features, billing, deleted, guides, settings | `sa-*` | settings |
| School Owner | `/owner` | campuses (selector + drill-down), staff, finance, ops, complaints, notices, guides, settings | `gp-*` | `complaints` (sidebar after Attendance And Issues), settings |
| School Admin | `/admin` | setup, students, siblings, attendance, online, test-schedule, test-reports, ptm, reports, expenses, complaints, guides, settings | `ad-*` | `attendance`, settings |
| Accountant | `/accountant` | class-fees, challans, collections, defaulters, guides, settings | `ac-*` (`ac-classes` = class-fees) | `[...slug]` redirect, settings |
| Teacher | `/teacher` | attendance, diary, online, tests, exams (design t-marks), students, feedback, ptm, guides, settings | `t-*` | `students`; `ptm` newly created |
| Parent | `/parent` | fees, diary, online, tests, report-card, complaints, ptm, guides, settings | `p-*` | none (legacy exams/feedback/attendance redirect) |

Every role has `[...slug]/page.tsx` catch-all (redirects to the role's Overview). Settings = Account Settings (`shared/AccountSettingsView` family; per-role `*AccountView`);
Guides reuse `SuperAdminGuidesView` with `viewer`/`head` props. Admin nav uses `navGroups` (School / Academics / Operations / Help).
Teacher nav badge "Due" (attendance), admin badges "2 live"/"1" are static in navigation.ts; shell config overrides counts from data (NAV_COUNT).
Login routes: `/login` (SA), `/[schoolSlug]/login`, `/[schoolSlug]/[campusSlug]/login`. Root `/` redirects to `/login`.
School ticker (calendar strip under topbar): `SCHOOL_TICKER_EVENTS` in navigation.ts.

## 8. Notifications, assistant, utilities

- `notificationService.ts`: channels **email + whatsapp only** (no SMS anywhere — hard rule). Events whitelist `ALLOWED_NOTIFICATION_EVENTS`;
  `renderNotificationTemplate`, `normalizeWhatsAppPhone`, `buildWaMeFallbackUrl` (wa.me fallback), `redactPayloadForLog`,
  `sendEmailNotification`, `sendWhatsAppNotification` (Meta Cloud API), logs to `notification_logs`. Planned matrix: onboarding creds, fee voucher/receipt/overdue,
  online-class/PTM links, notices/events, absence alerts. `/api/notify` is the entry.
- `assistantEngine.ts` + `shared/IlmchainAssistant.tsx`: role-scoped AI assistant "Mushir" (name customizable per school via `School.assistantName`), quick prompts per role,
  `resolveAssistantQuery`. Planned backend `/api/mushir` (Gemini). Scoped to role+school+campus+session; respects lockout + feature toggle.
- `lib/utils/format.ts`: `formatPKR`, `formatDate`, `formatMonth`, `getGreeting`, `getInitials`, `downloadCSV(filename, rows)` — plain `.csv` download (user decision 2026-12-25), neutralises formula injection (`=+-@` prefix → `'`); `exportPrintPDF(title, subtitle, headers, rows, metaLine)`
  opens a print view (default meta "Beaconwood Academy · Session 2026–27").
- `imageCompression.ts`: presets + `compressImageFile` (logos/avatars/student photos).

## 9. Supabase (`supabase/migrations`, 3 files, not applied by the UI yet)

`…0001_core_schema.sql`: enums (user_role, plan_tier, billing_state, lockout_mode, fee_discount_type, challan_status, attendance_status Present/Late/Absent,
issue_type, issue_status) and tables: plan_configs, schools, campuses, academic_sessions, profiles, classes_sections, students, parent_students,
discount_rules, fee_structures, monthly_activities, fee_challans, fee_payments, attendance, diary_entries, online_classes, tests, exam_marks, expenses, assets,
notices, issues, video_guides, notification_logs. Every operational row carries school_id + campus_id (+ session_id).
`…0002_rls_and_guards.sql`: helper fns `sg_role()`, `sg_school_id()`, `sg_campus_id()`, `sg_is_superadmin()`, `sg_is_school_writable(school)`,
`sg_parent_owns_student(student)`, `sg_can_access_campus(school, campus)`; RLS policies per table (select scoped, write by role); triggers
`enforce_profile_guards` (self-edit cannot change role/school/campus) and `enforce_student_cap` (skipped while `student_limit` is null).
`…0003_storage_buckets.sql`: buckets + policies: logos (public read, tenant write), avatars (self write), student_photos (tenant read, admin write),
receipts (tenant read, accountant write), video_guides (auth read, SA write).
Zero cross-campus leakage is a requirement: every CRUD validates school_id + campus_id server-side AND via RLS.

## 10. API routes (`src/app/api`) and the guard

Routes: `auth/{me,password,signout}`, `super-admin/{schools,schools/[id]}`, `executive/{campuses,issues,notices,overview,staff}`,
`admin/{classes,discount-rules,expenses-assets,students,whatsapp-config}`, `accountant/{activities,challans,payments}`,
(Accountant, 2026-12-12: activities also has `DELETE ?id=`; challans POST takes `grades[]`, `apply_discounts`, `extra_label`, `extra_amount_pkr`; payments POST accepts `receipt_no`; discount-rules PATCH also allows `accountant`.)
`teacher/{attendance,diary,exam-marks,online-classes,tests}`, `parent/{children,feedback}`, `notify`, `mushir`, `storage/upload`.
All use `lib/supabase/apiGuard.ts` `requireApiAuth({allowedRoles, allowMockRead?, requireWritable?, allowPendingPasswordChange?})`:
Supabase not configured → mock mode for reads (`allowMockRead: true`) else 503; unauthenticated 401; inactive 403; role not allowed 403;
`must_change_password` → 403 (unless exempt); non-superadmin needs `school_id`; deleted / expired trial / force-signout → 403 on reads AND writes;
`Locked` (blur) blocks writes when `requireWritable`. Helpers: `apiOk`, `apiError`, `parseJsonBody`, `asTrimmedString`, `isValidEmail`, `isValidSlug`,
`isValidIsoDate`, `generateTempPassword` (`Sg@xxxxxxxx9`), `checkRateLimit` (in-memory sliding window). Frontend is NOT wired to these yet.

## 11. Open product decisions / next phase
Backend wiring (B2+: credential emails, WhatsApp, Mushir), real auth instead of mock, replacing session-only stores. See `docs/KNOWN_ISSUES.md`.

## Layout fit pass
`ShellFrame` runs `lib/design/fit.ts`: it marks overflowing `.segx` (`data-wrap`) and `.table-wrap > table` (`data-tight` 1 or 2, above 900px only); styling is in `styles/design-fixes.css`. Data attributes, so React re-renders do not remove them.

## Additions 2026-12-16
- `staff_attendance` (migration `202612160001`) is the store for staff marks in Supabase mode; no localStorage fallback. `profiles.on_leave` is separate from `is_active`.
- `/api/executive/campus-detail` serves a campus's students, diary and online classes to the principal; `/api/notices` serves audience-filtered announcements to teacher, accountant and parent.
- `middleware.ts` keeps the last school slug in cookie `ilm_school` to pick the branded login page after a lost session.

## Syllabus + timetable (2026-12-18)
Tables `class_subjects`, `timetable_periods`, `timetable_slots`, `syllabus_topics`, `topic_progress` (migration `202612240001`). One shared client store `lib/services/scheduleStore.tsx` (`ScheduleProvider` in the admin/teacher/parent/executive layouts); pure rules in `lib/services/schedule.ts`; server helper `lib/supabase/scheduleServer.ts`. Read: `GET /api/schedule` (RLS-scoped per role). Write: `/api/admin/{class-subjects,timetable,syllabus}`, `/api/teacher/syllabus-progress`. Feature keys `syllabus`, `timetable`. Details: `docs/progress/syllabus-timetable.md`.

## Payment proof (2026-12-18)
`fee_payments.proof_path` (migration `202612240002`), private `receipts` bucket, `app/api/accountant/payments/proof/route.ts` (POST attach, GET signed URL, DELETE; keyed by `receipt_no`), validator `lib/services/paymentProof.ts`, UI `components/accountant/PaymentProof.tsx`. Accountant/admin attach, group views. Details: `docs/progress/payment-proof.md`.

## Performance notes (2026-12-18, branch `perf/navigation-and-data-loading`)
- `requireApiAuth` (`web/src/lib/supabase/apiGuard.ts`): `getClaims()` (local JWT check) instead of `getUser()`; profile + school in one embedded query; per-user result cached 8 s (skipped for writes and for users with `must_change_password`). Role, lockout or deactivation changes apply within 8 s on reads.
- `fetchAllRows`: after a full first page it fetches 5 pages at once (was one round trip per 1000 rows).
- Middleware: signed cookie `ilm_mw_v` TTL 5 min (was 45 s); `getClaims()` replaces `getUser()`.
- **School Admin challans are windowed (Supabase mode).** `apiFetchAdmin` loads `/api/accountant/challans?slim=1&arrears=1&since=<current month>`: this month plus every older challan with a balance (`status <> Paid`), no student join. Older history loads on demand through the store: `ensureChallansSince(month)` (School Reports period) and `ensureStudentChallans(admissionNo)` (student drawer Fees tab); `challanEpoch` bumps after each full sync so those effects re-run. The route accepts `since`, `arrears=1`, `slim=1`. Mock mode is unchanged.
- Students list: per-student challan lookups use one index (`chByStudent`); the overdue sum uses a Set (was quadratic).
- Initial admin snapshot runs once per signed-in user (it fired twice).
- Measured (production build, 150 ms DB latency, 5,000 students + 45,000 challans, throwaway school `qa-perf`): hard load of `/admin` settled in 54-64 s before and 4.3-4.8 s after; Students nav click 15.9 s before, 0.25 s after; main-thread long tasks 16 s before, 0.2-0.4 s after. Full Session report loads 45k rows on demand in about 12 s.
- Still open: Accountant store (`accountantApi.ts`) loads every challan and payment with the student join on mount (same pattern, not windowed: Overview trend chart and Collections need month aggregates, so it needs a server summary). `/api/admin/students` returns every student (3.7 MB for 5,000; client-side pagination). Period reports over a whole session need a server-side aggregate. No `loading.tsx` and no lazy-loaded overlays yet.

Reads (2027-01-01): role API clients use `lib/services/apiFetch.ts` (one retry on a dropped read or 503, fail after 45s; writes sent once). A failed or unanswered profile check keeps the signed-in user.
