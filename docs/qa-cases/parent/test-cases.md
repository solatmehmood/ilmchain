# Parent test cases

Runner: `web/scripts/qa-knowledge/ad-cases/holiday.cjs`, `parent-fees.cjs`, `parent-diary.cjs`, `parent-studies.cjs`, `parent-week.cjs`, `parent-contact.cjs`, `parent-rest.cjs`, `student-feedback.cjs` (local, `qa-citygrammar`).

| ID | Tag | Steps | Expected | Result |
|---|---|---|---|---|
| PA-HOL-01 | Smoke | Past and coming holiday in the current month | Both days filled as Holiday and counted; the coming one is in Announcements | Pass 2026-12-28 |
| PA-HOL-02 | Regression | A coming school tour | In Announcements, not marked on attendance | Pass 2026-12-28 |
| PA-HOL-03 | Regression | A calendar entry the admin removed | Not shown | Pass 2026-12-28 |
| PA-HOL-04 | Security | Parent data call | Only calendar fields; no other admin data | Pass 2026-12-28 |
| PA-HOL-05 | Smoke | Open Overview | No console errors | Pass 2026-12-28 |
| PA-ATT-20 | Regression | Present, Absent, Late and Leave days this month | Each day filled in its own colour | Pass 2026-12-28 |
| PA-NAV-01 | Smoke | Open each menu item and tab | Six menu items; every page opens; the right item and tab stay highlighted | Pass 2026-12-28 |
| PA-NAV-02 | Regression | Sidebar, How To Use; then open the profile menu | Guides open and the item stays highlighted; profile menu has no How To Use | Pass 2026-12-29 |
| PA-OVR-01 | Regression | Parent with two or more children picks a child pill | Cards, attendance and lists change to that child | Pass 2026-12-28 |
| PA-OVR-02 | Regression | Child with more than 3 results | Latest Results shows 3 and "See all results" | Pass 2026-12-28 |
| PA-FEE-01 | Smoke | Open Fees and click a month | Challan opens | Pass 2026-12-28 |
| PA-FEE-02 | Regression | Paid tab, click a payment | Receipt opens | Pass 2026-12-28 |
| PA-FEE-03 | Regression | Pick the other child pill | Name and amounts change to that child | Pass 2026-12-28 |
| PA-FEE-05 | Regression | Pick a month in the calendar, then Reset | Only that month is listed; Reset brings all back | Pass 2026-12-28 |
| PA-FEE-07 | Regression | In January 2027 open an "All months" picker on Fees | Calendar opens on 2027 | Pass 2026-12-31 (staging, browser clock) |
| PA-FEE-06 | Regression | Compare the To Pay and Paid tabs | To Pay has no paid month; Paid has only payments | Pass 2026-12-28 |
| PA-FEE-04 | Smoke | Open the page | No console errors | Pass 2026-12-28 |
| PA-DIA-01 | Smoke | Open Diary and click an entry | Full entry opens | Pass 2026-12-28 |
| PA-DIA-02 | Regression | Pick the Homework pill | Only homework is listed | Pass 2026-12-28 |
| PA-DIA-03 | Regression | Pick a month, then Reset | Only that month is listed; Reset brings all back | Pass 2026-12-28 |
| PA-DIA-04 | Smoke | Open the page | No console errors | Pass 2026-12-28 |
| PA-STU-01 | Smoke | Tests: Upcoming then Results, open a row | Each test under the right pill; row opens | Pass 2026-12-28 |
| PA-STU-02 | Smoke | Online Classes | Row with date, time and platform | Pass 2026-12-28 |
| PA-STU-03 | Regression | Report Card with no results | Term pills; no Final badge | Pass 2026-12-28 |
| PA-STU-04 | Regression | Timetable and Syllabus, desktop and phone | Child pills; no sideways scroll | Pass 2026-12-28 |
| PA-STU-05 | Smoke | Open all five Studies tabs | No console errors | Pass 2026-12-28 |
| PA-WEEK-01 | Smoke | Timetable with lessons, desktop and phone | Teacher-style week grid with subjects, teacher and breaks; no page overflow | Pass 2026-12-28 |
| PA-WEEK-02 | Smoke | Syllabus with subjects and topics, open a subject | Cards, child pills, subject list with chapters; nothing editable | Pass 2026-12-28 |
| PA-STU-06 | Regression | Open an upcoming test and a result | Drawer shows date, time, marks and topics; a result shows score and percentage | Pass 2026-12-28 |
| PA-STU-07 | Smoke | Studies tab order | Timetable, Syllabus, Tests, Online Classes, Report Card | Pass 2026-12-28 |
| PA-STU-08 | Regression | Pick a past month on Tests and Online Classes; Reset | Only that month listed and counted; Reset shows all | Pass 2026-12-28 |
| PA-STU-09 | Regression | Open an online class, upcoming and past | Meeting link shown and opens Zoom / Google Meet in a new tab | Pass 2026-12-28 |
| PA-CON-01 | Smoke | Complaints and Meetings, desktop and phone | Cards, pills, month filter, rows; no page overflow or console error | Pass 2026-12-28 |
| PA-CON-02 | Regression | Status pill and month filter, then open a row | Only matching rows; drawer opens; Export follows filters | Pass 2026-12-28 |
| PA-NAV-03 | Regression | Sidebar names; Type in the Submit drawer | Menu shows the descriptive names; Type is a dropdown | Pass 2026-12-28 |
| TC-SF-02 | Smoke | Linked parent: Overview, Teacher Feedback, open | Note shown with type and teacher | Pass 2026-12-28 |
| TC-SF-03 | Security | Teacher who does not teach the child posts | 403, nothing saved | Pass 2026-12-28 |
| TC-SF-04 | Security | Parent uses the teacher API or reads the table | Refused | Pass 2026-12-28 |
| TC-SF-05 | Security | Another family | Note not returned; other child 403 | Pass 2026-12-28 |
| PA-ORD-01 | Regression | Every page with stat cards, 1440 and 390 wide | Order: head, stat cards, pills / search / dropdowns, list | Pass 2026-12-29 |
| PA-ORD-02 | Regression | Every tab bar on pages and in drawers | Pills; no tray or underline tabs | Pass 2026-12-29 |
| PA-PHONE-01 | Security | PATCH /api/auth/me with phone "abc" | 400; a valid or empty phone saves | Pass 2026-12-30 (local, API) |
| PA-STU-RC-INC | Regression | Report Card for a term with one of the class's subjects not marked | "Incomplete"; no grade or class position | Pass 2026-12-31 (staging, `91cebf5`) |
| PA-PRN-01 | Regression | Print the report card (a term with results) and a fee receipt | The document prints alone, not clipped | Pass 2026-12-31 (staging) |
| PA-RPT-FULL-01 | Regression | Enter the last missing Final Term mark, open Report Card | Total, grade and position shown; no Incomplete | Pass 2026-12-31 (staging) |
| PA-PRN-HEAD-01 | Regression | Report Card > Print | Printout starts with school name, student, class and roll; screen unchanged | Pass 2026-12-31 (staging) |

