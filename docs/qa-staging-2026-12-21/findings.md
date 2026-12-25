# Findings (running list; severity candidate until owner confirms)
## Phase 1
| id | sev | role/area | what | evidence |
|---|---|---|---|---|
| P1-01 | minor | SA Add School | UI spinner > 6 s before school appears (create route ~2-3 s + e-mail send); not yet timed precisely | shots/p1-A-after.png |
| P1-02 | minor | SA / campuses | single-campus slug is `campus-1`; client draft predicts `main` | DB campuses.slug |
| P1-03 | cosmetic | Admin Add Student | double space in name kept ("Zara  Malik"); leading/trailing spaces trimmed | DB students |
| P1-04 | note | Admin Add Student | two students with identical name in same class accepted (no warning) | results.log admin-add-student-*-5/6 |
| P1-05 | note | all roles | user forced to change password sees full sidebar; other routes redirect to settings (OK) | results.log forced-nav |
| P1-06 | minor | tooling/app | owner temp password not retrievable by tester after Add School success screen was missed; admin-API reset was needed | progress.md |

### Fix status (owner asked 2026-12-21 to fix before next phase; local code only, staging NOT redeployed yet)
- P1-01 FIXED locally: `api/super-admin/schools/route.ts` runs the 4 independent pre-checks in parallel (root cause also dub1 vs Singapore region: ~12 sequential cross-region calls + e-mail). Re-time after deploy.
- P1-02 FIXED locally: single campus slug is now `main` (multi stays `campus-N`).
- P1-03 FIXED locally: student names collapse inner whitespace (Add Student + CSV import).
- P1-04 NOT CHANGED: identical names in one class are legitimate (siblings/namesakes); owner decision if a warning is wanted.
- P1-05 NOT CHANGED: forced-change user sees full sidebar but every route redirects to settings; design decision.
- P1-06 WITHDRAWN: tester error. Create API returns `onboarding.tempPassword`; script just did not capture it.
Verify after `npm run deploy:staging` (needs owner OK): new school slug=main, name whitespace, Add School timing.

## Phase 1 (cap/CSV tests, 2026-12-21)
| id | sev | area | issue | status |
|---|---|---|---|---|
| P1-07 | MAJOR | Executive campuses / SA Add School | Plan `campus_limit` (Starter 1, Growth 2, shown on pricing) is NOT enforced: Starter school got a 2nd campus (201), Growth got a 3rd (201). | FIXED locally in `api/executive/campuses` POST + `api/super-admin/schools` POST (not deployed; re-test needed). Throwaway schools now hold extra campuses. |
| P1-08 | minor | Admin CSV import | Import blocked at student cap returns HTTP 500 (message correct). | FIXED locally: 400. |
| P1-09 | minor | Admin CSV import UI | A 1,200-row file shows "Import 1200 Students"; refusal appears only after clicking (toast "Maximum 500 Students Per CSV Import Batch", shown twice). Nothing imported. | FIXED locally: modal disables Import and shows a split-the-file message above 500 |
| P1-10 | note | CSV import | Duplicate rows inside one file (same name+guardian) are imported twice, no warning. Admission number is server-generated so "duplicate admission no" cannot occur. | owner decision |
Passed: student cap 300 holds for single add, API import, UI 1,200-row upload and 10 parallel adds (count stayed 300); per-row CSV errors (empty name, missing guardian, bad e-mail, unknown class, discount >100, missing note, bad gender, bad date) all reported; 501-row API batch refused.

