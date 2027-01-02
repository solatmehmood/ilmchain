# School Admin test cases

Runners: `web/scripts/qa-knowledge/ad-cases/`. Method: `docs/QA_REGRESSION_GUIDE.md`.

## Run 2 cases (2026-12-26, scripts in web/scripts/qa-knowledge/ad-cases)

### Sign in, menu, bell, quick search

| ID | Tag | Steps | Expected | Result |
|---|---|---|---|---|
| AD-DRP-01 | Regression | Click a dropdown twice; type to filter | Second click closes it; typing filters | Pass 2026-12-28 |
| AD-SHL-01 | Smoke | Sign in as School Admin | Lands on /admin; school, campus and session shown in the sidebar | Pass 2026-12-28 |
| AD-SHL-02 | Security | Sign in with a wrong password | Stays on login with an error in the card | Pass 2026-12-28 |
| AD-SHL-03 | Security | Sign in on this school with another school’s admin | Refused | Pass 2026-12-28 |
| AD-SHL-04 | Security | Open /admin/students signed out, then call the students API | Sent to login; API answers 401 | Pass 2026-12-28 |
| AD-SHL-05 | Security | Accountant opens /admin and calls admin APIs | No admin page; admin-only API answers 403 | Pass 2026-12-28 |
| AD-SHL-06 | Smoke | Click every sidebar item | Each opens its own page with a heading; no console errors or failed requests | Pass 2026-12-28 |
| AD-SHL-07 | Regression | Open the bell | Unmarked-sections item counts only sections with no attendance today (database) | Pass 2026-12-28 |
| AD-SHL-08 | Regression | Click the attendance notification | Attendance page opens | Pass 2026-12-28 |
| AD-SHL-09 | Regression | Mark All Read, then reload | Unread badge gone and stays gone | Pass 2026-12-28 |
| AD-SHL-10 | Regression | Quick search: pick each page by name | That page opens | Pass 2026-12-28 |
| AD-SHL-11 | Regression | Quick search: run each quick action | Each opens its own form in a drawer | Pass 2026-12-28 |
| AD-SHL-12 | Regression | Collapse the sidebar and expand it again | Sidebar hides and returns; page stays usable | Pass 2026-12-28 |
| AD-SHL-13 | Smoke | Open the assistant button | Chat panel opens and closes | Pass 2026-12-28 |
| AD-SHL-14 | Security | Profile menu > Logout, then press Back | Login page; no admin page or data after Back | Pass 2026-12-28 |

### Account Settings

| ID | Tag | Steps | Expected | Result |
|---|---|---|---|---|
| AD-SET-01 | Regression | Change name and phone, Save Changes, reload | Saved in the database and shown after reload and in the header | Pass 2026-12-28 |
| AD-SET-02 | Regression | Clear the name and Save | Refused; old name kept | Pass 2026-12-28 |
| AD-SET-03 | Regression | Type letters as the phone number and Save | Refused; old phone kept | Pass 2026-12-28 |
| AD-SET-04 | Regression | Edit the name, press Cancel | Field returns to the saved value | Pass 2026-12-28 |
| AD-SET-05 | Security | Login email field, and school name | Email is read only; School Admin cannot rename the school | Pass 2026-12-28 |
| AD-SET-06 | Regression | Back To Overview | Opens /admin | Pass 2026-12-28 |
| AD-SET-07 | Regression | Pick a theme colour and Save, reload | Colour stored for the school and applied | Pass 2026-12-28 |
| AD-SET-08 | Regression | Upload a profile picture, reload, then Remove Picture | Picture saved, then removed | Pass 2026-12-28 |
| AD-SET-09 | Regression | Upload a text file as picture | Refused | Pass 2026-12-28 |
| AD-SET-10 | Security | Change password with a wrong current password | Refused | Pass 2026-12-28 |
| AD-SET-11 | Security | New password and confirmation differ | Refused | Pass 2026-12-28 |
| AD-SET-12 | Security | Change password correctly, then change it back | New password signs in, old one does not | Pass 2026-12-28 |
| AD-SET-13 | Security | Show password buttons | Each toggles its own field | Pass 2026-12-28 |

### How To Use

| ID | Tag | Steps | Expected | Result |
|---|---|---|---|---|
| AD-GD-01 | Smoke | Open How To Use | School Admin guides listed; no errors | Pass 2026-12-28 |
| AD-GD-02 | Regression | Each role tab | Guide count equals the number in the tab | Pass 2026-12-28 |
| AD-GD-03 | Regression | Topic chips | Only that topic is listed; All Topics restores | Pass 2026-12-28 |
| AD-GD-04 | Regression | Search a word, then nonsense | Matches shown; empty message for no match | Pass 2026-12-28 |
| AD-GD-05 | Regression | Play a guide, then close it | Player or guide details open and close | Pass 2026-12-28 |

### School Setup