| ID | Tag | Steps | Expected | Result |
|---|---|---|---|---|
| PA-BELL-READ-01 | Regression | Bell: Mark All Read, then reload | Stays read | Pass 2027-01-01 (staging, D5-02) |

| ID | Tag | Steps | Expected | Result |
|---|---|---|---|---|
| PA-SESSION-END-01 | Security | Delete cookies on Account Settings, press Save Changes | Login page; "Your session ended. Sign in again." | Pass 2027-01-01 (staging) |
| PA-LOAD-30 | Regression | A parent data request never answers | Could Not Load Your Data after about 45s; Try Again loads the page | Pass 2027-01-01 (local) |
| PA-LOAD-31 | Regression | One data read drops or answers 503 once | Page loads without a message | Pass 2027-01-01 (local) |
| PA-LOAD-32 | Security | Profile or session check fails or never answers while signed in | Page still loads (within 20s); the user is not signed out | Pass 2027-01-01 (local) |
| PA-LOAD-33 | Regression | Sign in while the profile request fails | "Could not reach the server. Try again." | Pass 2027-01-01 (local) |
| PA-PRF-01 | Regression | Parent uploads a payment proof on an unpaid month; Accountant rejects with a reason; parent sends again; Accountant records the payment | Waiting, then reason shown, then the payment carries the file; no balance changes on upload | Pass 2027-01-02 (local) |
| PA-PRF-02 | Security | Upload a proof for another family's challan, or a renamed non-picture file | Refused | Pass 2027-01-02 (local) |