## Phase 1 (modules, sanity) additions
| id | sev | area | issue | status |
|---|---|---|---|---|
| P1-11 | minor (perf) | API at seed volume (A 341 / B 734 students) | `GET /api/accountant/payments` median 3.5 s (A), 2.6 s (B); `GET /api/executive/overview` 3.8 s; `challans?month=` 1.5 s; `admin/students` 1.3 s; `teacher/attendance?date=` 1.5 s. None > 8 s. Cause: dub1 functions vs Singapore DB + payload size. | OPEN: owner decision (match regions; window/page payments) |
| P1-12 | minor (owner: restrict) FIXED locally | Teacher read scope | `GET /api/teacher/attendance` and `exam-marks` return the whole campus (341 rows) for a class teacher; writes are own-class only (403 verified). Matches module doc but exposes other classes' data to every teacher. | owner decision |
| P1-13 | note | Payroll | Accountant cannot set own salary or approve own payslip (403, correct); the School Owner sets accountant salary and approves/pays accountant payslips via `/api/executive/accountant-pay`. Works end to end. | info |
| P1-14 | note | Tests API | Tests cannot be created for past dates ("Tests can only be scheduled from today onwards"), so historical tests/test reports must be built with PATCH to Completed; online class time must be "10:30 AM" format; asset needs category. Behaviour as designed. | info |
Verified OK (phase 1): families via `/api/admin/families` (3 parent logins + forced first sign-in; <2 students refused), parent with children on 2 campuses sees both (children=2), tests 34/36, diary 41/45, online classes, notices (4 per school, notify:false), PTM saved, parent complaints/suggestions/feedback + owner resolve, expenses 24+ per school + 8 assets per campus (asset creation admin-only), staff attendance, salaries + payroll Nov/Dec draft -> Approved -> Paid, owner approve/pay of accountant payslip, payment edge cases (overpay, decimal, zero, negative, future date, bad method, bad id all refused; two parallel full payments -> exactly one 201), tenant isolation via user JWTs (0 foreign rows for 10 roles), DHA admin sees 0 Gulberg students.

### Owner decisions 2026-12-21
- P1-04 ACCEPTED (same-name students in one class are fine).
- P1-10 explained to owner (same student twice in one CSV is admitted twice; each gets challans). Decision pending: skip/flag rows whose name + guardian match an existing student in that class?
- P1-12 owner: teacher must see only own class. FIXED locally: `GET /api/teacher/attendance` and `/exam-marks` filter by the teacher's classes (`teacherClassIds` in `lib/supabase/teacherScope.ts`, inner-join on students.class_id); no classes -> empty list. Re-test after deploy: teacher1 must see only Class One-A rows (A: 25 students), none of the other classes. Check the Teacher UI pages that read these lists (attendance, exam marks, reports) still work for a teacher with one class.

### Re-test after staging redeploy (2026-12-21, alias -> ilmchain-atlopuraw-ilm-chain.vercel.app) — evidence run/logs/retest.log
- P1-07 VERIFIED: SA create Starter x2 campuses 400, Growth x3 400; owner add-campus on Starter/Growth 403 with upgrade message.
- P1-02 VERIFIED: new single-campus school has campus slug `main`.
- P1-03 VERIFIED: "  Zara   Test    Khan " stored as "Zara Test Khan".
- P1-08 VERIFIED: import at cap returns 400.
- P1-09 VERIFIED: 1,200-row CSV -> Import button disabled + "at most 500" message (shots/retest-p1-09.png).
- P1-12 VERIFIED: class teachers (A, B) read only own-class rows on attendance + exam-marks (28 and 21 rows, 0 foreign); admin still sees 341; Teacher pages /teacher, /attendance, /exams, /students load, 0 console errors (shots/retest-p1-12-*.png).
- P1-01 NOT RESOLVED: Add School still ~7.2 s from submit to school visible (was > 6 s). Pre-checks now ~0.7 s; the rest is ~8 sequential DB/auth writes + e-mail send, each a Dublin->Singapore round trip. Real fix = align function region with the DB (vercel.json regions dub1 -> sin1), which also helps P1-11 (payments 3.5 s, overview 3.8 s). Needs owner decision (deploy config). Severity stays minor.

