# Super Admin Module: Knowledge Base

Checked against code on 2026-12-25 (branch `docs/superadmin-knowledge`). Items marked **(live)** were also reproduced on the local database.
Earlier fix-round history is in git history and `docs/progress/superadmin-*.md`.

Super Admin is Ilmchain's platform owner. They create schools (tenants), bill them, choose their modules and publish guide videos.
Routes: `/super-admin` and `/revenue` `/schools` `/features` `/billing` `/deleted` `/guides` `/settings`. Login: `/login`.
Design: `design-preview/super-admin-locked.html`. Components: `web/src/components/super-admin/`.
Mock login: `owner@ilmchain.com` / `Ilmchain@2026`; mock "today" is `DEMO_TODAY` (2026-12-08).

This file says how the app behaves now. Behaviour that is wrong is listed under **Known bugs**, not presented as a rule.

## Pricing (owner decision 2026-12-25, branch `feat/flat-pricing`)

No plans, student limits or campus limits. Each school has an agreed **amount** and a billing choice, **Monthly or Yearly** (`schools.monthly_fee_pkr` holds the amount per cycle; `billing_cycle`). Platform totals count a yearly amount as one twelfth per month (`lib/config/billing.ts`). The next due date is one month or year after joining; it restarts from today when the cycle changes or a trial becomes Active. A past date is shown rolled forward by whole cycles (`rollForward`). Invoices are not issued yet. The old `plan` column and `plan_configs` table are unused. Migration `202612280001_flat_pricing.sql` must be applied on staging/prod.

Every school gets all features except AI Assistant (unticked in Add School, 2026-12-29); any can be unticked in Add School or switched off later. Students And Admissions cannot be switched off. Parent / Student and School Owner and Accountant roles are optional; School Owner is still forced on when the school is created.

## How data flows

| Piece | Where |
|---|---|
| State and actions | `lib/services/superAdminStore.tsx` (`useSuperAdmin`) |
| API client | `lib/services/superAdminApi.ts` |
| API routes | `app/api/super-admin/*` (all require role `superadmin`) |
| Tables | `schools`, `campuses`, `profiles`, `academic_sessions`, `discount_rules`, `notification_logs` |
| `platform_settings` keys | `school_extra:<id>` (payment method, address, approx. students, grace exception), `billing_rules`, `video_guides` |
| Video storage | private bucket `video-guides`, MP4 or WebM, 50 MB |

- Mock mode keeps everything in `localStorage` (`ilmchain_sa_*`). Supabase mode shows only database rows.
- On load the store reads schools, deleted schools and billing rules. If they never load, every page except Settings and Guides shows "Could Not Load Data" with Try Again (`LoadGuard.tsx`).
- Edits update the screen first; on failure the error is toasted and data is restored from the server. Add School waits for the server.
- **Not saved to the database:** invoices and the activity log. Supabase mode therefore has no invoices.
- No forced password change (owner, 2026-12-25): sign-in opens Overview; Change Password in Account Settings is optional. The top bar shows the profile picture.

## Shell (`components/design/DesignShell.tsx`)

- Sidebar: 7 pages, Deleted count badge, tenant pill "N tenant schools". Mobile bottom bar: Overview, Revenue, Schools, More.
- Bell (built from schools): Active school renewing within 7 days (`nextInvoiceDate`), every Grace school, every Locked school. Amounts are each school's own fee and cycle. Click opens the school drawer. Read ids are kept in the browser per user.
- Ctrl/Cmd+K: pages, "Add school", "Billing And lockout rules", "Deleted schools", and every school (opens its drawer).

Topbar: menu button (drawer at 900px and below, otherwise collapses the sidebar), profile menu (Account Settings, Logout to `/login`). Esc closes menus. Toasts stack and can carry Undo, or View.

### Bell notification targets

Renewal due, Grace period and Lockout open `/super-admin/schools?open=<id>` (school drawer). Closing the panel marks items read; Mark All Read is also offered.

## Overview (`SuperAdminOverview.tsx`)

