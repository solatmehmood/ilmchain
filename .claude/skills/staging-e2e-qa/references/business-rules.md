# Business rules, time logic and notifications (phase 4b): every rule proven by changing time and state on staging

> Where this file differs, `CLAUDE.md` wins: no subscription plans or size limits, grace or read-only mode (rules 15, 16); no forced password change; no SMS; one Export button, CSV only; school/person columns left-aligned (rule 6).

Why this file exists: no scheduler exists (`vercel.json` has no crons/schedules; no `schedule` job; `api/schedule` is a read-only timetable snapshot). Every "automatic" behaviour is therefore either **evaluated at request/render time from the date** or **triggered by a user action**. Each rule below must be exercised on a **throwaway school** (never School A/B): set state with the service-role client (`schools.status`, `trial_ends_at`, `lockout_mode`, `deleted_at`, challan `due_date`, etc.), then check every layer that enforces it: `middleware.ts` (pages), `lib/supabase/apiGuard.ts` (APIs, with a short read cache), `AuthProvider`/`LockoutGate`/`schoolChrome` (UI, banners, auto sign-out), e-mails, and what each role sees. "Today" = `getAppToday()` in Asia/Karachi (00:00–05:00 PKT is still "yesterday" in UTC).

Candidate findings read from the code on 2026-12-21 (UNVERIFIED until reproduced; each also has a row below):
- C1 New schools get `trial_ends_at = today + 15 days` hard-coded (`api/super-admin/schools/route.ts`), while Billing Rules lets Super Admin set `trialDays` 1–90 and the UI banner says "15-Day Free Trial" fixed: the setting may have no effect.
- C2 `graceDays`, `autoLock` ("automatic lockout"), `parentViewOnly` and the four billing templates (`reminder`, `due`, `grace`, `lockout`, triggers `before/due/grace/lock`) are saved by `api/super-admin/billing-rules` but nothing evaluates them: no job moves a school Active → Grace → Locked, and no billing reminder/due/grace/lockout e-mail is ever sent automatically. Only Trial expiry is automatic. The owner must decide whether launch needs this.
- C3 Notification events `payment_receipt`, `meeting_link`, `absence_alert` are allowed for roles but no code path sends them (receipt after payment, online-class link, absence alert to parent).
- C4 Trial expiry bites the day AFTER `trial_ends_at` (`trial_ends_at < today`), and the banner date wording may promise the end date itself; check both against the PKT boundary.
- C5 `apiGuard` caches the profile/school lookup for reads: a lockout/deactivation may take up to the cache TTL to stop reads (writes skip the cache). Measure the delay.

## B1. Trial and plan expiry
- New school with status Trial: `trial_ends_at` = today + N (record N; compare with Billing Rules `trialDays` after changing it to 7 and 30; C1).
- Set `trial_ends_at` to yesterday / today / tomorrow / null: owner, admin, accountant, teacher, parent login (page redirect reason `trial_expired`), existing logged-in session mid-use (`AuthProvider` auto sign-out toast, text must match the real trial length), API call 403 text, Super Admin still works, school login page message, public/school endpoint.
- Boundary at 00:00–05:00 PKT: compute expected expiry from PKT date, not UTC.
- Trial → Active (Super Admin Change Billing Status): access returns for every role without re-login problems; `trial_ends_at` cleared or ignored; e-mail trigger; Overview/Revenue/Billing counts move.
- Active school with an old `trial_ends_at` is never blocked (only `status === 'Trial'` expires).
- Extending a trial (edit `trial_ends_at` or re-set Trial): UI path exists? Result reflected immediately.

## B2. Billing state machine (Trial / Active / Grace / Locked) and lockout
- Every transition by Super Admin (all 12 ordered pairs): resulting access per role, banner text, `lockout_mode` (blur vs force_signout), billing-status e-mail triggered exactly once with correct previous/new status and summary, `notification_logs` row, Super Admin lists/filters/KPIs.
- **Grace**: full access; banner shows "full access until <refDate + grace days>" where days = per-school `graceOverride.days` else platform `graceDays`; override reason stored; date wording correct across month end.
- **Locked + blur**: reads allowed; every write API 403 (`requireWritable` routes: sample all write routes); UI read-only overlay copy; each role's pages usable for reading; parent view-only rule (`parentViewOnly`: enforced or cosmetic?).
- **Locked + force_signout**: middleware and API refuse; live session ends (UI + API); login page explains.
- Automatic movement (C2): put a school in Active with `next_invoice_date` far in the past, wait, re-check after request traffic and after the next day boundary: state must be unchanged unless the product intends otherwise; record the result; ask the owner.
- Deleted school (soft delete): every role refused; Deleted page lists; restore returns access and data; `delete_reason`; hard purge exists? (what remains: auth users, storage, `platform_settings` extras).
- Propagation delay (C5): flip a school to force_signout and poll a logged-in user's read API every second; record seconds until 403; same for deactivating a user and for a role change.

