# School Admin (admin1, Gulberg) - market-launch QA report
Env: prod build :3013, Supabase local, today 2026-12-18. Server was shared with other agents running in parallel, so load times are inflated; noted where relevant. Report only, no source edits.

## Coverage counts
- Pages walked 1440 + 375: 19/19 (overview, setup, students, siblings, attendance, online, test-schedule, test-reports, exams, ptm, reports, expenses, complaints, promotion, alumni, guides, settings, timetable, syllabus). Console/network/overflow/undefined/broken-image scan on every one; screenshots in /tmp/qa-launch/shots/admin/ (looked at ~25).
- Login: landing /admin OK (0.4s), wrong password gives inline "Invalid email or password for QA-Test Al-Noor Grammar School." OK.
- Forms exercised with bad input: Add Student, Import CSV (3 rows), Record Expense/Asset, Schedule Test, Schedule PTM, Edit Profile, Complaint reply, Link Siblings (empty). Flows end to end with DB check: admit (valid, Urdu/emoji, <script>), import 2+1 bad, expense, asset, attendance mark/save, test schedule + edit, PTM, complaint reply, profile edit. All test rows cleaned up (exact ids); complaint reset to Open; school profile email now qa-test-school@ilmchain.test (was empty), PTM-302 left in platform_settings (no UI delete).
- Not run: see bottom.