## Phase 2 (per-role walk) — running list
| id | sev | role/page | what | status |
|---|---|---|---|---|
| P2-01 | minor-major (to size) | School Admin (A) / `GET /api/admin/attendance-summary` | 500 "Could not load attendance." seen once during the sweep; the RPC `campus_attendance_summary` took 10.2 s on its first authenticated call (then 1.6 s, 0.2 s) while the sweep ran; `authenticated` role has statement_timeout 8 s, so a cold call times out. Warm plan is 146 ms. Re-measure cold in isolation. | investigating |
Sweep artefacts (not app bugs): PDF buttons "NO-EFFECT" because the sweep stubs `window.print`; "EMPTY-WRITE" on prefilled edit drawers (school profile, discount rules, issue reply) because the form was not empty; tab/filter buttons that are already active.
| P2-02 | info | Accountant (A) sweep side effect | The sweep's "empty submit" on the Record Payment drawer recorded one real payment: RC-87056031, PKR 5,000 Cash, 2026-12-22, challan d7048b98…, student 6e735763… (created 2026-12-21 21:04 UTC). The drawer is prefilled with valid defaults, so this is app behaviour, not a bug. Added data only, nothing deleted. Phase 4 reconciliation must count it (Al-Hira fee_payments = 1,449: 1,445 seeded + 3 edge-case tests + this one). | noted |
| P2-03 | info | Accountant (A) | Bulk-challan drawer empty submit → POST /api/accountant/challans refused with 400 (server validates). | ok |
| P2-04 | tool | Parent (A) settings | Sweep reported ENUM-ZERO; page opened directly shows 15 controls (profile form, Upload/Remove Picture, Change Password) and 0 console errors (`run/shots/p2-parent-settings-A.png`). Tool failure (page not yet rendered), not a pass: re-run `PAGES=settings` after the chain. | to re-run |
| P2-05 | info | Teacher (A) `/teacher/syllabus` | Empty state "No subjects are assigned to you yet. Ask your school admin to assign them in School Setup." teacher1 has no subject assignment, so 0 controls is correct. Syllabus tick flow is tested after an admin assigns a subject (phase 3). | noted |
| P2-06 | major (to size) | Staging backend, all roles | Intermittent very slow responses after ~3 h of sweeps: `GET /api/public/school?slug=` took 36 s, 82 s, then 2–10 s; direct PostgREST `select id from schools where slug=…` took 1.3–4.5 s and one 17 s cold call, then 0.4–0.7 s; the same query runs in 0.4 ms inside Postgres, network to Supabase is 22 ms, `/auth/v1/health` 0.17 s. Effect: Roshan parent `GET /parent/tests` returned 504, every later parent page enumerated 0 controls, and the Roshan admin2 / accountant2 / admin3 / Super Admin sweeps failed at sign-in (90 s timeout). Cause is on the PostgREST/pooler/compute side (cold or throttled instance), not in a query. Needs the Supabase dashboard (compute size, CPU/IO, connection pooler) before go-live. Failed sweeps are tool failures and are being re-run. | open, owner/dashboard question Q9 |

## Phase 2 resume (2026-12-22)
- Owner "Students" / "All Issues" / "Save School Name" no-effect: active-tab or unchanged-form re-clicks, not app bugs.
- Owner issue drawer "empty submit" PATCH: sweep bug (wrong field cleared), the existing reply was re-submitted unchanged; with notify on by default this may have re-sent the issue_reply e-mail (count in phase 4b from notification_logs).
- Al-Hira accountant sweep recorded one more real payment via "Save And issue receipt" (not in the skip-list then; fixed). Count it in phase 4.
- P2-01 attributed to P2-06 (function is already security definer, warm plan 146 ms); no code change.
- Fix (local, not on staging yet): migration 202612260001 revokes anon execute on sg_* functions and wraps auth.uid() in plan_configs_read_all.
| P2-07 | major (to size) | Accountant (B, 734 students) | `/accountant` takes 9.8 s: `GET /api/accountant/challans` 6.2 s, `payments` 5.3 s (both load every row). Extends P1-11. Evidence run/logs/p2-timing-roshan-acct.log. | open |

