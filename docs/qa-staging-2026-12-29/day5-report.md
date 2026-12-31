# Day 5 and final report (run 31 Dec 2026)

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
