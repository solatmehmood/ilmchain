# QA & Regression Standards (`skills/qa-and-regression.md`)

> Where this file differs, `CLAUDE.md` wins: no subscription plans or size limits, grace or read-only mode (rules 15, 16); no forced password change; no SMS; one Export button, CSV only; school/person columns left-aligned (rule 6).

## 1. Mandatory Test Scenarios

1. **Cross-Campus Isolation (`Campus 1, 2, 3`)**
   - Creating, reading, updating, or deleting a student, fee voucher, expense, or diary entry in `Campus 1` must **never** affect or expose records in `Campus 2` or `Campus 3`.
   - Switching campuses in UI must immediately scope all tables, KPIs, and actions to the selected `campus_id`.
2. **Login-to-Dashboard Role Routing**
   - `ilmchain.com/login` routes `Super Admin` directly to Super Admin Overview Dashboard.
   - `ilmchain.com/[schoolSlug]/login` and `ilmchain.com/[schoolSlug]/[campusSlug]/login` display school logo, name, active session (`2026–27`), and background theme, and route each role directly to its dashboard.
3. **Background-Only Color Lock**
   - Selecting any of the 3–4 presets or custom background color picker changes **only** the background surface.
   - Font family (`Plus Jakarta Sans` / `Inter` / `JetBrains Mono`) and font colors (`#0F172A`, `#475569`, `#64748B`) remain unchanged and high-contrast.
4. **Post-Grace Lockout & 15-Day Trial Expiry Enforcement**
   - When a school is created with **15-Day Free Trial**, credentials are emailed to the admin address and trial access remains active for 15 days; after 15 days without purchasing a paid plan, active users are automatically logged out, the app is inaccessible, and login is strictly blocked until a plan is purchased.
   - When grace period ends in **Blur Mode Lockout**, the application renders blurred behind a lockout overlay and all create, edit, delete, and SMS actions are disabled in UI and rejected server-side.
   - When grace period ends in **Force Sign-Out & Block Sign-In**, already-signed-in school/campus users are immediately signed out (session invalidated) and new sign-in attempts are blocked until payment is restored.
5. **`ON/OFF` Feature Toggles**
   - Toggling a module `OFF` hides or disables it in the school/campus navigation and blocks access.
6. **Role Boundaries**
   - `Executive Principal` cannot perform routine voucher/data-entry mutations.
   - `Parent / Student` can only view their own linked sibling records and submit complaints/feedback.
7. **Self-Service Profile Update & Logout Routing (All Roles)**
   - Every role (`Super Admin` + all 5 school/campus roles) can open **My Profile** and update full name, phone/contact, and avatar/photo without altering `role`, `school_id`, or `campus_id`.
   - Clicking **Logout** inside the Profile panel clears the session and routes `Super Admin` back to `ilmchain.com/login` and school/campus users back to `ilmchain.com/[schoolSlug]/login` or `ilmchain.com/[schoolSlug]/[campusSlug]/login`.
   - Branded login pages apply background-only color themes while keeping card surfaces and typography locked and high-contrast.

---

## 2. Regression Lock Rules (`BUG-xxx`)
- Every bug discovered during UI audit or QA must be logged in `MEMORY.md` with a unique `BUG-xxx` ID.
- A `BUG-xxx` may only be marked `Fixed` after verifying the fix in the UI/code and confirming no regression across related roles, campuses, or billing states.

---

## 3. Module QA Matrix — Super Admin Login Page (`ilmchain.com/login`)
- **Audited Against:** `reference/ilmchain-claude-mockup.html`, `ILMCHAIN_BIBLE.md`, `design-preview/index.html`
- **UI Elements Audited:** `18` (zero omissions)
- **Total QA Cases:** `25` (`17` `[Checkable Now in UI Preview]` · `8` `[Check Later on Full Backend/RLS/Server Guards]`)

### Positive Flows
1. `SA-LOG-01` `[Checkable Now in UI Preview]` — Initial load opens directly on `#sg-login-page` with centered card (`max-width: 420px`), navy brand header (`Ilmchain` + `Super Admin` badge), white form body, and `Ilmchain Platform` footer (no left filler panel, no `ilmchain.com/login` subtitle, no `Session 2026–27` footer text, no background theme picker).
2. `SA-LOG-02` `[Checkable Now in UI Preview]` — Clicking `Sign In` with valid email (`owner@ilmchain.com`) and non-empty password hides `#sg-login-page`, sets `state.role = 'superadmin'`, and routes directly to the Super Admin Overview Dashboard (`sa-schools`) with welcome toast.
3. `SA-LOG-03` `[Checkable Now in UI Preview]` — Pressing `Enter` inside the Email or Password input triggers `sgSignIn()` and routes directly to the Super Admin Overview Dashboard.
4. `SA-LOG-04` `[Check Later on Full Backend/RLS/Server Guards]` — Authenticated Super Admin session respects `Keep me signed in on this device` (persistent vs. session-scoped HttpOnly cookie) and redirects already-authenticated Super Admin requests from `/login` straight to `/super-admin`.

### Negative / Invalid Inputs
5. `SA-LOG-05` `[Checkable Now in UI Preview]` — Clearing Email Address and clicking `Sign In` blocks navigation and shows an error toast (`Email address is required.`).
6. `SA-LOG-06` `[Checkable Now in UI Preview]` — Entering a malformed email (e.g., `owner`, `owner@`, `owner@domain`) and clicking `Sign In` blocks navigation and shows an invalid-email error (`BUG-006`).
7. `SA-LOG-07` `[Checkable Now in UI Preview]` — Clearing Password and clicking `Sign In` blocks navigation and shows a password-required error (`BUG-005`).
8. `SA-LOG-08` `[Check Later on Full Backend/RLS/Server Guards]` — Submitting wrong password or unregistered email returns generic `Invalid email or password` (no account enumeration) and applies rate limiting after repeated failed attempts.

### Empty & Error States
9. `SA-LOG-09` `[Checkable Now in UI Preview]` — Whitespace-only email (`"   "`) or whitespace-only password is trimmed and rejected as empty.
10. `SA-LOG-10` `[Checkable Now in UI Preview]` — Validation error toasts and post-logout info toasts render visibly **above** `#sg-login-page` (`#toasts` z-index higher than `.sg-login-page`, `BUG-007`).
11. `SA-LOG-11` `[Check Later on Full Backend/RLS/Server Guards]` — Network timeout or Supabase Auth 5xx error displays a non-blocking retryable error banner without clearing the entered email field.

### Boundary & Overflow Cases
12. `SA-LOG-12` `[Checkable Now in UI Preview]` — Email input, Password input, and `Sign In` button align identically to `100%` inner card width with zero horizontal overflow at desktop (`1280px`) and mobile (`360px`) viewports.
13. `SA-LOG-13` `[Checkable Now in UI Preview]` — Very long password strings (64+ characters) do not overlap the inline `Show` / `Hide` button (`padding-right: 64px` respected).
14. `SA-LOG-14` `[Checkable Now in UI Preview]` — Locked typography (`Plus Jakarta Sans` / `Inter`) and high-contrast text colors (`#0F172A`, `#475569`, `#64748B`, `#FFFFFF` on `#162B4D`) remain intact regardless of background surface color.

### Role Permission & Profile / Logout Boundaries
15. `SA-LOG-15` `[Checkable Now in UI Preview]` — Clicking `Logout` inside Super Admin's `My Profile` drawer closes the drawer, restores `#sg-login-page`, and resets Password input to `type="password"` with button text `Show` (`BUG-008`).
16. `SA-LOG-16` `[Check Later on Full Backend/RLS/Server Guards]` — School/campus role credentials (`Executive Principal`, `School Admin`, `Accountant`, `Teacher`, `Parent / Student`) attempting sign-in at `ilmchain.com/login` are rejected and instructed to use their branded school/campus login URL.
17. `SA-LOG-17` `[Check Later on Full Backend/RLS/Server Guards]` — Post-logout session token is invalidated server-side so browser Back navigation cannot re-open Super Admin Dashboard data.

### Cross-Campus Isolation (`school_id` + `campus_id` + RLS)
18. `SA-LOG-18` `[Check Later on Full Backend/RLS/Server Guards]` — Unauthenticated requests to `/login` never leak tenant school names, slugs, `school_id`, or `campus_id` records from PostgreSQL RLS tables.
19. `SA-LOG-19` `[Check Later on Full Backend/RLS/Server Guards]` — Super Admin JWT claims grant platform-level governance without silently mutating campus-scoped records (`Campus 1, 2, 3`) on login.

### `Read-Only Lockout` & `ON/OFF` Feature Toggle Governance
20. `SA-LOG-20` `[Checkable Now in UI Preview]` — Even when a tenant school is in `Read-Only Lockout` or has feature toggles turned `OFF`, Super Admin sign-in at `ilmchain.com/login` remains unaffected and enters full platform governance mode.
21. `SA-LOG-21` `[Check Later on Full Backend/RLS/Server Guards]` — Server-side billing-state and feature-toggle guards never block Super Admin authentication or platform billing recovery routes.

### Visual Lock & Regression Cases (`BUG-005`–`BUG-008`)
22. `SA-LOG-22` `[Checkable Now in UI Preview]` — Regression lock for `BUG-005`: Empty password cannot bypass `sgSignIn()`.
23. `SA-LOG-23` `[Checkable Now in UI Preview]` — Regression lock for `BUG-006`: Malformed email cannot bypass `sgSignIn()`.
24. `SA-LOG-24` `[Checkable Now in UI Preview]` — Regression lock for `BUG-007`: `.toasts` renders above `.sg-login-page` so login/logout toasts are always visible.
25. `SA-LOG-25` `[Checkable Now in UI Preview]` — Regression lock for `BUG-008`: Password `Show`/`Hide` updates `aria-label` accurately (`Show password` / `Hide password`) and resets to masked state on logout.
26. `SA-LOG-26` `[Checkable Now in UI Preview + Backend]` — **Shared Forgot Password Flow (All Login Pages):** Clicking `Forgot password?` inside `LoginCard` (`/login`, `/[schoolSlug]/login`, `/[schoolSlug]/[campusSlug]/login`) switches to the inline Reset Password view, submits to `/api/auth/forgot-password`, sends a standard-font reset email with a link to `/reset-password`, and `/reset-password` updates the password and routes back to the originating login page.

---

## 4. Module QA Matrix — Super Admin Module (All 10 Surfaces)
- **Audited Against:** `reference/ilmchain-claude-mockup.html`, `ILMCHAIN_BIBLE.md`, `skills/ui-design-standards.md`, `skills/domain-workflows.md`, `design-preview/index.html`
- **UI Elements Audited:** `131` Dashboard & Sub-Views + `18` Login = **`149` Total UI Elements** across **14** enumerated Super Admin pages/sub-views/modals/drawers (zero omissions):
  1. Super Admin Login (`18`) · 2. Topbar/Sidebar/Billing Bell (`14`) · 3. Platform Overview (`15`) · 4. Revenue & Growth (`14`) · 5. Schools & Billing (`10`) · 6. Add School Drawer (`12`) · 7. School Detail/Status/Delete Modals (`10`) · 8. Plans & Pricing (`11`) · 9. Feature Toggles (`11`) · 10. Billing & Lockout Rules + Grace Exception (`15`) · 11. Deleted Schools (`6`) · 12. How to Use + Video Drawer/Player (`10`) · 13. Account Settings (`9`) · 14. Profile Dropdown + Logout (`4`).
- **Total QA Cases:** `49` Dashboard & Sub-Views (`36` `[Checkable Now in UI Preview]` · `13` `[Check Later on Full Backend/RLS/Server Guards]`) + `25` Login (`17` UI · `8` Backend/RLS) = **`74` Total Super Admin QA Cases** (`53` UI · `21` Backend/RLS).

### Zero-Omission UI Element & Micro-Check Inventory (`119` Dashboard + `18` Login = `137` Total)
- **Login (`18`):** Backdrop (`assets/login-bg.jpg`), centered card (`420px`), navy header, Ilmchain SVG crest, `Ilmchain` wordmark, `Super Admin` badge, form container, heading, subtitle, Email label + full-width input, Password label + full-width input, inline `Show`/`Hide` button, `Keep me signed in` checkbox + label, `Sign In` button, `Ilmchain Platform` footer, `#toasts` layer.
- **Topbar & Sidebar Shell (`14`):** Sidebar toggle, Ilmchain SVG mark, `Ilmchain` wordmark, Billing Bell + unread badge, Billing Notifications dropdown (header, `Mark All Read`, 4-item scrollable list, per-item `Read`), Date chip, Profile pill (avatar, name, role, chevron), Profile dropdown (user header, `Account Settings`, `Logout` → `ilmchain.com/login`), Sidebar tenant card (`SG`, `Ilmchain Platform`, school count), 8 sidebar nav items, mobile bottom nav, footer.
- **Overview (`15`):** Navy/Gold 1-Week Expiry Alert marquee, heading + slogan, `Schools & Billing` CTA, `+ Add School` CTA, 4 clickable KPI cards (`Registered schools`, `Total students`, `Monthly revenue (MRR)` in PKR, `Overdue & renewals` in PKR), `Billing & Revenue Progress` chart card (bar chart + legend + status mix bar), `Subscription Plans Breakdown` card (3 tier bars + `Edit Plans` + next cycle), `Subscriptions Ending Within 7 Days` card (Plan filter + `Manage Billing` + 6-col table + `Renew / Bill`).
- **Revenue & Growth (`14`):** Heading + subtitle, `Export Report (CSV)` CTA, 4 KPI cards (`Collected revenue`, `Net monthly trend`, `Unpaid / overdue`, `At-risk (locked)`), Filter toolbar (Time Range, Plan, Status, `Reset Filters`), `Monthly Revenue High / Low Graph (PKR)` line chart (`High` + `Low` pills + Avg line), `Month-By-Month Revenue Report` (`Gaining`/`Losing` + `Peak High`/`Low`), `Revenue Ledger` (5-row cap + `Export CSV` + 6-col table).
- **Schools & Billing + Add School (`18`):** Heading + subtitle, `+ Add School` CTA, Toolbar (Search + `/`, Status pills, Plan select, Campus Type select, count, `Reset`), 7-col Schools table (School & `ilmchain.com/[slug]`, Plan badge + PKR, Students + cap bar, Campuses, Next Invoice, Status badge, Modules/Actions), Add School drawer (School Name, Subdomain `[schoolSlug]` live check, City, Country, `Principal Email` + auto-credentials hint, Plan select + student-cap auto-fill, `Students (approx.)` + cap clamp, Payment Method, `Initial billing status` with `15-Day Free Trial`, Single/Multi-Campus `[campusSlug]` setup, Enable-all checkbox, Cancel/Create buttons).
- **Plans & Pricing (`11`):** Heading + subtitle, 3 selectable Plan cards (`Starter`, `Growth`, `Enterprise`), Configure Plan header + `Save Plan`, Monthly Price (PKR), Student Limit, Plan Tagline, Included Features header + Search + Included/Excluded filter, 14-module 2-col toggle tiles.
- **Feature Toggles (`11`):** Heading + subtitle, Schools list (crest, name, plan badge, `X/14 ON`, status dot), Active school header (name, plan badge, status badge, slug, `Saved` flash, `Enable All`, `Disable All`), Whole School vs. Per-Campus scope bar, Filter toolbar (Search, Plan Tier, ON/OFF, `Reset`), 3 Plan-Tier sections (`Starter` → `Growth` → `Enterprise`) with 2-col `ON/OFF` toggle tiles.
- **Billing & Lockout Rules (`15`):** Heading + subtitle, `Save Billing Rules` CTA, 3-step Lifecycle cards (First-Payment Anniversary Start, Grace Period, Post-Grace Lockout), Cycle & Grace card (First-Payment info box, Grace pills + custom input, Auto-Lock switch, `Blur Mode Lockout` vs. `Force Sign-Out & Block`, Parent View-Only switch), Automated Billing Email Setup card (Sender Email, Reply-To/CC Email, 4 auto-send checkboxes, 4 template tabs, Subject, Body + merge variables), Per-School Grace Exceptions card.
- **Deleted Schools (`6`), How to Use (`6`), Account Settings (`9`):** Plain-English Deleted Schools (3 KPI cards, restore info box, Plan filter + search, 6-col table with Restore/Backup/Delete Forever); How to Use (role tabs with counts, `+ Add Video Guide` with YouTube/Vimeo + Upload Video From Computer, topic chips + search, video cards & player with zero progress/watched bars); Account Settings (`Back To Overview`, Personal Profile card, 64px avatar preview, `Upload Picture`, `Remove Picture`, Full Name, Phone Number, Email Address, `Cancel`/`Save Changes`).
- **Typography & Background-Only Theme Invariant:** Locked font families (`Plus Jakarta Sans` / `Inter` / `JetBrains Mono`) and locked high-contrast text colors (`#0F172A`, `#475569`, `#64748B`); school background-only customization (3–4 presets + custom picker) scoped strictly to school/campus settings.