## Findings
| ID | Sev | Page | Steps | Expected | Actual | Evidence |
|---|---|---|---|---|---|---|
| A1 | blocker | Attendance (Monthly Track), Reports (Attendance tab, avg), Students KPI | Open Monthly Track Dec 2026 | Per-student days = 15 (DB), 352 students, 19 below 85% | `GET /api/teacher/attendance?month=2026-12` returns exactly 1000 of 5280 rows (PostgREST max_rows 1000 cap; route asks limit 5000). UI shows "Days marked 2" for Ahmed Raza (100%) while Students export says 93.3%; Absent 56, "Needs Attention 54" vs DB 19 below 85%; Reports avg 94.4% vs DB 94.7%. Silent, no warning. Same cap hits daily route `?date=` (limit 500): a campus with >500 students marked in a day is truncated | src/app/api/teacher/attendance/route.ts:83; /tmp/qa-launch/shots/admin/attendance-monthly2-1440.png |
| A2 | blocker | Exams And Results | open page | Marks for First Term: 1408 rows, 477 students | `GET /api/teacher/exam-marks?term=First%20Term` -> 500 "canceling statement due to statement timeout" (authenticated role has 8s timeout) every time, even for a single request; page shows 0/477 evaluated, 0/96 sheets, no error shown to user except red toast. Query itself is 3 ms as superuser, so the cost is RLS/students embed under the admin role. Also affects Promotion Final %, report cards | route.ts:60-80; shots/admin/exams-1440.png |
| A3 | blocker | Reports > Fees & Defaulters | open /admin/reports (default Dec 2026) | Billed 4.01M, Collected 2.85M (DB) | Default view shows Collected PKR 0, "No challans in period", Fee Collection By Class empty, Overdue empty, stays 0 after 12s. Clicking Nov 2026 then Dec 2026 shows correct 2,853,180 / 4,011,800. First render race with ensureChallansSince / student mapping | OperationalReportsView.tsx:49-54,164; shots/admin/reports-1440.png |
| A4 | major | Students And Admissions, Reports | Overdue Fees KPI, class table "Overdue fees" | DB: 546 unpaid past-due challans (Oct 49, Nov 156, Dec 341), ~PKR 1.19M outstanding; Accountant shows overdue by due date | Students page shows Overdue Fees 0 / PKR 0 and every class "None": it counts only challan status "Overdue", which nothing sets (DB statuses Paid/Partial/Unpaid). Reports page derives overdue by date, so the two admin pages disagree | StudentsAdmissionsView.tsx:58,110 |
| A5 | major | Expenses vs Reports | Asset qty 6 value 540,000 (and my test asset qty 3, amount 30,000) | One consistent asset total | Expenses page counts value as total (540,000 / 570,000); Reports "Spend This Month" says "PKR 3,240,000 assets" / 3,330,000 (qty x value). Form label "Amount (PKR)" does not say per unit or total. QUESTION for owner | shots/admin/reports-1440.png |
| A6 | major | Add Student | Save with defaults | Gender and DOB empty unless chosen | Gender preselected Female and Date of Birth prefilled 06/01/2020; saved silently (DB date_of_birth 2020-06-01, gender Female) so a fabricated DOB is stored | shots/admin/addstudent-1440.png |
| A7 | major | Add Student | Name of 5000 chars | Validation message (max length) | Accepted; DB silently truncates to 120 chars; success toast prints all 5000 chars. Whitespace-only and empty are correctly rejected; `<script>` stored raw but rendered escaped (no dialog); Urdu/emoji OK | t7 output |
| A8 | major | All admin API calls under load | other agents hitting server | Transient DB errors give 5xx/retry | `requireApiAuth` returns 403 "Account is inactive or missing." whenever the profiles lookup errors (timeout), so a loaded DB shows red toasts "Account Is Inactive Or Missing" / "Could Not Load Saved Data" (seen on Complaints, Timetable, Expenses `/api/admin/session` 500, Guides `/api/executive/staff` 500). A real user would think the account was disabled | src/lib/supabase/apiGuard.ts:257-259; shots/admin/timetable-1440.png, complaints-1440.png |
| A9 | major | Complaint reply | open a complaint | Email-notify unchecked or clearly optional | "Notify Reporter & Campus Admin Via Email" is checked by default, so a quick reply sends email. (I unchecked it) | shots/admin/complaint-drawer.png |
| A10 | major | Setup > Edit Profile | phone = "abc" | Phone format error | Saved with "School Profile Saved" (known gap: phone format). Blank email is rejected even though stored value was empty (cannot clear email); stale/duplicate error banners stay when retrying | t22 |
| A11 | minor | Form errors (Add Student, Schedule Test) | bad email / marks 1e9 | Readable text | "Guardian_email Is Not A Valid Email Address", "Total_marks Must Be An Integer Between 1 And 200" (raw API field names). Errors from previous attempts are not cleared (two banners at once) | t8, t17 |
| A12 | minor | Schedule Test | submit without Syllabus Topics | Message names the missing field | Message says "Add a title, date, time and total marks." while the empty required field is Syllabus Topics (field is starred, highlighted) | shots/admin/test-added.png |
| A13 | minor | Schedule PTM | save without class | Class required or clear wording | Saved; toast reads "every family in . Families see it in the parent portal." (empty class). Seeded PTM notice (Dec 24) is not listed on PTM page ("0 meetings") | t20 |
| A14 | minor | Import CSV | row with unknown class (Class Nine-Z) | Row flagged in preview | Preview says "3 Ready To Import" and lists 2 rows; after Import: "2 Students Imported ... 1 skipped by server". Bad row not flagged beforehand. Status column clipped in drawer ("Rea") | shots/admin/import-preview.png |
| A15 | minor | Students / Setup / Promotion class codes | view class table | 6A, 7A... | Code shows "A"/"B" for Six-A, Six-B, Seven-A..., "-1A" in Setup for Six-A; Setup list order starts at Four-A | shots/admin/setup-1440.png, re-students |
| A16 | minor | Test Reports | Class One-A | % <= 100 | "Class average 128%, Grade A+, Strongest subject Mathematics 128%" because tests.avg_score (32) > total_marks (25); seed also marks tests dated 21 Dec (future) Completed. Student ranking all "—" (no per-test scores, KNOWN) | shots/admin/test-reports-1440.png |
| A17 | minor | Loading states | Expenses, Students, Monthly Track first paint | Skeleton or spinner | While data loads pages show zeros and empty states ("No students enrolled in this campus yet", "PKR 0", "No records in session to date") that look like real empty data | shots/admin/attendance-monthly-1440.png, asset-drawer.png |
| A18 | minor | Setup | Campus Profile card | Hide empty rows | Phone and email rows show an icon with no text | shots/admin/setup-1440.png |
| A19 | minor | 375px | Attendance register, Promotion, Import preview | Usable without sideways scroll | Tables clip: Late/Leave buttons, promotion Status/Actions (Open) and drawer status column need horizontal scroll | attendance-375, promotion-375 |
| A20 | cosmetic | Expenses chart | All Session | Months with data | Chart includes empty "Jun" 0 bar before Oct | expenses-1440.png |
| A21 | minor | Schedule Test (create) | typed duration 30 in create form, once | Stored | DB duration_min NULL and reopened drawer shows default 20 (edit of duration to 45 saved fine). Not reproduced on a second attempt (that attempt created nothing); treat as suspected, re-test | t17/t18/t19 |
| A22 | cosmetic | Settings/others | admission no for new students STU-######## vs seed ANG-####; Students "Enrolled (Dec 2026) 3 / 480 new this session" (all seeded rows counted as new: seed admitted_on 2026-04) | data note |