| On screen | Source and rule |
|---|---|
| Expiry marquee | Schools ending within 7 days: `trialEndsAt` if set, else `nextInvoiceDate`; Locked counts as expired. Hidden when none |
| Registered schools | Count of schools, with campus and status counts |
| Total students | Registered (admitted) students only; the typed approx. figure is never counted or shown |
| MRR | Monthly value of Active and Grace schools |
| Overdue And renewals | Unpaid invoices (always 0 in Supabase mode) |
| Revenue chart | Only when something was invoiced, else "No invoices yet." |
| Status bar, plan breakdown | Monthly value by Monthly / Yearly schools; breakdown excludes Trial |
| Ending table | Same rule as the marquee; billing filter; Renew / Bill highlights the school row |

Buttons: Schools And Billing, Add School (drawer in place), stat cards (link to Schools or Revenue), Manage Billing.

## Schools And Billing (`SchoolsBillingView.tsx`)

**List:** search (`/` focuses it), status tabs with counts, campus-type filter, Reset. Columns: School, Fee (per month or year), Students, Campuses, Joining Date, Next Invoice (the stored due date), Status, Modules and Actions. URL: `?new=1`, `?status=`, `?open=id`, `?highlight=id`, `?edit=id` (broken, see bugs). Export: `schools.csv`, all schools regardless of filters.

**Drawer, Billing tab**
- Banners: credentials email bounced, locked or signed out, payment overdue.
- Payment: next due date, sign-out date, Mark Paid, Lock / Unlock School.
- Subscription details, activity log; invoices in mock mode only.

**Drawer, Modules tab:** 16 module switches.

**Drawer, Campuses tab:** Add, Edit (name, area, principal; short code only on Add), Delete. Delete first counts students and staff: blocked while students exist; admins move to another campus; the last campus cannot be deleted. Deleting removes that campus's classes, fees and records permanently.

**Edit drawer:** name, subdomain, city, country, address, logo, owner email (changes their login, after a confirm), amount, billing (Monthly / Yearly), approx. students, payment method, enabled roles. Save stays disabled until something changes; the footer shows why it is blocked. Closing with changes asks to discard.

**Delete school:** Yes/No popup with optional reason. Soft delete, toast with Undo.

**Server limits:** name 120, city 80, country 80, address 240, payment method 80, exception reason 240, amount up to 100,000,000. Over limit is rejected, not cut.

## Add School (`AddSchoolDrawer.tsx`, `POST schools`)

Fields: name (subdomain follows it), city, country, address, logo, owner email, amount, Monthly or Yearly, approx. students, payment method, status (Trial, Active, Grace), single or multi campus (up to 30), roles, and a checklist of features (all ticked).

Server creates: school (the typed amount), campuses, academic session (April to March), discount rules, a School Owner account with a temporary password that must be changed, then emails the credentials. A failure creating campuses or the account removes the school; a failed email, or a failed save of payment method, address and approx. students, does not. Duplicate name or subdomain returns 409.

The drawer stays open with the server message on failure. Closing a dirty form asks "Discard unsaved changes?".

## Revenue And Growth (`RevenueGrowthView.tsx`)

Supabase mode: "Expected monthly subscription" (contract fees of Active and Grace; trials shown apart), trend, unpaid, at-risk (monthly value of Locked). Chart, month report and export use recorded payments plus what overdue or locked schools owe (none yet: "No payments recorded yet."). Month and status filters; Export toasts "Nothing to export" when empty. Mock mode shows demo history.

## Feature Toggles (`FeatureTogglesView.tsx`)

School list, Whole School or one campus, search and filters, Enable All, Disable All (confirm), Undo. A campus switch needs the school switch on. Changes save immediately. With no school: the module list without switches, and an Add School button.

**Server enforcement of a school switch:** `requireApiAuth({ feature })` or `schoolModuleOn` on the module's APIs. Screens are also guarded per role. Campus switches are not checked by the server.

## Billing And Lockout Rules (`BillingLockoutView.tsx`)

Sign-out after 5 full days unpaid is fixed. Left: "Emails to schools" (reminder, due today, overdue, signed out), each with an on/off switch; a row opens subject and message (reminder also days, 1-14); "Sender" opens name, reply-to and from address (empty = platform `EMAIL_FROM`). Right: read-only timeline. Save appears only after a change. Defaults: reminder (2 days) and overdue on, the other two off. Stored in `platform_settings` key `billing_emails`; `api/super-admin/billing-emails`; `lib/config/billingEmailSettings.ts`; sent by `lib/services/billingEmails.ts`.

