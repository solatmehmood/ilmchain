# School Owner test cases

| ID | Tag | Steps | Expected | Result |
|---|---|---|---|---|
| SO-CAMP-01 | Regression | Explore a campus and click each of the six cards | Its sidebar page opens (Students, Staff, Fees, Expenses, Attendance, Results) with that campus filtered | Pass 2026-12-25 |
| SO-CAMP-02 | Regression | Campus list, campus view, Overview, Staff, Edit Campus, export | No campus code anywhere | Pass 2026-12-25 (part: campus view and the six pages) |
| SO-OVW-01 | Regression | Overview of a school with more than 5 campuses: Top 5, Needs Attention, View All | 5 rows at most, school-wide ranks, message when nothing to compare; View All opens Campus Selector | Pass 2026-12-25 (part: no-data school; weakest order not run) |
| SO-OVW-02 | Regression | Syllabus progress with more than 5 campuses: Show All, Show Less | 5 furthest behind first; all after Show All | Not run |
| SO-OVW-03 | Regression | Overview graphs with several campuses | Three school-wide trends with change and best / weakest campus; same size for any campus count | See SO-OVW-04 run |
| SO-OVW-04 | Regression | School with over 1,000 syllabus topics: open and refresh Overview | No "URI too long" toast; syllabus percentages shown | Pass 2026-12-25 |
| SO-STAFF-01 | Regression | Staff Directory: Salary on a teacher row, save | Saved for that teacher | Pass 2026-12-25 |
| SO-STAFF-02 | Regression | Add Staff Member as Accountant | Account created with that role | Pass 2026-12-25 |
| SO-STAFF-03 | Regression | Edit a teacher | Change saved; role unchanged | Pass 2026-12-25 |
| SO-STAFF-04 | Regression | Approve, then Mark Paid, a teacher payslip | Payslip is Paid | Pass 2026-12-25 |
| SO-STAFF-05 | Regression | Delete a teacher and wait past Undo | Account removed with salary, payslips and staff attendance | Pass 2026-12-25 |
| SO-STAFF-06 | Regression | Delete the only School Admin of a campus | Refused | Pass 2026-12-25 |
| SO-STAFF-07 | Regression | Staff Directory at 1440, 1280, 1024, 390 | No overflow or overlap; cards at 1200 and below | Pass 2026-12-25 |
| SO-STAFF-08 | Regression | Filter campus and role, then Export | File holds only the filtered rows | Pass 2026-12-25 |
| SO-STAFF-09 | Regression | Add a Teacher: pick a class, tick subjects, repeat for another class | Assignment saved as "5-A (English, Urdu) · 5-B (Science)"; no field for other roles | Pass 2026-12-25 |
| SO-STU-01 | Regression | Students page: pick a class chip, search, Show More | Only that class listed, classes in school order, 25 rows per step; no overflow at 1440 and 390 | Pass 2026-12-25 |
| SO-FIN-01 | Regression | Fees And Expenses: both tabs at 1440 and 390, change filters | Charts fill the card; tabs and filters in one bar; Reset only after a change; no rate for a campus with nothing billed | Pass 2026-12-25 (part: Reset not clicked) |
| SO-ISS-01 | Regression | Open Attendance | Students and Staff lists only; issues not here | Pass 2026-12-25 |
| SO-ISS-02 | Regression | Overview: click Open issues | Complaints And Feedback opens on Not Resolved | Pass 2026-12-25 |
| SO-ISS-03 | Regression | Complaints And Feedback: search, status, type, campus | List follows the filters | Pass 2026-12-25 |
| SO-ATT-01 | Regression | Attendance, Students: all campuses, then one campus, class chip, status filter | Campus summary; student list with that day and month so far; counts match the records | Pass 2026-12-25 (part: class chip and another date not clicked) |
| SO-ATT-02 | Regression | Attendance, Staff: role chip, status filter, Export | Staff listed with that day's status; CSV holds the filtered rows | Pass 2026-12-25 (part: list only) |
