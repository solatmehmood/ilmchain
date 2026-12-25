# Super Admin Module — Knowledge Base

Status: **DONE** (2026-12-10) · exact copy of `design-preview/super-admin-locked.html` · verified by `web/scripts/design-qa/`.
Routes: `/super-admin` (+ `/revenue` `/schools` `/plans` `/features` `/billing` `/deleted` `/guides` `/settings`).
Login: `/login` → `owner@ilmchain.com` / `Ilmchain@2026` (mock `authService.authenticateSuperAdmin`).
Demo "today": `DEMO_TODAY` (`lib/services/authService.ts`, 2026-12-08) drives dates, days-left, date chip.

## Data sources
| Store | File | Holds |
|---|---|---|
| `useSuperAdmin()` | `lib/services/superAdminStore.tsx` | `schools`, `plans`, `deletedSchools`, `billingRules`; `addSchool(input+extra)`, `editSchool(id, Partial<School>)`, `softDeleteSchool(id, reason)`, `restoreSchool`, `permanentlyDeleteSchool`, `toggleSchoolFeature`, `toggleCampusFeature`, `updatePlanConfig`, `updateBillingRules`. Callbacks read latest state via refs. localStorage: `ilmchain_sa_extra_schools_v1`, `_deleted_v1`, `_plans_v1`, `_rules_v1`. |
| `useShell()` | `lib/services/shellStore.tsx` | guides (`addGuide`, `updateGuide`, `deleteGuide`, key `ilmchain_video_guides_v2`). |
| `useAuth()` | `components/auth/AuthProvider.tsx` | session, `signOut`, `updateProfileSelf`. |
| Catalog | `FEATURE_CATALOG` (14 modules), `PLAN_LOCK` Starter = expenses/online/testreports. |

## Shell (`components/design/DesignShell.tsx`)
| Element | Behaviour |
|---|---|
| Menu toggle (topbar left) | ≤900px toggles `body.side-open` (mobile drawer); else `body.side-collapsed`. |
| Bell | Billing notifications built from schools: renewals ≤7d (alert), Grace (clock → `/schools?open=id`), Locked (lock), payment received (→ revenue), 2-day reminder (→ billing). `Read` per item, `Mark All Read` (+toast), "All read" when none. Read items opacity .58. |
| Date chip | `DEMO_TODAY` formatted `Tue, 08 Dec 2026`. |
| Profile menu | Account Settings → `/super-admin/settings`; Logout → `signOut()` → `/login`. |
| Sidebar | 8 nav buttons (`ROLE_NAV_ITEMS.superadmin` minus settings), sliding `nav-ind`, Deleted count badge, tenant pill "N tenant schools". |
| Bottom nav (mobile) | Overview, Revenue, Schools + More (opens sidebar; label = SHORT name of current page if not in bar). |
| Ctrl/Cmd+K | `QuickSearch.tsx`: Pages, Actions (Add school → in-place drawer, Billing rules, Deleted), Schools (→ `/schools?open=id`). ↑↓ Enter Esc. |
| Toasts | `lib/design/toasts.ts`; stacked, hover expands, progress bar; optional action button (Undo/View/Change Plan). |
| Esc | closes menus / mobile sidebar; modals/drawers close themselves. |
| Page change | replays `.view-enter` animation, scrolls top, closes menus. |

## Overview (`super-admin/SuperAdminOverview.tsx`)
- Marquee "1-Week Expiry Alert (n)" — schools ending ≤7 days (Locked = Expired).
- Buttons: **Schools And Billing** → `/schools`; **Add School** → `AddSchoolDrawer` in place (toast View → `/schools?open=id`).
- Stats (clickable): Registered schools / Total students → `/schools`; MRR → `/revenue`; Overdue → `/schools?status=Locked|Grace`. Values count up.
- Billing And Revenue Progress chart (hover tooltip), status mix bar; Plans breakdown + **Edit Plans** → `/plans`.
- Subscriptions Ending table: plan filter, **Manage Billing** → `/schools`, **Renew / Bill** → `/schools?highlight=<id>` (scrolls to and highlights that school row).
- **Subscription Plans Breakdown (R3-04)**: rows count billing schools only (Active, Grace, Locked), the same definition as its Total; the card subtitle says "trials excluded" (an approved difference from the design text).

