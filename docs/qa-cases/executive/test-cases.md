# School Owner test cases

| ID | Tag | Steps | Expected | Result |
|---|---|---|---|---|
| SO-CAMP-01 | Regression | Explore a campus and click each of the six cards | Its sidebar page opens (Students, Staff, Fees, Expenses, Attendance, Results) with that campus filtered | Pass 2026-12-29 |
| SO-CAMP-02 | Regression | Campus list, campus view, Overview, Staff, Edit Campus, exports | No campus code anywhere | Pass 2026-12-29 |
| SO-OVW-01 | Regression | Overview of a school with more than 5 campuses: Top 5, Needs Attention, View All | 5 rows at most, school-wide ranks, message when nothing to compare; View All opens Campus Selector | Pass 2026-12-29 |
| SO-OVW-02 | Regression | Syllabus progress with more than 5 campuses: Show All, Show Less | 5 furthest behind first; all after Show All | Pass 2026-12-29 |
| SO-OVW-03 | Regression | Overview graphs with several campuses | Three school-wide trends with change and best / weakest campus; same size for any campus count | Pass 2026-12-29 |
| SO-OVW-04 | Regression | School with over 1,000 syllabus topics: open and refresh Overview | No "URI too long" toast; syllabus percentages shown | Pass 2026-12-29 |
| SO-STAFF-01 | Regression | Staff Directory: Salary on a teacher row, save | Saved for that teacher | Pass 2026-12-29 |
| SO-STAFF-02 | Regression | Add Staff Member as Accountant | Account created with that role | Pass 2026-12-29 |
| SO-STAFF-03 | Regression | Edit a teacher | Change saved; role unchanged | Pass 2026-12-29 |
| SO-STAFF-04 | Regression | Approve, then Mark Paid, a teacher payslip | Payslip is Paid | Pass 2026-12-29 |
| SO-STAFF-05 | Regression | Delete a teacher and wait past Undo | Account removed with salary, payslips and staff attendance | Pass 2026-12-29 |
| SO-STAFF-06 | Regression | Delete the only School Admin of a campus | Refused | Pass 2026-12-29 |
| SO-STAFF-07 | Regression | Staff Directory at 1440, 1280, 1024, 390 | No overflow or overlap; cards at 1200 and below | Pass 2026-12-29 |
| SO-STAFF-08 | Regression | Filter campus and role, then Export | File holds only the filtered rows | Pass 2026-12-29 |
| SO-CAMP-JAN-01 | Regression | In January 2027 export Campus Summary | Columns "January Billed / Collected", file `campus-summary-2027-01.csv` | Pass 2026-12-31 (staging, browser clock) |
| SO-STAFF-09 | Regression | Add a Teacher: pick a class, tick subjects, repeat for another class | Assignment saved as "5-A (English, Urdu) · 5-B (Science)"; no field for other roles | Pass 2026-12-29 |
| SO-STU-01 | Regression | Students page: class filter, search, change page | Only that class listed, classes in school order, 20 rows per page; no overflow at 1440 and 390 | Pass 2026-12-29 |
| SO-FIN-01 | Regression | Fees And Expenses: both tabs at 1440 and 390, change filters | Charts fill the card; tabs and filters in one bar; Reset only after a change; no rate for a campus with nothing billed | Pass 2026-12-29 |
| SO-ISS-01 | Regression | Open Attendance | Students and Staff lists only; issues not here | Pass 2026-12-29 |
| SO-ISS-02 | Regression | Overview: click Open issues | Complaints And Feedback opens on Not Resolved | Pass 2026-12-29 |
| SO-ISS-03 | Regression | Complaints And Feedback: search, status, type, campus | List follows the filters | Pass 2026-12-29 |
| SO-ATT-01 | Regression | Attendance, Students: all campuses, then one campus, class chip, status filter | Campus summary; student list with that day and month so far; counts match the records | Pass 2026-12-29 |
| SO-ATT-02 | Regression | Attendance, Staff: role chip, status filter, Export | Staff listed with that day's status; CSV holds the filtered rows | Pass 2026-12-29 |
| SO-FIN-02 | Regression | Fees tab graph | No summary table; collection % above each campus, not overlapping a bar | Pass 2026-12-29 |
| SO-ATT-03 | Regression | Attendance Export (page header) | CSV holds only rows shown by campus, class or role, status and search | Pass 2026-12-29 |
| SO-RES-01 | Regression | Results page | Head, cards, then tabs and filters (campus last), charts, list; no overflow at 390 | Pass 2026-12-29 |
| SO-RES-02 | Regression | Results > Meetings | Selected campus meetings, Join on online ones, class and status filters, no charts | Pass 2026-12-29 |
| SO-RES-03 | Regression | Results > Exams, Tests | Class and term / type filters change cards, charts and student results; Tests has no separate test list | Pass 2026-12-29 |
| SO-RES-04 | Regression | Results > student results | Every student of a chosen class (Not marked if none); search by name or roll number; View opens all terms or types | Pass 2026-12-29 |
| SO-RES-05 | Regression | Results charts | Average bar chart and grade pie, same height, pie not stretched | Pass 2026-12-29 |
| SO-ISS-04 | Regression | Complaints And Feedback | 4 cards follow type and campus; status and search narrow the list; View opens the issue | Pass 2026-12-29 |
| SO-STAFF-10 | Regression | Staff Directory bar | Role pills, search and campus below the cards filter the lists | Pass 2026-12-29 |
| SO-ALU-01 | Regression | Alumni | Tabs, session and campus filters change cards and list; Export follows filters | Pass 2026-12-29 |
| SO-ANN-01 | Regression | Announcements | Status tabs, campus filter and search; no email column; columns centred | Pass 2026-12-29 |
| SO-STU-02 | Regression | Students: search a roll number | Roll numbers shown, no admission numbers; that roll number found | Pass 2026-12-29 |
| SO-STU-03 | Regression | Students: choose a campus with no students | "No Students Yet" and the campus filter stays | Pass 2026-12-29 |
| SO-ATT-04 | Regression | Attendance, Students, one campus | Roll numbers, no admission numbers, page buttons instead of Show More | Pass 2026-12-29 |
| SO-CALC-01 | Regression | Overview cards | Current students only (no alumni), active staff without the owner, this month's billed / collected / expenses / surplus, today's attendance, unresolved issues match the database | Pass 2026-12-29 |
| SO-CALC-02 | Regression | Campus list, campus view, ranking score | Students, attendance, revenue, expenses and score match the database | Pass 2026-12-29 |
| SO-CALC-03 | Regression | Students, Staff Directory counts and CSV | Campus, class and role counts match; alumni not counted | Pass 2026-12-29 |
| SO-CALC-04 | Regression | Fees And Expenses | Billed, collected, pending, collection % per campus, running and one-time totals match | Pass 2026-12-29 |
| SO-CALC-05 | Regression | Attendance | Present / absent / late counts and each student's month (83 of DHA) match | Pass 2026-12-29 |
| SO-CALC-06 | Regression | Results | Average, subject averages, grade counts (on the rounded average), test figures match | Pass 2026-12-29 |
| SO-CALC-07 | Regression | Results > pass rate card | Percentage of students who passed every subject, agreeing with the line under it | Pass 2026-12-29 |
| SO-CALC-08 | Regression | Results > grade pie with a student below 40% | That student is counted under Grade E | Pass 2026-12-29 |
| SO-CALC-09 | Regression | Complaints, Alumni, Announcements, syllabus cards | Totals match the database | Pass 2026-12-29 |
| SO-CALC-10 | Regression | Syllabus card: one subject 1 of 4 topics, another 1 of 1 | Campus and overall show 40% (covered over total), not the average of subjects | Pass 2026-12-29 |
| SO-CAMP-03 | Regression | Campus Selector > Add Campus | Empty form refused; campus saved and listed; same name again refused | Pass 2026-12-29 |
| SO-CAMP-04 | Regression | Edit Campus Info: name, phone, area, bank account | Saved and still shown after reload | Pass 2026-12-29 |
| SO-STAFF-11 | Regression | Staff Directory > Replace > promote a teacher | Teacher becomes School Admin; previous admin stays as Teacher | Pass 2026-12-29 |
| SO-ANN-02 | Regression | New Announcement: empty, all campuses, one campus | Empty refused; each stored for its campuses and listed | Pass 2026-12-29 |
| SO-ISS-06 | Regression | Complaint > View: Resolved without reply, then with reply | First refused; then status and reply saved | Pass 2026-12-29 |
| SO-SET-01 | Regression | Account Settings: name, phone | Saved after reload; email read only | Pass 2026-12-29 |
| SO-SET-02 | Regression | School Name: blank, then new name | Blank refused; new name saved and shown in sidebar | Pass 2026-12-29 |
| SO-SET-03 | Regression | Accent colour, logo upload, Reset To Crest | Colour and logo saved; reset removes the logo | Pass 2026-12-29 |
| SO-SEC-01 | Security | Owner calls the APIs with another school's ids (read, edit, delete, notify) | Nothing returned or changed; same calls work on own school | Pass 2026-12-29 |
| SO-SEC-02 | Security | School Admin, Accountant, Teacher, Parent, signed out: Owner APIs and /owner | Refused; Owner page not shown | Pass 2026-12-29 |
| SO-OVW-05 | Regression | Overview of a new school with no attendance, fees or results | Campus listed in ranking as "No data yet" | Pass 2026-12-29 |
| SO-STAFF-12 | Regression | Add Staff Member with an email already used, in this school or another | Refused with a message; no second account | Pass 2026-12-29 |
| SO-STAFF-13 | Regression | Replace > Add A New Person, double click | One new School Admin; previous admin stays as Teacher | Pass 2026-12-29 |
| SO-STAFF-14 | Regression | Staff Directory: count the add buttons | One "Add Staff Member" in the head; none on campus cards | Pass 2026-12-29 |
| SO-STAFF-15 | Regression | Staff Directory order | Head, stat cards, role pills with search and campus, campus tables | Pass 2026-12-29 |
| SO-STAFF-16 | Regression | Campus Admin row and its Edit drawer | No Replace on the row; "Replace Campus Admin" in Edit opens the replace drawer and works | Pass 2026-12-29 |
| SO-PAY-01 | Regression | Payslip: pay before approval, approve, unknown method, pay, pay again | Only approve then pay succeeds; slip is Paid | Pass 2026-12-29 |
| SO-PAY-02 | Regression | Save salary with negative, decimal, text, huge value, 0 or 32 working days | All refused; saved salary unchanged | Pass 2026-12-29 |
| SO-ATT-05 | Regression | Attendance with Present, Absent and Late marks: status filters and cards, Students and Staff | Counts match the records | Pass 2026-12-29 |
| SO-CALC-12 | Regression | Results > Exams on every campus with marks | Average, pass rate, strongest and weakest subject match the database | Pass 2026-12-29 |
| SO-INP-01 | Regression | Announcement with HTML, quotes, Urdu, Hindi and very long text | Shown as text, title cut at 160, no overflow | Pass 2026-12-29 |
| SO-INP-02 | Regression | Add Campus with symbols in the name, double click save | One campus; name shown as typed | Pass 2026-12-29 |
| SO-INP-03 | Regression | Publish Announcement, double click | One announcement | Pass 2026-12-29 |
| SO-INP-04 | Regression | Add Staff Member, double click save | One account | Pass 2026-12-29 |
| SO-UI-01 | Regression | Every Owner page and drawer at 390 and 820 wide | No sideways overflow | Pass 2026-12-29 |
| SO-SEC-03 | Security | Owner reads, sets, approves and pays another school's salary by id | Refused; nothing changed | Pass 2026-12-29 |
| SO-SEC-04 | Security | Owner or teacher reads or writes another school's test marks; Owner writes own school's marks | Refused; no marks stored | Pass 2026-12-29 |
| SO-SEC-AVATAR | Security | `PATCH /api/auth/me` with bad `avatarUrl` (http, https link, javascript:, svg/html data, empty, number, too long), signed out; pick a text file in Account Settings | 400 and nothing stored; 401 signed out; PNG data / null saved; a direct database write of a link is refused; text file refused with a message | Pass 2026-12-31 (local: link refused by API and database, PNG and null saved; other steps not re-run; link refused on staging) |
| SO-RES-09 | Regression | Results: open Tests (then Meetings), change campus | Same tab stays, figures are the new campus's | Pass 2026-12-29 |
| SO-UI-02 | Regression | Upload buttons: Owner Account Settings, accountant payment proof | Each shows the upload icon | Pass 2026-12-29 |
| SO-UI-03 | Regression | Upload buttons: Super Admin Account Settings, Add School, Mark Paid, Guides | Each shows the upload icon | Pass 2026-12-29 |
| SO-UI-04 | Regression | Every tab bar on every page of every role, 1440 and 390 wide | Pills; no tray-style tabs, no overflow | Pass 2026-12-29 |
| SO-FIN-03 | Regression | Fees graph: pick Oct, Nov, Dec and hover each campus | Rate is collected ÷ billed of the chosen month | Pass 2026-12-29 |
| SO-FIN-04 | Regression | Campus or month with no money figures: Fees, Expenses and campus view graphs | "No figures recorded yet", no empty axis | Pass 2026-12-29 |
| SO-CAMP-05 | Regression | Campus view: change the term; open a campus with no marks | Only terms with marks, latest first chosen; Results % is that term; no list and a dash without marks | Pass 2026-12-29 |
| SO-RES-10 | Regression | Results > Meetings: class list | One "All Classes" entry | Pass 2026-12-29 |
| SO-OVW-06 | Regression | Overview weekly attendance graph, hover each week | Present and late ÷ all marks of the school that week | Pass 2026-12-29 |
| SO-OVW-07 | Regression | Overview page header | No Export button | Pass 2026-12-29 |
| SO-OVW-SESS | Regression | Overview, open the session menu and pick the session | Only the running session, tagged Active; no "switched" message | Pass 2026-12-31 (staging) |
| SO-ATT-06 | Regression | Attendance page percentages | One decimal, as on Overview and Campus Selector | Pass 2026-12-29 |
| SO-CALC-11 | Regression | Every graph, all months, campuses, terms and test types | Bar heights and tooltips match the database | Pass 2026-12-29 |
| SO-CALC-13 | Regression | A student marked today passes out or leaves: Overview and Attendance | Both count current students only and agree | Pass 2026-12-29 |
| SO-FIN-05 | Regression | School Admin records a one-time purchase with a past date; Owner opens Expenses for that month and this month | Counted in the chosen date's month, not the entry month | Pass 2026-12-29 |
| SO-FIN-06 | Regression | A Pending expense: Expenses totals and Net Surplus | Counted in both (a bill owed is a cost) | Pass 2026-12-29 |
| SO-FIN-SURPLUS-01 | Regression | Overview and Fees And Expenses Net Surplus after paying another month's voucher today | Uses money received in the month, minus expenses and salaries paid that month (approved but unpaid left out) | Pass 2027-01-01 (local) |
| SO-ORD-01 | Regression | Every page with stat cards, 1440 and 390 wide | Order: head, stat cards, pills / search / dropdowns, list | Pass 2026-12-29 |
| SO-OVW-07 | Regression | Overview and Campus Selector attendance figures for every campus, including one with no marks | Current session’s marks only: present and late ÷ all marks, per campus and per week; today counts current students | Pass 2026-12-29 (API compared, 6 campuses) |