| ID | Tag | Steps | Expected | Result |
|---|---|---|---|---|
| AD-CLS-01 | Regression | Add Section Class One-C with room, capacity and fees; reload | Row saved, listed, and the class count rises by one | Pass 2026-12-28 |
| AD-CLS-02 | Regression | Add the same section again | Refused; one row only | Pass 2026-12-28 |
| AD-CLS-03 | Regression | Capacity 0, then 500 | Refused | Pass 2026-12-28 |
| AD-CLS-04 | Regression | Edit room, capacity and class teacher; reload | Saved and shown | Pass 2026-12-28 |
| AD-CLS-05 | Regression | Change tuition in one section of a grade | New fee saved; other sections of the grade show the same class fee | Pass 2026-12-28 |
| AD-CLS-06 | Regression | Fee column equals tuition + activity + computer fee of the database | Each row matches | Pass 2026-12-28 |
| AD-CLS-07 | Regression | Enrolment column per class | Equals active students in the database | Pass 2026-12-28 |
| AD-CLS-08 | Regression | Delete a section that has students | Refused with a message; section stays | Pass 2026-12-28 |
| AD-CLS-09 | Regression | Delete the empty section Class One-C | Removed from the list and database | Pass 2026-12-28 |
| AD-CLS-10 | Regression | School Admin changes a class fee | The Accountant class list shows the new total | Pass 2026-12-28 |
| AD-DSC-01 | Regression | Edit Rules: sibling 12, late fine 600; Save; reload | Saved and shown | Pass 2026-12-28 |
| AD-DSC-02 | Regression | Discount above 100, and a negative late fine | Refused | Pass 2026-12-28 |
| AD-FEE-02 | Regression | Add a section for a new grade without tuition | Refused until tuition is entered; no section made | Pass 2026-12-28 |
| AD-SET-UP-01 | Regression | Edit Profile: change motto, address, phone, email; Save; reload | Saved for this campus and shown after reload | Pass 2026-12-28 |
| AD-SET-UP-02 | Security | Edit Profile: try to change the school name | School Admin cannot rename the school | Pass 2026-12-28 |
| AD-SET-UP-03 | Regression | Edit Profile: invalid email | Refused with a message | Pass 2026-12-28 |
| AD-SET-UP-04 | Regression | Edit Session: change Current Term; Save; reload | Term saved and shown | Pass 2026-12-28 |
| AD-SET-UP-05 | Regression | Edit Session: end date before start date | Refused; dates unchanged | Pass 2026-12-28 |
| AD-SET-UP-06 | Regression | Add Event with title and future date; reload | Listed in School Calendar and in the top ticker on Overview | Pass 2026-12-28 |
| AD-SET-UP-07 | Regression | Add Event with no title | Refused | Pass 2026-12-28 |
| AD-SET-UP-08 | Regression | Add an Event (not Holiday) with a past date | Past date cannot be chosen or saved | Pass 2026-12-28 |
| AD-CAL-01 | Smoke | Click a day in the month calendar, pick Holiday for one class | Saved for that class and listed under the month | Pass 2026-12-28 |
| AD-CAL-02 | Regression | Selected classes with none ticked | Refused | Pass 2026-12-28 |
| AD-SET-UP-09 | Regression | Delete the calendar event | Removed after reload | Pass 2026-12-28 |
| AD-SET-UP-10 | Smoke | Open all four tabs | No console errors or server errors | Pass 2026-12-28 |
| AD-SET-UP-11 | Regression | Delete a calendar event and press Undo; reload | Event is back | Pass 2026-12-28 |
| AD-SUB-01 | Regression | Add Subject; reload | Listed and stored | Pass 2026-12-28 |
| AD-SUB-02 | Regression | Add the same subject in other letter case, and an empty name | Refused; listed once | Pass 2026-12-28 |
| AD-SUB-03 | Regression | Delete the added subject | Removed after reload | Pass 2026-12-28 |
| AD-SUB-04 | Regression | Subject Teachers: assign English with a teacher to Class One-A; reload | Stored and listed for that class | Pass 2026-12-28 |
| AD-SUB-05 | Regression | Assign the other subjects to Class One-A | All listed; Taught In on Subjects shows the class | Pass 2026-12-28 |

### Staff

| ID | Tag | Steps | Expected | Result |
|---|---|---|---|---|
| AD-STF-01 | Regression | Staff count cards | All, Teachers, Accounts and School Admins equal the database for this campus | Pass 2026-12-28 |
| AD-STF-02 | Regression | Click each role tab, then each count card | Table lists exactly that role | Pass 2026-12-28 |
| AD-STF-03 | Regression | Search by name, by email and nonsense | Matching rows only; empty message | Pass 2026-12-28 |
| AD-STF-04 | Regression | Export with the Teachers tab, then with a search | File holds only the rows shown | Pass 2026-12-28 |
| AD-STF-05 | Regression | Add Staff with no name, then an invalid email | Refused with a message; nothing created | Pass 2026-12-28 |
| AD-STF-06 | Regression | Add a teacher with a class and subject; reload | Account created as teacher, listed, counts rise | Pass 2026-12-28 |
| AD-STF-07 | Regression | Add the same email again | Refused; one account only | Pass 2026-12-28 |
| AD-STF-08 | Regression | Edit the teacher’s name; reload | Saved and shown | Pass 2026-12-28 |
| AD-STF-09 | Security | Set the teacher Inactive, then try to sign in | Sign-in refused; shown as Inactive | Pass 2026-12-28 |
| AD-STF-10 | Security | Set the teacher Active again | Sign-in works | Pass 2026-12-28 |
| AD-STF-11 | Regression | Delete the teacher and wait past Undo | Account removed; counts fall | Pass 2026-12-28 |
| AD-STF-12 | Security | Delete or demote yourself through the API | Refused | Pass 2026-12-28 |
| AD-STF-13 | Security | Edit a staff member of the other campus or school through the API | Refused | Pass 2026-12-28 |
| AD-STF-14 | Regression | Delete a staff member and press Undo | Still listed and still able to sign in | Pass 2026-12-28 |
| AD-STF-15 | Regression | Change a teacher to accountant and back | Role saved; no class field for an accountant | Pass 2026-12-28 |

### Students And Admissions