## Revenue And Growth (`RevenueGrowthView.tsx`)
- **Export Report (CSV)** / **Export CSV** → `ilmchain-revenue-report.csv` (zipped by `downloadCSV`).
- Filters: single calendar month/year picker (`input[type="month"]` for any month of any year; empty shows recent 6 months), plan, payment status; **Reset Filters**.
- High/Low line chart (avg target line, hover crosshair), Month-By-Month report, ledger (top 5).

## Schools And Billing (`SchoolsBillingView.tsx` + `AddSchoolDrawer.tsx`)
- **Export** → `schools.csv` (includes Joining Date & Address). **Add School** → drawer. `/` focuses search. URL params: `?new=1`, `?status=`, `?open=id`, `?edit=id`, `?highlight=id`.
- Table columns: School (shows uploaded logo if set), Plan, Students, Campuses, **Joining Date** (`createdAt`), Next Invoice, Status, Modules · Actions.
- Toolbar: search, status segx (All/Trial/Active/Grace/Locked + counts), plan, campus type, count, **Reset**.
- Row click, or Tab to the row then Enter/Space (`tabIndex=0`, `aria-label="Open <school>"`; it keeps table row semantics, no `role=button`) → school drawer (R3-17).
- Row buttons: modules `n/14` → `/features?school=id`; Edit → edit drawer; Delete → Yes/No confirmation popup (demo tenant `sch-1` disabled).
- **School drawer** tabs:
  - Billing: banner (Grace/Locked), status segx → confirm modal → emails principal via `/api/super-admin/billing-status-email` + toast (Undo); rec-note **Apply**; Subscription details (including Joining date & Address); Change plan; invoices **Mark paid** (all paid → Active); Activity log.
  - Modules: switches (plan-locked → toast **Change Plan** → edit), **Open Feature Toggles**.
  - Campuses: **Add Campus** / **Edit** modal (name, code, area, principal, email, phone, status) and **Delete** button (disabled when only 1 campus remains). The confirm popup first reads `GET /api/super-admin/schools/[id]/campuses?campusId=` (students, staff on that campus): it shows the counts, **blocks** the delete while the campus holds any student (server answers 409 too), and when only staff are linked warns that school admins move to another campus and other staff are unlinked; the server re-points `role=admin` profiles to the next campus before deleting (R3-13). Other campus-bound records still cascade with the campus (classes, fees...), which is why students block it; **Campus Feature Toggles**.
  - Foot: Delete school, Close, Edit details, Record payment (all unpaid).
- **Edit drawer**: name, slug (live check, up to 48 chars), city, country, address, school logo upload/remove, admin email, plan cards, **Billing Status** cards (Trial/Active/Grace/Locked + Lockout Behaviour toggle when Locked), students, payment method, roles; Save disabled until edited; dirty note; Cancel/close with changes → "Discard unsaved changes?" modal. Plan downgrade switches locked modules off (+warn toast).
- **Edit Save feedback (R3-06)**: one `editProblem()` drives both Save and the live footer note; while Save is blocked the footer shows why (name/city required, email, students whole number 0-1,000,000 and <= the plan cap (R3-05, also enforced by `PATCH schools/[id]` on `expected_students`), duplicate name, subdomain). maxlength on name 120, city 80, address 240, email 254, subdomain 48 (server answers 400 over the limit instead of cutting). All Add/Edit/Campus text fields carry the server's maxlength.
- **Add drawer**: name (auto full-name slug via `slugify`, up to 48 chars), slug check (format/reserved/taken), city, country, address, school logo upload (`compressImageFile` `"school-logo"`), principal email, plan (students are NOT clamped: a value over the plan cap, a decimal, 0 or a negative is reported on Create), payment method, status Trial/Active/Grace, single/multi campus (count 2–30), roles, enable all modules. Create logs joining date (`YYYY-MM-DD`), sends onboarding email (thank-you message + Principal/Admin credentials via Brevo/Resend in both Supabase and local dev mock mode via `/api/super-admin/onboarding-email`), closes the drawer without showing a credentials popup, and flashes the new row.
- **Delete popup**: centered Yes/No confirmation popup (optional reason select, no type-to-confirm) → soft delete → toast Undo (restore).

