# Teacher test cases

| ID | Tag | Steps | Expected | Result |
|---|---|---|---|---|
| TC-OVW-01 | Smoke | Open Overview as a class teacher | 4 stat cards, Trend, Needs Attention, Schedule, Test Results, Syllabus | Pass 2026-12-28 |
| TC-OVW-02 | Regression | Overview as a subject-only teacher | Own periods, tests, syllabus shown; no attendance trend | Pass 2026-12-28 |
| TC-OVW-03 | Regression | Click each stat card and each Open button | Attendance, Timetable, Tests And Exams, Parent Meetings or the to-do's page opens | Pass 2026-12-28 |
| TC-OVW-04 | Regression | Compare chart figures and meetings with Attendance, Tests And Exams, Syllabus, Parent Meetings | Same figures; syllabus = covered / total topics | Pass 2026-12-28 |
| TC-OVW-05 | Regression | Overview at 375, 768, 1024, 1440, 1920 px | No sideways scroll or clipped text | Pass 2026-12-28 |
| TC-OVW-07 | Regression | Publish an announcement, open any teacher page | It scrolls in the top strip with upcoming meetings and tests | Pass 2026-12-28 |
| TC-OVW-06 | Regression | Class teacher of several classes: mark one class, open Overview | Trend is one line; Test Results, Syllabus show a bar per class; no dropdowns | Pass 2026-12-28 |
| TC-ATT-01 | Smoke | Open Daily Attendance, Mark all present, Save | Export and Mark All Present in head; filter row; card with tabs, table, save bar; saved note shown; reload keeps marks | Pass 2026-12-28 |
| TC-ATT-02 | Regression | Use status tabs, search, date and class filters, Reset, Export | Table and export follow the filters | Pass 2026-12-28 |
| TC-LAY-01 | Regression | Diary, Tests, Online, Parent Meetings, Feedback, Attendance: each filter, status tab, Reset, row click | One filter row above the table; table follows it; rows open as before; no overflow on phone | Pass 2026-12-28 |
| TC-DRY-01 | Regression | Daily Diary: type tabs, search, class, subject, Reset, Export, row click | No stat cards; table (Title, Class, Type, Posted, Due) follow the filters; drawer shows full entry and author | Pass 2026-12-28 |
| TC-LAY-02 | Regression | Teacher with one class, then several: Attendance, Diary, Tests, Online, Parent Meetings | Class and subject dropdowns appear only with two or more choices; lists stay complete | Pass 2026-12-28 |
| TC-LAY-03 | Regression | Teacher list pages: click each pill tab | Pill tabs above the records; active one filled; table follows it | Pass 2026-12-28 |
| TC-LAY-04 | Regression | Diary, Parent Meetings, Feedback: pick a class or category, or search | Each pill count equals the rows it shows | Pass 2026-12-28 |
| TC-DRY-02 | Regression | Daily Diary: pick a posted date, then Reset | Table and pill counts show only that day; Reset returns All dates | Pass 2026-12-28 |
| TC-DRY-03 | Regression | Post Diary / Notice: choose each Entry Type from the dropdown and post | Type saved as chosen; Due Date only for Homework | Pass 2026-12-28 |
| TC-LAY-05 | Regression | Teacher with one class: open Post Diary, Online Class, Test and Parent Meeting drawers | No class field; entry saves to that class | Pass 2026-12-28 |
| TC-LAY-06 | Regression | Open every date field (diary due date, test, online class, parent meeting): pick, clear optional ones, press Esc, save empty required | Same calendar everywhere; Esc closes only the calendar; empty required field marked | Pass 2026-12-28 |
| TC-ATT-03 | Regression | Daily Attendance: pick another date, search, pick a status, then Reset | Back to today, all statuses, empty search | Pass 2026-12-28 |
| TC-LAY-07 | Regression | Every role: compare search, dropdown and date controls on list pages and drawers | Same height and border (38px pages, 44px forms); clear button reads Reset | Pass 2026-12-28 |
| TC-TT-01 | Regression | Teacher Timetable with lessons on several days and classes | Time rows by day columns; tinted block per lesson (colour per class) with subject and class, free cells empty, today marked | Pass 2026-12-28 |
| TC-SYL-01 | Regression | Teacher Syllabus: change class, open a subject, add, mark covered, undo | Progress cards and bars follow; School Admin and Parent pages unchanged | Pass 2026-12-28 |
| TC-SYL-02 | Security | Parent reads the topic note through the API and directly in the database | Note not returned | Pass 2026-12-28 |
| TC-SYL-03 | Regression | Teacher Syllabus: click the empty tick, save; click the filled tick, cancel, then confirm | Opens Mark as covered; unticking asks first; cancel keeps date and note | Pass 2026-12-28 |
| TC-ONL-01 | Regression | Teacher Online Classes: each tab and card, search, class, platform, Reset | Same order as School Admin; table follows the tab and filters | Pass 2026-12-28 |
| TC-TST-01 | Regression | Teacher Tests And Exams: tabs, filters, cards, Calendar and List, open a test, Marks, Export | Same layout as School Admin; own test editable, others read-only; Export matches what is shown | Pass 2026-12-28 |
| TC-TST-02 | Regression | Open own unfinished test: Delete (cancel, confirm); Marks on own test dated today or earlier; open another teacher's | No buttons on rows; drawer has Delete and Marks; others read-only | Pass 2026-12-28 |
| TC-ONL-02 | Security | Delete own class before it starts; try Live, Ended and another teacher's class (screen and API) | Icon and button only before start; API refuses the others (409 / 404) | Pass 2026-12-28 |
| TC-DRY-04 | Regression | Diary: open an entry, Delete (cancel, confirm), reload | Asks first; entry gone for teacher and parent | Pass 2026-12-28 |
| TC-TST-03 | Security | DELETE a completed test, a past test, a marked upcoming test | Refused (409); rows stay | Pass 2026-12-28 |
| TC-TST-04 | Regression | Another teacher's test for my class: List, cards, Calendar, open it | Absent from List and cards; shown in Calendar; opens read-only | Pass 2026-12-28 |
| TC-TST-05 | Regression | Marks drawer: type marks, Enter, over total, below pass mark, Save, reopen, Cancel | Summary updates live; Enter goes to next student; invalid blocked; saved marks reload | Pass 2026-12-28 |
| TC-MRK-01 | Regression | Exam Marks: change term, class, subject; type marks, switch and return, Save, Export | Summary line follows the sheet; unsaved draft kept; ✓ on saved subjects | Pass 2026-12-28 |
| TC-MRK-02 | Regression | Exam Marks with a long class: scroll to the last student (desktop and phone) | Bar with Save Marks stays visible below the top bar | Pass 2026-12-28 |
| TC-PRM-01 | Regression | Teacher Promotion: pills, class, search, Reset; choose Promote then Repeat; type a remark and leave the box; reload | Counts follow filters; choice and remark saved | Pass 2026-12-28 |
| TC-PRM-02 | Regression | Mark one student Repeat, type a remark for an unmarked one, Promote Remaining, confirm | Only unmarked shown students become Promote; Repeat stays; remark saved; button hides | Pass 2026-12-28 |
| TC-PRM-03 | Security | POST /api/promotion recommend with items naming another class's student, or 501 items | Refused; nothing saved for that student | Pass 2026-12-28 |
| TC-FBK-01 | Regression | Submit feedback with category Facilities, reload, open it | Category still Facilities in list, filter and drawer | Pass 2026-12-28 |
| TC-PTM-LAY-01 | Regression | Parent Meetings: change class, search, pills at 1440 and 375 | Filter row does not shift; pill counts follow filters; date tile and times shown | Pass 2026-12-28 |
| TC-SEC-01 | Security | Signed out: every Teacher read and write API | All refused (401/403) | Pass 2026-12-28 |
| TC-SEC-02 | Security | Parent, Accountant, School Owner: every Teacher write API | All refused; no rows added | Pass 2026-12-28 |
| TC-SEC-03 | Security | A teacher calls School Admin, Accountant and Owner write APIs | All refused | Pass 2026-12-28 |
| TC-ATT-10 | Security | Mark attendance for another class, another campus class, and from a teacher with no class | Each refused; nothing stored | Pass 2026-12-28 |
| TC-ATT-11 | Regression | Attendance with a future date, a date before the session, a bad status, no entries | Each refused (400) | Pass 2026-12-28 |
| TC-ATT-12 | Regression | Save the same day twice with a changed status | One row per student; latest status kept | Pass 2026-12-28 |
| TC-ATT-13 | Security | Teacher reads attendance and exam marks | Only students of own classes | Pass 2026-12-28 |
| TC-STU-01 | Security | Teacher reads the student list | Only own classes; no address, date of birth or concession; none for a teacher with no class | Pass 2026-12-28 |
| TC-STU-02 | Security | Teacher reads the students table directly in the database | No rows | Pass 2026-12-28 |
| TC-DRY-10 | Regression | Post Homework, Diary and Notice for own class | Each stored with its type; due date only on Homework | Pass 2026-12-28 |
| TC-DRY-11 | Regression | Diary with no title, no details, a bad type, a long title, a class that does not exist, another class | Each refused; nothing stored | Pass 2026-12-28 |
| TC-DRY-12 | Security | Teacher reads the diary | Only own posts | Pass 2026-12-28 |
| TC-DRY-13 | Regression | A teacher with many campus posts newer than their own still sees their own | Own entry listed | Pass 2026-12-28 |
| TC-DRY-14 | Security | Delete another teacher’s diary entry by API and directly | Refused; entry stays | Pass 2026-12-28 |
| TC-ONL-10 | Regression | Schedule with a past date, bad time, http or script link, bad platform, other class | Each refused; nothing stored | Pass 2026-12-28 |
| TC-ONL-11 | Security | Teacher reads online classes; changes or deletes another teacher’s | Only own listed; change and delete refused | Pass 2026-12-28 |
| TC-TST-10 | Regression | Schedule with a past date, no title, total 0, 7.5, 1001, bad time, other class | Each refused; nothing stored | Pass 2026-12-28 |
| TC-TST-11 | Regression | Schedule a test, then another for the same class at an overlapping time | First stored; second refused (409) | Pass 2026-12-28 |
| TC-TST-12 | Security | Teacher reads tests | Own classes and own tests only | Pass 2026-12-28 |
| TC-TST-13 | Security | Edit or delete a colleague’s test for my class | Refused (404) | Pass 2026-12-28 |
| TC-TST-14 | Regression | Edit own upcoming test into the past | Refused; date unchanged | Pass 2026-12-28 |
| TC-TM-10 | Regression | Marks before the test day, above total, negative, text, student of another class | Each refused | Pass 2026-12-28 |
| TC-TM-11 | Regression | Save marks 7.9 and 20 of 20 | Average 13.95, pass rate 50%, test Completed | Pass 2026-12-28 |
| TC-TST-15 | Regression | Lower the total below a saved mark, or move a marked test to another class | Refused; test unchanged | Pass 2026-12-28 |
| TC-TM-12 | Regression | Clear every saved mark of a test | Average and pass rate emptied; test back to Scheduled | Pass 2026-12-28 |
| TC-MRK-10 | Regression | Exam marks: bad term, over total, parts not adding up, unknown subject | Each refused; nothing stored | Pass 2026-12-28 |
| TC-MRK-11 | Security | Exam marks for another class, or by a teacher with no class | Refused (403) | Pass 2026-12-28 |
| TC-MRK-12 | Regression | Save a mark, then clear it (both boxes empty) and save | The mark is removed | Pass 2026-12-28 |
| TC-SYL-10 | Security | Teacher marks a topic of a subject they do not teach, and a future date | Refused | Pass 2026-12-28 |
| TC-PTM-10 | Security | A teacher saves a list that drops and rewrites a colleague’s meeting | Colleague’s meeting unchanged | Pass 2026-12-28 |
| TC-PTM-11 | Security | Teacher invites a student of a class that is not theirs | Refused; that family sees nothing | Pass 2026-12-28 |
| TC-PRM-10 | Security | Recommend for another class’s student, one by one and in bulk; 501 items; save or submit as teacher | Refused; nothing stored for those students | Pass 2026-12-28 |
| TC-FBK-10 | Regression | Feedback with no subject, a bad type, a long subject, then a valid one with category | Bad ones refused; valid one stored as Open with the category | Pass 2026-12-28 |
| TC-SEC-04 | Security | A teacher with no class writes attendance, exam marks and test marks directly in the database | No row added or changed | Pass 2026-12-28 |
| TC-SEC-05 | Security | Teacher of another school and of another campus reads and writes this school’s records | Nothing read or changed | Pass 2026-12-28 |
| TC-OVR-20 | Smoke | Overview figures against the database | 2 classes, 3 subjects, 38 students; syllabus 0% | Pass 2026-12-28 |
| TC-EXP-20 | Regression | Export Diary with a tab filter, Exam Marks, Attendance, Feedback | CSV rows equal the rows on screen | Pass 2026-12-28 |
| TC-PRM-20 | Smoke | Promote Remaining, then mark one Repeat with a remark | 38 recommendations stored; one Repeat with remark; School Admin sees it | Pass 2026-12-28 |
| TC-LAY-20 | Regression | Every page at 768, 1366 and 1920 | No sideways page scroll; no undefined or NaN | Pass 2026-12-28 |
| TC-SEC-21 | Security | Console and failed requests | None | Pass 2026-12-28 |
| TC-DRY-20 | Smoke | Post homework from the drawer, reload, open as parent, delete | Stored once; own parent sees it, other class does not; delete removes it for both | Pass 2026-12-28 |
| TC-DRY-21 | Regression | Post the diary form with no title and details | Refused with a message; nothing stored | Pass 2026-12-28 |
| TC-ONL-20 | Smoke | Schedule an online class from the drawer, open as parent, delete | Stored once; only own parent sees it; delete removes it | Pass 2026-12-28 |
| TC-TST-20 | Smoke | Schedule a test from the drawer, open as parent, delete it | Stored once; only own parent sees it; delete removes it | Pass 2026-12-28 |
| TC-ATT-20 | Smoke | Mark All Present for 6A, save, reload, open parent | One Present row per student; shown after reload; parent sees today | Pass 2026-12-28 |
| TC-MRK-20 | Smoke | Enter a mark on Exam Marks, save, reload; empty it, save, reload | Stored and shown; emptied mark is removed, not kept | Pass 2026-12-28 |
| TC-MRK-21 | Regression | Type a written mark above 70 | Refused; nothing stored | Pass 2026-12-28 |
| TC-PTM-20 | Smoke | Schedule a parent meeting with one student | Listed after reload; that parent sees it, another does not | Pass 2026-12-28 |
| TC-FBK-20 | Smoke | Submit feedback, reload | Stored once and listed Open | Pass 2026-12-28 |
| TC-SYL-20 | Smoke | Tick a topic with a note, then check as parent | Stored with note; teacher sees note after reload; parent sees progress but not the note | Pass 2026-12-28 |
| TC-SEC-20 | Security | Console and failed requests during all journeys | None | Pass 2026-12-28 |
| TC-XRL-01 | Smoke | Teacher enters an exam mark and a test mark; parent of that child and another parent look | Own parent sees both; the other sees neither | Pass 2026-12-28 |
| TC-XRL-02 | Regression | Teacher marks attendance Absent; parent and School Admin look | Both show Absent for that child | Pass 2026-12-28 |
| TC-GDE-20 | Regression | How To Use | Teacher guides listed; a guide opens; no console error | Pass 2026-12-28 |
| TC-NTF-20 | Regression | Open the bell, click the first item | It opens what it is about; no console error | Pass 2026-12-28 |
| TC-SET-20 | Smoke | Change name and phone, save, reload | Stored and shown after reload | Pass 2026-12-28 |
| TC-SET-21 | Security | Change password with a wrong current password, a weak one, then a good one | First two refused; third signs in with the new password | Pass 2026-12-28 |
| TC-PRM-20B | Regression | School Admin submits and confirms the campus plan; teacher then recommends | Teacher is refused and sees the plan is locked | Pass 2026-12-28 |
| TC-EXP-F1 | Regression | TC-EXP-F1 |  | Pass 2026-12-28 |
| TC-EMP-20 | Regression | Class teacher of a class with no students opens Exam Marks, Attendance, Promotion, Overview | Empty states; no undefined or errors | Pass 2026-12-28 |
| TC-NTF-21 | Regression | Open the bell, close it, reload | Read items stay read | Pass 2026-12-28 |
| TC-AUT-20 | Security | Signed out, open /teacher/diary, sign in; then a next link to another site | Lands on the page asked for; never leaves the app | Pass 2026-12-28 |
| TC-SET-22 | Security | Save a script or a non-image as the profile picture through the API | Refused | Pass 2026-12-28 |
| TC-A11Y-20 | Regression | Text contrast on every Teacher page | Body text at least 4.5:1 (3:1 for large or disabled) | Pass 2026-12-28 |
| TC-PRM-21 | Smoke | Teacher recommends; School Admin sees it; both campuses confirm; new year starts | Students move as decided; recommendation and remark shown to Admin | Pass 2026-12-28 |
| TC-PRM-22 | Regression | After the new year: every Teacher page for two class teachers, and the parent of the child | No old diary, tests or marks; no errors | Pass 2026-12-28 |
| TC-CAL-01 | Security | Save attendance through the API for a class that is on holiday | Refused (409) | Pass 2026-12-28 |
| TC-CAL-02 | Smoke | Open Daily Attendance on the holiday | Banner names the holiday | Pass 2026-12-28 |
| TC-CAL-03 | Regression | Holiday set for a different class | Attendance saves | Pass 2026-12-28 |
| TC-CAL-04 | Regression | Holiday for all classes | Attendance refused | Pass 2026-12-28 |
| TC-WEEK-01 | Regression | Teacher Timetable and Syllabus after the shared week grid | Grid and subject list show as before; no page overflow | Pass 2026-12-28 |
| TC-SF-01 | Smoke | Feedback, About Students, add for one child (empty student first) | Error for no student; then saved and listed | Pass 2026-12-28 |
| TC-ORD-01 | Regression | Every page with stat cards, 1440 and 390 wide | Order: head, stat cards, pills / search / dropdowns, list | Pass 2026-12-29 |
| TC-ORD-02 | Regression | Every tab bar on pages and in drawers | Pills; no tray or underline tabs | Pass 2026-12-29 |
| TC-UI-90 | Regression | Open a saved test (and any detail drawer) | Subtitle shows a short reference like #6F8B1D22, never a full database id | Pass 2026-12-29 |