| ID | Tag | Steps | Expected | Result |
|---|---|---|---|---|
| AD-ADM-02 | Regression | Add a student with "generate challan" unticked | Student saved with no fee challan | Pass 2026-12-28 |
| AD-LBL-01 | Regression | Overview, Students, quick search and the admission drawer wording | All read "Add Student"; no "Admit" button | Pass 2026-12-28 |
| AD-STU-01 | Regression | Card: Students Enrolled | Equals active students and sections in the database | Pass 2026-12-28 |
| AD-STU-02 | Regression | Card: Overdue Fees | Students with an overdue balance and the total outstanding equal the database | Pass 2026-12-28 |
| AD-STU-03 | Regression | Card: Average Attendance and below 85% | Equals the figure computed from attendance marks | Pass 2026-12-28 |
| AD-STU-04 | Regression | Table: 20 rows per page, Next and Prev | Pages move without repeating students | Pass 2026-12-28 |
| AD-STU-05 | Regression | Class filter; Export | Only that class; count and file match the database | Pass 2026-12-28 |
| AD-STU-06 | Regression | Gender filter; Export | Count matches the database | Pass 2026-12-28 |
| AD-STU-07 | Regression | Every option of Fee status, Attendance, Admission and Concession | Each filters without error; options of one filter add up sensibly | Pass 2026-12-28 |
| AD-STU-08 | Regression | Search by name, admission number, guardian and phone | The student is found each time; nonsense gives an empty message | Pass 2026-12-28 |
| AD-STU-09 | Regression | Class Summary tab | One row per class with the database student count | Pass 2026-12-28 |
| AD-STU-10 | Regression | Add Student with nothing filled | Refused with a message; no student created | Pass 2026-12-28 |
| AD-STU-11 | Regression | Add Student with an invalid email and a date of birth in the future | Refused | Pass 2026-12-28 |
| AD-STU-12 | Smoke | Add a student to Class Two-A with challan on; reload | One student with next roll number, listed; counts rise by one | Pass 2026-12-28 |
| AD-STU-13 | Regression | The new student’s first fee challan | One challan for this month equal to the class fee | Pass 2026-12-28 |
| AD-STU-14 | Regression | After admission: Overview card and Classes enrolment | Both include the new student | Pass 2026-12-28 |
| AD-STU-15 | Regression | Click Add Student twice quickly | Only one student created | Pass 2026-12-28 |
| AD-STU-16 | Regression | Add to a full section | Refused with "is full" | Pass 2026-12-28 |
| AD-STU-17 | Regression | Add a student with a 50% Teacher / Staff Child concession | Challan discount is 50% of tuition | Pass 2026-12-28 |
| AD-STU-18 | Regression | Open a student: Profile, Attendance, Fees tabs | Each shows that student’s database figures | Pass 2026-12-28 |
| AD-STU-19 | Regression | Edit Details: change name and phone; reload | Saved and shown | Pass 2026-12-28 |
| AD-STU-20 | Regression | Edit Details: move to Class Two-B | Old class count falls by one, new class rises by one | Pass 2026-12-28 |
| AD-STU-21 | Regression | Import: Download Sample CSV | A CSV with the listed columns | Pass 2026-12-28 |
| AD-STU-22 | Regression | Import a file with two good rows and two bad rows | Good rows added once; bad rows reported with reasons | Pass 2026-12-28 |
| AD-STU-23 | Regression | Export with no filter | One row per active student | Pass 2026-12-28 |
| AD-STU-24 | Security | Admin of the other campus or school edits this student through the API | Refused | Pass 2026-12-28 |
| AD-STU-25 | Smoke | Open the page | No console errors or failed requests | Pass 2026-12-28 |
| AD-STU-26 | Smoke | Edit a student’s guardian email that is a parent login | Saved; same password signs in with the new email, not the old | Pass 2026-12-28 |
| AD-STU-27 | Regression | A sibling on the same login, on another campus | Sibling’s email changes too | Pass 2026-12-28 |
| AD-STU-28 | Security | Change to an email used by staff or another parent | Refused; student and login unchanged | Pass 2026-12-28 |
| AD-STU-29 | Regression | Clear the email of a student with a parent login | Refused | Pass 2026-12-28 |
| AD-STU-30 | Regression | Save a student without the email field (API) | Email unchanged | Pass 2026-12-28 |
| AD-STU-31 | Regression | New email sent with a move to a full section | Refused; login unchanged | Pass 2026-12-28 |
| AD-STU-32 | Regression | Add an email to a student with none | Login created and linked | Pass 2026-12-28 |
| AD-STU-33 | Regression | Parent portal off: add an email, then clear it | Saved both times; no login | Pass 2026-12-28 |
| AD-STU-34 | Smoke | Edit Details drawer: gender dropdown and email | Both editable; saved and shown after reload | Pass 2026-12-28 |
| AD-STU-35 | Regression | Student drawer > Attendance tab: student with Present, Absent and Late marks | Counts (Leave 0: students have no leave status) and the last 10 school days match the database | Pass 2026-12-28 |

### Sibling Links

| ID | Tag | Steps | Expected | Result |
|---|---|---|---|---|
| AD-SIB-01 | Regression | Cards: Linked Families, Students In Families, Suggested Links | Equal the database and the table | Pass 2026-12-28 |
| AD-SIB-02 | Regression | Same-guardian students appear under Needs Review; Link pre-selects them | All three listed and ticked | Pass 2026-12-28 |
| AD-SIB-03 | Regression | Link with no login email, then with one student only | Refused with a message; nothing linked | Pass 2026-12-28 |
| AD-SIB-04 | Security | Use a staff member’s email as the family login | Refused; nothing linked | Pass 2026-12-28 |
| AD-SIB-05 | Smoke | Link the three with a parent login and sibling discount | One family, one parent login seeing all three; cards rise | Pass 2026-12-28 |
| AD-SIB-06 | Regression | Sibling discount after linking | Younger two get the Sibling concession; eldest does not | Pass 2026-12-28 |
| AD-SIB-07 | Regression | Linked Families card: eldest label and search | Eldest is the highest class; search finds the family | Pass 2026-12-28 |
| AD-SIB-08 | Security | Sign in as the new parent | Parent portal shows the three children only | Pass 2026-12-28 |
| AD-SIB-09 | Regression | Export Families | File lists the family with its children | Pass 2026-12-28 |
| AD-SIB-10 | Security | Unlink one child from the family card | That child leaves the family and the parent’s login; the other two stay | Pass 2026-12-28 |
| AD-SIB-11 | Regression | Manage: add the third child back | Child rejoins the family and login | Pass 2026-12-28 |
| AD-SIB-12 | Regression | Manage: Unlink the whole family | No child linked; parent login loses all three; counts fall | Pass 2026-12-28 |
| AD-SIB-13 | Security | Admin of another campus or school links these students by API | Refused | Pass 2026-12-28 |
| AD-SIB-14 | Smoke | Open the page | No console errors or failed requests | Pass 2026-12-28 |
| AD-SIB-20 | Regression | Sibling suggestions need the same guardian name and phone | Number of suggestions equals name+phone groups in the database | Pass 2026-12-28 |

### Attendance