### Positive Flows
1. `SA-MOD-01` `[Checkable Now in UI Preview]` — **Overview (`sa-overview`):** Top Navy/Gold 1-Week Expiry Alert marquee scrolls smoothly (pauses on hover); all 4 KPI cards display live PKR/school/campus/student metrics and click through to the right pre-filtered pages (`Schools & Billing` / `Revenue & Growth`); charts sit side-by-side (`Billing & Revenue Progress` + `Subscription Plans Breakdown`) above `Subscriptions Ending Within 7 Days`.
2. `SA-MOD-02` `[Checkable Now in UI Preview]` — **Revenue & Growth (`sa-revenue`):** Displays 6-month High/Low revenue line graph in PKR with `High` & `Low` badges, Month-by-Month `Gaining`/`Losing` report, live Time/Plan/Status filters + Reset, and working `Export Report (CSV)` download.
3. `SA-MOD-03` `[Checkable Now in UI Preview]` — **Schools & Billing (`sa-schools`) + Add School:** Plan-specific badges (`Starter`, `Growth`, `Enterprise`), live Plan/Campus-Type/Status/Search filters + Reset, `Principal Email` field with auto-credentials hint, `15-Day Free Trial` initial status option, and automatic student cap fill on plan selection.
4. `SA-MOD-04` `[Checkable Now in UI Preview]` — **Plans & Pricing (`sa-plans`):** Selecting `Starter`, `Growth`, or `Enterprise` updates monthly PKR price, student cap, tagline, and 14-module Included/Excluded toggles live across Overview, Revenue, Schools, and Feature Toggles.
5. `SA-MOD-05` `[Checkable Now in UI Preview]` — **Feature Toggles (`sa-features`):** Clean 2-column layout grouped by plan tier (`Starter` → `Growth` → `Enterprise`) with Whole School vs. Per-Campus scope, Module Search, Plan Tier & ON/OFF filters, and instant toggle persistence.
6. `SA-MOD-06` `[Checkable Now in UI Preview]` — **Billing & Lockout Rules + Bell + Account Settings:** First-Payment Anniversary 3-step lifecycle, editable Sender/Reply-To emails & 4 automated email templates (`2 days before due`, `On due date`, `Daily in grace`, `On Lockout`), `Blur Mode Lockout` vs `Force Sign-Out & Block` selector, scrollable 4-item Billing Bell with `Read` / `Mark All Read`, and Profile dropdown (`Account Settings` → full screen for Name/Phone/Email/Picture, `Logout` → `/login`).
7. `SA-MOD-07` `[Checkable Now + Full Backend]` — Creating a school sends a real transactional onboarding email (standard `Arial, Helvetica, sans-serif` font) containing a warm thank-you message, `ilmchain.com/[slug]/login`, principal email, and one-time temporary password (no credentials popup card shown in the UI), and persists `school_id`, `campus_id` rows, `address`, `logo_url`, and `trial_ends_at = now() + 15 days` in PostgreSQL.
8. `SA-MOD-08` `[Check Later on Full Backend/RLS/Server Guards]` — First confirmed subscription payment stamps `billing_anchor_date` per school and schedules automated reminder cron jobs (`-2d`, `0d`, daily grace, lockout).

### Negative / Invalid Inputs
9. `SA-MOD-09` `[Checkable Now in UI Preview]` — **Add School Student Cap:** Entering students above the selected plan's cap (e.g., `500` on `Starter` 300-cap) clamps to `300`, shows a warning toast, and blocks submit if exceeded.
10. `SA-MOD-10` `[Checkable Now in UI Preview]` — **Add School Required Fields & Duplicate Slug:** Missing school name, city, invalid `Principal Email`, or duplicate `ilmchain.com/[slug]` blocks creation with inline error.
11. `SA-MOD-11` `[Checkable Now in UI Preview]` — **Plans & Pricing Validation:** Negative or non-numeric monthly PKR price is rejected with an error toast.
12. `SA-MOD-12` `[Checkable Now in UI Preview]` — **Account Settings Validation:** Empty Full Name or malformed Email Address blocks `Save Changes` with an error toast.
13. `SA-MOD-13` `[Check Later on Full Backend/RLS/Server Guards]` — Server rejects invalid sender email domains, negative plan prices, or campus counts outside `1–30`.
14. `SA-MOD-14` `[Checkable Now + Full Backend]` — Delete School opens a compact centered Yes/No confirmation popup (no type-to-confirm input), requires server-side Super Admin authorization, and soft-deletes into 30-day retention.

### Empty & Error States
15. `SA-MOD-15` `[Checkable Now in UI Preview]` — Filtering `Schools & Billing`, `Revenue & Growth`, `Feature Toggles`, or `Plans & Pricing` to zero matches displays a clean empty-row message without breaking layout.
16. `SA-MOD-16` `[Checkable Now in UI Preview]` — Clicking `Export Report (CSV)` when 0 revenue rows match shows an info toast instead of downloading an empty broken file.
17. `SA-MOD-17` `[Checkable Now in UI Preview]` — Marking all Billing Notifications as read removes the red unread dot from the Bell icon and displays `All read`.
18. `SA-MOD-18` `[Check Later on Full Backend/RLS/Server Guards]` — Email provider outage during school creation or automated reminders logs a retryable delivery failure without corrupting school billing state.

### Boundary & Overflow Cases
19. `SA-MOD-19` `[Checkable Now in UI Preview]` — **Zero Y-Axis Overlap:** Revenue bar & line charts render compact ticks (`40k`, `80k`, `120k`) with full PKR tooltips and zero left-edge clipping.
20. `SA-MOD-20` `[Checkable Now in UI Preview]` — **Bell Notification Scroll Cap:** Billing Bell dropdown displays at most 4 notifications (`max-height: 268px`) and scrolls smoothly when 5+ alerts exist while keeping header pinned.
21. `SA-MOD-21` `[Checkable Now in UI Preview]` — **Full Responsiveness (`1280px`, `768px`, `360px`):** All `.sg-grid-3`, `.sg-grid-2`, `.sg-ft-layout`, `.sg-life-grid`, and `.table-wrap` sections stack or scroll cleanly with zero horizontal page overflow.
22. `SA-MOD-22` `[Checkable Now in UI Preview]` — **3–5 Sample Record Cap & Brand Lock:** Demo tables stay concise (`<= 5` visible rows) and zero `CampusGrid` / `campusgrid.app` strings appear anywhere.

### Role Permission & Account Settings Boundaries
23. `SA-MOD-23` `[Checkable Now in UI Preview]` — Super Admin topbar contains zero demo role-switcher dropdowns, zero theme color picker, and zero global search clutter; Account Settings updates only personal profile fields.
24. `SA-MOD-24` `[Check Later on Full Backend/RLS/Server Guards]` — Non-Super-Admin JWTs (`Executive Principal`, `School Admin`, `Accountant`, `Teacher`, `Parent / Student`) receive `403 Forbidden` on all `/super-admin/*` routes and plan/billing mutation endpoints.
25. `SA-MOD-25` `[Check Later on Full Backend/RLS/Server Guards]` — Updating Super Admin Account Settings cannot escalate or alter tenant `school_id` / `campus_id` assignments.

### Cross-Campus Isolation (`school_id` + `campus_id` + RLS)
26. `SA-MOD-26` `[Checkable Now in UI Preview]` — Per-campus toggle changes in `Feature Toggles` (`Campus 1` vs `Campus 2` vs `Campus 3`) scope strictly to the selected `campus_id` without altering sibling campuses.
27. `SA-MOD-27` `[Check Later on Full Backend/RLS/Server Guards]` — Multi-campus school registration creates isolated `campus_id` records with PostgreSQL RLS policies preventing cross-campus read/write/delete.
28. `SA-MOD-28` `[Check Later on Full Backend/RLS/Server Guards]` — Restoring or soft-deleting a school affects only records matching its `school_id` with zero impact on other schools.

### Post-Grace Lockout, 15-Day Trial Expiry & `ON/OFF` Toggles
29. `SA-MOD-29` `[Checkable Now in UI Preview]` — `Feature Toggles` respects plan locks (`Starter` vs `Growth` vs `Enterprise`) and updates immediately when `Plans & Pricing` includes/excludes a module.
30. `SA-MOD-30` `[Check Later on Full Backend/RLS/Server Guards]` — When a `15-Day Free Trial` expires without a paid plan purchase, all active school sessions are immediately signed out, app routes return locked, and sign-in is blocked until a plan is purchased.
31. `SA-MOD-31` `[Check Later on Full Backend/RLS/Server Guards]` — When grace period ends, `Blur Mode Lockout` blurs UI + blocks all API mutations, while `Force Sign-Out & Block` revokes active sessions and rejects new logins until payment is confirmed.

### Regression Lock Cases (`BUG-009`–`BUG-013`)
32. `SA-MOD-32` `[Checkable Now in UI Preview]` — Regression lock for `BUG-009`: Mobile bottom nav `BNAV.superadmin` includes `sa-overview`, `sa-revenue`, and `sa-schools`.
33. `SA-MOD-33` `[Checkable Now in UI Preview]` — Regression lock for `BUG-010`: `Schools & Billing` status filter includes a `Trial` (`15-Day Trial`) pill alongside `All`, `Active`, `Grace`, `Locked`.
34. `SA-MOD-34` `[Checkable Now in UI Preview]` — Regression lock for `BUG-011`: `Schools & Billing` subtitle reflects First-Payment Anniversary billing instead of fixed calendar day (`invoices on the 1st`).
35. `SA-MOD-35` `[Checkable Now in UI Preview]` — Regression lock for `BUG-012`: `Deleted Schools` includes relevant Plan and `Purging ≤ 7 Days` filters.
36. `SA-MOD-36` `[Checkable Now in UI Preview]` — Regression lock for `BUG-013`: No `Demo Tenant` chip appears on production school rows in `Schools & Billing`.

### Full Responsiveness Matrix (Desktop `1280px+` · Tablet `768px–960px` · Mobile `360px–640px`)
37. `SA-MOD-37` `[Checkable Now in UI Preview]` — **Mobile (`360px–640px`) Shell & Topbar:** Sidebar collapses cleanly into slide-over drawer, topbar items (Brand, Bell, Profile) do not wrap or clip, and Billing Bell / Profile dropdowns stay inside viewport bounds.
38. `SA-MOD-38` `[Checkable Now in UI Preview]` — **Mobile (`360px–640px`) Grids & Marquee:** 1-Week Expiry Alert marquee stacks badge above track without overflow; 4 KPI cards, 3-column Plans cards, 2-column Billing/Email inputs, and 3-step Lockout lifecycle stack cleanly to 1 column.
39. `SA-MOD-39` `[Checkable Now in UI Preview]` — **Tablet (`768px–960px`) Charts & Feature Toggles:** `Feature Toggles` switches cleanly to mobile school dropdown + full-width module tiles; Overview and Revenue charts scale proportionally with zero Y-axis clipping.
40. `SA-MOD-40` `[Checkable Now in UI Preview]` — **Touch-Scrollable Tables & Drawers:** All data tables (`Subscriptions Ending Within 7 Days`, `Revenue Ledger`, `Schools & Billing`, `Deleted Schools`) scroll horizontally inside `.table-wrap` without causing body overflow, and `Add School` / `Account Settings` inputs remain full-width and tappable.

### Final Sign-Off Scenarios (`SA-MOD-41`–`SA-MOD-45`)
41. `SA-MOD-41` `[Checkable Now in UI Preview]` — **How To Use Role-Targeted Video Upload (`MP4/WebM/MOV`) & Zero Progress Bars:** Uploading a local video in `+ Add Video Guide` plays natively inside `<video controls>` for the selected role tab, and zero `Watched` badges or video progress bars appear.
42. `SA-MOD-42` `[Checkable Now in UI Preview]` — **Background-Only Color & Locked Typography Standard:** Locked font families and high-contrast text colors remain invariant across all Super Admin screens while school background-only 3–4 presets + custom picker stay isolated to school/campus theming.
43. `SA-MOD-43` `[Checkable Now in UI Preview]` — **First-Payment Anniversary & Automated Email Templates:** Sender/Reply-To emails and all 4 editable templates (`2 days before due`, `On due date`, `Daily in grace`, `On Lockout`) persist cleanly on `Save Billing Rules`.
44. `SA-MOD-44` `[Checkable Now in UI Preview]` — **Plain-English Deleted Schools & Restore Flow:** `Deleted Schools` displays plain-English labels (`Deleting forever soon`, `Time Left To Restore`, `Monthly value (PKR)`), filters by Plan, and restores a deleted school back to `Schools & Billing`.
45. `SA-MOD-45` `[Check Later on Full Backend/RLS/Server Guards]` — **End-to-End Multi-Campus Slug & RLS Lock:** Registering a multi-campus school (`ilmchain.com/[schoolSlug]/[campusSlug]` across `Campus 1, 2, 3`) provisions isolated `campus_id` rows with PostgreSQL RLS blocking any cross-campus read, update, overwrite, or delete.
46. `SA-MOD-46` `[Checkable Now in UI Preview]` — **School Detail Drawer & Status Change Modal (Sub-View 7):** Clicking a school row opens full school details, campus list, invoice ledger, and status-change confirmation modal (`Active` / `Grace Period` / `Read-Only Lockout`).
47. `SA-MOD-47` `[Checkable Now in UI Preview]` — **Delete School & Delete Forever Compact Yes/No Confirmation Popup (Sub-View 7 & Page 11):** Clicking Delete opens a compact centered `420px` popup (`Are you sure you want to delete <School>?` with `No` / `Yes, Delete` buttons — no type-to-confirm input), then soft-deletes into `Deleted Schools` with 30-day restore retention.
48. `SA-MOD-48` `[Checkable Now in UI Preview]` — **Per-School Grace Exception Modal (Page 10):** Adding/editing a school-specific grace exception updates that school's grace window without altering global platform defaults.
49. `SA-MOD-49` `[Check Later on Full Backend/RLS/Server Guards]` — **Profile Dropdown Logout Session Revocation (Sub-View 14):** Clicking `Logout` inside `#profile-menu` invalidates the Super Admin server session and redirects to `ilmchain.com/login`.