## Step 3: migration + deploy (2026-12-22)
- Migration 202612260001 applied to staging: 0 sg_* functions callable without sign-in. Deployed commit f0bd6d1 (ilmchain-7hogejwjl). db-check OK; preflight OK on second run; RLS probe 26/38 tables with data, 12 empty (not proven).
- P3-01 (minor, open): first preflight after deploy saw demo schools ("Riverside Montessori — Expired (Read-Only Lockout)", "Beaconwood Academy ...") on the Super Admin page. Not reproduced after. Likely cause: `AuthProvider` seeds `MOCK_SCHOOLS` in Supabase mode until live data loads (`components/auth/AuthProvider.tsx:74`), and the Super Admin store copies it.

## Step 4: API permission grid (2026-12-22, commit f0bd6d1) — run/api/*.json, run/logs/api-grid*.log
- 896/896 cells run; 0 role violations; 0 5xx except the Brevo webhook (503 "not configured": fails closed). 889 marked PASS, 7 NOTRUN (webhook).
- Proves the role gate only. Bad-input, cross-school/campus isolation and feature-off cases are step 5.
- P4-01 (config): set the Brevo webhook secret on staging and production, or e-mail delivery status is never recorded.
- Tool: ledger.cjs derives expectations from all handlers of a route file and maps superadmin to `super_admin` (routes use `superadmin`), so 82 cells were re-judged per handler.

## Step 5: security and isolation (2026-12-22, f0bd6d1) — run/logs/sec-{rls,rls-control,api,signout,accounts}.log
- Database isolation (10 users, both schools): 2,448 checks, no cross-school/campus/family read or write, no self-escalation, no RPC leak. The 20 flags are timetable_slots' BEFORE trigger answering before RLS; a valid foreign insert is refused (42501).
- API: foreign-id reads/writes/deletes refused and victims unchanged; uploads, login error text, security headers (except CSP) OK; CSV export escapes formulas; forced-password and deactivated users blocked (within the 8 s cache).
- P5-01 (minor-major): after sign-out a copied session cookie still works on the API (200 at +90 s) until the access token expires: apiGuard/middleware verify with getClaims (local signature check). /api/auth/me does refuse it.
- P5-02 (config, check prod): Supabase public e-mail signup is ENABLED (disable_signup=false). A self-made account reads only plan_configs and writes nothing, but it should be switched off in the dashboard.
- P5-03 (minor): no Content-Security-Policy header. Authenticated JSON is sent `public, max-age=0, must-revalidate` (not stored by the CDN; prefer `private, no-store`).
- Not a finding: "sb_secret_" in the JS bundle is supabase-js's prefix check, no key.
- Not tested: rate limits / brute force, locked and expired-trial schools (step 4b scope), page-guard rows, stored XSS per screen, signed-URL expiry. No before/after row-count snapshot; victim rows were re-read individually.
- Data added (tagged): stg-cap-growth fixtures (QA-STG*), throwaway users +stg-sec-*. Ledger table/policy/sec rows not marked yet.

## Step 6: money reconciliation (2026-12-22) — run/logs/recon*.log, recon*.txt, p6-*.log (Al-Hira + Roshan)
- Raw data: receipts = challan paid_pkr, no over-payment, negative or fractional money, duplicate receipt/challan/payslip numbers; payslip net and attendance deduction formulas hold.
- API and screens match raw rows: accountant payments/challans/payroll (3 accountants) and overview cards, owner per-campus billed/collected/overdue/month history/attendance/students, owner Fees And Expenses (Dec) incl. net surplus, parent amount due and paid, Super Admin active subscription value.
- P6-01 (unproven): Roshan Gulberg accountant screen showed "Could Not Load Fee Records" in two checks; 5 later loads fine; this machine logged ERR_NETWORK_CHANGED in the same window.
- Note: stored fee_challans.status stays "Unpaid" for overdue challans (5,127); checked screens derive status, other readers of the column not audited.
- Not checked: CSV/PDF exports, printed vouchers/receipts, admin reports, payroll screen, concession rules per student, month rollover.