## Deleted Schools (`DeletedSchoolsView.tsx`)

Stats, search, Export, per-row backup CSV (basic school fields only), Restore, Delete forever (confirm; removes school data, login accounts and settings). The page says schools are deleted after 30 days.

## How To Use (`SuperAdminGuidesView.tsx`, `guides/route.ts`)

Every role: one "All guides" grid (no "Start here"), in sidebar order, topic chips too; database mode lists only guides with an uploaded video (built-in and link guides stay stored, hidden); cards show a frame of the video (user, 2026-12-30). The player drawer of an uploaded video shows only the video and its buttons; for a school role the line under the title has no role name and there is no Close button (the X closes).

Add, edit, remove guide videos per role and page. The drawer has Video (upload only, MP4 or WebM, 50 MB; required for a new guide), Title, Show to and Module (user, 2026-12-30). Super Admin has no guides: no tab and not in Show to (older Super Admin guides stay stored, hidden). Module lists that role's sidebar in order (`SIDEBAR` in the view). Duration is read from the file. Older guides keep their link, key steps and summary on edit; summary is optional in the API. Other roles see only their own guides (School Admin also sees Accountant, Teacher, Parent).

## Account Settings (`SuperAdminAccountView.tsx`)

Picture, name, phone (7 to 20 characters), read-only email, Save. Change Password card (8 to 128 characters, a letter and a number).

## Buttons and messages

| Action | Call | On success | Waits for server |
|---|---|---|---|
| Add School | `addSchool`, `POST schools` | "created" toast with View | yes |
| Edit, Save | `editSchool`, `PATCH schools/[id]` | "School details saved" | yes |
| Status switch, Apply | `editSchool` + status email | toast with Undo | no |
| Module switch | `toggleSchoolFeature` / `toggleCampusFeature` | "<Module> Turned On/Off" with Undo | no |
| Delete school | `softDeleteSchool`, `DELETE schools/[id]` | toast with Undo | no |
| Restore | `restoreSchool` | toast with View | no |
| Delete forever | `permanentlyDeleteSchool` | row removed | no |
| Add / Edit campus | campus routes | toast | no |
| Delete campus | `deleteCampus` | toast | yes |
| Save billing rules, exception | `updateBillingRules` / `editSchool` | toast | yes |
| Add / Edit / Remove guide | `shellStore`, guides routes | toast (Remove has Undo) | no |
| Update Password | `POST /api/auth/password` | "Password updated."; other devices signed out | yes |

Offline or unreachable: "Could Not Reach The Server. Nothing was saved."

## Email

- A `.test` recipient, or `EMAIL_DRY_RUN=1` outside production, is logged and not sent (`lib/supabase/emailDryRun.ts`).
- Bounces arrive at `POST /api/webhooks/brevo` (secret `BREVO_WEBHOOK_SECRET`, 16+ characters, set in Brevo and the host). The school drawer then shows the bounce banner; Resend credentials issues a new temporary password.

## Approved differences from the design

Single Export button, Students (approx.) field, payment method in Edit, bell marks read on close, modals as right-side drawers, the Change Password card, "Read-Only Lockout" wording with a disabled Automatic Lockout switch, "trials excluded" on the plan breakdown.

## Product intent (`ILMCHAIN_BIBLE.md`) that the app does not meet

| Bible says | App does |
|---|---|
| Monthly billing from the first payment date; 15-day trial | Manual statuses, no invoices |
| School Owner role is optional | Forced on at creation; Edit can turn it off |
| Feature sets by plan | Removed by owner decision 2026-12-25 |
| Accountant role off: School Admin gets fee controls | Based on whether an active accountant staff member exists, not on the role switch (code) |
| Parents keep view access in lockout (platform rule) | The Parent View-Only switch has no effect |

## What a billing status does for school users

| Status | Effect |
|---|---|
| Trial | Full access; blocked after `trial_ends_at` (code, not tried live) |
| Active | Full access |
| Grace | Full access with a warning banner |
| Locked, read-only (`blur`) | Can view; writes rejected (`requireWritable`, database rules), except saved screen data (`/api/ui-state`) |
| Locked, force sign-out | Signed out and cannot sign in |
| Deleted | Signed out and cannot sign in |

