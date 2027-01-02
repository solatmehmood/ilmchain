# Staging end-to-end run, 2 Jan 2027

VERDICT: GO for a pilot, with the conditions below. The ledger gate still says PARTIAL (1265 rows open), so this is not a full sign-off. Retested on `dev` 2dcc2dd.
Target: ilmchain-staging.vercel.app, `dev` 7c3277b, Supabase `gopqygoeaywdxzyifbiw`. Production not touched. Nothing fixed.

## Passed
- Preflight, DB check.
- API permission grid, 1,015 cells: no unauthorised access.
- Cross-school reads and writes through the API (18): nothing leaked or changed. RLS probe, 154 policies: no cross-school access (18 rows unproven, no data).
- Support login, all five school roles; normal sessions unaffected.
- Billing dates on Riverside: on time, overdue warning, signed out after 5 days. Restored. Super Admin lock and unlock on `green-valley`: all five roles, open and new sessions.
- Module switched off: 11 writes refused on `green-valley`.
- Signed-in stranger with no profile: no school data, cannot create a school or profile.
- Net Surplus, fee revenue, received, salaries paid, accountant collected: screens match the database.
- Attendance, diary and payment still save after Start New Year.
- Password rules, reset link single use, deactivated user refused, Forgot Password rate limit.
- Every page at 1024 / 1440 / 1920 (except E5).
- Money in SQL: payments, statuses, numbers, payslips consistent; owner billed and collected match the database.
- Every page of six roles at 390 / 768 / 1366: no console errors.
- New school `green-valley` through the screens: add school, logo, staff, setup, students, attendance, homework, vouchers, payment, tests, marks, online class, meeting, feedback, complaint and reply, salary rules and payroll.
- Same school through the API: feature off/on, promotion, Start New Year, alumni, delete and restore.

## Found now
| # | Severity | Finding |
|---|---|---|
| M1 (fixed) | Major | Late fine missing from Defaulters balance and totals, its Export and reminder e-mail amount, and Owner / Admin overdue figures. Collect asks PKR 9,500; Defaulters shows 9,000 (Crescent, Campus 2, Daniyal Awan). E-mail and Export: from code. |
| E1 (fixed) | Minor | Feature switched off: GET APIs of diary (seen live), attendance, exam marks, online classes, tests, meetings, complaints still answer their own role; DELETE timetable and class subject reach the record lookup (from code / 404). |
| E5 (fixed) | Minor | Timetable (Teacher, Parent) table 58px wider than its card at 1024. |
| E2 (fixed) | Cosmetic | School Admin > Results table 5px wider than its card at 1366. |
| E3 (fixed) | Cosmetic | Same browser title on the public pages. |
| E4 (fixed) | Low | `npm audit`: postcss inside Next 15.5.29 (1 high, 1 moderate), build tool; fix needs Next 16. |
| E6 (fixed) | Low | Old `plan_configs` table (unused, 3 rows) readable by any signed-in identity. |
| E7 | Watch | Once, another session still got data right after a password change; refused at once on the rerun. |

## Rerun after fixes (2027-01-02, logs in `run/rerun/`)
| Check | Result |
|---|---|
| M1 late fine: Owner API, Accountant Overview and Defaulters against SQL | Pass (PKR 9,500). Export and reminder e-mail amount use the same value; not run |
| E1 module off: 5 reads empty, writes and deletes refused | Pass (25/25) |
| E2, E5 widths: every page, 390 to 1920 | Pass |
| E3 page titles, both addresses | Pass |
| E4 `npm audit --omit=dev` | 0 |
| E6 signed-in stranger sees no rows | Pass |
| E7 | Cause found: session check is cached up to 8 s for reads (`apiGuard.ts`). By design; not changed |
| Preflight, database check | Pass |
| Password flows (twice), cross-school, support login | Pass (13/13, 13/13, 18/18, 17/17) |
| Billing dates and lock | 21 pass; 4 rows were a script expectation (401 instead of 403, still refused) |
| Payments: back date, over balance, two at once, 1Link reuse | Pass (4/4) |
| Bad input on 145 API methods | 141 clean, 4 expected (no-input actions, webhook unconfigured); no row counts changed |
| API role grid | 7 rows: Brevo webhook unconfigured (503), as before |
| Database policy probe | 18 rows without a positive control, as before; no cross-school row read |

