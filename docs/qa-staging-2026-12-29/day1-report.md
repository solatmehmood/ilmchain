# Day 1 report (29-30 Dec 2026)

Target: https://ilmchain-staging.vercel.app (staging database). Preflight and database check passed.

## Data created (kept)
| School | Campuses | Classes | Students |
|---|---|---|---|
| A Crescent Model School (Lahore, PKR 85,000 monthly) | 3 | 7 | 50 |
| B Margalla Heights School (Islamabad, PKR 420,000 yearly) | 1 | 3 | 30 |
| C Riverside Learning Academy (Multan, PKR 18,000 monthly) | 1 | 1 | 8 |

Also: logos, 5 School Admins, 5 Accountants, 11 teachers, parent logins, 2 sibling families, subjects, timetables, syllabus topics, one calendar event per campus, Monday to Saturday session. Logins: `web/.env.staging-run5.local` (git-ignored).

## Passed
School creation, owner sign-in and logo, staff, classes and fees, students (drawer and import), sibling link, every saved login, every page of one login per role per school (no console errors), Logout.

## Bugs
| ID | Severity | Issue | State |
|---|---|---|---|
| D1-01 | Major | Staging had no e-mail keys | Keys added, mail delivers. `GEMINI_API_KEY` still Production only (owner) |
| D1-02 | Major | School Setup month calendar had 6 columns | Fixed |
| D1-03 | Minor | Interrupted timetable save leaves a class half saved | Fixed: the whole save is one database transaction (branch `fix/timetable-atomic-save`). Classes already half saved need One Day edits |
| D1-04 | Minor | Sibling link accepted `p..a1@...` | Fixed |
| D1-05 | Minor | Toast claimed the e-mail was being sent | Fixed |
| D1-06 | Cosmetic | "principal", "1 sections" | Fixed |

## Owner decision
Mid-month admissions get 7 days: voucher due the 10th, or admission + 7 days if later (branch `fix/admission-due-days`). The 14 vouchers already raised keep 29 Dec. Retest on staging: Moiz Warraich (Crescent, Class Eight-A) admitted 30 Dec, voucher due 6 Jan: pass.

## Not run
School name Save; campus profile and campus names (still Campus 1, 2, 3); Daily routine (attendance, diary, fee collection, figures, bell); discount rules save; owner e-mail check by hand.

## Data notes
- Import Students vouchers are opt-in (box unticked), so the 74 imported students have none. Day 2: Bulk vouchers before fee collection.
- Accounts created before the e-mail keys (3 owners, campus admins and accountants, first teachers) got no welcome mail.
- Some timetables have free periods (my script interrupted the first saves). Fill them with One Day edit on Day 2.
- The two sibling parent logins use a mistyped e-mail (`+p..a1`, `+p..b1`, my script). Change the guardian e-mail on Day 2.

## Next
Day 2: normal school day.

## Fixes and retest

Branch `fix/staging-day1-bugs`, commit `72cb527`, merged to `dev`; CI passed, staging deployed 30 Dec 00:38. Local: all fixes pass, production build OK. Staging retest: D1-02, D1-04, D1-06 pass. D1-03 and D1-05 retested locally only (both passed on staging later on 30 Dec).

D1-03 retest on staging (30 Dec, commit `a5e4721`, migration `202612450001` applied first): a refused save left the database unchanged; week and One Day saves each sent one request (about 1 s).