## Same-name teachers (2026-12-30)

| ID | Tag | Do | Expect | Result |
|---|---|---|---|---|
| TC-PTM-NAME-01 | Security | Sign in as two teachers with one full name; each opens Parent Meetings and saves | Each edits only their own meetings; the other's stay | Pass 2026-12-30 (local, API); 2027-01-01 staging: other's edit refused, API |
| TC-PTM-NAME-02 | Security | Open another teacher's meeting for a class you teach | Read only; "Scheduled by ..."; no Save | Pass 2026-12-30 (local) |
| TC-PTM-SCOPE-01 | Security | Teacher GET and PUT meetings while another class has one | Only own-class, All classes and own meetings returned; the hidden one stays stored | Pass 2027-01-01 (local) |
| TC-PTM-SCOPE-02 | Regression | Teacher adds a meeting whose number matches a hidden one | Saved under the next free number; neither is lost | Pass 2027-01-01 (local) |
| TC-PTM-UI-01 | Regression | Schedule PTM and Edit Meeting drawers | 14px gap between Venue row, Meeting Link and Agenda | Pass 2026-12-30 (local) |
| TC-PHONE-01 | Security | PATCH /api/auth/me with phone "abc" | 400; a valid or empty phone saves | Pass 2026-12-30 (local, API) |
| TC-DATE-01 | Regression | Schedule Online Class, Test and PTM drawers when the default date lands on a weekend | Saturday is kept; only Sunday moves to Monday | Pass 2026-12-30 (local, online class drawer) |
| TC-DATE-02 | Regression | Open Add Homework on a Thursday (today + 3 is Sunday) | Due Date shows Monday | Pass 2026-12-31 (staging) |

| ID | Tag | Steps | Expected | Result |
|---|---|---|---|---|
| TE-SESSION-END-01 | Security | Delete cookies on Account Settings, press Save Changes | Login page; "Your session ended. Sign in again." | Pass 2027-01-01 (staging) |
| TC-OFF-01 | Security | Attendance, Diary, Online or Tests off: call its GET API | Empty list, no rows | Pass 2027-01-02 |
| TC-TT-01 | Regression | Timetable at 1024 wide (also Parent) | Week grid fits, no sideways scroll | Pass 2027-01-02 |
| TC-UI-91 | Regression | Browser title on Super Admin login, school login, reset password | Each page has its own title | Pass 2027-01-02 |
