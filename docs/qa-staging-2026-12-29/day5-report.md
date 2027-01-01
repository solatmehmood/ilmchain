# Day 5 and final report (run 31 Dec 2026)

Current result and verdict: the 1 Jan section at the end. "Not run" and the verdict below are 31 Dec.

Staging, `dev` at a805d42.

## Day 5 pass
- Final result completed (Urdu entered): 151/300, 3 of 3 subjects, 50.3%, grade D, position shown
- Teacher attendance Export matches the search
- School C unpaid: warned at 5 days; at 6 days open session refused and sign-in blocked; returns after Mark Paid; text file as payment screenshot refused; due date put back to 28 Feb 2027
- Late fine: overdue voucher collects PKR 3,800 + 500
- Teacher recommends Promote (11) and Repeat (1); School Admin sees them

## Earlier in the run (Days 1-4)
See day1-report.md to day4-report.md. Bugs found on Days 1-4 are fixed and retested on staging.

## Minor, fixed and retested after the run
- Parent Report Card print has no school or student name
- Accountant class sheet row shows the amount without the late fine; Record Payment adds it

## Not run
- School C Confirm Promotion, Start New Year, Alumni (permanent; needs owner's yes)
- Billing reminder e-mails (`CRON_SECRET` not in the staging env file); inbox arrival of any e-mail
- 1 Jan routine, 1-3 Jan server-date checks
- More than 1,000 rows; Firefox, WebKit, real phone; AI Assistant (Phase 2)

## Production: not ready yet
- App: no open blocker or major bug found
- Still needed: own Supabase project, pending migrations (`docs/OPEN_ITEMS_LOG.md`), password policy and Auth rate limits, first Super Admin, e-mail delivery check, Start New Year check, `dev` merged to `main`

## 1 Jan 2027 (real date, 12:30 PKT; staging deployed 31 Dec 20:22, just after `f41d7ec`)

Pass
- All 11 class teachers: attendance and homework dated 1 Jan
- AC: 93 January vouchers (due 8 Jan, no duplicates); 9 January vouchers paid (5 cash, 4 online)
- AC: one December voucher paid 1 Jan (School B, PKR 12,300): closed, receipt dated 1 Jan
- AD: School B pages open; students, Jan billed and collected match the database; complaint opens
- OW: Crescent and Margalla January fee figures match the database; Crescent attendance 41 of 51 matches
- Owner, Admin, Accountant, Teacher, Parent pages (one Crescent login each, no guides or settings): no page errors, error text or sign-out
- SA pages load in January; January payroll empty, December slips separate
- Bell: parent, admin and owner items open the right place; SA, Accountant, Teacher have none

Bugs, all minor; fixed on `fix/day5-bugs`, checked locally, staging retest pending
- D5-01: School Admin > Tests And Exams calendar opens on December 2026 on 1 Jan. Month comes from this week's Monday (`TestScheduleView.tsx:60`). "Today" button then works.
- D5-02: Parent bell: after Mark All Read, reload shows 3 unread again. Read state is not saved (`pcUi.tsx:119`); Admin stays cleared.
- D5-03: School Admin Overview says a complaint is "awaiting a reply ... first response" though it was replied to (status still Open). Owner bell words it correctly.

Seen
- Fee collected differs by basis: Accountant "Collected This Month" 34,400 (payment date), Owner and Admin January 22,100 (voucher month)
- The same 1Link reference is accepted on several payments

Not run
- 2-3 Jan date checks; billing reminder e-mails and inbox arrival; January payslip generation
- School C Confirm Promotion, Start New Year, Alumni
- More than 1,000 rows; Firefox, WebKit, real phone; AI Assistant (Phase 2)

Production verdict: not ready yet (same needs as above); no blocker or major bug found.
