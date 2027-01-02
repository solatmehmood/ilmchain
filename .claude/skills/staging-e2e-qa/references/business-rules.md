# Business rules, time logic and notifications (phase 4b): every rule proven by changing time and state on staging

Exercise each rule on a small throwaway school (never the realistic seed): set dates with the service-role client, then check every layer: `middleware.ts` (pages), `lib/supabase/apiGuard.ts` (APIs, cached reads), UI banners and auto sign-out, e-mails, and what each role sees. "Today" = `getAppToday()` (Asia/Karachi). Rules live in `lib/config/billing.ts`.

## B1. Billing status (derived from the due date on every request)
- A school has an agreed amount, monthly or yearly; no plans, limits, grace settings or read-only mode; every feature unless unticked.
- Due date = `trial_ends_at` (Trial) else `next_invoice_date`. Up to and on that day: Trial/Active; after it: Overdue (`Grace`) with banner; after 5 full unpaid days (due + 6): signed out, every role, page and API.
- Check due yesterday / today / +5 / +6 days, across 00:00–05:00 PKT.
- Super Admin Lock / Unlock: lock signs everyone out at once; unlock restores. Record seconds until a signed-in user is refused.
- Mark Paid (amount, method, screenshot): next due moves one month or year, school reopens, row on Payment History (month and school filters).
- Changing cycle or Trial to Active restarts the due date from today.
- Deleted school: every role refused; restore returns access and data; days left counts from the delete date.

## B2. Features and roles
- Each feature switched off: sidebar, bell, quick search and page guard hide it and the API returns 403; on again works. Students And Admissions cannot be off. AI Assistant starts off (Phase 2).
- Optional roles (School Owner, Accountant, Parent) off: sign-in and API refused; Parent off does not block admission.

## B3. E-mail inventory
Each: who can trigger, recipient, one send per action, `notification_logs` row, links on the staging domain, no SMS, failure logged as `failed`.
- `credentials` (school create, resend, staff create, parent login), `password_reset`, `fee_voucher`, `overdue_reminder`, `issue_reply`, `event_notice`, `billing_status`.
- Billing e-mails (reminder, due today, overdue, signed out): switches and text on Billing And Lockout Rules; sent by `api/cron/billing-emails` once a day, needs `CRON_SECRET`; without the secret the route returns 403. Vercel runs crons on production deployments only.
- No code sends `payment_receipt`, `meeting_link` or `absence_alert`: owner decision.
- Per role, each forbidden event returns 403. Count sends (25 at most without asking).

## B4. Fee and money timing rules
- Cash or Online (1Link) only; a 1Link reference is used once per school (except months of one student saved together, or siblings paid the same day).
- Record Payment has no amount or date field: ticked months paid in full, dated today; the API accepts today only.
- Part payment only as one installment (2 or 3 parts); late fine and overdue follow the next unpaid part's date (`lib/services/installments.ts`).
- Late fine applied once after the due date; same figure on parent, voucher, receipt, defaulters, e-mail.
- Challan generation: no duplicates on repeat or parallel runs; receipt numbers unique.
- Month rollover 23:30–00:30 PKT for payments, attendance, payroll.

## B5. Academic calendar
Session April–March; Holiday may be back-dated within the current month and closes attendance for those classes; no two papers overlapping for one class or classroom; Promotion: class teacher recommends, each School Admin confirms the campus, Start New Year only when all campuses confirmed (throwaway school), Alumni, parent keeps access to a passed-out child, owner has no part.

## B6. Payroll and staff
Salary rules (free absent days, every N late/absent/leave days cut); deduction type per salary; draft, approved, paid in order; paid slips fixed; self-salary guard; School Owner may add, edit, delete and pay any staff; teachers matched by account, never by name.

## B7. Accounts
Every new account gets its own temporary password; no forced change (first sign-in opens Overview); reset link single use; password min 8 with letters and digits; deactivated user refused mid-session.

## Evidence
State set (before/after SQL), result per role and layer, timing, screenshot or response file, verdict.