### Super Admin Enhancements & Regression Locks (`SA-MOD-50`–`SA-MOD-60`, Added 2026-12-13)
50. `SA-MOD-50` `[Checkable Now + Full Backend]` — **School Joining Date Logged & Displayed:** Creating a school stamps `createdAt` (`YYYY-MM-DD`), displays it in the **Joining Date** column of `Schools & Billing`, inside the School Drawer's Subscription details, and in `schools.csv` export.
51. `SA-MOD-51` `[Checkable Now + Full Backend]` — **Add/Edit School Logo Upload & Address:** Both `Add School` and `Edit School` drawers include `School Address` and `School Logo` upload (compressed via `school-logo` preset); uploaded logos render cleanly scaled inside `34×34` table/drawer crests (`object-fit: contain`) without overflowing to full image size.
52. `SA-MOD-52` `[Checkable Now in UI Preview]` — **Full-Name Subdomain Auto-Fill:** Entering a school name (e.g., `Greenfield Grammar School`) auto-fills the subdomain with the full slugified name (`greenfield-grammar-school`, 3–48 chars) without stripping words like `school` or `grammar`.
53. `SA-MOD-53` `[Checkable Now in UI Preview]` — **Onboarding Email Only (No Credentials Card):** Submitting `Add School` closes the drawer, flashes the new row, and sends the onboarding email (thank-you note + Principal/Admin credentials in `Arial, Helvetica, sans-serif`) without opening a credentials card popup.
54. `SA-MOD-54` `[Checkable Now in UI Preview]` — **Revenue & Growth Single Month/Year Calendar Filter:** Toolbar has a single calendar filter showing `"Select month & year"` placeholder (never native `----`); clicking opens a Month & Year popover to filter KPIs, chart, report, and ledger to any month of any year, cleared via `×` or `Reset Filters`.
55. `SA-MOD-55` `[Checkable Now in UI Preview]` — **Overview Renew / Bill Row Highlight:** Clicking `Renew / Bill` on a school in `Subscriptions Ending Within 7 Days` navigates to `/super-admin/schools?highlight=<id>`, clears active filters, scrolls to the row, and highlights that school.
56. `SA-MOD-56` `[Checkable Now in UI Preview]` — **Edit School Billing Status & Compact Yes/No Confirm:** `Edit School` includes selectable Billing Status cards (`15-Day Trial`, `Active`, `Grace Period`, `Read-Only Lockout` + Lockout Behaviour toggle when `Locked`); changing billing status from either the Billing tab or Edit School opens a compact centered Yes/No confirmation popup (`Are you sure...`, not a drawer).
57. `SA-MOD-57` `[Checkable Now + Full Backend]` — **Billing Status Change Email to Principal:** Confirming a billing status change automatically sends a standard-font notification email to `school.principalEmail` via `/api/super-admin/billing-status-email`.
58. `SA-MOD-58` `[Checkable Now + Full Backend]` — **Delete Campus Button & Guard:** Each campus row on the `Campuses` tab shows a Delete button that opens a compact Yes/No confirmation popup and removes the campus (`DELETE /api/super-admin/schools/[id]/campuses`); disabled when only 1 campus remains.
59. `SA-MOD-59` `[Checkable Now in UI Preview]` — **Centered Feature Tile Icons:** Feature icons on `Plans & Pricing` and `Feature Toggles` (`.sg-ft-info > .h-ic`) are centered inside their tiles and vertically aligned with the feature title and description.
60. `SA-MOD-60` `[Checkable Now in UI Preview]` — **Full-Height Left Sidebar (All Roles):** `.sidebar` extends to `bottom: 0` across all 6 role layouts with zero bottom gap.

---

## 5. Module QA Matrix — Branded School & Campus Login Pages (`/[schoolSlug]/login` & `/[schoolSlug]/[campusSlug]/login`)
- **Audited Against:** `reference/ilmchain-claude-mockup.html`, `ILMCHAIN_BIBLE.md`, `skills/ui-design-standards.md`, `design-preview/index.html`
- **UI Elements Audited:** `25` (zero omissions) — Branded Login Card (`18`: backdrop, `420px` card, navy header, school logo/monogram crest `BA`, school name `Beaconwood Academy`, `Session 2026–27`, campus badge, heading, subtitle, Email label + input, Password label + input, inline `Show`/`Hide` button, `Keep me signed in` checkbox + label, `Sign In` button, `Powered by Ilmchain` footer, `#toasts` z-index 150) + Live Preview Switcher & Executive Principal Sync Controls (`7`: campus slug selector, 4 curated background presets, custom background color picker, School Logo Upload, Reset To Crest, Account Settings background presets/picker, Logout button inside Profile).
- **Total QA Cases:** `26` (`16` `[Checkable Now in UI Preview]` · `10` `[Check Later on Full Backend/RLS/Server Guards]`)

### Positive Flows & Live Sync
1. `SL-LOG-01` `[Checkable Now in UI Preview]` — **Authentic School Branding:** `/beacons/login` displays school crest/logo, full school name (`Beaconwood Academy`), `Session 2026–27`, `All Campuses` badge, and subtle `Powered by Ilmchain` footer only.
2. `SL-LOG-02` `[Checkable Now in UI Preview]` — **Campus Slug Badge Sync:** Switching to `campus-1`, `campus-2`, or `campus-3` updates the header badge (`Campus 1`, `Campus 2`, `Campus 3`) cleanly without breaking layout.
3. `SL-LOG-03` `[Checkable Now in UI Preview]` — **School Logo Upload & Monogram Fallback:** Uploading a logo in Executive Principal **Account Settings** replaces the monogram crest (`BA`) on the branded login page; clicking `Reset To Crest` cleanly restores the `BA` monogram fallback.
4. `SL-LOG-04` `[Checkable Now in UI Preview]` — **Synced Background-Only Theme (4 Presets + Custom Picker):** Selecting `Slate Mist`, `Warm Ivory`, `Cool Sage`, `Soft Sky`, or any custom hex color in Executive Principal Profile or the login preview bar updates `--bg` background surfaces ONLY, while keeping card surface `#FFFFFF`, font family, font weights, and `#0F172A`/`#475569` text contrast strictly locked.
5. `SL-LOG-05` `[Checkable Now in UI Preview]` — **Direct Sign-In & Role Routing:** Valid sign-in (`principal@beacons.edu` + password) routes directly to the **Executive Principal Overview Dashboard (`gp-overview`)** with welcome toast; `Enter` key in Email/Password also submits.
6. `SL-LOG-06` `[Checkable Now in UI Preview]` — **Logout Inside Profile:** Clicking **Logout** inside Executive Principal's **Account Settings** or top-right dropdown resets the password field to masked `type="password"` (`Show`) and returns directly to `ilmchain.com/beacons/login` (or `ilmchain.com/beacons/[campusSlug]/login`) preserving the synced school logo and background color.
7. `SL-LOG-07` `[Check Later on Full Backend/RLS/Server Guards]` — Authenticated sign-in at `/[schoolSlug]/login` or `/[schoolSlug]/[campusSlug]/login` resolves each user's role (`Executive Principal`, `School Admin`, `Accountant`, `Teacher`, `Parent / Student`) server-side and redirects directly to their matching dashboard.
8. `SL-LOG-08` `[Check Later on Full Backend/RLS/Server Guards]` — School logo and background hex saved by Executive Principal persist in Supabase (`schools.logo_url`, `schools.bg_color`) and load SSR on `/[schoolSlug]/login` and `/[schoolSlug]/[campusSlug]/login` without flash of unstyled content.

### Negative / Invalid Inputs & Error States
9. `SL-LOG-09` `[Checkable Now in UI Preview]` — Empty Email Address blocks sign-in and shows visible error toast (`Email address is required.`) above the login screen (`z-index: 150`).
10. `SL-LOG-10` `[Checkable Now in UI Preview]` — Malformed Email (missing `@` or domain) blocks sign-in and shows `Enter a valid email address.`.
11. `SL-LOG-11` `[Checkable Now in UI Preview]` — Empty Password blocks sign-in and shows `Password is required.`.
12. `SL-LOG-12` `[Checkable Now in UI Preview]` — Password `Show`/`Hide` toggles `type="text"`/`type="password"` and updates `aria-label` (`Show password`/`Hide password`).
13. `SL-LOG-13` `[Check Later on Full Backend/RLS/Server Guards]` — Unknown `[schoolSlug]` or `[campusSlug]` renders a clean `School Portal Not Found` 404 without leaking other tenant slugs.
14. `SL-LOG-14` `[Check Later on Full Backend/RLS/Server Guards]` — Wrong credentials return generic `Invalid email or password` with rate limiting (no account enumeration).

### Boundary, Overflow & Full Responsiveness (`1280px+`, `768px–960px`, `360px–640px`)
15. `SL-LOG-15` `[Checkable Now in UI Preview]` — **Extreme Custom Background Contrast Safety:** Even if a very dark (e.g. `#111827`) or bright custom color is picked in the custom background picker, the white login card (`#FFFFFF`) and locked text colors (`#0F172A`, `#475569`) maintain full WCAG AAA contrast.
16. `SL-LOG-16` `[Checkable Now in UI Preview]` — **Long School Name Truncation:** Long school names truncate cleanly with ellipsis inside the navy header without pushing the campus badge off-card.
17. `SL-LOG-17` `[Checkable Now in UI Preview]` — **Mobile (`360px–640px`) & Tablet (`768px–960px`) Layout:** Login card, inputs, `Sign In` button, and preview bar wrap cleanly with zero horizontal overflow; Account Settings 2-column grid stacks cleanly to 1 column on mobile.
18. `SL-LOG-18` `[Checkable Now in UI Preview]` — **Long Password Padding:** 64+ character passwords do not overlap the inline `Show`/`Hide` button.

### Role Boundaries & Cross-Campus Isolation (`Campus 1, 2, 3` + `school_id` + `campus_id` + RLS)
19. `SL-LOG-19` `[Check Later on Full Backend/RLS/Server Guards]` — **Unique Email Enforcement & Auto-Campus Routing:** Attempting to register a duplicate email anywhere in a school/campus or platform is strictly rejected (`409 Conflict` / DB unique constraint), so every email unambiguously routes on login to its exact assigned `school_id`, `campus_id`, and `role` without requiring any campus dropdown.
20. `SL-LOG-20` `[Check Later on Full Backend/RLS/Server Guards]` — **Cross-Campus Credential Block (`Campus 1, 2, 3`):** A `Campus 1` `School Admin`, `Accountant`, `Teacher`, or `Parent / Student` cannot sign into `Campus 2` or `Campus 3`, and PostgreSQL RLS enforces `school_id` + `campus_id` on every subsequent query/mutation.
21. `SL-LOG-21` `[Check Later on Full Backend/RLS/Server Guards]` — **Profile Self-Edit Immutability:** Updating personal profile or school logo/background cannot alter `role`, `school_id`, or `campus_id`.
22. `SL-LOG-22` `[Check Later on Full Backend/RLS/Server Guards]` — **Non-Executive Theme Guard:** Only `Executive Principal` / `School Admin` can modify school logo and background-only color scheme; `Accountant`, `Teacher`, and `Parent / Student` receive `403` on branding endpoints.

### Billing States, `15-Day Trial` Expiry, Post-Grace Lockout & `ON/OFF` Toggles
23. `SL-LOG-23` `[Checkable Now in UI Preview]` — **No Role-Switcher Clutter:** Branded login and Executive Principal topbar contain zero demo role-switcher dropdowns.
24. `SL-LOG-24` `[Check Later on Full Backend/RLS/Server Guards]` — **`15-Day Free Trial` Expiry Block:** Once a school's 15-day trial expires without purchasing a plan, active users are signed out and login at `/[schoolSlug]/login` or `/[schoolSlug]/[campusSlug]/login` is strictly blocked with a plan-purchase notice.
25. `SL-LOG-25` `[Check Later on Full Backend/RLS/Server Guards]` — **Post-Grace Lockout Modes:** Under `Force Sign-Out & Block`, login is blocked and active sessions are revoked; under `Blur Mode Lockout`, app renders blurred behind the lockout overlay with all mutations blocked server-side.
26. `SL-LOG-26` `[Check Later on Full Backend/RLS/Server Guards]` — **`Parent Portal` `ON/OFF` Toggle:** When Super Admin toggles `Parent Portal` `OFF`, `Parent / Student` sign-in at `/[schoolSlug]/[campusSlug]/login` is blocked gracefully with a portal-unavailable notice.

---

## 6. Module QA Matrix — Executive Principal Module (All 8 Surfaces)
- **Audited Against:** `reference/ilmchain-claude-mockup.html`, `ILMCHAIN_BIBLE.md`, `skills/ui-design-standards.md`, `skills/domain-workflows.md`, `design-preview/index.html`
- **UI Elements Audited:** `122` across Topbar/Sidebar (`12`), Executive Overview (`19`), 3-Level Campus Selector (`34`), Staff Directory (`8`), Fees & Expenses (`14`), Attendance & Issues + Issue Details Drawer (`15`), Announcements (`8`), and How to Use + Account Settings/School Branding (`12`) — zero omissions.
- **Total QA Cases:** `34` (`24` `[Checkable Now in UI Preview]` · `10` `[Check Later on Full Backend/RLS/Server Guards]`)

### Positive Flows & Executive Workflows
1. `EP-MOD-01` `[Checkable Now in UI Preview]` — **Executive Overview (`gp-overview`):** Displays Session Switcher (`2026–27` default), `+ New Announcement` CTA, 8 symmetrical clickable KPI cards (2 rows of 4), 3 Ilmchain charts (`Dec 2026 Fee Revenue`, `Term Attendance`, `Expenses OpEx & CapEx`), **Campus Performance Ranking** (`Top` vs `Lagging`), and school org chart starting at Executive Principal (no Super Admin node).
2. `EP-MOD-02` `[Checkable Now in UI Preview]` — **Direct KPI Card Routing:** Every Overview KPI card navigates cleanly to its matching dedicated page (`Campus Selector`, `Staff Directory`, `Fees & Expenses`, `Attendance & Issues`).
3. `EP-MOD-03` `[Checkable Now in UI Preview]` — **3-Level Campus Selector (`gp-campus`):** Level 1 (`All Campuses Directory`) displays 4 clickable summary KPI cards + optimized scalable campus list (`Search campus`, Performance & Status filters); clicking `Explore →` opens Level 2 (`Campus Overview` with `Edit Campus Info`, `+ Add Staff`, `Manage Staff`, 6 clickable KPI cards, and 2 campus-specific charts); clicking any card opens its dedicated Level 3 sub-page (`Students`, `Staff`, `Revenue`, `Expenses`, `Attendance`, `Results & Issues`) with `← Back To [Campus] Overview`.
4. `EP-MOD-04` `[Checkable Now in UI Preview]` — **Edit Campus Info & Campus Staff CRUD:** `Edit Campus Info` updates campus name, code, area, email, phone, status, and School Admin (selected via dropdown); `[Campus] · Campus Staff` supports Search, Role filter, `+ Add Staff`, inline Role dropdown (`School Admin`, `Accountant`, `Teacher`), `Edit`, and `Delete` without demo locks.
5. `EP-MOD-05` `[Checkable Now in UI Preview]` — **Class → Student Progress, Siblings, Diary & Online Classes:** Clicking a class row filters its students (Attendance %, Result Avg %, Fee Status, `2 Siblings` badge, `At Risk`/`On Track` filter); `Attendance, Diary & Online Classes` displays daily homework compliance and Zoom/Google Meet auto-attendance logs.
6. `EP-MOD-06` `[Checkable Now in UI Preview]` — **Fees, Specific Month Filter & `+ Add Expense` (`gp-finance`):** `<input type="month">` filters revenue & expenses for any specific month alongside Campus & OpEx/CapEx filters; `+ Add Expense` records a new OpEx/CapEx expense in PKR to the selected campus and updates KPIs/charts live; displays **Fee Defaulters & Parent SMS Reminders**.
7. `EP-MOD-07` `[Checkable Now in UI Preview]` — **Issues Center & Issue Details Drawer (`gp-ops`):** 4 category tabs (`All Issues`, `Students / Parents`, `Staff / Teachers`, `To Executive`) + Search, Campus & Status filters; clicking any row opens the **Issue Details Drawer** showing `Reported By`, `Role`, exact `Category` (`Complaint`/`Suggestion`/`Feedback`), `Campus`, clean `Issue Detail` only, `Update Issue Status`, `Executive Principal Response`, and email notify toggle.
8. `EP-MOD-08` `[Checkable Now in UI Preview]` — **Dedicated Announcements (`gp-notices`):** `+ New Announcement` broadcasts to `All Campuses` or a specific campus with automatic email notification toggle (`Email Sent` badge) and Scope filter.
9. `EP-MOD-09` `[Checkable Now in UI Preview]` — **School Logo, Login Header/Button Accent Sync & Logout:** Uploading a school logo or choosing any of the 4 presets (`Classic Navy`, `Royal Emerald`, `Oxford Crimson`, `Deep Indigo`) or custom color in `Account Settings` syncs live to `ilmchain.com/beacons/login` header + `Sign In` button while keeping the Ilmchain backdrop and locked typography intact; Logout returns cleanly to `ilmchain.com/beacons/login`.

