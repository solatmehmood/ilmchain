# Staging E2E QA report (2026-12-21 to 2026-12-25)

**Verdict: PARTIAL. This is not a GO for production.**
`ledger.cjs gate`: rows 1905 | OPEN 117 | PASS 1584 | FAIL 12 (blocker 0, major 6) | NA 105 | NOTRUN 87 (owner-accepted 0) | stale unreviewed 0

Target: https://ilmchain-staging.vercel.app, build `d85ffdb`, Supabase project `gopqygoeaywdxzyifbiw`. Production was not touched.

## Findings (none fixed during this run)

| Severity | Finding | Evidence (under `run/`) |
|---|---|---|
| Major | Super Admin Overview shows demo schools when the school list fails to load | `shots/sa-demo-on-load-failure.png` |
| Major | Money figures are cut off at 1024px (School Owner Overview, School Admin Reports) | `shots/sheets/*-1024.jpg` |
| Major | Automatic lockout, grace and billing reminders are not built (owner decision) | `findings.md` P8-05 |
| Major | Staging was very slow or down three times on 2026-12-25 (10 to 40 s, HTTP 504 and 544). The first two happened during an automated page sweep; the third check, after the sweep stopped, still timed out. A read-only SQL check then showed the database idle, no lock waits, cache hit 100%, so the cause is **not established** (platform, gateway or the tester's network are all possible). Related: earlier intermittent slow bursts (P2-06). Compare production compute size before go-live | `logs/outage-*.log`, `logs/sweeps-roshan*.log` |
| Minor | Account Settings phone number is cut off at 1024px (Accountant, Teacher, Parent, Admin) | `shots/sheets/` |
| Minor | Promotion page does not catch a failed load (`PromotionView.tsx` `load()`): no message on network failure | `walk/alhira-alhira-admin1/stdout.log`, code |
| Minor | `/design-system` public page shows demo school names | ledger page row |
| Minor | No `robots.txt` and no `noindex` | `logs/http-checks.log` |
| Cosmetic | Same browser title on every route | `logs/http-checks.log` |
| Cosmetic | "1 campuses" on a single-campus Owner Overview | screenshots |

Behaviour to know: signing out on one device ends every session of that user within about 8 s.

## Later tests (2026-12-25)
`run/logs/state-tests.log`, 48/48 pass: billing and trial states, all write routes refused when locked or deleted, soft delete and restore, parallel challan generation and payments.
New finding (minor, from code, not fixed): `lib/services/superAdminApi.ts` counts the 30-day restore window of a deleted school from the fixed date 2026-12-08, so the days left are wrong in Supabase mode.
The list below was written before these tests.

## Not tested
- **Testable but not run:** all OPEN rows (billing and trial transitions for all roles, school soft delete and restore, locked-school write routes, parallel payments and challan generation, several business-rule checklist rows, button sweeps for the Roshan campuses), plus NOTRUN rows for: reload and two-tab editing, refund and payment proof, meeting request approve or decline, payroll slip, some data creation paths, plan limits on this build, idle sessions, teacher and parent in DHA and Johar (need throwaway logins), the Al-Hira owner Attendance page and teacher Syllabus page sweeps.
- **Needs the owner or production access:** e-mail delivery, webhook, clock-dependent checks, dashboard, backups, DNS.
- **Not covered with data:** Timetable and Syllabus screens showed only empty states in both schools.
- **Sweep findings not rechecked:** Escape on the Add School and Add Video Guide drawers; some tabs that showed no change (By Subject, Student Trend, Day List, Upcoming/Past, On Due Date). Edit School "Save Changes" was seen disabled before an edit; that it enables after a valid edit was not confirmed.
- Blank teacher pages were seen once in the page walk, passed on re-run, cause unknown.

## Known limits
- A stolen token still works directly against Supabase until it expires (P9-02).
- The middleware page-shell cache lasts up to 5 minutes.
- The CSP does not restrict scripts or styles.

## Owner actions
1. **Rotate the staging database password.** It was printed in a terminal error message during this run. It is not in git history.
2. Check the Supabase dashboard (CPU, disk IO budget, connections) for 2026-12-25.
3. Turn off public signup in Supabase Auth.
4. Set the Brevo webhook secret, confirm the production database region and backups.
5. Test on a real phone and laptop, test e-mail flows and printing.

## Test data added to staging (nothing deleted)
Test schools tagged `QA-STG` / `stg-*`. In each of the three Roshan campuses: class `QA-STG-ISO` section Z, one student and one PKR 1,000 challan (these change Roshan totals).

## Fixes after the run (2026-12-25, branch `fix/staging-qa-final`, commit `4bb9c93`, deployed to staging)
Fixed: demo schools on Super Admin load failure; money values cut off in stat cards (901px and up); profile phone field cut off (901-1180px); Promotion load failure message; `/design-system` returns 404 in Supabase mode; `robots.txt` and `noindex`; "1 campuses". Checked: `tsc`, `lint:tokens`, production build and a browser run against the local database (the single-campus wording was not exercised). Super Admin pages now show "Could Not Load Data" when schools, plans or billing rules fail. `noindex` applies to staging and localhost only. UI baselines (`docs/qa-specs`) not re-taken.
Correction: portal pages already have per-role titles; only the public pages share the default title. Not changed.
Not fixed: automatic lockout and billing reminders (needs owner decision), staging slowness (cause unknown). Re-tested on staging (`run/logs/final-verify.log`): load failure, clipping, phone field, `/design-system` and `robots.txt` pass. Ledger after re-test: rows 1905, OPEN 117, PASS 1593, FAIL 3 (major 2: lockout automation, slowness; 1 cosmetic: page titles), NOTRUN 87. Verdict PARTIAL.

2026-12-25 11:14: staging slowed again (auth health timeout, REST 21 s) right after one page sweep of the Roshan owner portal (`run/logs/sweeps-roshan3.log`). Remaining sweeps stopped.
