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

Bugs, all minor; fixed on `fix/day5-bugs`, retest on staging passed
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

## Untested items, run 2027-01-01
| Item | Where | Result |
|---|---|---|
| Same-name teacher: staff list, class teacher, meetings | Staging | Pass (second teacher's screen had no meeting to open: read-only screen view not checked) |
| Duplicate student name warning | Staging | Pass (not saved) |
| Import with bad guardian phone | Staging | Pass |
| Promotion "Goes to" kept after Save Draft | Staging | Pass (School C, last class) |
| Trial dates, Super Admin activity log (School C, restored) | Staging | Pass |
| Results, Exams tab, School A | Staging | Pass (1 of 23 evaluated, 50.3%, matches marks); Tests tab not checked |
| December draft payslip approved and paid on 1 Jan | Staging | Pass (stays December) |
| January payslips, one campus | Staging | Pass (2 slips, left unpaid) |
| Over 1,000 rows (693 students, 2,079 vouchers, 1,058 payments) | Local | Pass (Dec screen figures match database; another school with 1,059 payments on one campus: Oct receipts and Export 454, PKR 3,552,200, match) |
| Owner month picker, 10 months back | Local | Pass |
| Billing reminder job, own secret, no e-mail keys | Local | Pass (logged "queued", no repeat, 403 without secret; due-day e-mail is off by default) |
| Promotion, Alumni, Start New Year; old-session class subjects | Local | Pass (17/18; one network drop, page rechecked clean) |
| Firefox and WebKit, five school roles, School A | Staging | Pass (Super Admin not included); see finding U-1 |

Not tested: 2-3 Jan dates (not reached); real phone; e-mail inbox arrival; reminder job and Brevo batch on staging (owner's secrets); School C Confirm Promotion and Start New Year on staging (needs owner's yes); AI Assistant (Phase 2).

Found in this run (owner: fix all; fixed on branch `fix/test-findings`, tested locally 2027-01-01, not yet on staging):
- U-1 Parent How To Use / Online Classes sometimes stayed on the loading placeholder after 9 s (3 of 8 loads in one script; Firefox timeouts in one run). Not reproduced in 40 later loads. Cause unknown. Change: parent reads stop after 30 s and show Try Again.
- U-2 Super Admin: a school set to Trial and back to Active gets a new due date one cycle from today (School C: 28 Feb became 1 Feb; put back in the database). A school already paid ahead would lose its paid date. Fixed: a later due date is kept.
- U-3 Parent meetings API returns every meeting of the campus (agenda, notes, student ids) to any teacher; the screen shows only their own classes. Fixed on read and save.

Left on staging (School A): second "Amna Rauf" teacher account, two January draft payslips, December payslip now Paid. School C: Promotion draft with Class Two-A set to "Pass Out (last class)" (was blank), two extra Lock / Unlock activity entries.

Later on 2027-01-01: U-1 to U-3 passed on staging. School C: all 12 students set to Repeat, plan confirmed, session 2027–28 started (12 active, same class, 0 alumni; admin, teacher and parent pages load).

`fix/open-items` on staging 2027-01-01: salaries by paid date, sibling reference, dropped/hung reads, sign-in message, every page of six roles passed. Parent pages once took 6-16 s to fill (2.6-3.1 s on timed recheck): cause unknown.