### Negative / Invalid Inputs, Empty & Error States
10. `EP-MOD-10` `[Checkable Now in UI Preview]` — **Add Expense Validation:** Submitting `0`, negative, or blank PKR amount blocks save with an error toast.
11. `EP-MOD-11` `[Checkable Now in UI Preview]` — **Edit Campus Info & Staff Validation:** Blank campus name/code, blank staff name/email, invalid email format, or duplicate staff email blocks save with an error message.
12. `EP-MOD-12` `[Checkable Now in UI Preview]` — **Issue Response & Announcement Validation:** Empty executive response or blank announcement title blocks submit with an error toast.
13. `EP-MOD-13` `[Checkable Now in UI Preview]` — **Zero-Match Filter Empty States:** Filtering campuses, students, staff, expenses, issues, or announcements to zero results renders a clean empty-row message without layout breakage.
14. `EP-MOD-14` `[Checkable Now in UI Preview]` — **Feature-Off Empty State:** When a module (e.g., `Fees`, `Expenses`, `Online Classes`) is toggled `OFF` for a campus, a clean unavailable notice renders instead of broken tables.

### Boundary, Overflow & Full Responsiveness (`1280px+` Desktop · `768px–960px` Tablet · `360px–640px` Mobile)
15. `EP-MOD-15` `[Checkable Now in UI Preview]` — **20+ Campuses Scalability:** Optimized Campus List table + Search + Performance/Status filters + Level 2 Campus Switcher dropdown handle 20–100+ campuses cleanly without overflowing chips.
16. `EP-MOD-16` `[Checkable Now in UI Preview]` — **Compact Y-Axis Ticks & 3–5 Record Cap:** All PKR charts use compact `k` Y-axis ticks (zero left-edge clipping) and demo tables respect concise row counts.
17. `EP-MOD-17` `[Checkable Now in UI Preview]` — **Mobile (`360px–640px`) Shell, Grids & Drawers:** 8-card Overview grid, 6-card Campus grid, 3-chart row, 2-chart rows, filter toolbars, Account Settings 2-col layout, and Issue Details / Add Staff drawers stack cleanly with zero horizontal page overflow.
18. `EP-MOD-18` `[Checkable Now in UI Preview]` — **Tablet (`768px–960px`) & Touch-Scrollable Tables:** All `.table-wrap` tables (Campuses, Classes, Students, Staff, Expenses, Issues, Announcements) scroll smoothly horizontally on narrow screens without clipping action buttons.
19. `EP-MOD-19` `[Checkable Now in UI Preview]` — **Zero Demo Clutter on Topbar & How to Use:** Topbar has zero role-switcher dropdowns; `How to Use` has zero `Watched` badges or video progress bars.
20. `EP-MOD-20` `[Checkable Now in UI Preview]` — **Locked Typography & Contrast Invariant:** Changing school logo or portal header/button accent color never alters body font family (`Plus Jakarta Sans`/`Inter`) or locked text contrast (`#0F172A`/`#475569`).

### Regression Lock Cases (`BUG-014`–`BUG-017`)
21. `EP-MOD-21` `[Checkable Now in UI Preview]` — Regression lock for `BUG-014`: Remove residual `Demo Login` chip and `Campus Admin` label in global `Staff Directory` (`gp-staff`) in favor of `School Admin`.
22. `EP-MOD-22` `[Checkable Now in UI Preview]` — Regression lock for `BUG-015`: Hide `+ Add Video Guide` on Executive Principal `How to Use` (`gp-guides`) so only Super Admin publishes role walkthrough videos.
23. `EP-MOD-23` `[Checkable Now in UI Preview]` — Regression lock for `BUG-016`: Clicking `Campus Selector` in the left sidebar resets `ui.gpCampusOpen = false` and `ui.gpCampusSub = null` cleanly back to Level 1 (`All Campuses Directory`).
24. `EP-MOD-24` `[Checkable Now in UI Preview]` — Regression lock for `BUG-017`: Upgrade Executive Principal Bell Notifications to match the 4-item scrollable dropdown with individual `Read` and `Mark All Read` controls.

### Backend, RLS Isolation, Unique Email, Billing Lockout & `ON/OFF` Guards
25. `EP-MOD-25` `[Check Later on Full Backend/RLS/Server Guards]` — **Unique Email Constraint Across School & Platform:** Creating/updating staff with a duplicate email returns `409 Conflict` so email-based auto-campus login remains unambiguous.
26. `EP-MOD-26` `[Check Later on Full Backend/RLS/Server Guards]` — **Tenant Isolation (`school_id` + RLS):** Executive Principal of `school_id = A` can never read, update, or delete campuses, staff, expenses, issues, or announcements of `school_id = B`.
27. `EP-MOD-27` `[Check Later on Full Backend/RLS/Server Guards]` — **Per-Campus Isolation (`Campus 1, 2, 3` + `campus_id` + RLS):** Staff CRUD, `Edit Campus Info`, `+ Add Expense`, and `Issue Reply` inside `Campus 1` validate `campus_id = campus-1` server-side and never affect `Campus 2` or `Campus 3`.
28. `EP-MOD-28` `[Check Later on Full Backend/RLS/Server Guards]` — **Session Isolation (`2026–27` vs `2025–26`):** Switching academic session filters enrollment, attendance, fee collections, expenses, and results strictly by `session_id`.
29. `EP-MOD-29` `[Check Later on Full Backend/RLS/Server Guards]` — **Executive Role Boundary:** Executive Principal can manage campuses, staff roles, expenses, issue responses, and announcements, while routine student voucher generation and teacher daily attendance remain scoped to Accountant/Teacher workflows.
30. `EP-MOD-30` `[Check Later on Full Backend/RLS/Server Guards]` — **Billing States (`Grace Period` vs. Post-Grace Lockout):** Under `Grace Period`, amber banner displays with full access; under `Blur Mode Lockout` or `Force Sign-Out & Block`, all mutations (`Edit Campus`, `Staff CRUD`, `Add Expense`, `Issue Reply`, `New Announcement`) are rejected server-side (`403`).
31. `EP-MOD-31` `[Check Later on Full Backend/RLS/Server Guards]` — **`15-Day Free Trial` Expiry:** On expiry without plan purchase, active Executive Principal sessions are signed out and login is blocked until a paid plan is purchased.
32. `EP-MOD-32` `[Check Later on Full Backend/RLS/Server Guards]` — **`ON/OFF` Feature Toggles:** Disabling `Online Classes`, `Expenses`, `PTMs`, or `Test Reports` hides those sections in UI and blocks API access server-side.
33. `EP-MOD-33` `[Check Later on Full Backend/RLS/Server Guards]` — **Email Delivery For Announcements & Issue Replies:** Publishing an announcement or responding to an issue with email notification checked dispatches transactional emails to the targeted campus audience and logs delivery status.
34. `EP-MOD-34` `[Check Later on Full Backend/RLS/Server Guards]` — **Branding Persistence:** Uploaded school logo and header/`Sign In` button hex persist in PostgreSQL (`schools.logo_url`, `schools.accent_color`) and sync immediately to `ilmchain.com/[schoolSlug]/login`.

---

## 7. Module QA Matrix — School Admin Module (All 12 Surfaces + Modals/Drawers)
- **Audited Against:** `reference/ilmchain-claude-mockup.html`, `ILMCHAIN_BIBLE.md`, `skills/ui-design-standards.md`, `skills/domain-workflows.md`, `design-preview/index.html`
- **UI Elements Audited:** `192` across Topbar/Sidebar/Mobile Nav/Profile (`14`), Overview & Session (`16`), School Setup (`22`), Students & Admissions (`20`), Sibling Links (`12`), Online Classes & History (`18`), Master Test Schedule (`18`), Test Reports (`16`), Parent-Teacher Meetings (`12`), Operational Reports (`12`), Expenses & Assets (`14`), Complaints & Feedback + Issue Details Drawer (`12`), and How to Use (`6`) — zero omissions.
- **Total QA Cases:** `38` (`28` `[Checkable Now in UI Preview]` · `10` `[Check Later on Full Backend/RLS/Server Guards]`)

### Positive Flows & Campus Operations
1. `ADM-MOD-01` `[Checkable Now in UI Preview]` — **Overview & Session (`ad-overview`):** Displays dynamic greeting (`Good morning/afternoon/evening, Dr. Karim`), campus summary, date/week/term line, `School Setup` & `+ Admit Student` actions, symmetrical 3×2 clickable KPI grid (`.ad-kpi-grid`), balanced 2-col analytics (`Enrolment by section` + `Spending by month` in PKR), and balanced 2-col daily ops (`Needs attention today` + `Upcoming school calendar`), with Term Progress excluded.
2. `ADM-MOD-02` `[Checkable Now in UI Preview]` — **School Setup (`ad-setup`) Clean Alignment:** Displays balanced 2-col top row (`Campus Profile & Academic Session` + `School Calendar`), full-width `Classes & Sections`, and full-width `Staff & Role Assignments` with zero redundant summary strip or duplicate header buttons.
3. `ADM-MOD-03` `[Checkable Now in UI Preview]` — **Self-Role Immutability & Last Active Admin Lock (`ad-setup`):** Editing own School Admin account (`Dr. Nadia Karim`) or the sole active School Admin locks the Role cards and Status dropdown with a `Locked` badge and blocks self-demotion, deactivation, or deletion in `save-staff` and `del-staff`.
4. `ADM-MOD-04` `[Checkable Now in UI Preview]` — **Accountant-Fallback Monthly Class Fee Setup (`ad-setup`):** When an active Accountant is on staff, `Monthly fee (PKR)` displays read-only (`Set by Accountant`); when no active Accountant exists (or `Accountant` role is OFF), `Edit Fee` automatically unlocks on every class row AND `Monthly Fee Setup (PKR)` fields appear directly inside `Add / Edit Section`.
5. `ADM-MOD-05` `[Checkable Now in UI Preview]` — **Students & Admissions (`ad-students`) Filters, Class-Preserving KPIs & Exports:** Supports Class pills, Gender, Fee Status, Attendance Band, Admission (`All`/`This Month`/`This Session`), `Select Month` picker (populates bold formatted month on select, shows `Select Month` when empty), Scholarship, Search, `Clear filters`, `CSV` & `PDF` exports, and 4 clickable KPI cards that preserve the selected class filter.
6. `ADM-MOD-06` `[Checkable Now in UI Preview]` — **Sibling Links (`ad-siblings`):** Displays 4 clickable KPI cards, `Needs review` auto-suggestions, family search, family cards, and `Link siblings` drawer.
7. `ADM-MOD-07` `[Checkable Now in UI Preview]` — **Online Classes & History (`ad-online` — View-Only Monitoring):** Displays `View only · scheduled by Teachers` badge (zero `+ Schedule online class` or `Cancel class` actions for School Admin), `CSV` & `PDF` exports, 4 clickable KPI cards, minimalist `Live Now` spotlight cards, `All / Live / Scheduled / History` tabs, Class/Teacher/`Select Date`/Platform/Search/Reset filters, and `Monitor` drawer with auto-attendance logs.
8. `ADM-MOD-08` `[Checkable Now in UI Preview]` — **Master Test Schedule (`ad-tests`):** Displays `CSV` & `PDF` exports, `+ Schedule test`, 4 clickable KPI cards, `Overlaps to review` clash banner, aligned 2-row toolbar (`Week`/`List` + `Class`/`Subject`/`Type`/`Teacher`/`Select Date`/`Search`/`Reset`), and clickable test drawer.
9. `ADM-MOD-09` `[Checkable Now in UI Preview]` — **Test Reports (`ad-test-reports`):** Displays `Export CSV` & `Export PDF`, `By Test` / `By Subject` / `Student Trend` tabs, 4 clickable KPI cards, full-width `Select marked test` card grid, balanced 2-col `Score Distribution` + `Student Results Ranking`, and cleanly aligned `Student Trend` header card.
10. `ADM-MOD-10` `[Checkable Now in UI Preview]` — **Parent-Teacher Meetings (`ad-ptm`):** Displays `+ Schedule PTM`, 4 clickable KPI cards, Next Meeting card, Status tabs (`All`/`Upcoming`/`Completed`/`Cancelled`), Class & Search filters, and center-aligned table.
11. `ADM-MOD-11` `[Checkable Now in UI Preview]` — **Operational Reports (`ad-reports`) & Expenses/Assets (`ad-expenses`) Any-Month Filter + CSV/PDF:** Both screens support quick pills + `Select Month` picker for ANY month/year (populating selected month visibly), full `CSV` & `PDF` exports per card and page-wide, and clickable KPI cards on Expenses (`OpEx`, `CapEx`, `Total spend`, `All months`).
12. `ADM-MOD-12` `[Checkable Now in UI Preview]` — **Minimalist Complaints & Feedback (`ad-complaints`) + Issue Details Drawer:** Displays `CSV` & `PDF` exports, 4 clickable KPI cards, Status/Role/Category/Search/Reset toolbar, center-aligned table, and `Issue Details Drawer` (`Reported By`, `Role`, exact `Category` `Complaint`/`Suggestion`/`Feedback`, `Campus`, `Date`, `Status`, clean `Issue Detail`, previous replies, `Update Issue Status`, `School Admin Response`, `Save & Update`).
13. `ADM-MOD-13` `[Checkable Now in UI Preview]` — **Stable Sidebar Highlight & Account Settings / Logout:** Clicking any record, filter, or KPI card on the active page keeps the left sidebar highlight completely stable (zero flicker/re-animation); Profile dropdown opens Account Settings & Logout cleanly back to `ilmchain.com/beacons/login`.

### Negative / Invalid Inputs, Empty & Error States
14. `ADM-MOD-14` `[Checkable Now in UI Preview]` — **Add/Edit Section & Fee Validation:** Rejects capacity `< 1`, capacity lower than current enrolled students, duplicate `Grade-Section`, or negative fee amounts when Accountant fallback is active.
15. `ADM-MOD-15` `[Checkable Now in UI Preview]` — **Staff Form Validation:** Rejects blank name, invalid email format, duplicate login email, self-role/status mutation, or demoting the last active School Admin.
16. `ADM-MOD-16` `[Checkable Now in UI Preview]` — **Student Admission Validation:** Rejects missing student name, missing guardian name, phone `< 10` digits, or admitting into a full class section.
17. `ADM-MOD-17` `[Checkable Now in UI Preview]` — **Date & Month Picker Cancel Behavior:** Opening any `Select Date` or `Select Month` picker and clicking outside without picking a value cleanly keeps `Select Date` / `Select Month` visible on the first click (no `mm/dd/yyyy` flash or double-click required).
18. `ADM-MOD-18` `[Checkable Now in UI Preview]` — **Zero-Match Filter Empty States:** Filtering Students, Online Classes, Tests, PTMs, Expenses, or Complaints to zero results displays a clean empty-row message without breaking table structure.
19. `ADM-MOD-19` `[Checkable Now in UI Preview]` — **Feature-Off Behavior:** When `Expenses`, `Online Classes`, `PTMs`, `Test Schedule`, `Test Reports`, `Siblings`, or `Complaints` is toggled `OFF`, corresponding nav items hide and Overview cards adapt cleanly.

### Global Alignment, Modals/Drawers & Full Responsiveness (`1280px+` Desktop · `768px–960px` Tablet · `360px–640px` Mobile)
20. `ADM-MOD-20` `[Checkable Now in UI Preview]` — **Global Center-Aligned Tables:** All table headers (`th`) and cells (`td`) across all 12 School Admin pages align cleanly centered (`text-align: center; vertical-align: middle`).
21. `ADM-MOD-21` `[Checkable Now in UI Preview]` — **Global Modal & Drawer Form Alignment:** All modals (`620px` max-width) and drawers enforce uniform `42px` input/select/time/date/month heights, `align-items: start` baseline alignment on `.form-grid` and `.grid-2.g-tight`, `38px` icon padding (zero placeholder cropping), equal-height `.plan-pick` cards, and clean footer button alignment.
22. `ADM-MOD-22` `[Checkable Now in UI Preview]` — **Desktop (`1280px+`) Layout:** 3×2 Overview KPI grid, 2-col charts/ops, 4-col KPI strips, and full-width tables align cleanly with zero horizontal overflow.
23. `ADM-MOD-23` `[Checkable Now in UI Preview]` — **Tablet (`768px–960px`) Layout:** `.ad-kpi-grid` adapts cleanly to 2 columns, toolbars wrap neatly, and `.table-wrap` scrolls smoothly horizontally.
24. `ADM-MOD-24` `[Checkable Now in UI Preview]` — **Mobile (`360px–640px`) Layout:** All KPI grids, `.grid-2` rows, `.form-grid`, `.plan-pick` cards, and drawers stack to 1 column cleanly with zero horizontal page overflow and working mobile sidebar drawer + bottom nav.
25. `ADM-MOD-25` `[Checkable Now in UI Preview]` — **View-Only `How to Use` (`ad-guides`):** `+ Add Video Guide` is hidden for School Admin (`guideMgr()` restricted strictly to Super Admin).