KNOWN (not new): student export is a zip; test-report per-student scores "—"; Account Settings phone clearing; first-sign-in 403s.

## Numbers reconciled (DB vs UI)
| Page / number | UI | DB | Match |
|---|---|---|---|
| Overview students / staff / sections | 477 / 14 / 16 | 477 / 14 (12 teachers + 2) / 16 | yes |
| Attendance today 18 Dec | 93%, 12/16 sections | 328/352 = 93.2%, 12 classes marked | yes |
| Daily register Class One-A | P25 A3 L3 L0 | P25 A3 Late3 | yes |
| Attendance monthly (Absent / below 85% / days per student) | 56 / 54 / 2 | all 15 days; 19 below 85% | NO (A1) |
| Students avg attendance | 94.7% / 19 below | 94.7% / 19 | yes |
| Reports avg attendance | 94.4% | 94.7% | NO (A1, truncated) |
| Dec fee collected | 2,853,180 (after toggle) / 0 (default) | 2,853,180 | only after toggle (A3) |
| Dec billed | 4,011,800 | 3,841,300 + fines 170,500 = 4,011,800 | yes (Overview showed 4,011,300 earlier; payments/fines changed by other agents during run) |
| Nov billed/collected | 4,054,300 / 3,835,650 | 3,841,300+213,000 / 3,835,650 | yes |
| Full session collected | 10,719,830 | 4,031,000(Oct, includes overpay)... Oct shown within 10,719,830 via min(paid,total) | plausible; Oct paid 4,031,000 > billed 4,059,300? not separately verified |
| Overdue fees (Students) | 0 | 546 challans | NO (A4) |
| Expenses running costs / total | 1,310,400 / 1,850,400 | 1,310,400 + asset 540,000 | yes |
| Expense add: KPI after saving 12,345 | 1,322,745 | +12,345 | yes, DB row verified |
| Assets (Reports) | 3,240,000 | 540,000 value x qty 6 | inconsistent with Expenses (A5) |
| Complaints | 4 open | 4 open | yes |
| Students CSV export rows | 482 | 482 | yes |
| Exams Students evaluated | 0/477 | 477 with marks (1408 rows First Term) | NO (A2) |

## Performance (note: shared server under parallel load, so treat as upper bound)
Login 0.4s. Page nav to data (1440, cold): overview 2.7s, setup 1.3s, attendance 3.9s, online 1.8s, tests 2.8s; students 7.8-17s, siblings 15s, test-reports 15s, exams 15-23s (then fails), reports 26s, timetable 23s. Several 375 runs 1-2s when server was quiet. API: attendance?month 3-5s/531KB for one month (will grow), attendance?date 2s, exam-marks 8s then 500, students 0.1s/368KB. Tables paginate at 20 rows; search works; 482 rows fine.

## Not run + reason
- Email delivery (by brief); Setup class/staff add and edit, Add Event, Edit Session, sibling Link submit, Promotion Save/Confirm/Start New Year (irreversible), alumni with data, Exam Progress and print cards (blocked by A2), Test Reports tabs By Subject/Trend, Settings save/password/logo upload, Online class view-only drawer, class timings/syllabus/timetable editing (timetable has no periods, needs setup), roles other than admin (cross-role view of admitted student/parent login not checked: no email delivered), campus-2 admin, IDOR/API matrix (outside this brief), full 6-width layout audit (only 1440/375).