## B3. Plan limits and features
- Real plans (`plan_configs`): Starter 14,000 PKR / 300 students / 1 campus, Growth 28,000 / 800 / 2, Enterprise 48,000 / unlimited. New school copies `monthly_fee_pkr` and `student_limit` from the plan; editing a plan afterwards: does it propagate? what do existing schools show?
- Student cap (`enforce_student_cap` trigger): exactly at the limit, limit+1 via UI admit, CSV import (single file crossing the limit: rejected as a whole or partial? message), parallel admits, re-admitting a left student, alumni/left students not counted, limit raised/lowered (downgrade below current count: existing data untouched, new admits blocked).
- Campus cap: second campus on Starter refused with a clear message; Enterprise allows 3+.
- Feature switches (`schools.features`) and `enabled_roles`: each off → route FeatureGuard + API (`options.feature`) 403 + sidebar/bell/search entries hidden; on → works; plan "included features" saved but not applied (known: confirm current state).
- Billing Rules validation: grace 1–30 whole days, trial 1–90, lockout mode enum, booleans; invalid → 400 with clean text; persistence across reload; no effect claims in UI that are not true (C1, C2).

## B4. E-mail and WhatsApp notifications: full inventory (10 event types)
For each: who can trigger, trigger point, recipient, single send, `notification_logs` row (status, error text), content (links on the real app domain, no SMS, correct amounts/names, Urdu names), failure honesty (provider error → `failed` + UI says so; no key → `queued` + UI says "not connected"), recipient rules (no e-mail → `none` text), tenant/campus scoping (cannot target another school's guardian), role gating (`ROLE_ALLOWED_EVENTS`: accountant only fee_voucher/payment_receipt/overdue_reminder; teacher only meeting_link/event_notice/absence_alert; parent none: try each forbidden event per role = 403).
| Event | Trigger in code | Verify |
|---|---|---|
| `credentials` | school create, credentials resend, staff create, student/family create (parent login) | temp password in mail logs in; resend rotates; bounce shown |
| `billing_status` | Super Admin status change (`billing-status-email`) | one per change; previous/new; summary text per state |
| `password_reset` | Forgot Password | generic response; link single-use/expiry; not sent for unknown e-mail but same UI; rate limit |
| `fee_voucher` | accountant Class Fees "send voucher/reminder" | audience = selected unpaid students; amount = challan balance; month label |
| `overdue_reminder` | accountant Defaulters | audience = overdue only (due date < today PKT); amount incl. fine; repeated click = duplicate mails? (throttle/confirm) |
| `issue_reply` | complaint reply (admin/owner) | default "Notify via Email" checkbox state; one mail |
| `event_notice` | owner notice publish | audience filter; one mail per recipient; double-click publish = no duplicates |
| `payment_receipt` | **none found (C3)** | after a payment is recorded: is a receipt mail expected? ask owner; record behaviour |
| `meeting_link` | **none found (C3)** | online class / PTM created: link mailed? |
| `absence_alert` | **none found (C3)** | attendance marked absent: parent alerted? (Supabase-mode owner rule: no "parents notified" wording) |
Also: billing templates `reminder/due/grace/lockout` (C2) — confirm no send happens; fee reminders have no scheduler: nothing sends on its own, ever. Count every send of the run (≤ 25), each to `+stg-` addresses only; WhatsApp: number normalisation to `+92…`, `wa.me` fallback link text, config validation, nothing auto-sent.

## B5. Fee and money timing rules
- Due date and Overdue: derived at read time from `due_date < today(PKT)`; test challans due yesterday / today / tomorrow across 00:00–05:00 PKT; one shared fee-status rule on every page; part-paid overdue shows Partial.
- Late fine (`discount_rules.late_fine_pkr`): applied once, only after the due date, stored in `fine_pkr` or computed (find out which and who writes it); parent Amount Due, voucher, receipt, Defaulters amount, e-mail amount all equal; paying exactly the due amount, due minus fine, plus fine; fine on an installment plan.
- Challan generation: month/campus/class; regenerate = no duplicates; new student mid-month; discount rule changed after generation; challan numbering collisions under parallel generate.
- Concessions and sibling rules re-evaluated when a sibling leaves, is added, or a family link changes.
- Month rollover: last day of month 23:30–00:30 PKT for payments (`paid_date`, month buckets), attendance, payroll month.
- Receipts/numbering: unique across parallel payments; reprint identical.

## B6. Academic calendar logic
New school session = current April–March year; session/term row is per school (an edit from any campus changes all); attendance date window and edits after the day; exam term options (First/Mid/Final); promotion → Start New Year only when every campus confirmed (run on a throwaway school): new session row, class rosters, fees for the new year, attendance counters reset, alumni moved, parent access to a passed-out child, owner has no part; repeat/promote counts add up; January and 31 March → 1 April rollovers in all "this month/this year" defaults.

## B7. Payroll and staff lifecycle rules
Slip states draft → approved (School Owner) → disbursed (accountant); no skipping or reversing; edit blocked after disbursal; absent-day and deduction formulas with boundary values (0, working days, > working days, other deduction > gross); staff leave/suspend/reactivate effects (login, payroll inclusion, class assignment, `on_leave`); self-salary guard (`sg_guard_staff_salary_self`); staff attendance month > 1000 rows.

## B8. Account and credential lifecycle timing
`must_change_password` flow and landing; temp password reuse after change; reset-link expiry and single use (`generateLink`); session refresh/expiry; deactivated user mid-session (C5); password policy (min 8, letters + digits) enforced server-side on every password path (create, reset, change); school slug/e-mail uniqueness races.

## Evidence
Each B-item produces: the state set (SQL text with before/after), the observed result per role/layer, timing numbers, screenshot or response file, and the verdict. Candidate findings C1–C5 end as FAIL (with severity), PASS, or "owner decision" with the owner's answer recorded.