## Staging real-user run, Day 1 (2026-12-30)

| ID | Tag | Do | Expect | Result |
|---|---|---|---|---|
| OW-STAFF-TXT-01 | Regression | Staff Directory cards and campus headings | Say "School Admin", never "principal" | Pass 2026-12-30 (local) |

## Open issues fixed 2026-12-30

| ID | Tag | Do | Expect | Result |
|---|---|---|---|---|
| OW-STAFF-ASG-01 | Regression | Staff Directory, teachers who are class teachers | Assignment lists their classes, also in Export | Pass 2026-12-30 (local) |
| OW-RES-INC-01 | Regression | Results > Exams, student with marks for 5 of 6 subjects | "Incomplete", no grade, not in pass rate | Pass 2026-12-30 (local) |
| OW-RES-INC-02 | Regression | View the part-marked student | Drawer shows the term average without a grade; complete terms keep it | Pass 2026-12-30 (local) |
| EX-CF-REPLY-OPEN | Regression | Campus admin replies and leaves the complaint Open | Owner list and bell do not say "Awaiting a first response" | Pass 2026-12-31 (staging, `91cebf5`) |
| OW-ADMIN-REPL-01 | Security | Edit a Campus Admin > Replace Campus Admin > new person; old admin stays as Teacher | New admin opens School Admin; old one opens Teacher and is refused on School Admin APIs at once | Pass 2026-12-31 (staging) |

| ID | Tag | Steps | Expected | Result |
|---|---|---|---|---|
| SO-SESSION-END-01 | Security | Revoke the session on the server, then save anything | Login page; "Your session ended. Sign in again." | Pass 2027-01-01 (staging) |
| SO-FIN-MONTH-01 | Regression | Fees And Expenses: pick a month 7-12 months back that has vouchers | Its figures, not 0 | Pass 2027-01-01 (local, screen matches database, 10 months back) |
| EX-FINE-01 | Regression | Campus outstanding and overdue students | Amount includes the late fine; count is students with a balance past its date | Pass 2027-01-02 |