| ID | Tag | Steps | Expected | Result |
|---|---|---|---|---|
| AD-ATT-01 | Regression | Cards: Students and Staff | Equal active students and staff of this campus | Pass 2026-12-28 |
| AD-ATT-02 | Regression | Choose a class with no register today | All its students listed as Unmarked | Pass 2026-12-28 |
| AD-ATT-03 | Regression | Save with nothing marked | Warning; nothing stored | Pass 2026-12-28 |
| AD-ATT-04 | Smoke | Mark All Present, change three to Absent, Late, Leave, Save; reload | One stored mark per student with those statuses; shown after reload | Pass 2026-12-28 |
| AD-ATT-05 | Regression | Term attendance column | Each student’s percentage equals the database | Pass 2026-12-28 |
| AD-ATT-06 | Regression | Change a saved mark and Save again | Updated, not duplicated | Pass 2026-12-28 |
| AD-ATT-07 | Regression | Status chips and search | List shows only matching students | Pass 2026-12-28 |
| AD-ATT-08 | Regression | Bell after saving a register | Sections not marked today fall by one | Pass 2026-12-28 |
| AD-ATT-09 | Regression | Overview Attendance Today after saving | Percentage and sections marked equal the database | Pass 2026-12-28 |
| AD-ATT-10 | Regression | Pick an earlier day of this month | That day’s saved marks are shown | Pass 2026-12-28 |
| AD-ATT-11 | Security | Future date in the calendar and through the API | Not selectable; API refuses | Pass 2026-12-28 |
| AD-ATT-12 | Security | Admin of another campus or school marks these students by API | Refused | Pass 2026-12-28 |
| AD-ATT-13 | Regression | Monthly Track filtered to the class | Each student’s days, P, L, Lv, A and % equal the database | Pass 2026-12-28 |
| AD-ATT-14 | Regression | Monthly student Export with the class filter | One row per listed student | Pass 2026-12-28 |
| AD-ATT-15 | Smoke | Staff register: mark one Absent and one Leave, Save; reload | One mark per staff member, shown after reload | Pass 2026-12-28 |
| AD-ATT-16 | Regression | Staff Monthly Track and Export | Tallies include today’s marks; file has one row per staff | Pass 2026-12-28 |
| AD-ATT-17 | Smoke | Open the page | No console errors or failed requests | Pass 2026-12-28 |
| AD-ATT-18 | Security | Staff register API: future date; staff of another campus or school | Refused; nothing stored | Pass 2026-12-28 |
| AD-ATT-19 | Regression | Monthly Track, Students then Staff: read the download button | One button reading **Export** in each; it downloads CSV | Pass 2026-12-30 |

### Timetable

| ID | Tag | Steps | Expected | Result |
|---|---|---|---|---|
| AD-TT-01 | Regression | A class with no timetable | Says so and offers Add Timetable | Pass 2026-12-28 |
| AD-TT-02 | Smoke | Add Timetable with the suggested week, Save, reload | Six lessons on each of Monday to Friday, a break, teacher shown | Pass 2026-12-28 |
| AD-TT-03 | Regression | A lesson that ends before it starts | Refused with a message | Pass 2026-12-28 |
| AD-TT-04 | Regression | Two lessons that overlap | Refused with a message | Pass 2026-12-28 |
| AD-TT-05 | Regression | Lesson minutes 30, Fill Times, Save | All times follow the new length | Pass 2026-12-28 |
| AD-TT-06 | Regression | Friday ends early | Only Friday is shortened | Pass 2026-12-28 |
| AD-TT-07 | Regression | Monday To Saturday | Saturday added with lessons | Pass 2026-12-28 |
| AD-TT-08 | Regression | One Day: change the last lesson on Monday only | Monday shows the new choice; other days unchanged | Pass 2026-12-28 |
| AD-TT-09 | Regression | Give Class One-B the same teacher at the same time | Refused: the teacher is already in another class | Pass 2026-12-28 |
| AD-TT-10 | Regression | All Classes By Day | Shows Class One-A lessons for the chosen day | Pass 2026-12-28 |
| AD-TT-11 | Regression | The class teacher opens their timetable | Sees the same Class One-A lessons | Pass 2026-12-28 |
| AD-TT-12 | Security | Admin of another campus or school edits this timetable by API | Refused | Pass 2026-12-28 |
| AD-TT-13 | Smoke | Open the page | No console errors or failed requests | Pass 2026-12-28 |
| AD-TT-14 | Regression | Two classes with different lesson times | Each class shows its own times | Pass 2026-12-28 |

### Syllabus

| ID | Tag | Steps | Expected | Result |
|---|---|---|---|---|
| AD-SYL-01 | Regression | A class with no topics | Zero counts and "No topics" per subject | Pass 2026-12-28 |
| AD-SYL-02 | Smoke | Add two English topics and one Maths topic; reload | Stored under the term and counted | Pass 2026-12-28 |
| AD-SYL-03 | Regression | Add a topic with no title | Refused; nothing stored | Pass 2026-12-28 |
| AD-SYL-04 | Smoke | Teacher marks a topic covered; admin reloads | Covered 1 of 3 (33%), subject 50%, date shown; admin has no tick button | Pass 2026-12-28 |
| AD-SYL-05 | Regression | Teacher marks covered with a future date | Refused | Pass 2026-12-28 |
| AD-SYL-06 | Regression | Whole Campus figure | Average of each class’s subject percentages (classes with topics only) | Pass 2026-12-28 |
| AD-SYL-08 | Regression | Class dropdown | Another class without subjects says so | Pass 2026-12-28 |
| AD-SYL-09 | Regression | Edit a topic title | Saved and shown | Pass 2026-12-28 |
| AD-SYL-10 | Regression | Teacher undoes a covered topic | Back to Pending for the admin | Pass 2026-12-28 |
| AD-SYL-11 | Regression | Delete a topic | Removed after confirming | Pass 2026-12-28 |
| AD-SYL-12 | Security | Admin of another campus or school edits this syllabus by API | Refused | Pass 2026-12-28 |
| AD-SYL-13 | Smoke | Open the page | No console errors or failed requests | Pass 2026-12-28 |
| AD-SYL-20 | Regression | Class and campus syllabus percentages use covered over total topics | Whole campus equals done topics over all topics | Pass 2026-12-28 |

### Online Classes

| ID | Tag | Steps | Expected | Result |
|---|---|---|---|---|
| AD-ONL-01 | Smoke | Open the page with past, live, upcoming and cancelled classes | All listed with class, teacher and platform | Pass 2026-12-28 |
| AD-ONL-02 | Regression | A class that started 10 minutes ago | Shown Live | Pass 2026-12-28 |
| AD-ONL-03 | Regression | A 90-minute class that started 60 minutes ago | Still Live (uses the class’s own duration) | Pass 2026-12-28 |
| AD-ONL-04 | Regression | A cancelled class | Not listed and not counted in History or attendance | Pass 2026-12-28 |
| AD-ONL-05 | Regression | Tabs Today, Live, Scheduled, History | Count in the tab equals the rows: 2, 2, 1, 2 | Pass 2026-12-28 |
| AD-ONL-06 | Regression | Attendance (7d) card | Attendees over class strength for classes held in the last 7 days | Pass 2026-12-28 |
| AD-ONL-07 | Regression | Search, class filter and teacher filter | Only matching sessions | Pass 2026-12-28 |
| AD-ONL-08 | Regression | Export with the Scheduled tab | File holds that session only | Pass 2026-12-28 |
| AD-ONL-09 | Regression | View a session | Details open with class, subject and time | Pass 2026-12-28 |
| AD-ONL-10 | Security | Admin of another campus or school changes a session by API | Refused | Pass 2026-12-28 |
| AD-ONL-11 | Smoke | Open the page | No console errors or failed requests | Pass 2026-12-28 |