## Plans And Pricing (`PlansPricingView.tsx`)
- 3 tier cards select tier; config price / student limit / tagline → **Save <Tier> Plan** (`updatePlanConfig`, async: the "<Tier> plan saved." toast fires only after `PATCH /api/super-admin/plans` succeeds; a failed write rolls the plan back). Price: whole PKR 0-100,000,000; student limit: whole number 1-1,000,000 or empty = unlimited; tagline max 240. Anything else shows one inline message under the field and nothing is saved (no clamp, round or default; the server answers 400 with the same wording, numbers only, strings rejected).
- Included features: search, filter, switches. ⚠ Feature inclusion is local view state only (not persisted / not applied to schools).

## Feature Toggles (`FeatureTogglesView.tsx`)
- School list (mobile: select). Panel: **Enable All**, **Disable All** (confirm modal), "Saved" flash, lockout note.
- Scope bar: Whole School / campus segx (≤3 campuses, else select). Campus toggles require school-level ON.
- Filters: search, tier, state, **Reset**. Tile switch → toast with Undo; plan-locked → toast **Change Plan** → `/schools?edit=id`.
- `?school=id` deep link.

## Billing And Lockout Rules (`BillingLockoutView.tsx`)
- **Save Billing Rules** / savebar **Save rules** → `updateBillingRules` (async, resolves true only after `PATCH /api/super-admin/billing-rules` succeeds; the single "Billing And Email rules saved." toast fires then; on failure the store rolls back and the server error is the only toast). Persisted fields (key `billing_rules` in `platform_settings`, JSON value, no migration): graceDays, defaultLockoutMode, autoLock, parentViewOnly, senderEmail, replyTo, triggers {before,due,grace,lock}, templates {reminder (before due), due, grace, lockout} {subject, body}, plus trialDays/remindDaysBefore (unchanged). The form is derived from the store (`formOf` in `BillingLockoutView.tsx`), and the "Unsaved changes" savebar compares the form with that same derivation, so it appears only after a real edit (R3-01); **Discard** resets to the stored rules.
- Grace presets 3/5/7/14 + custom number field (text kept as typed; not a whole number 1-30 shows one inline message and nothing is saved, no clamping); Automatic Lockout (drives the billing status recommendation in `SchoolsBillingView.tsx`); Blur vs Force Sign-Out; Parent view-only; Sender Email (required, valid) and Copy / Reply-To (valid or empty); 4 auto-send triggers; 4 template tabs (subject max 200, body max 4,000, both required). The server (`billing-rules/route.ts` `cleanRules`) validates the same and answers 400 instead of truncating. Nothing here sends mail; no mailer reads these fields yet.
- School Exceptions: **Add Exception** / Edit modal (school, grace days, reason max 240) → `graceOverride`; the "Exception saved" toast fires after the write succeeds; Remove → toast Undo. Esc/X/Cancel with typed data asks "Discard unsaved changes?" (shared `useDiscardGuard` in `design/kit.tsx`, also used by Add Video Guide).

## Deleted Schools (`DeletedSchoolsView.tsx`)
- **Export** → `deleted-schools.csv`. Stats, info box, plan filter, search.
- Row: download archive CSV; **Restore** (row animation → toast View → `/schools?open=id`); **Delete forever** centered Yes/No confirmation popup.
- Retention 30 days; purge bar turns amber ≤7 days.

## How To Use (`SuperAdminGuidesView.tsx`)
- **Add Video Guide** drawer (title max 160, role, module, duration m:ss **longer than 0:00**, URL max 500 https only, upload file, summary max 500, steps max 20 lines x 240). Esc/X/Cancel with typed data asks "Discard unsaved changes?" (`useDiscardGuard`). Over-limit/zero/bad values show one inline message; `guides/route.ts` `guideInputError` rejects the same with 400 (no silent truncation).
- Role tabs with counts, topic chips, search, "Start here" + grid. Card → player modal: simulated player (play, seek, step jump) or `<video>`/YouTube/Vimeo embed; **Remove** (Undo), **Edit**, **Close**, **Open <page>** / Preview as role (toast).

## Account Settings (`SuperAdminAccountView.tsx`)
- Profile: upload/remove picture (compressed), name, phone, email (read-only) → **Save Changes** (`updateProfileSelf`). Phone may be empty (clearing it is saved); otherwise 7-20 characters of digits, spaces, +, -, brackets (`lib/utils/phone.ts`): inline error on the client, 400 from `PATCH /api/auth/me` for Super Admin profiles.
- App-only Change Password card (`design/ChangePasswordCard.tsx`). Supabase mode verifies the current password and really changes it; mock mode is toast-only.