## Known bugs

None open (retested on local 2026-12-30; old guide wording not run, text guides are no longer shown).

**Fixed 2026-12-30 (branch `fix/seven-open-bugs`):** Restore keeps the school's own status on screen. Leaving Trial clears `trial_ends_at`; a new trial gets 15 days, a locked trial put back keeps its days. The drawer's Activity list is stored (`platform_settings` `school_extra:<id>`, last 20). Over-long campus name, city, head or bank text is refused. Brevo webhook accepts batches.

**Fixed 2026-12-25 (branch `fix/superadmin-high`, verified on the local database, not deployed):**
- Turning the Parent role off no longer blocks student admission. With it off, admission and sibling linking create no parent login and send no email; after it is on again, School Admin sends them (Students page "Send Parent Logins (N)", or the student drawer). `lib/supabase/guardianLogin.ts`, `api/admin/students/parent-logins`.
- A role turned off now blocks signed-in users (API 403; page sends them to login with `reason=role_off`). Direct database reads under RLS are not covered.
- The school grace banner counts from the day Grace started, using the exception or Billing Rules days. A school already in Grace before this fix shows no date.
- Clearing the school address saves.
- Route names (`teacher`, `owner`, `parent` and others, `lib/config/reservedSlugs.ts`) are refused as subdomains.

## Owner decisions

Settled: campus drawer has no email, phone or status; short code shows on Add only; approx. students minimum is 0; lockout is manual; modals open as right-side drawers; "Billing Breakdown" excludes trials.

Decided 2026-12-25, not built yet:
- Ilmchain issues an invoice per school for each cycle; Super Admin marks it paid. Due on the anniversary of the first payment.
- Deleted schools are removed permanently after 30 days.
- Module name "Parent Portal" for the parent side (the admissions module keeps its current name; to confirm).

## Test cases

Cases with results (run 2026-12-25, not yet reviewed by the owner): `docs/qa-cases/superadmin/test-cases.md`. Older bug regression cases are the other files in that folder.

## Payment rule (owner, 2026-12-25; built and verified locally)

- Due date: `next_invoice_date`; for a trial, `trial_ends_at`. Reminder 2 days before, overdue email the day after, signed out after 5 full days unpaid (due 1 Jan: blocked from 7 Jan).
- The state is computed, not stored: `billingState` / `withBilling` in `lib/config/billing.ts`, used by the API guard, middleware, `auth/me`, `public/school` and the Super Admin client; database writes use `sg_is_school_writable`. Stored `Locked` means the Super Admin's own lock. "Grace" in code means "Payment Overdue".
- Mark Paid (school drawer): `POST schools/[id] {action:"mark_paid", due}`; a stale `due` returns 409. Payments are recorded (below).
- Emails: `GET /api/cron/billing-emails` daily (`vercel.json`, 09:00 Pakistan), needs `CRON_SECRET` on the server. Without it no emails go out; lockout still works.
- Release: apply `202612290001_payment_due_lockout.sql`; first run `web/scripts/sql/locked-on-release.sql` to see who would lose access at once.
- Removed: grace days, exceptions, read-only mode, Parent view-only.

## Module switches (server)

`requireApiAuth` reads school and campus switches into `profile.offModules`; `feature:` refuses, open reads return empty. `AuthProvider` merges the user's campus switches into `activeSchool.features`, which hides the pages. A user with no `campus_id` gets school switches only. Owner `notices` and `campuses` APIs are not gated.

## Fixed by the case run (2026-12-25, local)

Edit refuses a duplicate school name; Deleted Schools days-left counts from today; Overview shows one monthly total (locked excluded from Billing Breakdown) and labels a hand-locked school "Locked"; feature switches save once and in order (`saveFeatures`), so Disable All cannot leave a module on.

## Payment History (`/super-admin/payments`, 2026-12-25)