### Regression Lock Cases (`BUG-018`–`BUG-020`)
26. `ADM-MOD-26` `[Checkable Now in UI Preview]` — Regression lock for `BUG-018`: Update `Dr. Nadia Karim` seed role and `ROLE_IC`/`ROLE_CLS` maps from `Campus Admin` to `School Admin` so Staff table badges display `School Admin` with shield icon and color styling.
27. `ADM-MOD-27` `[Checkable Now in UI Preview]` — Regression lock for `BUG-019`: Upgrade School Admin Bell Notifications dropdown to match the 4-item scrollable layout with individual `Read` and `Mark All Read` buttons.
28. `ADM-MOD-28` `[Checkable Now in UI Preview]` — Regression lock for `BUG-020`: Remove the `Mark as watched` toggle button inside the `How to Use` video player modal so video guides stay clean and progress-free.

### Backend, RLS Isolation, Role Guards, Billing Lockout & `ON/OFF` Enforcement
29. `ADM-MOD-29` `[Check Later on Full Backend/RLS/Server Guards]` — **Strict Campus Isolation (`school_id` + `campus_id` + PostgreSQL RLS):** A `School Admin` of `Campus 1` can NEVER read, create, update, or delete students, sections, staff, tests, PTMs, expenses, or complaints belonging to `Campus 2`, `Campus 3`, or another `school_id`.
30. `ADM-MOD-30` `[Check Later on Full Backend/RLS/Server Guards]` — **Server-Side Self-Role & Last-Admin Guard:** API rejects any `PATCH/DELETE /api/staff/:id` that attempts to change the caller's own `role`/`status` or remove/demote the last active `School Admin` for a `campus_id` (`403`/`409`).
31. `ADM-MOD-31` `[Check Later on Full Backend/RLS/Server Guards]` — **Per-School `Enabled Roles` Fee Permission Guard:** Server allows `School Admin` to mutate `fee_structures` ONLY when `schools.roles.accountant === false` (or no active Accountant exists); otherwise returns `403 Forbidden` and restricts fee mutations to `Accountant`.
32. `ADM-MOD-32` `[Check Later on Full Backend/RLS/Server Guards]` — **Online Classes Server-Side Read-Only Guard:** Server rejects `POST/PATCH/DELETE /api/online-classes` from `School Admin` JWTs (`403 Forbidden`) — only `Teacher` JWTs may schedule/cancel classes.
33. `ADM-MOD-33` `[Check Later on Full Backend/RLS/Server Guards]` — **Unique Email Enforcement:** Creating or editing staff/students/parents with a duplicate email returns `409 Conflict` across the school/platform.
34. `ADM-MOD-34` `[Check Later on Full Backend/RLS/Server Guards]` — **Billing Lockout Enforcement (`Read-Only Lockout` / `Blur Mode` / `Force Sign-Out`):** Under post-grace lockout or expired `15-Day Free Trial`, all School Admin write endpoints (`students`, `sections`, `staff`, `tests`, `ptms`, `expenses`, `complaints`) return `403` and active trial sessions are signed out.
35. `ADM-MOD-35` `[Check Later on Full Backend/RLS/Server Guards]` — **`ON/OFF` Feature Toggle Enforcement:** Server blocks API access (`403`) to any module (`expenses`, `online`, `ptm`, `testsched`, `testreports`, `siblings`, `complaints`) disabled for the school/campus.
36. `ADM-MOD-36` `[Check Later on Full Backend/RLS/Server Guards]` — **Session Scoping (`2026–27`):** All student admissions, attendance, test schedules/reports, operational reports, and expenses filter strictly by `session_id`.
37. `ADM-MOD-37` `[Check Later on Full Backend/RLS/Server Guards]` — **CSV & PDF Server-Safe Export Scoping:** Exported CSV/PDF reports include ONLY rows authorized for the caller's `school_id` + `campus_id` and active filters (zero cross-campus leakage).
38. `ADM-MOD-38` `[Check Later on Full Backend/RLS/Server Guards]` — **Profile Immutability:** Updating `Account Settings` persists `full_name`, `phone`, `avatar_url` while rejecting any client-sent `role`, `school_id`, or `campus_id` changes server-side.

---

## 8. Module QA Matrix — Accountant Module (All 6 Surfaces + Modals)
- **Audited Against:** `reference/ilmchain-claude-mockup.html`, `ILMCHAIN_BIBLE.md`, `skills/ui-design-standards.md`, `skills/domain-workflows.md`, `design-preview/index.html`
- **UI Elements Audited:** `114` across Topbar/Sidebar/Bell/Profile (`12`), Accounts Overview (`16`), Class Fees 2-Level Drill-Down (`26`), Fees & Challans 2-Tab + Modals (`24`), Collections & Receipts + Payment/Receipt Modals (`16`), Defaulters List (`14`), and How to Use (`6`) — zero omissions.
- **Total QA Cases:** `28` (`20` `[Checkable Now in UI Preview]` · `8` `[Check Later on Full Backend/RLS/Server Guards]`)

### Positive Flows & Financial Workflows
1. `ACC-MOD-01` `[Checkable Now in UI Preview]` — **Accounts Overview (`ac-overview`):** Displays dynamic greeting (`Good morning/afternoon/evening, Bilal Ahmed`), `Bulk Challans` & `Record Payment` CTAs, 4 clickable KPI cards (`Collected This Month`, `Outstanding Balance`, `Dec Collection Rate`, `Overdue Students`), balanced 2-col analytics (`Billed vs. Collected` in PKR with compact `k` ticks + `Dec 2026 By Class` clickable bars), and balanced 2-col daily ops (`Needs Attention Today` + `Recent Payments` latest 5 clickable receipts), with redundant payment donut & noisy activity feed removed.
2. `ACC-MOD-02` `[Checkable Now in UI Preview]` — **2-Level Class Fees Drill-Down (`ac-classes`):** Level 1 opens on a scalable **All Classes** directory (supports 10–50+ classes cleanly with Search, `Select Month` picker, 4 clickable summary KPIs, `CSV` & `PDF`); clicking any class row or `Open →` drills to Level 2 (`[Class] · Fee Sheet`) with `← All Classes` back button, quick Class Switcher dropdown, `Select Month` picker, 4 clickable class KPI cards (`Billed`, `Collected`, `Still Due`, `Overdue`), status pills, `Print vouchers`, `Remind unpaid`, and `CSV` & `PDF`.
3. `ACC-MOD-03` `[Checkable Now in UI Preview]` — **Fees & Challans 2-Tab Layout (`ac-challans`):** Clean separation between `Challan Register` (4 clickable KPIs, single-row Status/Class/`Select Month`/Search/Reset toolbar, `CSV` & `PDF`, center-aligned table) and `Fee Structure & Rules` (balanced 2-col `Class Fee Structure` + `Discounts & Late Fines` with `Edit` modals).
4. `ACC-MOD-04` `[Checkable Now in UI Preview]` — **Bulk Challan Generation & Fee Structure Editing:** `Generate Bulk Challans` previews exact student count & PKR total and generates vouchers without duplicates; `Edit` fee structure updates `Tuition`, `Activity`, `Computer Lab` (PKR) and `Edit Rules` updates Sibling/Merit/Staff discounts & Late fine.
5. `ACC-MOD-05` `[Checkable Now in UI Preview]` — **Collections & Receipts (`ac-collections`):** 4 clickable KPI cards, `Select Month` any-month picker, Method & Class filters, Search, `Reset`, `CSV` & `PDF`, `+ Record Payment` (full & partial payment), and printable Receipt modal.
6. `ACC-MOD-06` `[Checkable Now in UI Preview]` — **Defaulters List (`ac-defaulters`):** 4 clickable aging KPI cards (`Total Overdue`, `1–30 days`, `31–60 days`, `61+ days`), `Overdue only` / `All pending` toggle, Class filter, Search, `Reset`, `Remind` / `Remind All`, direct `Collect`, `Last receipt`, and `CSV` & `PDF`.
7. `ACC-MOD-07` `[Checkable Now in UI Preview]` — **Voucher & Receipt Modals (`openVoucher`, `openReceipt`):** Clicking any challan ID or receipt opens cleanly formatted printable voucher/receipt preview modals.
8. `ACC-MOD-08` `[Checkable Now in UI Preview]` — **View-Only `How to Use` (`ac-guides`), Bell Notifications & Profile Logout:** Displays Accountant-only guides (no `+ Add Video Guide`, no watched badges), 4-item scrollable Bell dropdown with `Read` / `Mark All Read`, and Account Settings + Logout returning to `ilmchain.com/beacons/login`.

### Negative / Invalid Inputs, Empty & Error States
9. `ACC-MOD-09` `[Checkable Now in UI Preview]` — **Duplicate Bulk Challan Prevention:** Attempting to generate bulk challans for a month/class where all students already have challans displays a clear validation error without creating duplicates.
10. `ACC-MOD-10` `[Checkable Now in UI Preview]` — **Fee Structure & Policy Validation:** Entering negative PKR amounts or discount percentages outside `0–100` blocks save with an inline error.
11. `ACC-MOD-11` `[Checkable Now in UI Preview]` — **Payment Amount Validation:** Recording `0`, negative, or excess payment beyond challan balance is blocked with validation feedback.
12. `ACC-MOD-12` `[Checkable Now in UI Preview]` — **Date/Month Picker Cancel & Visible Value Display:** Selecting any month populates bold formatted month text (e.g., `Dec 2026`); cancelling picker keeps `Select Month` cleanly visible.
13. `ACC-MOD-13` `[Checkable Now in UI Preview]` — **Zero-Match Empty States:** Filtering Class Fees, Challans, Collections, or Defaulters to zero matches renders a clean empty-row message.
14. `ACC-MOD-14` `[Checkable Now in UI Preview]` — **Sidebar Click Resets Class Fees Drill-Down:** Clicking `Class Fees` in the left sidebar while inside Level 2 resets cleanly back to Level 1 (`All Classes` directory) with stable sidebar highlight (zero flicker).

### Global Alignment, Modals & Full Responsiveness (`1280px+` Desktop · `768px–960px` Tablet · `360px–640px` Mobile)
15. `ACC-MOD-15` `[Checkable Now in UI Preview]` — **10–50+ Class Scalability:** `All Classes` directory table + Search + Class Switcher dropdown scale cleanly for large schools without overflowing horizontal cards.
16. `ACC-MOD-16` `[Checkable Now in UI Preview]` — **Global Center-Aligned Tables & Compact Y-Axis Ticks:** All Accountant tables align centered; `Billed vs. Collected` chart uses compact `k` Y-axis ticks with zero clipping.
17. `ACC-MOD-17` `[Checkable Now in UI Preview]` — **Global Modal Alignment:** `Generate Bulk Challans`, `Record Payment`, `Edit Fee Structure`, and `Discounts & Fines` modals display uniform `42px` inputs, aligned 2-col grids, and zero cropped placeholders.
18. `ACC-MOD-18` `[Checkable Now in UI Preview]` — **Desktop (`1280px+`) & Tablet (`768px–960px`):** 4-col KPI strips, 2-col charts/ops, and `.table-wrap` tables adapt smoothly without clipping.
19. `ACC-MOD-19` `[Checkable Now in UI Preview]` — **Mobile (`360px–640px`):** All KPI grids, `.grid-2` rows, filter toolbars, and modals stack to 1 column cleanly with zero horizontal page overflow and working mobile bottom nav (`Overview`, `Classes`, `Payments`, `More`).
20. `ACC-MOD-20` `[Checkable Now in UI Preview]` — **`Read-Only Lockout` UI State:** Under school billing lockout, `Bulk Challans`, `Record Payment`, `Edit Fee`, `Edit Rules`, `Generate`, and `Remind` actions are visibly disabled.

### Backend, RLS Isolation, Role Guards, Billing Lockout & Parent SMS
21. `ACC-MOD-21` `[Check Later on Full Backend/RLS/Server Guards]` — **Strict Campus Isolation (`school_id` + `campus_id` + PostgreSQL RLS):** Accountant of `Campus 1` can never view, generate challans for, or record payments on `Campus 2`, `Campus 3`, or another `school_id`.
22. `ACC-MOD-22` `[Check Later on Full Backend/RLS/Server Guards]` — **Role Permission Boundary:** Accountant JWTs cannot mutate academic setup, students, staff, attendance, or exam marks (`403 Forbidden`); non-Accountant roles cannot mutate challans/payments unless `schools.roles.accountant === false` (School Admin fallback).
23. `ACC-MOD-23` `[Check Later on Full Backend/RLS/Server Guards]` — **Atomic Payment & Ledger Integrity:** Recording full/partial payments updates challan balance and creates an immutable receipt in a single database transaction (preventing double-posting or negative balance).
24. `ACC-MOD-24` `[Check Later on Full Backend/RLS/Server Guards]` — **Idempotent Bulk Challan Generation:** Unique constraint on `(student_id, billing_month, session_id)` prevents duplicate monthly challans under concurrent requests.
25. `ACC-MOD-25` `[Check Later on Full Backend/RLS/Server Guards]` — **Automated Parent SMS Triggers:** Generating a fee voucher (`Voucher Created`), sending a defaulter reminder (`Defaulter Reminder`), and recording a payment (`Payment Received`) dispatch transactional SMS notifications and log delivery status.
26. `ACC-MOD-26` `[Check Later on Full Backend/RLS/Server Guards]` — **Billing Lockout & Trial Expiry Enforcement:** Under post-grace lockout or expired `15-Day Free Trial`, all Accountant write endpoints return `403` and SMS dispatches are blocked.
27. `ACC-MOD-27` `[Check Later on Full Backend/RLS/Server Guards]` — **`ON/OFF` Feature Toggle (`fees`):** Disabling Fee Vouchers & SMS hides Accountant fee routes and blocks API access server-side.
28. `ACC-MOD-28` `[Check Later on Full Backend/RLS/Server Guards]` — **Session Scoping (`2026–27`):** Challans, payments, defaulters, and CSV/PDF exports filter strictly by `session_id` + `campus_id`.


---

## Module 5: Teacher (`Pass #5` — All 9 Surfaces + 5 Drawers)
- **Live Preview:** `design-preview/index.html` (`sarah.ahmed@beacons.edu` / `Beacons@2026` · Ms. Sarah Ahmed · `Class One-A (Class Teacher) · Prep-A`)
- **UI Elements Audited:** `158` (across Overview, Daily Attendance, Daily Diary & Notices, Online Classes, Test Schedule, Exam Marks, Feedback to School, Parent Meetings, How to Use, Bell Notifications, Profile & 5 Drawers)
- **QA Cases Added:** `32` (`23 [Checkable Now in UI Preview]` · `9 [Check Later on Full Backend/RLS/Server Guards]`)
- **Live Responsiveness Audit (Headless Chromium):** `Desktop-1280 OK` · `Tablet-768 OK` · `Mobile-375 OK` (`0px` horizontal overflow across all 9 pages + 5 drawers · `RUNTIME_ERRORS=0`)
- **Bugs Found & Fixed During Pass:** `BUG-021`, `BUG-022` (**0 Open Bugs**)