## Known gaps / decisions
- Default is mock. With `NEXT_PUBLIC_BACKEND=supabase` the UI calls `/api/super-admin/*`. SA-R0..R10 fixed 2026-12-13 (`docs/qa-report.md`): password change via `design/ChangePasswordCard.tsx`; payment method and grace exceptions in `platform_settings` key `school_extra:<id>` (`lib/supabase/schoolExtras.ts`); guide videos in private bucket `video-guides` (mp4/webm, 50MB) via `api/super-admin/guides/upload`; campus feature overrides persisted; student count read-only. In Supabase mode these stay local despite a success toast: grace Exceptions, Edit details (subdomain, admin email, country, payment method), campus feature overrides, uploaded guide video, Change Password.
- "Parent Portal" (design) vs "Students & Admissions" (app `students` key) — awaiting user decision.
- CSV downloads zipped (policy) vs design plain CSV.

## Troubleshooting map
| Symptom | Look at |
|---|---|
| Styles off / Tailwind leaking | `styles/design.css` import in `super-admin/layout.tsx`; `tokens.css` globals (h1–h4 capitalize, body glow). |
| Icon wrong | `components/design/icons.ts` name; design BTN_IC/FORM_IC rule. |
| Undo does nothing | store callback stale state → `superAdminStore.tsx` refs. |
| Count-up not animating | `kit.tsx` `Tween` / `CountUpText` (StrictMode-safe). |
| Toast looks legacy | `setDesignToastSink` registered in `DesignShell`. |
| Page shows old version in dev | stale dev server after `next build` — restart `npm run dev`. |

## App-only change (2026-12-11)
- **App-only (user, 2026-12-11), ALL roles:** every modal opens as the right-side drawer (same DOM, style and animation as Add School). `kit.tsx` `ModalAsDrawerContext` (default `true`) → `DesignModal` renders `DesignDrawer`; the design's centre modal (`CentreModal`) only renders inside `<ModalAsDrawerContext.Provider value={false}>`. QA: smoke selectors use `:is(.modal,.drawer).open`; overlaydiff2 modal cases show `modal`/`m-*` vs `drawer`/`d-*` class diffs — expected, not GAP.

## 2026-12-15
Plan "included features" switches persist (`/api/ui-state`); still not applied to schools. New schools get Multi-Campus on.

