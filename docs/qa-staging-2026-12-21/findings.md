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