### Positive Flows & Navigation
1. `TCH-MOD-01` `[Checkable Now in UI Preview]` — **Teacher Overview (`t-overview`):** Dynamic greeting (`Good morning/afternoon/evening, Ms. Sarah Ahmed`), Class + Subject top filter bar with `Reset`, 4 clickable KPIs (`Today’s Attendance`, `My Classes` formatted as `2 Classes`, `Upcoming Tests`, `Parent Meetings`), equal-height `Today’s Online Classes & Agenda` + `To Do & Priorities`, non-overlapping `Attendance Trend` chart + `Low Attendance Students`, and unified 4-tab `Upcoming & Recent Activity` card with every row clickable to its real page.
2. `TCH-MOD-02` `[Checkable Now in UI Preview]` — **Daily Attendance (`t-attendance`):** 4 clickable KPIs (`Present`, `Absent`, `Late & Leave`, `Marking Status`), multi-segment color-coded progress bar, `.sg-date-wrap` date picker, Class selector, Search, status filter tabs, `Mark All Present`, `Save Attendance` / `Discard`, term attendance color-coded pill, and `CSV` + `PDF` exports.
3. `TCH-MOD-03` `[Checkable Now in UI Preview]` — **Daily Diary & Notices (`t-diary`):** 4 clickable KPIs (`Total Posts`, `Homework`, `Class Diary`, `Notices`), uniform 2-row filter bar (`All / Homework / Diary / Notice` + `Class` + `Subject` + `Search` + `Reset`), minimalist single-card table, click-row `Diary Entry Drawer`, `+ Post Diary / Notice` drawer, and `CSV` + `PDF` exports.
4. `TCH-MOD-04` `[Checkable Now in UI Preview]` — **Online Classes (`t-online`):** 3 clickable KPIs (`Classes Today`, `Join Rate`, `Upcoming Classes`), uniform 2-row filter bar (`Today / Upcoming / All` + `Class` + `Platform` + `Search` + `Reset`), centered `Log` action opening auto-attendance drawer (with `Cancel Class` for scheduled sessions), `+ Schedule Online Class` drawer, and `CSV` + `PDF` exports.
5. `TCH-MOD-05` `[Checkable Now in UI Preview]` — **Test Schedule (`t-tests`):** 3 clickable KPIs (`Upcoming Tests`, `Tests Completed`, `Average Test Score`), uniform 2-row filter bar (`Upcoming / Completed / All` + `Class` + `Subject` + `Search` + `Reset`), vertically aligned `Completed` / `Scheduled` status badges, click-row `View` / `Edit Test` drawer, `+ Schedule Test` drawer, and `CSV` + `PDF` exports.
6. `TCH-MOD-06` `[Checkable Now in UI Preview]` — **Exam Marks (`t-marks`):** Clean original layout with `Term`, `Class`, `Subject` selectors, pending subjects quick-pick chips, balanced fixed-width table (`Roll 7%`, `Student 20%`, `Written / 70 20%`, `Practical / 30 20%`, `Total / 100 17%`, `Grade 16%`), live total & grade auto-calculation, `Save Marks`, and `Export CSV` + `Export PDF`.
7. `TCH-MOD-07` `[Checkable Now in UI Preview]` — **Feedback to School (`t-feedback`):** 3 clickable KPIs (`Submitted`, `Open`, `Resolved`), uniform 2-row filter bar (`All / Open / In Review / Resolved` + `Category` + `Search` + `Reset`), minimalist table, click-row `Feedback Details Drawer` (3-step stepper + admin replies), `+ Submit Feedback` drawer, and `CSV` + `PDF` exports.
8. `TCH-MOD-08` `[Checkable Now in UI Preview]` — **Parent Meetings (`t-ptm`):** 3 clickable KPIs (`Upcoming Meetings`, `Completed`, `Total Meetings`), uniform 2-row filter bar (`All / Upcoming / Completed / Cancelled` + `Class` + `Search` + `Reset`), ultra-clean 5-column fixed-width table (ellipsis truncation, clickable rows), `+ Schedule PTM` / `Edit Meeting` drawer, and `CSV` + `PDF` exports.
9. `TCH-MOD-09` `[Checkable Now in UI Preview]` — **View-Only `How to Use` (`t-guides`), Bell Notifications & Profile Logout:** Teacher-only walkthrough videos (zero `+ Add Video Guide`, zero watched toggles), 4-item scrollable Bell dropdown (`Read` / `Mark All Read`), and Account Settings + Logout returning to `ilmchain.com/beacons/login`.

