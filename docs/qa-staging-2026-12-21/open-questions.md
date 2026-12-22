# Open questions for the owner (to discuss after ALL phases; then fixes + full re-test)
Standing rule (owner 2026-12-21): fix issues found, redeploy staging, re-test, and continue to the next phase without asking. Questions below are collected, not asked mid-run.

## From phase 0/1
1. Region: `vercel.json` functions in `dub1`, database in Singapore. Switch functions to `sin1` (helps Add School ~7 s, payments list 3.5 s, executive overview 3.8 s)? Owner said "leave it" for P1-01 on 2026-12-22; confirm before launch.
2. Must unpaid schools be locked automatically and billing reminders sent on their own (no scheduler exists today; candidate C2)?
3. Receipt e-mail to parents after each payment? (C3)
4. Absence alert to parents and e-mailed online-class link? (C3)
5. Is `EMAIL_FROM` on a verified domain for staging/production? Dashboard settings to confirm: password policy, auth rate limits, redirect URLs, backups/PITR.
6. Trial length is hard-coded 15 days (C1); trial expiry day boundary (C4); lockout cache delay (C5): accept or change?
7. P1-11: slow lists at seed volume (payments 3.5 s, overview 3.8 s): accept for launch, or page/window those lists?
8. Throwaway test schools (`stg-cap-starter`, `stg-cap-growth`, `stg-fix-retest`, `stg-limit-*` if any) stay on staging: keep or leave? (Nothing is ever deleted by QA.)
## Accepted by owner (not questions anymore)
- P1-04 same-name students in one class; P1-10 duplicate rows in one CSV (twins/cousins are valid); P1-12 teacher reads own class only (implemented).
## Added during phase 2
(none yet)
9. (P2-06) Staging Supabase showed bursts of very slow REST/API responses (up to 17–82 s) after hours of load, while Postgres itself answers in 0.4 ms. Which compute size are staging and production on? Please check the dashboard (CPU/IO burst credits, pooler connection limits) before launch; a small instance may throttle under a real school day.