### Tests And Exams

| ID | Tag | Steps | Expected | Result |
|---|---|---|---|---|
| AD-TST-01 | Regression | No tests scheduled | Zero cards and "No overlaps" | Pass 2026-12-28 |
| AD-TST-02 | Smoke | Schedule a quiz for Class One-A; reload | Stored and listed with date, time, marks and teacher | Pass 2026-12-28 |
| AD-TST-03 | Regression | No title | Refused with a message; nothing stored | Pass 2026-12-28 |
| AD-TST-04 | Regression | A past date | Refused with a message; nothing stored | Pass 2026-12-28 |
| AD-TST-05 | Regression | Total marks 0 | Refused with a message; nothing stored | Pass 2026-12-28 |
| AD-TST-06 | Regression | Same class, overlapping time | Refused with a message; nothing stored | Pass 2026-12-28 |
| AD-TST-07 | Regression | Two classes in the same classroom at the same time | Refused | Pass 2026-12-28 |
| AD-TST-08 | Regression | Same class, later the same day | Accepted | Pass 2026-12-28 |
| AD-TST-09 | Regression | This Week / Next Week and 14-day cards | Count coming tests of this and next week (Monday to Sunday, Saturday included) and the next 14 days | Pass 2026-12-29 |
| AD-TST-10 | Regression | Edit a test: title and marks; reload | Saved and shown | Pass 2026-12-28 |
| AD-TST-11 | Regression | Edit a test into an overlapping time | Refused; time unchanged | Pass 2026-12-28 |
| AD-TST-12 | Regression | Schedule an Exam; Tests and Exams tabs | Each tab lists only its own kind | Pass 2026-12-28 |
| AD-TST-13 | Regression | Class filter and Export | File holds exactly the listed tests | Pass 2026-12-28 |
| AD-TST-14 | Regression | Delete a scheduled test | A test can be removed (with confirmation) | Pass 2026-12-28 |
| AD-TST-16 | Regression | On a 1st of month that is not a Monday (1 Jan 2027) open Tests And Exams calendar | Opens the current month | Pass 2027-01-01 (staging, D5-01) |
| AD-TST-15 | Regression | The class teacher sees the tests in Calendar view | Listed in Calendar | Pass 2026-12-28 |
| AD-TST-16 | Security | Admin of another campus or school changes or deletes a test by API | Refused | Pass 2026-12-28 |
| AD-TST-17 | Smoke | Open the page | No console errors or failed requests | Pass 2026-12-28 |

### Results

| ID | Tag | Steps | Expected | Result |
|---|---|---|---|---|
| AD-RES-01 | Smoke | Class One-A results: marks, percentage, grade and result per student | 95% A+ PASS; 80% A PASS; fail in one subject shows FAIL | Pass 2026-12-28 |
| AD-RES-02 | Regression | Class positions with a tie | First 1st; equal percentages share the position; unmarked have none | Pass 2026-12-28 |
| AD-RES-03 | Regression | A student with marks in only 3 of 6 subjects | Row shows 3/6 subjects and the percentage of those three (pass rule for a part-entered result: owner to decide) | Pass 2026-12-28 |
| AD-RES-04 | Regression | Cards: Students Evaluated, Class Average, Pass Rate | Match the table figures | Pass 2026-12-28 |
| AD-RES-05 | Regression | Result card of the top student | Same marks, percentage, grade and position; all six subjects | Pass 2026-12-28 |
| AD-RES-06 | Regression | Export with the class filter | One row per student of the class with the same figures | Pass 2026-12-28 |
| AD-RES-07 | Regression | Another term | No marks carried over | Pass 2026-12-28 |
| AD-RES-08 | Regression | Exam Progress tab for Class One-A | Subjects entered and figures match | Pass 2026-12-28 |
| AD-RES-09 | Regression | Parent of the top student sees the same result | Same percentage and grade in the parent portal | Pass 2026-12-28 |
| AD-RES-10 | Security | Admin of another campus or school writes these marks | Refused | Pass 2026-12-28 |
| AD-RES-11 | Smoke | Open the page | No console errors or failed requests | Pass 2026-12-28 |
| AD-RES-20 | Regression | Student with marks in only some subjects | Shows Incomplete, no grade or position, not counted in pass rate | Pass 2026-12-28 |
| AD-RES-21 | Regression | Results > Tests, database mode, a class with completed marked tests | Students Evaluated, marks, percentage and position equal the saved test marks | Pass 2026-12-30 |

### Parent Meetings

| ID | Tag | Steps | Expected | Result |
|---|---|---|---|---|
| AD-PTM-02 | Smoke | Schedule a meeting for a class; reload | Stored and listed with date, start time, class and teacher | Pass 2026-12-28 |
| AD-PTM-03 | Regression | No agenda | Refused; nothing stored | Pass 2026-12-28 |
| AD-PTM-04 | Regression | A past date | Refused; nothing stored | Pass 2026-12-28 |
| AD-PTM-05 | Regression | Meeting for two chosen students | Only those students are on the invitation | Pass 2026-12-28 |
| AD-PTM-06 | Regression | Upcoming card, tabs and search | Counts equal the meetings; search finds one | Pass 2026-12-28 |
| AD-PTM-07 | Regression | Edit: change the time; reload | Saved and shown | Pass 2026-12-28 |
| AD-PTM-08 | Regression | Mark a meeting Cancelled | Moves to Cancelled | Pass 2026-12-28 |
| AD-PTM-09 | Regression | Export | One row per listed meeting | Pass 2026-12-28 |
| AD-PTM-10 | Regression | The meeting’s teacher sees it | Listed in the teacher portal | Pass 2026-12-28 |
| AD-PTM-11 | Security | Admin of another campus or school overwrites these meetings | They stay as they were | Pass 2026-12-28 |
| AD-PTM-12 | Smoke | Open the page | No console errors or failed requests | Pass 2026-12-28 |

### Expenses And Assets

