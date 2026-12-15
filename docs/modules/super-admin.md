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

## Revenue And Growth (`RevenueGrowthView.tsx`)
- **Export Report (CSV)** / **Export CSV** → `ilmchain-revenue-report.csv` (zipped by `downloadCSV`).
- Filters: single calendar month/year picker (`input[type="month"]` for any month of any year; empty shows recent 6 months), plan, payment status; **Reset Filters**.
- High/Low line chart (avg target line, hover crosshair), Month-By-Month report, ledger (top 5).

## Schools And Billing (`SchoolsBillingView.tsx` + `AddSchoolDrawer.tsx`)
- **Export** → `schools.csv` (includes Joining Date & Address). **Add School** → drawer. `/` focuses search. URL params: `?new=1`, `?status=`, `?open=id`, `?edit=id`, `?highlight=id`.
- Table columns: School (shows uploaded logo if set), Plan, Students, Campuses, **Joining Date** (`createdAt`), Next Invoice, Status, Modules · Actions.
- Toolbar: search, status segx (All/Trial/Active/Grace/Locked + counts), plan, campus type, count, **Reset**.
- Row click → school drawer. Row buttons: modules `n/14` → `/features?school=id`; Edit → edit drawer; Delete → Yes/No confirmation popup (demo tenant `sch-1` disabled).
- **School drawer** tabs:
  - Billing: banner (Grace/Locked), status segx → confirm modal → emails principal via `/api/super-admin/billing-status-email` + toast (Undo); rec-note **Apply**; Subscription details (including Joining date & Address); Change plan; invoices **Mark paid** (all paid → Active); Activity log.
  - Modules: switches (plan-locked → toast **Change Plan** → edit), **Open Feature Toggles**.
  - Campuses: **Add Campus** / **Edit** modal (name, code, area, principal, email, phone, status) and **Delete** button (Yes/No confirmation popup; disabled when only 1 campus remains); **Campus Feature Toggles**.
  - Foot: Delete school, Close, Edit details, Record payment (all unpaid).
- **Edit drawer**: name, slug (live check, up to 48 chars), city, country, address, school logo upload/remove, admin email, plan cards, **Billing Status** cards (Trial/Active/Grace/Locked + Lockout Behaviour toggle when Locked), students, payment method, roles; Save disabled until edited; dirty note; Cancel/close with changes → "Discard unsaved changes?" modal. Plan downgrade switches locked modules off (+warn toast).
- **Add drawer**: name (auto full-name slug via `slugify`, up to 48 chars), slug check (format/reserved/taken), city, country, address, school logo upload (`compressImageFile` `"school-logo"`), principal email, plan (students clamped to cap), payment method, status Trial/Active/Grace, single/multi campus (count 2–30), roles, enable all modules. Create logs joining date (`YYYY-MM-DD`), sends onboarding email (thank-you message + Principal/Admin credentials via Brevo/Resend in both Supabase and local dev mock mode via `/api/super-admin/onboarding-email`), closes the drawer without showing a credentials popup, and flashes the new row.
- **Delete popup**: centered Yes/No confirmation popup (optional reason select, no type-to-confirm) → soft delete → toast Undo (restore).

## Plans And Pricing (`PlansPricingView.tsx`)
- 3 tier cards select tier; config price / student limit / tagline → **Save <Tier> Plan** (`updatePlanConfig`).
- Included features: search, filter, switches. ⚠ Feature inclusion is local view state only (not persisted / not applied to schools).

## Feature Toggles (`FeatureTogglesView.tsx`)
- School list (mobile: select). Panel: **Enable All**, **Disable All** (confirm modal), "Saved" flash, lockout note.
- Scope bar: Whole School / campus segx (≤3 campuses, else select). Campus toggles require school-level ON.
- Filters: search, tier, state, **Reset**. Tile switch → toast with Undo; plan-locked → toast **Change Plan** → `/schools?edit=id`.
- `?school=id` deep link.

## Billing And Lockout Rules (`BillingLockoutView.tsx`)
- **Save Billing Rules** / savebar **Save rules** → `updateBillingRules` (graceDays, defaultLockoutMode, templates). Savebar **Discard** reverts.
- Grace presets 3/5/7/14 + custom; Automatic Lockout; Blur vs Force Sign-Out; Parent view-only; sender/CC; 4 triggers; 4 template tabs.
  ⚠ autoLock, parentView, emails, triggers, due/before templates are view-only (not in store).
- School Exceptions: **Add Exception** / Edit modal (school, grace days, reason) → `graceOverride`; Remove → toast Undo.

## Deleted Schools (`DeletedSchoolsView.tsx`)
- **Export** → `deleted-schools.csv`. Stats, info box, plan filter, search.
- Row: download archive CSV; **Restore** (row animation → toast View → `/schools?open=id`); **Delete forever** centered Yes/No confirmation popup.
- Retention 30 days; purge bar turns amber ≤7 days.

## How To Use (`SuperAdminGuidesView.tsx`)
- **Add Video Guide** drawer (title, role, module, duration m:ss, URL, upload file, summary, steps).
- Role tabs with counts, topic chips, search, "Start here" + grid. Card → player modal: simulated player (play, seek, step jump) or `<video>`/YouTube/Vimeo embed; **Remove** (Undo), **Edit**, **Close**, **Open <page>** / Preview as role (toast).

## Account Settings (`SuperAdminAccountView.tsx`)
- Profile: upload/remove picture (compressed), name, phone, email (read-only) → **Save Changes** (`updateProfileSelf`).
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