## Step 7: slowness investigation (2026-12-22, f0bd6d1, read-only)
- Roshan accountant, API alone (2 runs): challans 2,736 rows 2.28 MB 5.8 s cold / 3.0 s warm; `slim=1` 1.63 MB 2.5-2.7 s; payments 1,297 rows 0.94 MB 1.9-2.9 s. Request path `bom1::dub1`.
- Same queries in Postgres under RLS: challans page 36 ms, payments page 2 ms, students 2 ms. So P2-07 / P1-11 is mostly outside query execution. Likely cause (not yet proven by test): functions in dub1, DB in ap-southeast-1, several sequential round trips plus MB payloads. Proposed test: `vercel.json` regions `sin1`, deploy staging, re-measure (needs owner OK; same file is used for prod, so confirm prod DB region).
- P2-06: `pg_stat_statements` shows max 5-6 s across unrelated statements, including `SET client_min_messages` (5.7 s, 2,261 calls). Suggests instance stalls rather than slow queries (inference; stats have no timestamps). Postgres uptime was 3 h 26 m at check time (a restart happened; cause unknown). shared_buffers 224 MB, max_connections 60 (small compute). Cache hit 100%.

## Step 7-8: fixes, redeploy, re-test (2026-12-22, uncommitted on f0bd6d1, deploy ilmchain-drrcgylg6)
- Correction to step 7: Postgres time WITH the joins and JSON used by the routes is 35-71 ms per 1,000-row page (the 2-36 ms figures above were bare selects). Direct PostgREST from the test machine 0.4-0.8 s per page (one 1.8 s).
- Fixed P2-07 / P1-11: `vercel.json` region dub1 -> sin1. Same-time A/B (6 runs each, median total): challans 3.4 s -> 1.1 s, payments 2.4 s -> 0.8 s, admin/session 0.94 s -> 0.22 s. Before any prod deploy confirm the prod Supabase region (same file).
- Also: challans bank lookup runs in parallel; payments no longer joins `students`; accountant client uses a Map instead of per-payment scan.
- Mitigated P3-01 (cause unproven): Super Admin store shows no schools until live data loads, also before the session is known (not reproducible before or after, so not proven).
- Fixed P5-03 (part): `apiOk`/`apiError` send `Cache-Control: private, no-store` (verified on staging). CSP still missing.
- Re-test: typecheck, lint:tokens, build OK; preflight and db-check OK; API grid 896/896, 0 role violations, 7 webhook 503 (P4-01); recon.cjs 46 checks, 7 mismatches only Roshan acct1 screen read before load (4 reloads then showed matching figures, 6.6-7.6 s); recon2.cjs 24 checks, 1 mismatch Al-Hira parent screen read before load (3 reloads matched). Not re-run: sec-rls, sec-api, browser sweeps.
- The test machine's network dropped repeatedly (ERR_NETWORK_CHANGED, ENOTFOUND, 2 MB control download 7-8 s); likely cause of P6-01 and the earlier "Could Not Load Fee Records" (inference).
- Still open: P2-06 (dashboard graphs), P5-01, P5-02 (disable public signup), CSP, P4-01, P1-01 (Add School not re-timed).

### Review follow-up (same day, final deploy ilmchain-crkuo35xx)
- P7-01 (MAJOR, pre-existing, FIXED): parent portal showed "Amount Due PKR 0 / All fees paid" while loading and after a failed load (`loading` ended before the session was known). Teacher showed "No classes assigned yet" and School Admin "Students Enrolled 0" after a failed load. All three now show a skeleton/loading state or "Could Not Load Your Data" (verified on staging by delaying/aborting the APIs; parent, teacher, admin). Executive already handled it; Super Admin not probed.
- recon.cjs 46 checks 0 mismatches; recon2.cjs 24 checks 0 mismatches (scripts now wait for loaded values; each needed a 2nd attempt because of local network drops). This replaces the 7 + 1 mismatches above.
- A/B median total dub1 -> sin1 (4 runs): executive/overview 7.0 s -> 1.9 s, admin/students 1.6 s -> 0.5 s.
- `Cache-Control: private, no-store` confirmed on a signed-in 200 and a 403. Not covered: `api/auth/{me,signout,password}` (return `NextResponse.json` directly).
- First preflight after the region deploy failed with ChunkLoadError; a later run passed.
- API grid: 896 cells, 0 role violations; public/session cells are not role-judged and were not compared one by one with the step 4 run. It ran before the final client-only deploy.
- Ledger: 1,895 rows, 994 OPEN, 894 PASS, 7 NOTRUN: release verdict is still PARTIAL.