### Negative / Invalid Inputs, Empty States & Regression Locks
10. `TCH-MOD-10` `[Checkable Now in UI Preview]` — **Exam Marks Bounds Validation:** Entering Written > `70`, Practical > `30`, or negative numbers highlights invalid fields and blocks save.
11. `TCH-MOD-11` `[Checkable Now in UI Preview]` — **Drawer Required-Field Validation:** Submitting empty Title/Details in `Post Diary`, empty Subject/Details in `Submit Feedback`, empty Title/Topics in `Schedule Test`, or empty Agenda in `Schedule PTM` blocks submission with inline `.form-error`.
12. `TCH-MOD-12` `[Checkable Now in UI Preview]` — **Attendance Weekend Notice & Discard:** Selecting a weekend date displays the amber weekend notice; clicking `Discard` reverts unsaved attendance toggles cleanly.
13. `TCH-MOD-13` `[Checkable Now in UI Preview]` — **Zero-Match Empty States:** Filtering any Teacher listing table (`t-attendance`, `t-diary`, `t-online`, `t-tests`, `t-feedback`, `t-ptm`) to zero matches displays a clean empty-row message and `Reset` restores all rows.
14. `TCH-MOD-14` `[Checkable Now in UI Preview]` — **Regression Lock (`BUG-021`):** `Test Schedule` (`t-tests`) registers cleanly without any `ReferenceError` on `IN` input handler; clicking `Test Schedule` in sidebar or KPI opens `t-tests` (never falls back to `t-overview`).
15. `TCH-MOD-15` `[Checkable Now in UI Preview]` — **Regression Lock (`BUG-022`):** Opening a completed test drawer as Teacher hides the School Admin `Open Test Report` (`tr-goto`) button so Teacher stays strictly within Teacher routes.
16. `TCH-MOD-16` `[Checkable Now in UI Preview]` — **Attendance Trend Chart Zero-Overlap:** X-axis dates, `Target 90%` pill, and end-value `%` label render cleanly with zero overlap or right-edge clipping.
17. `TCH-MOD-17` `[Checkable Now in UI Preview]` — **PTM Live Search & Status Tab Consistency:** Typing in PTM Search or toggling `All / Upcoming / Completed / Cancelled` updates `#ptm-body` using 5-column `tPtmRows()` (never injecting School Admin's 7-column `ptmRows()`).

### Uniform Drawers, Buttons & Full Responsiveness (`1280×800` Desktop · `768×1024` Tablet · `375×812` Mobile)
18. `TCH-MOD-18` `[Checkable Now in UI Preview]` — **Uniform `42px` Drawer Inputs (`url`, `date`, `time`, `search`, `select`):** `Post Diary`, `Schedule Online Class`, `Schedule Test`, `Submit Feedback`, and `Schedule PTM` drawers all align with uniform `42px` inputs, non-overlapping search icons, and `.form-grid` 2-col desktop / 1-col mobile stacking.
19. `TCH-MOD-19` `[Checkable Now in UI Preview]` — **Desktop (`1280×800`) Verified Live:** All 9 Teacher pages + 5 drawers pass with `0px` horizontal overflow (`scrollWidth <= innerWidth`) and `0` runtime JS errors.
20. `TCH-MOD-20` `[Checkable Now in UI Preview]` — **Tablet (`768×1024`) Verified Live:** All 9 Teacher pages + 5 drawers stack cleanly (`2×2` KPIs, 1-col `.t-eq-row`, scrollable `.table-wrap`) with `0px` horizontal overflow.
21. `TCH-MOD-21` `[Checkable Now in UI Preview]` — **Mobile (`375×812`) Verified Live:** All 9 Teacher pages + 5 drawers fit within `375px` (`0px` overflow), drawers expand to `100vw` cleanly, and mobile bottom nav (`Overview`, `Attendance`, `Diary`, `More`) works smoothly.
22. `TCH-MOD-22` `[Checkable Now in UI Preview]` — **Background-Only Theme & Contrast Lock:** Switching background swatches or custom picker updates `--bg` only while preserving typography and contrast across all Teacher cards/tables.
23. `TCH-MOD-23` `[Checkable Now in UI Preview]` — **`Read-Only Lockout` UI State:** Under school billing lockout, `Mark All Present`, `Save Attendance`, `Post Diary`, `Schedule Online Class`, `Schedule Test`, `Save Marks`, `Submit Feedback`, and `Schedule PTM` are visibly disabled.

### Backend, RLS Isolation, Role Boundaries & Notifications
24. `TCH-MOD-24` `[Check Later on Full Backend/RLS/Server Guards]` — **Strict Campus & Class Assignment Isolation (`school_id` + `campus_id` + `teacher_assignments` RLS):** A Teacher can only view/mutate attendance, diary, tests, exam marks, online classes, and PTMs for their assigned classes/subjects in their own `campus_id`.
25. `TCH-MOD-25` `[Check Later on Full Backend/RLS/Server Guards]` — **Role Permission Boundary:** Teacher JWTs receive `403 Forbidden` on Super Admin, Executive Principal, School Admin (`ad-*`), and Accountant (`ac-*`) endpoints; Teacher profile self-edit cannot alter `role`, `school_id`, or `campus_id`.
26. `TCH-MOD-26` `[Check Later on Full Backend/RLS/Server Guards]` — **Attendance Absence Alert Trigger:** Saving daily attendance with `Absent` students dispatches parent SMS/in-app notifications idempotently (no duplicate alerts on re-save).
27. `TCH-MOD-27` `[Check Later on Full Backend/RLS/Server Guards]` — **Online Class Join Log Sync:** Zoom / Google Meet webhook join logs automatically compute `Present`, `Late`, `Left early`, or `Absent` and sync safely into Daily Attendance.
28. `TCH-MOD-28` `[Check Later on Full Backend/RLS/Server Guards]` — **Test Schedule Clash Detection:** Server validates same-class same-day test clashes and warns or flags before committing.
29. `TCH-MOD-29` `[Check Later on Full Backend/RLS/Server Guards]` — **Exam Marks Integrity & Audit Trail:** Server validates `0 <= written <= 70` and `0 <= practical <= 30`, computes grade server-side, and logs `updated_by` + `updated_at`.
30. `TCH-MOD-30` `[Check Later on Full Backend/RLS/Server Guards]` — **Billing Lockout & Trial Expiry Enforcement:** Under post-grace lockout or expired `15-Day Free Trial`, all Teacher write APIs return `403`.
31. `TCH-MOD-31` `[Check Later on Full Backend/RLS/Server Guards]` — **`ON/OFF` Feature Toggles (`attendance`, `diary`, `online`, `testsched`, `exams`, `complaints`, `ptm`):** Disabling any module hides its Teacher nav item and blocks API access server-side.
32. `TCH-MOD-32` `[Check Later on Full Backend/RLS/Server Guards]` — **Session Scoping (`2026–27`):** All Teacher records and CSV/PDF exports filter strictly by `session_id` + `campus_id`.


---

## Module 6: Parent / Student (`Pass #6` — All 9 Surfaces + Drawers & Modals)
- **Live Preview:** `design-preview/index.html` (`imran.malik@family.pk` / `Beacons@2026` · Imran Malik · Parent of Ayaan Malik `Class One-A` & Zoya Malik `Nursery-A`)
- **UI Elements Audited:** `124` (across My Children, Fees & Receipts, Daily Diary & Notices, Online Classes, Tests & Results, Report Card, Complaints & Feedback, Parent Meetings, How to Use, Child Switcher, Bell Notifications, Profile & Drawers/Modals)
- **QA Cases Added:** `28` (`20 [Checkable Now in UI Preview]` · `8 [Check Later on Full Backend/RLS/Server Guards]`)
- **Live Responsiveness Audit (Headless Chromium):** `Desktop-1280 OK` · `Tablet-768 OK` · `Mobile-375 OK` (`0px` horizontal overflow across all 9 pages + drawers · `RUNTIME_ERRORS=0`)
- **Open Bugs:** **0 Open**

### Positive Flows, Child Switching & Clickable Cards
1. `PAR-MOD-01` `[Checkable Now in UI Preview]` — **My Children (`p-overview`):** Dynamic greeting (`Good morning/afternoon/evening, Imran Malik`), linked child switcher (`Ayaan Malik` / `Zoya Malik`), 4 clickable KPIs (`Attendance Rate`, `Present`, `Absent`, `Late & Leave`) filtering the Attendance Log, Monthly Calendar with Month dropdown + prev/next arrows, and Attendance Log status filter.
2. `PAR-MOD-02` `[Checkable Now in UI Preview]` — **Fees & Receipts (`p-fees`):** 3 clickable KPIs (`Amount Due`, `Paid So Far`, `Monthly Fee`), due payment guidance banner, clean 2-tab card (`Fee Challans` with `All / Due / Paid` + click-row printable Fee Voucher modal; `Payment Receipts` with click-row printable Receipt modal), and `Download PDF` (no technical `CSV` clutter).
3. `PAR-MOD-03` `[Checkable Now in UI Preview]` — **Daily Diary & Notices (`p-diary`):** 3 clickable KPIs (`Homework Due`, `Class Diary`, `Notices`), simple 1-row filter (`All / Homework / Diary / Notice` + `Subject`), clean 4-column table, and click-row `Diary Entry Drawer`.
4. `PAR-MOD-04` `[Checkable Now in UI Preview]` — **Online Classes (`p-online`):** Prominent `Join Class` banner when a session is Live, 3 clickable KPIs (`Attended`, `Missed`, `Upcoming`), simple 1-row filter (`All / Upcoming / Past` + `Subject`), 4-column table, and click-row `Online Class Details Drawer` (with direct `Join Class` button when active).
5. `PAR-MOD-05` `[Checkable Now in UI Preview]` — **Tests & Results (`p-tests`):** 3 clickable KPIs (`Upcoming Tests`, `Completed`, `Average Score`), clean 2-tab card (`Upcoming Tests` | `Test Results`) with `Subject` dropdown, and click-row `Test Details Drawer` (syllabus topics + child score vs class average).
6. `PAR-MOD-06` `[Checkable Now in UI Preview]` — **Report Card (`p-report`):** 4 clickable summary cards (`Total Marks`, `Percentage`, `Grade`, `Class Position`), clean `First Term / Mid-Term` toggle, centered subject marks table, Teacher's Remarks footer, and `Download PDF` + `Print`.
7. `PAR-MOD-07` `[Checkable Now in UI Preview]` — **Complaints & Feedback (`p-complaints`):** Plain-English `+ Send Message` button, 3 clickable KPIs (`Open`, `In Review`, `Resolved`), simple status filter, 4-column table, and click-row `Feedback Details Drawer` showing school replies.
8. `PAR-MOD-08` `[Checkable Now in UI Preview]` — **Parent Meetings (`p-ptm`):** 3 clickable KPIs (`Upcoming`, `Past Meetings`, `All Meetings`), simple 1-row filter (`All / Upcoming / Past` + Child switcher), clean 4-column table with direct `Join` button for upcoming online PTMs, and click-row `Meeting Details Drawer`.
9. `PAR-MOD-09` `[Checkable Now in UI Preview]` — **View-Only `How to Use` (`p-guides`), Bell Notifications & Profile Logout:** Parent-only walkthrough videos (zero `+ Add Video Guide`, zero watched toggles), 4-item scrollable Bell dropdown (`Read` / `Mark All Read`), and Account Settings + Logout returning to `ilmchain.com/beacons/login`.

### Negative / Invalid Inputs, Empty States & Non-Technical Simplicity
10. `PAR-MOD-10` `[Checkable Now in UI Preview]` — **Send Message Validation:** Submitting empty Subject or Details in `+ Send Message` drawer blocks submission with inline `.form-error`.
11. `PAR-MOD-11` `[Checkable Now in UI Preview]` — **Multi-Child Context Sync:** Switching between `Ayaan Malik` (`Class One-A`) and `Zoya Malik` (`Nursery-A`) dynamically updates attendance, fees, diary, online classes, tests, and report card to the active child.
12. `PAR-MOD-12` `[Checkable Now in UI Preview]` — **Zero-Match Empty States:** Filtering any Parent tab/table to zero matches renders a clean, friendly empty state.
13. `PAR-MOD-13` `[Checkable Now in UI Preview]` — **Non-Technical Simplicity Check:** Zero `CSV` buttons, zero internal voucher/complaint IDs cluttering primary columns, and plain-English labels across all 9 Parent surfaces.
14. `PAR-MOD-14` `[Checkable Now in UI Preview]` — **View-Only Academic & Fee Guard:** Parents cannot edit attendance, marks, challans, diary, tests, online classes, or PTMs (only submit complaints/feedback and update own Profile).

### Full Responsiveness (`1280×800` Desktop · `768×1024` Tablet · `375×812` Mobile), Theme & Lockout
15. `PAR-MOD-15` `[Checkable Now in UI Preview]` — **Desktop (`1280×800`) Verified Live:** All 9 Parent pages + drawers pass with `0px` horizontal overflow (`scrollWidth <= innerWidth`) and `0` runtime JS errors.
16. `PAR-MOD-16` `[Checkable Now in UI Preview]` — **Tablet (`768×1024`) Verified Live:** All 9 Parent pages + drawers stack cleanly (`2×2` KPIs, 1-col `.t-eq-row`, scrollable `.table-wrap`) with `0px` horizontal overflow.
17. `PAR-MOD-17` `[Checkable Now in UI Preview]` — **Mobile (`375×812`) Verified Live:** All 9 Parent pages + drawers fit within `375px` (`0px` overflow), child switcher stacks cleanly, and mobile bottom nav (`My Children`, `Fees`, `Diary`, `More`) works smoothly.
18. `PAR-MOD-18` `[Checkable Now in UI Preview]` — **Background-Only Theme & Contrast Lock:** Preset swatches and custom color picker update `--bg` only while keeping high-contrast typography locked.
19. `PAR-MOD-19` `[Checkable Now in UI Preview]` — **`Read-Only Lockout` UI State:** Under school billing lockout, `+ Send Message` is visibly disabled while parents retain read-only visibility per lockout mode.
20. `PAR-MOD-20` `[Checkable Now in UI Preview]` — **Printable Challan, Receipt & Report Card:** Opening challans, receipts, and clicking `Print` / `Download PDF` render cleanly formatted parent-friendly output.

### Backend, RLS Isolation, Family Links & Feature Toggles
21. `PAR-MOD-21` `[Check Later on Full Backend/RLS/Server Guards]` — **Strict Self-Linked Children RLS (`family_links` + `school_id` + `campus_id`):** Parent JWT can ONLY read records for their own linked children; querying any other `student_id` returns `403` / empty set.
22. `PAR-MOD-22` `[Check Later on Full Backend/RLS/Server Guards]` — **Role Permission Boundary:** Parent JWTs receive `403 Forbidden` on all staff/admin/accountant/teacher write routes; Profile self-edit cannot modify `role`, `school_id`, `campus_id`, or `linked_student_ids`.
23. `PAR-MOD-23` `[Check Later on Full Backend/RLS/Server Guards]` — **Per-School `Parent / Student` Role Toggle:** When Super Admin toggles `Parent / Student` `OFF` for a school, parent login is blocked gracefully at `/[schoolSlug]/login`.
24. `PAR-MOD-24` `[Check Later on Full Backend/RLS/Server Guards]` — **Sibling Family Linking (`siblings` toggle):** When enabled, a single parent login displays all linked siblings seamlessly; when disabled, only the single primary child is scoped.
25. `PAR-MOD-25` `[Check Later on Full Backend/RLS/Server Guards]` — **Complaint Ownership & Notification:** Submitting a parent complaint links `parent_id`, `student_id`, and `campus_id` server-side and notifies School Admin.
26. `PAR-MOD-26` `[Check Later on Full Backend/RLS/Server Guards]` — **Billing Lockout Enforcement:** Under post-grace lockout or expired `15-Day Free Trial`, parent complaint submissions return `403` and Force Sign-Out/Blur Mode applies consistently.
27. `PAR-MOD-27` `[Check Later on Full Backend/RLS/Server Guards]` — **`ON/OFF` Feature Toggles (`attendance`, `fees`, `diary`, `online`, `testsched`, `testreports`, `exams`, `complaints`, `ptm`):** Disabling any module hides its Parent nav item and blocks API access server-side.
28. `PAR-MOD-28` `[Check Later on Full Backend/RLS/Server Guards]` — **Session Scoping (`2026–27`):** Attendance, challans, receipts, diary, tests, report cards, and PTMs filter strictly by `session_id` + `campus_id`.


---

## Design Auditor Regression Locks — Super Admin (`design-preview/super-admin-locked.html`)
1. `SA-AUD-01` `[Checkable Now in UI Preview]` — **Regression Lock (`BUG-023`):** On `375px` mobile viewports, `#bell-menu` (Billing Notifications) must stay strictly within viewport bounds (`left >= 8px`, `right <= 367px`, `0px` off-screen clipping).
2. `SA-AUD-02` `[Checkable Now in UI Preview]` — **Regression Lock (`BUG-024`):** All Super Admin tables (`sa-overview`, `sa-revenue`, `sa-schools`, `sa-deleted`) align consistently with Ilmchain's global center-aligned table standard.
3. `SA-AUD-03` `[Checkable Now in UI Preview]` — **Regression Lock (`BUG-025`):** Filtering, toggling, or switching tabs inside Super Admin causes zero sidebar active-highlight flicker (`sideEl._lastHtml` cache active).
4. `SA-AUD-04` `[Checkable Now in UI Preview]` — **Regression Lock (`BUG-026`):** `sa-guides` heading and nav item use strict word-by-word capitalization (`How To Use`).
5. `SA-AUD-05` `[Checkable Now in UI Preview]` — **Regression Lock (`BUG-027`):** All Super Admin drawers and modals (`#school-form`, School Detail, Grace Exceptions) use unified `42px` input heights and `align-items: start` form grids.


---

## Design Auditor Regression Locks — Executive Principal (`design-preview/executive-principal-locked.html`)
1. `EP-AUD-01` `[Checkable Now in UI Preview]` — **Regression Lock (`BUG-028`):** On `375px` mobile viewports, `#bell-menu` stays within viewport bounds (`left >= 8px`, `right <= 367px`, `0px` off-screen clipping).
2. `EP-AUD-02` `[Checkable Now in UI Preview]` — **Regression Lock (`BUG-029`):** All Executive Principal tables align consistently with Ilmchain's global center-aligned table standard (`thAlign=['center']`).
3. `EP-AUD-03` `[Checkable Now in UI Preview]` — **Regression Lock (`BUG-030`):** `gp-staff` displays standardized `School Admins` heading (zero legacy `Campus Admins` copy).
4. `EP-AUD-04` `[Checkable Now in UI Preview]` — **Regression Lock (`BUG-031`):** `renderSidebar()` uses `sideEl._lastHtml` cache + `placeNavInd()` snap guard (zero sidebar highlight flicker).
5. `EP-AUD-05` `[Checkable Now in UI Preview]` — **Regression Lock (`BUG-032`):** `gp-guides` uses word-by-word capitalized `How To Use` and modals/drawers use unified `42px` input parity.


---

## Design Auditor Regression Locks — School Admin (`design-preview/school-admin-locked.html`)
1. `ADM-AUD-01` `[Checkable Now in UI Preview]` — **Regression Lock (`BUG-033`):** On `375px` mobile viewports, `#bell-menu` stays strictly within viewport bounds (`left >= 8px`, `right <= 367px`, `0px` off-screen clipping).
2. `ADM-AUD-02` `[Checkable Now in UI Preview]` — **Regression Lock (`BUG-034`):** `ad-guides` nav label and page `<h1>` use word-by-word capitalized `How To Use`.


---

## Design Auditor Regression Locks — Accountant (`design-preview/accountant-locked.html`)
1. `ACC-AUD-01` `[Checkable Now in UI Preview]` — **Regression Lock (`BUG-035`):** On `375px` mobile viewports, `#bell-menu` stays strictly within viewport bounds (`left >= 8px`, `right <= 367px`, `0px` off-screen clipping).
2. `ACC-AUD-02` `[Checkable Now in UI Preview]` — **Regression Lock (`BUG-036`):** `ac-guides` nav label and page `<h1>` use word-by-word capitalized `How To Use`.


---

## Design Auditor Regression Locks — Teacher (`design-preview/teacher-locked.html`)
1. `TCH-AUD-01` `[Checkable Now in UI Preview]` — **Regression Lock (`BUG-037`):** On `375px` mobile viewports, `#bell-menu` stays strictly within viewport bounds (`left >= 8px`, `right <= 367px`, `0px` off-screen clipping).
2. `TCH-AUD-02` `[Checkable Now in UI Preview]` — **Regression Lock (`BUG-038`):** `t-feedback` nav label and `<h1>` use word-by-word capitalized `Feedback To School`.
3. `TCH-AUD-03` `[Checkable Now in UI Preview]` — **Regression Lock (`BUG-039`):** `t-guides` nav label and `<h1>` use word-by-word capitalized `How To Use`.


---

## Design Auditor Regression Locks — Parent / Student (`design-preview/parent-locked.html`)
1. `PAR-AUD-01` `[Checkable Now in UI Preview]` — **Regression Lock (`BUG-040`):** On `375px` mobile viewports, `#bell-menu` stays strictly within viewport bounds (`left >= 8px`, `right <= 367px`, `0px` off-screen clipping).
2. `PAR-AUD-02` `[Checkable Now in UI Preview]` — **Regression Lock (`BUG-041`):** `p-guides` nav label and `<h1>` use word-by-word capitalized `How To Use`.


---

## Module QA Audit — School Admin (`ROLE=admin`, 2026-12-12, Supabase backend)

Scope: 14 routes (`/admin`, `setup`, `students`, `siblings`, `attendance`, `online`, `test-schedule`, `test-reports`, `ptm`, `reports`, `expenses`, `complaints`, `guides`, `settings`), 401 UI element instances inspected (35 headings, 194 buttons, 37 inputs, 78 table headers, 38 KPI tiles, 19 badges), live viewports 1280×800 / 768×1024 / 375×812.
Evidence: `docs/qa-report.md` → School Admin; scratch runs under the QA session; `supabase-admin-check.cjs` 13/15 (2 count/filter assertions).

### Positive flows
1. `ADM-QA-01` `[Checkable Now in UI Preview]` — Login `admin.c1@beacons.edu` at `/beacons/login` lands on `/admin`; no console/API errors.
2. `ADM-QA-02` `[Checkable Now in UI Preview]` — Overview: 6 KPI tiles render and navigate to their pages.
3. `ADM-QA-03` `[Checkable Now in UI Preview]` — Students: admit "Zara Khan" succeeds, shows "Student Admitted … joins Prep-A (roll 01)", persists after reload and in the DB (`STU-567715`).
4. `ADM-QA-04` `[Checkable Now in UI Preview]` — Setup: Edit Rules → sibling 12% → Save persists to `discount_rules` and survives reload.
5. `ADM-QA-05` `[Checkable Now in UI Preview]` — Expenses: Record Expense PKR 24,500 persists to `expenses` and survives reload.
6. `ADM-QA-06` `[Checkable Now in UI Preview]` — Expenses: Record Asset (CapEx) persists to `assets`.
7. `ADM-QA-07` `[Checkable Now in UI Preview]` — Complaints: reply with a response updates the issue in `issues` and survives reload.
8. `ADM-QA-08` `[Checkable Now in UI Preview]` — Settings: profile phone saves through `PATCH /api/auth/me` and is visible in a fresh browser.
9. `ADM-QA-09` `[Checkable Now in UI Preview]` — Logout from the profile menu returns to the branded `/beacons/login`.
10. `ADM-QA-10` `[Checkable Now in UI Preview]` — How To Use: role guides render from the platform settings store.
11. `ADM-QA-11` `[Checkable Now in UI Preview]` — Attendance (app-only): marks save in-page.
12. `ADM-QA-12` `[Checkable Now in UI Preview]` — Reports: period/month filters and per-card CSV/PDF exports render and respond.
13. `ADM-QA-13` `[Checkable Now in UI Preview]` — Test Reports: By test / By subject / Student trend tabs render.
14. `ADM-QA-14` `[Checkable Now in UI Preview]` — Online Classes: view-only rows open the class drawer and export log.

### Negative / invalid inputs
15. `ADM-QA-15` `[Checkable Now in UI Preview]` — Students: empty admit → "Enter the student name, guardian name and a valid phone number.", 3 `.invalid` marks, drawer stays open.
16. `ADM-QA-16` `[Checkable Now in UI Preview]` — Expenses: empty record → "Enter a description and an amount greater than zero.", 2 marks.
17. `ADM-QA-17` `[Checkable Now in UI Preview]` — Setup: duplicate section rejected ("Class Two-A already exists.").
18. `ADM-QA-18` `[Checkable Now in UI Preview]` — Setup: duplicate staff email rejected ("Another staff member already uses this email.").
19. `ADM-QA-19` `[Checkable Now in UI Preview]` — Tests: empty schedule → "Add a title, syllabus topics, date, time and total marks.", 2 marks; drawer stays open.
20. `ADM-QA-20` `[Checkable Now in UI Preview]` — PTM: empty schedule → "Add a date, start and end time, and the agenda."
21. `ADM-QA-21` `[Checkable Now in UI Preview]` — Complaints: empty reply must be rejected with "Enter a response before sending." — **FAIL (`BUG-044`)**: the app saves a status-only update, closes the drawer and toasts "Issue … updated".

### Empty / error states
22. `ADM-QA-22` `[Checkable Now in UI Preview]` — PTM with no meetings shows the design empty branch.
23. `ADM-QA-23` `[Checkable Now in UI Preview]` — Test Reports without per-student scores renders "—".
24. `ADM-QA-24` `[Checkable Now in UI Preview]` — Feature OFF: gated page shows the feature-off state instead of module controls — **FAIL (`BUG-045`)**: `/admin/siblings` still renders the full module.

### Boundary & overflow
25. `ADM-QA-25` `[Checkable Now in UI Preview]` — 1280×800, 768×1024, 375×812: `0px` horizontal overflow on all 14 pages; no `.card/.stats/.page-head/.toolbar/#bnav` overflow; bnav present.
26. `ADM-QA-26` `[Checkable Now in UI Preview]` — Sample record cap: student table shows 5 seeded + 2 added rows (demo data, not the 3–5 cap). Classified DATA, not a defect.

### Role / permission boundaries
27. `ADM-QA-27` `[Checkable Now in UI Preview]` — Parent session on `/api/admin/students` → 403; Super Admin → 403.
28. `ADM-QA-28` `[Checkable Now in UI Preview]` — Executive / Teacher / Accountant read `/api/admin/students` scoped to school/campus (by design, 200).
29. `ADM-QA-29` `[Checkable Now in UI Preview]` — Profile PATCH with `role`/`school_id` leaves both unchanged (role stays `admin`, same school).
30. `ADM-QA-30` `[Checkable Now in UI Preview]` — Admin POST student with a `class_id` from another campus → 403 "Selected class_id does not belong to your campus."

### Cross-campus / tenant isolation
31. `ADM-QA-31` `[Checkable Now in UI Preview]` — Executive `GET /api/admin/students?campusId=<foreign school campus>` → 200 with **0 rows** (no leak).
32. `ADM-QA-32` `[Checkable Now in UI Preview]` — Teacher `campusId` parameter is ignored; only own-campus rows returned.
33. `ADM-QA-33` `[Check Later on Full Backend/RLS/Server Guards]` — RLS read/write policies for `students`, `expenses`, `assets`, `classes_sections` under a cross-campus JWT.

### Read-only lockout
34. `ADM-QA-34` `[Checkable Now in UI Preview]` — Locked school (`blur`): `body.is-locked` + red lockout banner; Record Expense blocked with "Action blocked — read-only lockout", form does not open.
35. `ADM-QA-35` `[Check Later on Full Backend/RLS/Server Guards]` — Locked school: direct `POST /api/admin/expenses-assets` must be rejected by `requireWritable` (UI path verified; raw API not exercised).
36. `ADM-QA-36` `[Checkable Now in UI Preview]` — Grace: amber banner, full write access retained.

### Feature toggles
37. `ADM-QA-37` `[Checkable Now in UI Preview]` — Sibling Linking OFF persists to `schools.features` and the admin sidebar hides "Sibling Links"; restored ON afterwards.
38. `ADM-QA-38` `[CheckLater]` — Server-side enforcement of a disabled module (no admin API exists for siblings).

### Regression locks
39. `ADM-QA-39` `[Checkable Now in UI Preview]` — **Regression Lock (`BUG-046`)**: Add Staff must not claim "A login invitation was sent"; the member is session-only.
40. `ADM-QA-40` `[Checkable Now in UI Preview]` — **Regression Lock (`BUG-047`)**: class sections, tests and PTMs must persist across sessions (currently session-only).

### Fixes verified after the audit (2026-12-12)
- `ADM-QA-21` / `BUG-044` — **Fixed:** empty reply blocked with "Enter a response before sending."; design success toast; notify checkbox wired to email delivery.
- `ADM-QA-24`, `ADM-QA-37` / `BUG-045` — **Fixed:** `AdminFeatureGuard` gates every admin route by feature key (`data-feature-off`).
- `ADM-QA-39` / `BUG-046` — **Fixed:** admin staff create/update/delete persist through `/api/executive/staff`; one-time credentials panel with true email status.
- `ADM-QA-40` / `BUG-047` — **Fixed:** classes (`POST/PATCH /api/admin/classes`), tests (`/api/admin/tests`), PTMs (`/api/admin/ptms` on `platform_settings`) persist across sessions.


---

## Module QA Audit — Accountant (`ROLE=accountant`, 2026-12-12, Supabase backend)

Scope: 7 routes (`/accountant`, `class-fees`, `challans` + Structure tab, `collections`, `defaulters`, `guides`, `settings`), class-sheet sub-view, 173 UI element instances inspected (12 headings, 89 buttons, 15 inputs, 37 table headers, 20 KPI tiles), live viewports 1280×800 / 768×1024 / 375×812.
Evidence: `docs/qa-report.md` → Accountant; `supabase-accountant-check.cjs` **13/13**.

### Positive flows
1. `ACC-QA-01` `[Checkable Now in UI Preview]` — Login `accounts.c1@beacons.edu` at `/beacons/login` lands on `/accountant`; no console/API errors.
2. `ACC-QA-02` `[Checkable Now in UI Preview]` — Overview renders 4 KPIs and 15 actions; KPI cards navigate.
3. `ACC-QA-03` `[Checkable Now in UI Preview]` — Class fees directory: a class row opens the fee sheet with month, print/remind/generate actions.
4. `ACC-QA-04` `[Checkable Now in UI Preview]` — Challans → Register lists issued challans with statuses.
5. `ACC-QA-05` `[Checkable Now in UI Preview]` — Challans → Fee Structure tab renders class fee structures and concession rules.
6. `ACC-QA-06` `[Checkable Now in UI Preview]` — Collections lists payments and receipts.
7. `ACC-QA-07` `[Checkable Now in UI Preview]` — Defaulters lists overdue balances with aging buckets.
8. `ACC-QA-08` `[Checkable Now in UI Preview]` — How To Use and Account Settings render for this role.
9. `ACC-QA-09` `[Checkable Now in UI Preview]` — CSV/PDF export controls trigger downloads (app zip policy).
10. `ACC-QA-10` `[Checkable Now in UI Preview]` — Fee structure edit persists to `fee_structures` and survives a new session (14500 → 15000).
11. `ACC-QA-11` `[Checkable Now in UI Preview]` — Monthly activity charge is written to `monthly_activities`, applied to open challans, survives a new session, and its removal persists.
12. `ACC-QA-12` `[Checkable Now in UI Preview]` — Recording a payment writes `fee_payments` + updates the challan; receipt number on screen equals the DB (`supabase-accountant-check`).
13. `ACC-QA-13` `[Checkable Now in UI Preview]` — Customized voucher (extra charge, installments) persists in `fee_challans`.
14. `ACC-QA-14` `[Checkable Now in UI Preview]` — Generate Bulk Challans for an unbilled month creates one per active student with the extra charge (n=5, expected=5).
15. `ACC-QA-15` `[Checkable Now in UI Preview]` — Discount rules edit persists to `discount_rules` and survives a new session.

### Negative / invalid inputs
16. `ACC-QA-16` `[Checkable Now in UI Preview]` — Activity charge with no name → "Enter an activity name and valid PKR amount." with `.invalid` marks (regression lock `BUG-051`, fixed).
17. `ACC-QA-17` `[Checkable Now in UI Preview]` — Partial payment with an empty amount → "Enter an amount greater than zero."; drawer stays open.
18. `ACC-QA-18` `[Checkable Now in UI Preview]` — Fee structure with a negative amount → "Enter valid amounts (0 or more)."
19. `ACC-QA-19` `[Checkable Now in UI Preview]` — Custom/Reference discount without a reason must be rejected (design `requireReasonForCustomAndRef`).
20. `ACC-QA-20` `[Checkable Now in UI Preview]` — Bulk generation with no grade selected must be rejected.

### Empty & error states
21. `ACC-QA-21` `[Checkable Now in UI Preview]` — Class sheet with no unpaid fee rows hides the Remind action.
22. `ACC-QA-22` `[Checkable Now in UI Preview]` — Defaulters/Collections empty branches render the design empty text.

### Boundary & overflow
23. `ACC-QA-23` `[Checkable Now in UI Preview]` — 1280×800, 768×1024, 375×812: `0px` horizontal overflow on all 7 routes; no card/toolbar/table overflow; bottom nav present.
24. `ACC-QA-24` `[Checkable Now in UI Preview]` — Seeded record volume stays small (5 challans / 5 students / 4 grades).

### Role permission boundaries
25. `ACC-QA-25` `[Checkable Now in UI Preview]` — Parent, Teacher and Super Admin on `/api/accountant/challans` → 403.
26. `ACC-QA-26` `[Checkable Now in UI Preview]` — School Admin and Executive read the accountant API by route design (200, school/campus scoped).
27. `ACC-QA-27` `[Checkable Now in UI Preview]` — No session → 401.
28. `ACC-QA-28` `[Checkable Now in UI Preview]` — Payment against an unknown/foreign challan → 404 "Fee challan not found in your campus."

### Cross-campus isolation
29. `ACC-QA-29` `[Check Later on Full Backend/RLS/Server Guards]` — RLS read/write with a foreign campus JWT for fees, challans, payments and activities.

### Read-only lockout
30. `ACC-QA-30` `[Checkable Now in UI Preview]` — Locked school: `body.is-locked`, read-only banner, Record payment blocked with "Action blocked — read-only lockout".
31. `ACC-QA-31` `[Check Later on Full Backend/RLS/Server Guards]` — Locked school: raw `POST /api/accountant/payments` rejected by `requireWritable`.

### Feature toggles
32. `ACC-QA-32` `[Checkable Now in UI Preview]` — Fees module OFF hides the fees pages from the accountant sidebar (side note lists them).
33. `ACC-QA-33` `[Checkable Now in UI Preview]` — **FAIL (`BUG-049`)**: with Fees OFF, `/accountant/challans` still renders the full module (no route gate like the School Admin guard).
34. `ACC-QA-34` `[Check Later on Full Backend/RLS/Server Guards]` — A disabled `fees` module must also reject fee write APIs server-side.

### Delivery honesty
35. `ACC-QA-35` `[Checkable Now in UI Preview]` — **FAIL (`BUG-050`)**: the reminder toast says guardians "were sent WhatsApp and email", but no `notification_logs` row is written and nothing is sent.

### Regression locks
36. `ACC-QA-36` `[Checkable Now in UI Preview]` — **Regression Lock (`BUG-051`, fixed):** Activity/Gene­rate fields use the design required marker (`req`) and empty submits mark `.invalid` fields.


---

## Module QA Matrix — School Admin Module (2026-12-14 Full Coverage, All 15 Surfaces)
- **Routes Audited (`15`):** `/admin`, `/admin/setup`, `/admin/students`, `/admin/siblings`, `/admin/attendance`, `/admin/online`, `/admin/test-schedule`, `/admin/test-reports`, `/admin/exams`, `/admin/ptm`, `/admin/reports`, `/admin/expenses`, `/admin/complaints`, `/admin/guides`, `/admin/settings`.
- **Automated Suite:** `web/scripts/qa-knowledge/supabase-admin-full-qa.cjs` (mirrors `supabase-sa-full-qa.cjs`).
- **Total QA Cases (`32`):** `22` `[Checkable Now in UI Preview + Live Backend]` · `10` `[Backend/RLS/Security Guards]`.

### Positive Flows & DB Persistence
1. `ADM-FULL-01` `[Checkable Now in UI Preview + Live Backend]` — Real Supabase login (`admin.c1@beacons.edu` at `/beacons/login`) routes to `/admin`; all 15 `/admin/*` routes render an `<h1>` with zero console/page/5xx errors.
2. `ADM-FULL-02` `[Checkable Now in UI Preview + Live Backend]` — Overview displays at most 4 upcoming events.
3. `ADM-FULL-03` `[Checkable Now in UI Preview + Live Backend]` — School Setup: updating Campus Profile / Branding (`PATCH /api/admin/branding`) persists in `schools` and `platform_settings` (`campus_profile:<schoolId>:<campusId>`) and survives reload.
4. `ADM-FULL-04` `[Checkable Now in UI Preview + Live Backend]` — School Setup: adding/removing a subject (`PUT /api/admin/subjects`) persists in `platform_settings` (`subjects:<schoolId>:<campusId>`) and syncs to Staff & Teacher dropdowns.
5. `ADM-FULL-05` `[Checkable Now in UI Preview + Live Backend]` — School Setup: creating a Class & Section persists in `classes_sections`; deleting opens the centered `No / Yes, Delete` `ConfirmPopup` and removes the row via `DELETE /api/admin/classes`.
6. `ADM-FULL-06` `[Checkable Now in UI Preview + Live Backend]` — School Setup: Discount Rules & Late Fine (`PATCH /api/admin/discount-rules`) persist in `discount_rules` and survive reload.
7. `ADM-FULL-07` `[Checkable Now in UI Preview + Live Backend]` — School Setup Staff: Add Staff shows hardcoded email credentials notice (no checkbox) and Teacher Class + Subject dropdowns (`Add Class & Subject`); Edit Staff Save button enables immediately when editing.
8. `ADM-FULL-08` `[Checkable Now in UI Preview + Live Backend]` — Students & Admissions: table displays `Concession` column header, full admission date (`DD Mon YYYY`) in Student Profile drawer and CSV exports, and admitting a student persists to `students` with `school_id`, `campus_id`, and `class_id`.
9. `ADM-FULL-09` `[Checkable Now in UI Preview + Live Backend]` — Students & Admissions: Bulk Import CSV modal opens cleanly without errors.
10. `ADM-FULL-10` `[Checkable Now in UI Preview + Live Backend]` — Attendance: switching to **Monthly Track** on Students renders monthly totals (`Days Marked`, `Present`, `Late`, `Leave`, `Absent`, `Attendance %`, `Export Monthly CSV`); on Staff renders Payroll summary (`Payable Days = P + L + Lv`, `Export Payroll CSV`).
11. `ADM-FULL-11` `[Checkable Now in UI Preview + Live Backend]` — Test Schedule: scheduling a future test persists in `tests`; opening a scheduled test form does **not** auto-open the Class dropdown.
12. `ADM-FULL-12` `[Checkable Now in UI Preview + Live Backend]` — PTM: scheduling a future PTM persists via `PUT /api/admin/ptms`.
13. `ADM-FULL-13` `[Checkable Now in UI Preview + Live Backend]` — Exams & Result Cards (`/admin/exams`): displays Student Results with class rankings, opens Student Result Card drawer (`View Card` → `Print Result Card`), supports checkbox/filtered **Bulk Print Cards** (1 student per A4 page), and **Exam Progress** tab with per-class **Print Class (N)** and CSV export.
14. `ADM-FULL-14` `[Checkable Now in UI Preview + Live Backend]` — School Reports (`/admin/reports`): renders clean 4-card KPI strip + tabbed workspace (`Fees & Defaulters`, `Attendance`, `Expenses & Assets`, `Complaints`) with live monthly attendance and real campus asset valuation.
15. `ADM-FULL-15` `[Checkable Now in UI Preview + Live Backend]` — Expenses, Assets & Complaints: creating an OpEx expense, creating a CapEx asset, and replying to a complaint all persist in Supabase and survive reload.
16. `ADM-FULL-16` `[Checkable Now in UI Preview + Live Backend]` — Account Settings (`/admin/settings`): renders personal profile form and `Change Password` card.

### Negative Inputs & Date / Form Guards
17. `ADM-FULL-17` `[Backend/RLS/Security Guards]` — `POST /api/admin/students` with empty `full_name` returns `400`.
18. `ADM-FULL-18` `[Checkable Now in UI Preview + Live Backend]` — Past dates are disabled (`min >= today` via `minTodayIso`) and rejected on submit in Test Schedule, PTM Schedule (Upcoming), Calendar Events, Online Classes, Homework Due Dates, and Challan Due Dates across all roles.
19. `ADM-FULL-19` `[Backend/RLS/Security Guards]` — `PUT /api/admin/ptms` rejects or strips `javascript:` / non-HTTP(S) meeting URLs.

### UI Standards, Global Pagination & Responsiveness
20. `ADM-FULL-20` `[Checkable Now in UI Preview + Live Backend]` — Global 20-records-per-page pagination (`TablePagination.tsx`, `DEFAULT_PAGE_SIZE = 20`) applies automatically to every table with >20 rows across all 6 roles; changing `DEFAULT_PAGE_SIZE` updates all tables from one file.
21. `ADM-FULL-21` `[Checkable Now in UI Preview + Live Backend]` — `SearchSelect` uses a single inline combobox (no separate inner search field inside `.ss-menu`) and never auto-opens on programmatic `onFocus`.
22. `ADM-FULL-22` `[Checkable Now in UI Preview + Live Backend]` — Online Classes `Select Date` `CalendarFilter` portals to `document.body` (`z-index >= 9999`) within viewport bounds with zero clipping/overlap.
23. `ADM-FULL-23` `[Checkable Now in UI Preview + Live Backend]` — Sibling Link drawer search input maintains `>= 30px` left padding so the search icon never overlaps placeholder/input text; all search placeholders stay concise.
24. `ADM-FULL-24` `[Checkable Now in UI Preview + Live Backend]` — Full-height left sidebar on desktop (`1440px`), visible `.bnav` on mobile (`390px`), and `0px` horizontal overflow (`scrollWidth <= innerWidth + 2`) across all 15 admin routes on desktop and key routes on mobile.

### Security, Role Boundaries & Cross-Campus Isolation
25. `ADM-FULL-25` `[Backend/RLS/Security Guards]` — Unauthenticated requests to all 20 `/api/admin/*` endpoints (`GET/POST/PATCH/PUT/DELETE`) return `401`.
26. `ADM-FULL-26` `[Backend/RLS/Security Guards]` — Non-admin role (Teacher) receives `403` on admin-only APIs (`/api/admin/staff-attendance`, `/api/admin/branding`, `/api/admin/subjects`, `/api/admin/classes`, `/api/admin/discount-rules`) and is redirected away from `/admin/setup` to `/teacher`.
27. `ADM-FULL-27` `[Backend/RLS/Security Guards]` — School Admin visiting `/super-admin/schools` redirects back to `/admin`, and calling `/api/super-admin/schools` returns `403`.
28. `ADM-FULL-28` `[Backend/RLS/Security Guards]` — Cross-campus IDOR protection: Campus 1 Admin attempting `DELETE /api/admin/classes` on a Campus 2 class returns `403`/`404`.
29. `ADM-FULL-29` `[Backend/RLS/Security Guards]` — **Last-Active-Admin Lock**: server rejects (`400`/`409`) deactivating or deleting the last active School Admin of a campus via `/api/executive/staff`.
30. `ADM-FULL-30` `[Backend/RLS/Security Guards]` — Monthly attendance (`GET /api/admin/staff-attendance?month=YYYY-MM`, `GET /api/teacher/attendance?month=YYYY-MM`) and exam marks (`GET /api/teacher/exam-marks`) enforce campus scope and return `200`.

### Telemetry & Regression Locks
31. `ADM-FULL-31` `[Checkable Now in UI Preview + Live Backend]` — Zero `pageerror`, `console.error`, or `5xx` API responses across the entire School Admin E2E run.
32. `ADM-FULL-32` `[Backend/RLS/Security Guards]` — Synthetic test records (student, class, subject, test, PTM, expense, asset, rules, branding, complaint reply) are cleanly restored/deleted before and after every QA run.