## 2026-12-15 Super Admin fix round (plan: `docs/progress/superadmin-fix-plan.md`; status "fixed, awaiting QA")
Button -> behaviour -> file:
- **Account Settings** (`SuperAdminAccountView.tsx`): header + both cards live in `.sg-account-col` (640px, `design-fixes.css`). Forced password change (`?forcePasswordChange=1`) hides Back To Overview and Cancel and shows "Set a new password to continue." Save shows ONE toast from `AuthProvider.updateProfileSelf` ("Profile updated." / "Your name, phone and picture are saved."), for all roles. Password policy: 8-128 chars with a letter and a number (`api/auth/password/route.ts`, `ChangePasswordCard.tsx`); local `supabase/config.jsonc` min length 8 + `letters_digits` (production dashboard must be set by the owner).
- **Add School** (`AddSchoolDrawer.tsx`): Students (approx.) empty by default, placeholder "e.g. 800", optional; saved as `expectedStudents` (`platform_settings` `school_extra:<id>`, `lib/supabase/schoolExtras.ts`). In Supabase mode the optimistic row carries `studentsCount: 0` (enrolled), so the KPI no longer flashes. `PAYMENT_METHODS` exported.
- **Edit school** (`SchoolsBillingView.tsx`): slug follows the name until edited (`ef.slugTouched`, `slugify`), `SlugField note` shows "Portal address changes to ilmchain.com/<new>. Existing users must use the new link."; Save disabled on a taken slug; "Students (approx.)" editable (PATCH `expected_students` 0..1,000,000) with "Enrolled: N"; payment method select; changing the admin email opens a confirm drawer ("Change Principal Email?"), then the API also updates the principal profile + auth email (no email sent); success toast only after the PATCH resolves (`editSchool` returns `Promise<boolean>`, `writeThrough` in `superAdminStore.tsx`); offline error "Could not reach the server. Nothing was saved." (`superAdminApi.ts call()`).
- **Revenue** (`RevenueGrowthView.tsx`): ledger-card "Export CSV" removed (page-head "Export Report (CSV)" stays); collection rate shows "No invoices yet" at PKR 0 invoiced.
- **Overview** (`SuperAdminOverview.tsx`): no chart when nothing is invoiced ("No invoices yet."), no "100%" fallback, plan unit price from `plans`.
- **Billing** (`BillingLockoutView.tsx`): exception needs days 1..30 and a reason (`FormError`), no PATCH when unchanged; the two switches have aria-labels.
- **Bell** (all roles, `ShellFrame.tsx`): closing the panel marks every unread item read through `bell.onRead` (never `onReadAll`). SA read ids persisted in localStorage `ilm:sa-bell-read:<userId>` (`DesignShell.tsx`). Read items are no longer dimmed (`design-fixes.css`).
- **API**: `schools/[id]` PATCH validates fee (<= 100,000,000), limits (<= 1,000,000), `features` / `enabled_roles` (known keys, booleans, merged, admin + teacher forced on, 400 otherwise), MX check on the principal email, generic "Could not save." on DB errors; `schools` POST checks MX and accepts `expectedStudents`; `plans` PATCH has the same bounds and tier-only is a no-op; `guides` uses optimistic concurrency (`mutateGuides`, no migration); `auth/me` accepts only `https://` (<= 500) or `data:image/(png|jpeg|webp);base64` (<= 200,000) avatars; helpers `parseBoundedInt`, `MAX_FEE_PKR`, `MAX_COUNT` in `apiGuard.ts`, `lib/supabase/emailDomain.ts` (DNS MX; timeouts never block).
- **Auth**: forced users land on `<home>/settings?forcePasswordChange=1` (`supabaseAuth.ts`, `LoginCard.tsx`); sign-out also calls `POST /api/auth/signout` which deletes `ilm_mw_v`; middleware skips the fast path for `sec-fetch-dest: document` requests and sends logged-out deep links to `/login?next=<path>`; `LoginCard` honours `next` only when it is inside the signed-in role's own portal (single `/`, no `//`, no backslash). Forgot-password always answers `{ok:true,sent:true}` (failures logged server-side, school name from the DB).
- **Bounce handling (round 2, no migration):** see the round 2 section below.
- Approved deviations from the locked design: single Export, Add placeholder, bell read-on-close, Edit payment select, hidden Back when forced, expected-students field. Baselines NOT re-baselined yet.