| ID | Tag | Steps | Expected | Result |
|---|---|---|---|---|
| AD-SPND-02 | Regression | No records | Cards show PKR 0 | Pass 2026-12-28 |
| AD-SPND-03 | Smoke | Record a running cost; reload | Stored once; card, list and count show it | Pass 2026-12-28 |
| AD-SPND-04 | Regression | Record a one-time purchase | Added to the asset register and the One-Time card; total is the sum | Pass 2026-12-28 |
| AD-SPND-05 | Regression | No description | Refused; nothing stored | Pass 2026-12-28 |
| AD-SPND-06 | Regression | Amount 0 | Refused; nothing stored | Pass 2026-12-28 |
| AD-SPND-07 | Regression | Negative amount | Refused; nothing stored | Pass 2026-12-28 |
| AD-SPND-08 | Regression | Future date | Refused; nothing stored | Pass 2026-12-28 |
| AD-SPND-09 | Regression | A cost dated in an earlier month; All months against the month picker | All months = sum of the months | Pass 2026-12-28 |
| AD-SPND-10 | Regression | Tabs, search and category filter; Export | Table and file hold the same rows | Pass 2026-12-28 |
| AD-SPND-11 | Regression | School Reports and Overview use the same running costs | This month’s running cost figure matches | Pass 2026-12-28 |
| AD-SPND-12 | Security | Admin of another campus or school deletes a record by API | Refused | Pass 2026-12-28 |
| AD-SPND-13 | Smoke | Open the page | No console errors or failed requests | Pass 2026-12-28 |

### Complaints And Feedback

| ID | Tag | Steps | Expected | Result |
|---|---|---|---|---|
| AD-CMP-04 | Smoke | A parent’s complaint and a teacher’s suggestion reach the admin | Both listed with sender, type and Open status | Pass 2026-12-28 |
| AD-CMP-05 | Regression | Role filter, type filter and search; Export | Only matching rows, also in the file | Pass 2026-12-28 |
| AD-CMP-06 | Regression | Reply and mark In Review; reload | Status, reply and replier name saved; card counts update | Pass 2026-12-28 |
| AD-CMP-07 | Regression | The parent sees the reply | Reply, replier and status shown in the parent portal | Pass 2026-12-28 |
| AD-CMP-08 | Regression | Resolve without a reply, then with one; open it again | A reply is required; once resolved it is read only and the API refuses a change (409) | Pass 2026-12-28 |
| AD-CMP-09 | Regression | Empty subject or detail from a parent | Refused | Pass 2026-12-28 |
| AD-CMP-10 | Security | Admin of another campus or school replies by API | Refused | Pass 2026-12-28 |
| AD-CMP-11 | Smoke | Open the page | No console errors or failed requests | Pass 2026-12-28 |
| AD-CMP-12 | Regression | School Owner replies to a message | School Admin and the sender see the reply with the owner’s name | Pass 2026-12-28 |

### School Reports

| ID | Tag | Steps | Expected | Result |
|---|---|---|---|---|
| AD-REP-02 | Smoke | Fees tab cards for this month | Billed, Collected, Outstanding and Defaulters equal the challans in the database | Pass 2026-12-28 |
| AD-REP-03 | Regression | Fee collection by class | Each class row equals its challans; rows add up to the cards | Pass 2026-12-28 |
| AD-REP-04 | Regression | Fees Export | File totals equal the cards | Pass 2026-12-28 |
| AD-REP-05 | Regression | Attendance tab for this month | Rate, Absent, Late, Below 85% equal the marks | Pass 2026-12-28 |
| AD-REP-06 | Regression | Attendance Export | One row per class with marks | Pass 2026-12-28 |
| AD-REP-07 | Regression | Expenses tab for this month | Running costs, assets and record count equal the database | Pass 2026-12-28 |
| AD-REP-08 | Regression | Complaints tab | Received, Resolved and Still Open equal the database | Pass 2026-12-28 |
| AD-REP-09 | Regression | Pick October | Fee cards show October’s challans | Pass 2026-12-28 |
| AD-REP-10 | Smoke | Open every tab | No console errors or failed requests | Pass 2026-12-28 |

### Overview

| ID | Tag | Steps | Expected | Result |
|---|---|---|---|---|
| AD-OVW-01 | Smoke | KPI cards | Students, staff, attendance today and month fee collection equal the database | Pass 2026-12-28 |
| AD-OVW-02 | Regression | Needs Attention items | Counts equal their pages | Pass 2026-12-28 |
| AD-OVW-03 | Regression | Button School Setup | Opens /admin/setup | Pass 2026-12-28 |
| AD-OVW-04 | Regression | Button Add Student | Opens the Add Student drawer | Pass 2026-12-28 |
| AD-OVW-05 | Regression | Every Open button in Needs Attention | Each goes to the matching page | Pass 2026-12-28 |
| AD-OVW-06 | Regression | Stat cards are clickable | Each opens its page | Pass 2026-12-28 |
| AD-OVW-07 | Regression | Ticker shows upcoming events and tests | The scheduled quiz appears | Pass 2026-12-28 |
| AD-OVW-DEMO | Regression | Database mode, school at web address `beacons` with no calendar entries: ticker and School Calendar | No demo events | Not run (no `beacons` school on staging; other schools show no demo events, 2026-12-31) |
| AD-OVW-08 | Smoke | Open the page | No console errors or failed requests | Pass 2026-12-28 |
| AD-OVW-10 | Regression | Reply to a complaint, leave it Open; check Overview Needs Attention | Not described as awaiting a first response | Pass 2027-01-01 (staging, D5-03) |
| AD-OVW-09 | Regression | Test clash count matches Tests And Exams | Two papers on one day at different times are not a clash; both screens show the same number | Pass 2026-12-28 |

### Promotion