## Conditions for production
1. Turn Supabase public signup off.
2. Production setup below, including migration `202612490001`.
3. Owner checks real e-mail delivery, the billing e-mail job and a real phone.
4. Start with one or two schools, watched, before selling widely.

Not run: upload and script-injection tests, Export file contents, Mark Paid screen, notices to bells, installments, saving inside a support session, every button, Firefox/Safari, slow network, print.

## Owner decisions
1. Supabase public signup is still enabled on staging (open since 25 Dec). Turn off, also on production.
2. Start New Year can run months before the new session starts: work dated today goes into the new session and attendance figures restart at 0. Block or warn?
6. Late fine: confirm it should count in overdue figures (M1).
3. A replied complaint stays "Open" unless the admin changes the status. Keep?
4. Password change in a support session is refused. Keep, or add a separate Super Admin action?
5. No receipt, online-class link or absence e-mail is sent. Needed for launch?

## Known, not built
No invoices table; no parent payment-proof upload; Start New Year copies no subjects or timetable; Accountant and Admin load all vouchers at once; bounced e-mail stored as `failed`; no screen for the support entry log; CI does not move the support address; WhatsApp and AI Assistant are Phase 2.

## Older items
| Source | Item | Today |
|---|---|---|
| 12-21 | Security headers, robots.txt, `/design-system` | Fixed, checked |
| 12-21 | Automatic lockout and overdue | Built, checked |
| 12-21 | Billing reminders | Built; job not run (no `CRON_SECRET`) |
| 12-21 | Demo schools on load failure, Promotion load message, clipped money and phone | Fixed then; only layout rechecked |
| 12-21 | Staging slowness | Not reproduced |
| 12-21 | Deleted school days left from fixed date | Fixed (code) |
| 12-21 | Signup enabled | Still open |
| 12-21 | Rotate DB password | Owner; not known |
| 12-21 | Copied token works until expiry; CSP does not limit scripts | Unchanged (header checked) |
| Day 5 | D5-01..03, U-2, U-3 | Fixed then; not rechecked |
| Day 5 | U-1 stuck parent placeholder, "Could Not Load Your Data" | Not reproduced |
| Carried over | Bell unread after reload | Parent fixed (D5-02); not rechecked |
| Carried over | Forced-password items (F1, F5, 403s) | Obsolete: no forced change |
| Carried over | Double toast on profile save, cleared phone kept, contrast check, deep link `next`, avatar URL, mock smoke 85/96 | Not rechecked |
| Cases | AC-VCH-DUE-01 | Due date 7 days: checked; month change not |
| Cases | SA-FEAT-12, SA-SUP-11, PA-TT-02, AC-EXP-F1 | Not run |

## Not verified
- Needs owner: e-mail inbox, billing e-mail job, Brevo webhook (unconfigured, 503), real phone.
- Runnable, not run: upload / XSS / bad input; Export files; Mark Paid and Payment History screens; notices to bells; activity charge; installments, 1Link reuse, double click; saving in a support session (SA-SUP-12); add/delete campus, replace campus admin; every button on every page; Firefox, WebKit; slow network; print; over 1,000 rows on staging; 3 Jan date checks.

## Before production
Own Supabase project, all migrations, first Super Admin, second support address, `CRON_SECRET`, verified sender domain, password policy and rate limits, signup off, backups, rotate the staging DB password (25 Dec), `dev` into `main`.

## Data added on staging
School `green-valley` with staff, 6 students, 3 parents (now on session 2027–28, one alumna), plus throwaway accountant accounts from the password test. Riverside lock/date changes restored. Logins `D_*`, `D1_*` in `.env.staging.local`.