Mark Paid opens a form: amount received, method, transaction ID, date paid (not in the future), optional screenshot. Saved in `school_payments` (migration `202612300001_school_payments.sql`; screenshot kept in the row as an image, about 1 MB at most; the record keeps the school name and survives Delete forever). The page lists payments with search, school and month-paid filters, Reset, total, Export (filtered rows) and View screenshot. Code: `MarkPaidForm.tsx`, `PaymentHistoryView.tsx`, `api/super-admin/payments`. Revenue And Growth does not use these records yet.

## Verified, and not yet verified

Buttons exercised live with the database checked after each: campus add, edit, delete (blocked with a student); delete school; backup CSV; deleted and schools exports; delete forever (logins removed); billing rules save; exception add and remove; guide add, edit and remove; account save; password change. Revenue export produces no file while there are no invoices.

Verified live on 2026-12-25 (local database, throwaway schools): all nine pages at 1440, 1024 and 375 px by screenshot, with no horizontal overflow; school drawer tabs, Edit and Add drawers; Enable All and Disable All match the database after reload; school users are refused Super Admin pages and APIs.

Not yet tried live: resend credentials, trial expiry, guide video upload, picture upload, pixel comparison with the locked design, email delivery (owner tests it by hand).

## Troubleshooting

| Symptom | Look at |
|---|---|
| Styles off | imports in `super-admin/layout.tsx` |
| Wrong icon | `components/design/icons.ts` |
| Undo does nothing | stale refs in `superAdminStore.tsx` |
| Old page in dev | restart `npm run dev` after a build |

## Approved wording (owner, 2026-12-25)

Revenue card "Net monthly trend" is labelled "MoM revenue change".
The Revenue Ledger table was removed (owner, 2026-12-25); cards, chart, month report and CSV export remain.
Overview Billing Breakdown (2026-12-25): rows show the billed amount per year or month; bars are each type's share of the monthly average; footer shows the next payment (amount, school, date) and the monthly average.
AI Assistant (2026-12-25): switch `assistant` (unticked in Add School, so off for new schools; 2026-12-29). `ShellFrame` shows `IlmchainAssistant` on school portals; database mode answers through `/api/mushir` (own records; Google Gemini only if `GEMINI_API_KEY` is set).
School Owner Name and Phone (2026-12-25): required in Add School; optional in Edit only while never entered. Stored on the owner's `profiles` row (`full_name`, `phone`); API `principalName`/`principalPhone` (create), `owner_name`/`owner_phone` (PATCH). Known: `/super-admin/schools?edit=<id>` on a full page load does not open Edit.

- 2026-12-30: Add School shows "Onboarding email not sent" when sending fails or e-mail is not set up; the success toast only says where the login goes.

- Trial to Active (2027-01-01): a due date later than one cycle from today is kept.

## Support login (owner, 2027-01-02, database mode)
Schools drawer > **Roles** lists every account by role; the icon beside a person signs in as them, in a new tab on `NEXT_PUBLIC_SUPPORT_URL` (second address, same app). Access is exactly that account's. No user management in Super Admin.

| Piece | Where |
|---|---|
| Tab and handoff | `components/super-admin/SchoolRolesPanel.tsx`, `app/support/enter/page.tsx` |
| API | `api/super-admin/schools/[id]/users`, `api/super-admin/support/ticket`, `api/support/enter`, `api/support/context` |
| Rules | `lib/support/host.ts`, `lib/support/server.ts`; banner `components/design/SupportBanner.tsx` |
| Table | `support_sessions` (migration `202612480001`, service role only; also the entry log, no screen) |

- Ticket: single use, 60 s. Session: 1 hour or Exit. The account's own sessions stay signed in; sign-outs on the second address are local.
- Password change is refused there: Supabase ends the account's other sessions on any password change (checked locally 2027-01-02).
- A support login updates the account's last sign-in time and cancels its pending Forgot Password link (checked locally 2027-01-02).
- The 1 hour limit is enforced by the app; a token copied out of the support browser could still call the database directly until Exit.
- Changes made in support show under that account's name.
- Local: `npm run dev:local`, Super Admin on `localhost:3011`, support opens on `127.0.0.1:3011`.
- Opening fails: second address unset, pop-ups blocked, or Super Admin opened on the second address itself.

## Recent support logins (2027-01-02)
School drawer > Roles tab lists the last 20 support logins: person, role, time, Active / Ended / Expired (`lib/support/history.ts`).