| ID | Tag | Steps | Expected | Result |
|---|---|---|---|---|
| AD-PRM-01 | Smoke | Class plan lists every class with its student count | Counts equal active students per class | Pass 2027-01-01 (local) |
| AD-PRM-02 | Regression | Class teacher recommends Repeat with a remark | Saved; admin sees the remark in the class | Pass 2027-01-01 (local) |
| AD-PRM-03 | Security | Teacher of another class, parent and admin of another campus | Cannot recommend, save or move this campus’s student | Pass 2027-01-01 (local) |
| AD-PRM-04 | Smoke | Pass Out and Left School on two students | Asks first; both leave the class and are marked | Pass 2027-01-01 (local) |
| AD-PRM-05 | Regression | Set the next class for every class; Save Draft; reload | Choices kept after reload | Pass 2027-01-01 (local) |
| AD-PRM-06 | Regression | Confirm while students have no Final Term marks | Refused with a count; nothing confirmed | Pass 2027-01-01 (local) |
| AD-PRM-07 | Regression | Select all in each class and set Promote; keep one Repeat | No undecided students left | Pass 2027-01-01 (local) |
| AD-PRM-08 | Regression | Confirmed plan is read only; Alumni move refused until Edit Plan | Edit Plan and Start New Year shown; move is refused | Pass 2027-01-01 (local) |
| AD-PRM-09 | Regression | Start New Year while the other campus has not confirmed | Refused and names the campus | Pass 2027-01-01 (local) |
| AD-PRM-10 | Regression | Edit Plan reopens; confirm again | Back to draft, then confirmed | Pass 2027-01-01 (local) |
| AD-PRM-11 | Smoke | Start New Year from the drawer with the box ticked | New session current; every student sits where the plan says | Pass 2027-01-01 (local) |
| AD-PRM-12 | Regression | Overview and Students after the new year | Show the new session’s active count | Pass 2027-01-01 (local) |
| AD-PRM-13 | Regression | Every School Admin page after the new year | Loads; no console or API errors | Pass 2027-01-01 (local; Tests And Exams had a network drop and alone was rechecked) |
| AD-PRM-14 | Regression | Parent of a promoted child | Portal shows the child in the new class | Pass 2027-01-01 (local) |
| AD-PRM-15 | Regression | Start New Year without ticking the confirmation box | Refused with a message; session unchanged | Pass 2026-12-28 |
| AD-PRM-16 | Regression | Final Term 40%, 39% and no marks | Promote, Repeat, Choose | Pass 2026-12-28 |
| AD-PRO-02 | Regression | Select all with a search applied, then apply Repeat | Only the shown students get the decision | Pass 2026-12-28 |

### Alumni

| ID | Tag | Steps | Expected | Result |
|---|---|---|---|---|
| AD-ALU-01 | Smoke | Alumni page counts and list | Total, Passed out and Left school equal the database; both names listed | Pass 2027-01-01 (local) |
| AD-ALU-02 | Regression | Export Alumni | One row per listed student | Pass 2027-01-01 (local) |
| AD-ALU-03 | Smoke | Move Back a student | Active in the same class again; Alumni count drops | Pass 2027-01-01 (local) |
| AD-ALU-04 | Regression | Move Back an alumnus of an earlier year | Refused | Pass 2027-01-01 (local) |

### Security

| ID | Tag | Steps | Expected | Result |
|---|---|---|---|---|
| AD-EXP-01 | Regression | School Admin pages with downloads | No PDF button | Pass 2026-12-28 |
| AD-EXP-02 | Regression | Accountant and Parent pages with downloads | No PDF button | Pass 2026-12-28 |
| AD-CAL-JAN-01 | Regression | In January 2027 open the "All months" picker on Expenses | Calendar opens on 2027 | Pass 2026-12-31 (staging, browser clock) |
| AD-SEC-01 | Security | Signed out: every School Admin read and write API | All refused (401/403) | Pass 2026-12-28 |
| AD-SEC-02 | Security | Signed in as parent: every admin write API | All refused; no row changes | Pass 2026-12-28 |
| AD-SEC-03 | Security | Signed in as teacher: every admin write API | All refused; no row changes | Pass 2026-12-28 |
| AD-SEC-04 | Security | Signed in as accountant: every admin write API | All refused; no row changes | Pass 2026-12-28 |
| AD-SEC-05 | Security | Which admin reads other roles can reach | Parent reaches none of the campus-wide lists | Pass 2026-12-28 |
| AD-SEC-06 | Security | Other roles open School Admin pages | Sent away from /admin | Pass 2026-12-28 |
| AD-SEC-07 | Security | DHA admin writes Gulberg rows directly in the database API | Every write refused or affects nothing | Pass 2026-12-28 |
| AD-SEC-08 | Security | Another school’s admin reads this school directly | No rows returned | Pass 2026-12-28 |
| AD-SEC-09 | Security | Write attendance, exam_marks and fee_challans rows directly, as each role | Class teacher: own class attendance and marks only; admin: own campus; accountant: own campus challans; parent: nothing | Pass 2026-12-29 |
| AD-SEC-10 | Security | Read, update, delete and insert rows of every table with a split write policy, as each user | Writes stay limited to the role, school and campus that could write before; reads unchanged | Pass 2026-12-29 (sampled rows) |

### Layout

| ID | Tag | Steps | Expected | Result |
|---|---|---|---|---|
| AD-LAY-01 | Regression | All 22 pages at 390px (phone) | No sideways page scroll, no console errors, no "undefined" or "NaN" | Pass 2026-12-28 |
| AD-LAY-02 | Regression | All 22 pages at 768px (tablet) | No sideways page scroll, no console errors, no "undefined" or "NaN" | Pass 2026-12-28 |
| AD-LAY-03 | Regression | All 22 pages at 1366px (laptop) | No sideways page scroll, no console errors, no "undefined" or "NaN" | Pass 2026-12-28 |
| AD-LAY-04 | Regression | All 22 pages at 1920px (wide) | No sideways page scroll, no console errors, no "undefined" or "NaN" | Pass 2026-12-28 |
| AD-LAY-05 | Regression | Phone: page title below the top ticker; ticker stays on scroll | Ticker sits under the header and never covers the title | Pass 2026-12-28 |
| AD-LAY-06 | Regression | Phone, School Owner: title below the top ticker; no sideways scroll; ticker stays on scroll | Title never covered | Pass 2026-12-27 |
| AD-LAY-07 | Regression | Phone, Accountant: title below the top ticker; no sideways scroll; ticker stays on scroll | Title never covered | Pass 2026-12-27 |
| AD-LAY-08 | Regression | Phone, Teacher: title below the top ticker; no sideways scroll; ticker stays on scroll | Title never covered | Pass 2026-12-27 |
| AD-LAY-09 | Regression | Phone, Parent: title below the top ticker; no sideways scroll; ticker stays on scroll | Title never covered | Pass 2026-12-27 |
| TC-SYL-LAY-01 | Regression | School Admin Syllabus: switch class | No term tabs; order: cards, class dropdown, subject list; same as Teacher | Pass 2026-12-28 |
| TC-PRM-LAY-01 | Regression | Admin Promotion: open a class, pills, search, Reset, select all, bulk decision, Save Draft | Counts and selection follow filters; bulk bar only with a selection; draft saved | Pass 2026-12-28 |
| AD-ORD-01 | Regression | Every page with stat cards, 1440 and 390 wide | Order: head, stat cards, pills / search / dropdowns, list | Pass 2026-12-29 |
| AD-ORD-02 | Regression | Every tab bar on pages and in drawers | Pills; no tray or underline tabs | Pass 2026-12-29 |
| AD-UI-90 | Regression | Student Profile of a student with no date of birth | No age chip (no "— years") | Pass 2026-12-29 |