## Full run (2026-12-22, staging ilmchain-crkuo35xx = e002ccf code)
Passed (evidence in run/logs):
- walk2.log: 141/141 pages (SA + 5 roles x Al-Hira, Roshan) load with no console/API errors and no page-level overflow at 375-1920; 450/450 wrong-role/anonymous page requests refused. Contact sheets of Al-Hira + SA at 375/1280 reviewed by eye (not the other widths or Roshan).
- sec-rls 2,448 checks (only the known 20 trigger-order flags), sec-rls-control, sec-accounts, sec-api 49/53.
- exports: every Export/CSV/PDF/Print button produced output; collections, challans, payroll CSV totals equal screen figures.
- lifecycle.log (throwaway school, restored): locked blur = read only, writes 403; force sign-out and expired trial = APIs 403 and sign-in blocked with message; trial ending today still allowed; fees off = fee API 403.
- sync.log 24/24: complaint and reply, notice, payment, attendance, diary, expense seen by the other roles; 0 e-mails. Add-only records tagged QA-STG-SYNC (plus PKR 100 cash payment and today's Class One-A attendance on Al-Hira).
- Demo logins rejected; no secrets in tracked files; no "SMS" wording in src.

New findings (not fixed):
| id | sev | area | issue |
|---|---|---|---|
| P8-01 | minor | GET staff-attendance, executive/staff, teacher/attendance, teacher/exam-marks | bad query parameter returns 500 with raw database error text |
| P8-02 | minor | executive header 375px | long owner name covers the logo/bell |
| P8-03 | minor | School Setup campus profile | empty tagline shows “” and blank address/website rows |
| P8-04 | minor | topbar date line | same day shows "Week 21 of 43" (owner, teacher) and "Week 38 of 52" (admin, accountant, parent) |
| P8-05 | major (owner decision) | Billing And Lockout Rules | "Automatic Lockout" setting is stored but nothing reads it, no scheduled job; lockout and reminders are manual |
| P8-06 | minor | Billing Rules text | "Blur Mode" describes a blurred lockout screen; the app shows a read-only banner |
Note: already-signed-in users can still load page shells up to 5 minutes after a force sign-out or trial expiry (middleware cache); APIs refuse within seconds.
Tester error: the bad-input test renamed the Roshan Gulberg admin (long name accepted, cut to 120). Restored to "Rabia Anwar".

### Fixes (2026-12-22, local only: not committed, not deployed)
Verified on a local production build + local DB: typecheck, lint:tokens, build OK.
- P8-01 bad query values now 400 (staff-attendance, executive/staff, teacher attendance and exam-marks).
- P8-02 long profile name truncated in the phone header (design-fixes.css).
- P8-03 empty tagline, address and website rows are hidden.
- P8-04 Teacher and Owner used demo session dates for the week line; all roles now show Week 38 of 52.
- P5-03 `/api/auth/*` no-store; CSP limited to frame-ancestors, base-uri, object-src, form-action (scripts/styles not restricted).
- Open, owner decision: P8-05, P8-06 (billing automation and its text), P5-01 (signed-out cookie).

### Read-only button sweeps (2026-12-22/23, writes blocked; run/walk/*/stdout.log)
Al-Hira admin and Super Admin, Roshan accountant, parent, admin. No new defect confirmed.
- Checked: "Escape does not close" on Edit School = the Discard Unsaved Changes confirm (by design). "Save Changes not clickable" on admin Edit School Profile = disabled until a change (by design).
- Not checked one by one: other Escape / Save Changes reports (same drawers, likely same cause); NO-EFFECT reports (mostly the already-selected tab); EMPTY-WRITE on Class Timings (form is prefilled, likely valid).
- "Loading chunk 4219 failed" and "Failed to fetch RSC payload" appear in all runs; likely this machine's network drops, not proven.
- Not exercised: 355 controls on accountant Classes (MAX=400 cap); destructive submits.

### Write and password flows (2026-12-23, throwaway school stg-cap-growth, no e-mail sent)
run/logs/flows.log, auth.log. Class add/edit, student with 10% discount, challan, late fine, over/negative/double payment, CSV import validation, payroll draft-approve-pay, upload limits, forced password change, reset link (single use), deactivation, forgot-password rate limit: passed. Three failures in flows.log were script errors (wrong amount/field), re-checked OK (payment race: 1 of 3 accepted).
| id | sev | issue |
|---|---|---|
| P9-01 | minor, owner decision | Section capacity is not enforced by the API: CSV import put 9 students in a section of capacity 5 |
| P9-02 | minor, same decision as P5-01 | After a password change a second session cannot refresh (checked), but its current access token works until it expires (up to 1 hour) |
Note: a section with students can be deleted (confirm dialog says students stay); they keep the old class name.
Roshan screenshots (375, 768, 1280, 1920) viewed as contact sheets: no new layout defect (images predate 2762b30).

### Promotion, accessibility, slow network, dates (2026-12-23, deployed 2762b30)
- promo.log 12/12 on stg-cap-growth: confirm plan, Start New Year (2027-28), promote/repeat/pass out/left, alumni, challans and payments kept, cannot start twice.
- a11y-slow.log: 16 pages, every visible control has a name, images have alt; slow-network load shows no error card. Not a full accessibility audit.
- dates.log (browser clock only, server date not moved): 1 Jan and 1 Apr render; one blank page was a network drop (re-run OK twice).
- exports-2762b30.log: 48/53 buttons produced output (rest are two-step drawers or "Nothing To Export"); Print works with the new CSP. 3 pages not reached (network).
| id | sev | issue |
|---|---|---|
| P9-03 | major | A section with students can be deleted; the students keep the old class name, there is no screen to edit a student's class, and the promotion plan then refuses to save until the section is re-created |
| P9-04 | major, P7-01 fix incomplete | Teacher Overview while loading shows "0 Classes", "All caught up" and a blank school name |
| P9-05 | minor | After the session end date, before a new year is started, the date line reads "Week 53 of 52"; after starting a new year early it reads "Week -14 of 53" |
| P9-06 | major | Accountant Collections cards are hardcoded "Collected in December" and "Outstanding (Dec)" (CollectionsView.tsx:74,77), wrong in every other month |
| P9-07 | major (product gap, owner decision) | A student cannot be edited after admission (route has only GET/POST; docs/modules/school-admin.md lists "Edit details" as disabled): wrong name, class or phone cannot be corrected |
Chunk 4219 = global-error bundle, served 200; both blank parent pages rendered on re-run: network drop. A dropped script leaves a fully blank page.
Not exercised (NOTRUN): 355 accountant Classes controls (repeated rows), On Due Date / No Marks / Left School / Unmarked buttons, server-side date rollover, rest of /admin/reports, /admin/expenses, /admin/test-schedule, /teacher/exams exports on 2762b30, full accessibility audit.

### Fixes for the full run (2026-12-23, on staging: migration applied, `d85ffdb` deployed, preflight and session check passed)
Checked on a local production build (Apex local DB, throwaway records only):
- P9-01 capacity, P9-03 delete refused, P9-07 student edit (other school 404, accountant and teacher 403, removed section, fixed-PKR discount kept, caps enforced), P9-06 month labels (January), P9-05 week numbers (before start and after end), P9-04 teacher loading.
- P9-02 / P5-01 sessions (migration 202612270001): a signed-out or password-changed session is refused once its guard cache expires, so up to 8 s later. The check covers the app's API only: a stolen token used directly against Supabase still works until it expires.
- P8-05 / P8-06: screen says lockout and reminders are not automatic, and "Read-Only Lockout". The automatic job is NOT built (no invoice data to drive it).

## Final run (2026-12-24/25, `d85ffdb`)
Summary, verdict and open items: `REPORT.md`.