## 2026-12-15 Super Admin fix round 2 (plan: `docs/progress/superadmin-fix-plan-round2.md`; status "fixed, awaiting QA")
Button -> behaviour -> file:
- **F2 contrast:** muted text `#76837C` -> `#5E6B64` and brass text `#9C7A2C` -> `#85661F` in `styles/ilmchain-palette.css` (`--muted`, `--ic-muted`, `--gold`, `--ic-brass-d`); >= 4.5:1 on white, cream, drawer and tint backgrounds. All roles get the darker muted text.
- **F3 slug overlap:** `design-fixes.css` wraps the slug inside the Schools table school cell (`.sa-schools td.sc-school .dom-sub`).
- **F4 bell:** the two hard-coded notifications are gone; the Super Admin bell is built only from tenant data (renewals, grace, lockout) and shows "No notifications" otherwise (`DesignShell.tsx`).
- **F5 forced password (SA):** while a password change is forced the store skips the data load (`superAdminStore.tsx`), the guides load is skipped (`shellStore.tsx`, all roles), the bell is empty and any sidebar link shows one toast "Set a new password to continue." (`DesignShell.tsx` `onNav`). The guard reads the session flag `AuthSession.mustChangePassword` (set at sign-in in `supabaseAuth.ts`, refreshed from the DB profile on hydrate in `AuthProvider.tsx`) as well as the query string, because the client navigates from `/login` before the query exists (R3-09). No 403 requests remain.
- **F6 Revenue empty:** no chart, High/Low pills, month pills or "Steady" pill when nothing was invoiced; "No invoices yet." (`RevenueGrowthView.tsx`).
- **F7 drawers:** Add School asks "Discard unsaved changes?" when dirty (Esc, X, overlay, Cancel) and closes silently when pristine (`AddSchoolDrawer.tsx`, `BLANK_ADD`). Every drawer returns focus to the element that opened it (`kit.tsx` `DesignDrawer`, all roles).
- **F8 Feature Toggles:** in Supabase mode `useSuperAdmin().schools` is empty until the first DB load finished (`schoolsLoaded`), the page shows "Loading schools..." (`superAdminStore.tsx`, `FeatureTogglesView.tsx`).
- **F9 failed save:** `editSchool` restores the previous school locally when the write fails (`superAdminStore.tsx`).
- **F10 students:** empty clears the stored value (`expected_students: null`), decimals and out-of-range values show an inline message, server message uses the label "Students (approx.)" (`SchoolsBillingView.tsx`, `superAdminApi.ts`, `api/super-admin/schools/[id]/route.ts`, `schools/route.ts`).
- **F11:** Edit label is "Principal Email" (and its change label), same as Add.
- **F12:** `PATCH schools/[id]` rejects a string `expected_students` (400) and answers `{ok, school}` also for settings kept outside the schools table.
- **F13:** a select/textarea with a leading icon gets 38px left padding (`design-fixes.css`).
- **F14 students display:** `components/super-admin/studentCount.ts` `studentsShown()` = enrolled when > 0, else the typed approximation shown as "<n> approx." (Schools table, drawer, CSV, Overview "Total students" with the subtitle "includes approx. figures until students are enrolled"). Edit keeps "Students (approx.)" + "Enrolled: N".
- **F15 email dry-run:** `lib/supabase/emailDryRun.ts` (used by `notificationService.ts` `sendEmailNotification` and `emailDomain.ts`): a `.test` recipient, or any recipient while `EMAIL_DRY_RUN=1`, is not sent: result `{status:"queued", provider:"dry-run", error:"dry-run: not sent"}`, `notification_logs` row still written, MX check skipped for `.test`. Ignored when `NODE_ENV` or `VERCEL_ENV` is `production`. Proof: `node scripts/qa-knowledge/email-dryrun-check.cjs` (stubbed fetch).
- **Credentials email bounce (SEC-003, no migration):** `POST /api/webhooks/brevo` (`BREVO_WEBHOOK_SECRET`, >= 16 chars, as `Authorization: Bearer` or `?token=`) turns the latest `sent` log of the recipient into `failed` with "Bounced: <reason>" for `hard_bounce`, `invalid_email`, `blocked`, `error`. `GET /api/super-admin/schools` adds `credentials_bounce` when the latest credentials log of a school is such a row; the school drawer (Billing tab) shows a red "Credentials email bounced" banner with "Resend credentials" -> `POST /api/super-admin/schools/[id]/credentials` (Super Admin only, only while the latest credentials email bounced, issues a new temporary password, same `sendEmailAndLog` path). Owner action: add the webhook URL + secret in Brevo and `BREVO_WEBHOOK_SECRET` in the host env.

## 2026-12-16 Super Admin fix round 3 (plan: `docs/progress/superadmin-fix-plan-round3.md`; handoff `docs/progress/superadmin-dev-handoff-3.md`; status "fixed, awaiting QA")
- **Shared drawer (`design/kit.tsx`)**: Tab/Shift+Tab stay inside the topmost open `aside.drawer` (R3-16; skipped while a centre `.modal.open` is above); `useDiscardGuard(dirty, close, text, toastDetail)` returns `{requestClose, dialog}` for Esc/X/overlay/Cancel confirm (R3-07). Add School and Edit keep their own equivalent confirms.
- **Save success only after the write** (R3-03 class): Billing rules, Plans, Exceptions and Delete campus toast after the store promise resolves true (`updateBillingRules`, `updatePlanConfig`, `editSchool`, `deleteCampus` now return `Promise<boolean>` and roll back on failure).
- **Server never cuts input**: `schools/[id]` (name 120, city 80, country 80, address 240, payment method 80, exception reason 240), `plans`, `billing-rules`, `guides` answer 400 over the limit. NOT changed (out of scope, Add School success path): `POST /api/super-admin/schools` still slices; the Add form carries the same maxlength.
- **Feature tiles (R3-10/11)** and **phone Plan/Students cells (R3-12)**: `design-fixes.css` (dimmed tiles keep full opacity + muted title; tiles one per row 901-1180px; cells wrap <=760px).