## Staging real-user run, Day 1 (2026-12-30)

| ID | Tag | Do | Expect | Result |
|---|---|---|---|---|
| AD-SET-CAL-01 | Regression | School Setup month calendar at 1440 and 390 px | 7 columns, one weekday row, each date under its weekday; Tests And Exams week grid unchanged | Pass 2026-12-30 (local) |
| AD-SIB-12 | Security | Link siblings with a parent e-mail that has doubled dots | Refused with a message; no login made | Pass 2026-12-30 (local) |
| AD-TT-LEAVE-01 | Regression | Reload or close the tab while Save Timetable shows Saving | Browser warns before leaving; no warning when idle | Pass 2026-12-30 (local) |
| AD-TT-AT-01 | Smoke | Save a new week (periods, times, lessons) | One request; all stored | Pass 2026-12-30 (local, staging) |
| AD-TT-AT-02 | Regression | Week or One Day save that clashes, overlaps, or is for another campus or school | Refused; nothing changes in the database | Pass 2026-12-30 (local; refused save also on staging) |
| AD-TT-AT-09 | Regression | First save with 12 periods on a campus with many classes | Saves well under the 8 s database limit | Pass 2026-12-30 (local, 16 classes, 0.1 s) |
| AD-TT-AT-10 | Regression | Week save with two periods at overlapping times | Refused; database unchanged | Pass 2026-12-30 (local) |
| AD-TT-AT-11 | Regression | Times-only change that puts the teacher in two classes at once | Refused; database unchanged | Pass 2026-12-30 (local) |
| AD-SET-TXT-01 | Regression | Classes tab with exactly one section | Reads "1 section" | Pass 2026-12-30 (staging) |
| AD-ADM-DUE-01 | Regression | Admit a student with a voucher (drawer and import) early in the month and on the 29th | Due date is exactly 7 days after admission, early in the month too; not overdue next day, no late fine | Drawer pass 2026-12-30 (staging); import uses the same function, not run |

## Open issues fixed 2026-12-30

| ID | Tag | Do | Expect | Result |
|---|---|---|---|---|
| AD-RES-22 | Regression | Add a campus subject no class takes, open Results > Exams | Evaluated count, average and pass rate unchanged | Pass 2026-12-30 (local) |
| AD-STF-PH-01 | Regression | Add Staff drawer, database mode | Login email placeholder is name@school.edu | Pass 2026-12-30 (local) |
| AD-PROM-GOTO-01 | Regression | Change "Goes to" for a class with no decisions, reload | Choice kept | Pass 2027-01-01 (staging) |
| AD-PROM-GOTO-02 | Regression | Give one student a different class than "Goes to" (also with Pass Out), Save Draft, reload | Class choice and that student's class both kept | Pass 2026-12-30 (local) |
| AD-TAB-01 | Regression | Students, Results, Parent Meetings at 700, 820, 1024px | No sideways scroll; View eye icon visible | Pass 2026-12-30 (local) |

## Minor issues fixed 2026-12-30 (second set)

| ID | Tag | Do | Expect | Result |
|---|---|---|---|---|
| AD-PTM-NAME-01 | Security | Two teachers share a full name; one adds, edits and removes meetings | Only their own change; the other teacher's meetings stay as they were | Pass 2026-12-30 (local, screen and API); 2027-01-01 staging: other's edit refused, API |
| AD-STU-DUP-01 | Regression | Add Student with a name already in that class | Warning under the name; saving still allowed | Pass 2027-01-01 (staging) |
| AD-STU-DUP-02 | Regression | Import a CSV with an enrolled name and a row listed twice | Count badge and note under each name; all rows still importable | Pass 2026-12-30 (local) |
| AD-SUBJ-SES-01 | Security | POST class-subjects for a class of an old session | 404, nothing saved | Pass 2027-01-01 (local) |
| AD-CLS-NAME-01 | Regression | Two teachers with one name: change a section's class teacher to the other one; open Staff | Picker shows e-mails; the chosen account is saved; each row lists only their classes | Pass 2026-12-30 (local) |
| AD-IMP-UI-01 | Regression | Import Students preview with a long guardian name and e-mail | All six columns visible, headings unbroken, no sideways scroll | Pass 2026-12-30 (local) |
| AD-PHONE-01 | Security | Admit, edit and import a student with guardian phone "abc" | Refused; an old stored number does not block other edits | Pass 2027-01-01 (staging, import preview and API) |
| AD-NAME-LEN-01 | Regression | Admit, edit and import a student with a name over 120 characters | Refused; nothing cut or saved | Pass 2026-12-31 (staging) |
| AD-TAB-768 | Regression | School Owner Overview, Campus Selector, Results; Teacher and Parent Timetable at 768px | No sideways scroll | Pass 2026-12-31 (staging) |
| AD-SESS-01 | Security | Same admin on two tabs and two devices; Logout on one | Both work; after Logout the session is refused on every tab and device | Pass 2026-12-31 (staging) |

| ID | Tag | Steps | Expected | Result |
|---|---|---|---|---|
| AD-SESSION-END-01 | Security | Delete cookies on Account Settings, press Save Changes | Login page; "Your session ended. Sign in again." | Pass 2027-01-01 (staging) |
| AD-FINE-01 | Regression | Overdue fees amount on Overview, Students card and Reports defaulters | Includes the late fine, same as the Accountant | Not run in full (Overview, Reports Pass 2027-01-02 local; Students card not run) |
| AD-OFF-01 | Security | Module off: DELETE timetable, class subject, syllabus topic, syllabus progress | 403 | Pass 2027-01-02 |
| AD-RES-01 | Regression | Resize phone to laptop, collapse sidebar on Results | Table fits its card, no sideways scroll | Not run |
| AD-LOGO-01 | Security | PATCH branding with `logo_url` of another website (admin, School Owner) | 400; uploaded pictures still save | Pass 2027-01-02 (local, admin) |
| AD-SESS-01 | Security | Sign out or change password, then read an API with the old session within 8 seconds | 401 | Pass 2027-01-02 (local) |
| AD-SEC-GATE-01 | Security | Use a signed-out token, or a token of a turned-off role, directly on the database (tables, functions, storage) | Refused; own profile and school stay readable (`scripts/qa-knowledge/session-gate.cjs`) | Pass 2027-01-02 (local) |
| AD-PROMO-COPY-01 | Regression | Start New Year | New session has each class's subjects, teachers, period times and timetable; a departed teacher is blank | Pass 2027-01-02 (copy step, local) |
