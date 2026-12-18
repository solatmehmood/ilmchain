# School Admin v2 re-verify (prod build :3013, load avg 5-14 during run; shared box)
Pages walked 19/19 at 1440 + 375 (walk2.out): 0 pageerrors, 0 4xx/5xx, 0 overflow (scrollWidth), 0 NaN/undefined, 0 broken images; 2 x `net::ERR_NETWORK_CHANGED` on exams/timetable (network blip, not app). Screenshots /tmp/qa-launch/shots/admin2/.
## v1 findings
| ID | Status | Evidence |
|---|---|---|
| A1 | FIXED | Monthly Track Dec: 352 with attendance, avg 94.7%, absent 282, below 85% = 19, days marked 15, Ahmed Raza 93.3%. DB: 5280 rows, 282 absent, 19 <85%, 94.7%. Reports avg 94.7% too |
| A2 | FIXED | Exams: Students Evaluated 352/477 (DB 352 students, 1408 First Term rows), class avg 65.1%, pass 77.8%, tests marked 48/96. No 500. Loads in ~6.7s |
| A3 | FIXED | Reports first open: Collected 2,857,380 of 4,012,300 billed, outstanding 1,154,920 = DB (Dec billed 4,012,300, paid 2,857,380). Avg Attendance card shows "Loading monthly register..." for ~8-15 s then 94.7% (slow, see N1) |
| A4 | FIXED (amount) | Students Overdue Fees 395 students / PKR 1,401,367. DB: 546 unpaid/partial past-due challans, 395 distinct students, 1,401,367 outstanding. Matches |
| A5 | FIXED | Expenses One-Time Purchases 3,240,000 = Reports 3,240,000 (qty x value); total spend 4,550,400 = 1,310,400 + 3,240,000. Drawer buttons now "Running Cost / One-Time Purchase" |
| A6 | FIXED | Add Student: gender none selected, DOB empty |
| A7 | FIXED | 5000-char name -> "Names can be at most 120 characters."; 0 rows created |
| A8 | FIXED (code only) | apiGuard.ts:260-263 returns 503 "The service is busy. Please try again in a moment."; could not force a DB timeout; no 403 seen during run |
| A9 | FIXED | Complaint drawer email-notify checkbox unchecked by default |
| A10 | FIXED | phone "abc" -> "Enter a valid phone number: 7 to 20 characters..."; blank email now saves (restored qa-test-school@ilmchain.test) |
| A11 | PARTLY FIXED | Email msg readable ("Enter a valid guardian email address, or leave it empty."). Stale banners still stack: Expenses HUGE amount shows two errors at once, and a following whitespace-desc attempt still shows the old amount error |
| A12 | FIXED | Empty Schedule Test: "Add the title, syllabus topics." |
| A13 | FIXED | Class/teacher now prefilled (Class One-A); saved PTM names a class. My PTM-302/303 removed from platform_settings. Not re-tested: seeded notice listing |
| A14 | FIXED | Import preview: "2 Ready To Import, 1 Row With Errors (Will Be Skipped)", row flagged (not imported, preview only) |
| A15 | FIXED | Setup/Students codes 6A/6B, R-6A, 4A |
| A16 | PARTLY FIXED | Class avg now capped 100% (was 128%). DB still has 16 tests with avg_score > total_marks and a future (21 Dec) test shown Marked (seed). Per-student scores "-" = KNOWN |
| A17 | FIXED | Students KPIs show "Loading..." not 0; Reports "Loading monthly register..." |
| A18 | CANNOT TEST | Setup campus profile text read, phone/email rows not visually re-checked |
| A19 | NOT FIXED | 375: attendance register Late/Leave buttons clipped, promotion Goes-To/Status/Actions cut off (horizontal scroll inside table) |
| A20 | FIXED | Expenses chart months Oct,Nov,Dec only |
| A21 | CANNOT TEST | v1 not reproducible; not re-run |
| A22 | NOT FIXED | data note, unchanged (seed admitted_on; "477 new this session"; Enrolled Dec 2026 shows 0 in v2) |
## New
- N1 minor: Reports "Average Attendance" stays "Loading monthly register..." 8-15 s (3 s and 8 s polls still loading; 94.7% at 15 s). Reports page nav 9.5-10.7 s.
- N2 minor: Test Reports Pass Rate 70% vs "22/31 Passed" (71%) on the same page.
- N3 minor: Admit drawer subtitle "New admission for session --" blank if opened before data loads.
## Numbers re-reconciled (UI = DB)
Students 477; Monthly absent 282/below85 19/avg 94.7; Dec billed 4,012,300 collected 2,857,380; overdue 395 students PKR 1,401,367; running costs 1,310,400; assets 3,240,000 (qty6 x 540,000); first-term 352 students/1408 rows. Oct 4,059,300/4,031,000 and Nov 4,054,800/3,836,653 not re-opened in UI (DB only).
## Timing (load avg 3.7-14.9): login 5.6s; overview 8.1; setup 5.1; students 5.4; attendance 4.5; exams 4.3; reports 10.7; guides 8.9; settings 7.8; others 2.3-6.1 s (box loaded).
## Cleanup
Removed PTM-302, PTM-303. School profile email restored. No students/expenses created (all invalid submits rejected; checked by DB count). Valid Admit-without-gender not exercised (drawer select automation failed).