## Round 4 fixes (2026-12-16, awaiting QA)
- Forced password change: `adminStore` / `executiveStore` data sync and their `usePersistedState` slices are skipped until the password is changed (same guard as `shellStore`).
- Add Video Guide links: `https://` only, client and `guideInputError`. Stored links are still displayed as before.
- `POST /api/auth/password` answers 401 to anonymous callers before reading the body.
- Add School "Number of campuses" opens empty (placeholder `e.g. 5`); empty has its own message.
- `design-fixes.css`: Settings header wraps at <=640; 641-900px sidebar is a closed overlay drawer (all roles); Schools rows are cards at 901-1300 and the status badge stays on one line up to 1340; phone stat values scale to fit `PKR 48,000`; four-card stat rows (Overview, Revenue) are 2x2 at 641-1180.

## Owner decisions, 2026-12-16
- Campus drawer has no email, phone or status fields (never stored). Short code shows on Add only: it becomes the campus slug and Edit does not change it.
- `POST /api/super-admin/schools` rejects over-long text with 400 (name 120, city 80, country 80, address 240, assistant name 40, principal name 120, payment method 80, campus names 120); it does not truncate.
- The delete-campus confirm states that the campus's classes, fee records and other campus records are permanently deleted (DB cascade).
- Students (approx.) minimum is 0 in both Add School and Edit School.
- Verify: `QA_EXTRA_ONLY=sa7-verify.cjs npm run qa:run`.

## Bell notification targets (user, 2026-12-17)

Clicking a bell item opens what it is about:

- Renewal due, Grace Period, Lockout: `/super-admin/schools?open=<id>` (school drawer). On the Schools page itself the drawer opens through the `ilm:sa-open-school` event.

## Launch QA fixes, 2026-12-18 (`docs/qa-launch-2026-12-18/report-superadmin.md`)
- SA-01 Add School (Supabase): `superAdminStore.addSchool` is async, adds no optimistic row and rejects with the server message. `AddSchoolDrawer` stays open, shows the error in the drawer and disables Create while saving; "created" toast, close and View only follow a success. `.test` addresses fail the MX check when email dry-run is off (QA-only); that is correct behaviour.
- SA-02 Account: `/api/auth/me` already accepts whole data URLs (<= 200,000 chars); the broken picture was stored by the old 500-char slice. A picture that fails to load now falls back to initials; pictures over 200,000 chars are rejected with a message.
- SA-03/SA-04 Revenue (Supabase): no invoices exist, so the first card is "Expected monthly subscription" (contract fee of Active + Grace schools; trials shown separately and not billed), empty states read "Invoices are not issued yet.", Export with no rows toasts "Nothing to export". Schools table "Paid up" is replaced by the real status (Trial, Active, Grace period) in Supabase mode.
- SA-05 Add rejects a duplicate school name (same rule as Edit). SA-06 Edit: renaming never changes the slug; only editing the Subdomain field does (hint stays).
- SA-07 Plan rule: moving to a higher plan turns back on the modules the old plan locked and the new plan allows; every other toggle keeps its value.
- SA-08 Schools table, drawer price and Next invoice use the school's contract fee (`monthly_fee_pkr`, same as Overview). Edit keeps the fee unless the plan changes (then plan list price).
- SA-09 Plan tagline over 240 chars shows an error and blocks Save (no silent truncation). SA-10 Delete reason defaults to "No reason given". SA-11 `useLiveSessionName` is skipped during forced password change (School Owner and Teacher stores). SA-13 Feature Toggles <= 760px hides the school list card (`design-fixes.css`), the select remains.

## Launch QA round 2 (2026-12-18, branch fix/launch-accuracy)
- SA-02: column was already `text`; truncation came from the old 500-char slice in `/api/auth/me` (now validated, up to 200k). Migration `202612250002_avatar_url_text.sql` re-asserts `text` and nulls invalid stored values (apply on staging/prod).
- NEW-A: `POST /api/super-admin/schools` returns 409 "A school with this name already exists." (case-insensitive, non-deleted). Add drawer submit is disabled until `schoolsLoaded`.

## Billing And Lockout Rules wording (user-approved 2026-12-23, app-only)
Nothing sends reminders or locks schools on a schedule, so the screen says so: Automatic Lockout switch disabled, triggers titled "Not Sent Automatically Yet", "Blur Mode" renamed "Read-Only Lockout" (the app shows a read-only banner). Lock overdue schools from Schools And Billing.

## Load failure (2026-12-25, Supabase mode)
If schools, plans or billing rules never load, `super-admin/LoadGuard.tsx` shows "Could Not Load Data" with Try Again on every page except settings and guides (`loadFailed` in `superAdminStore`). Demo schools are never shown.
