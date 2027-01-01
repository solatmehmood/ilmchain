# Staging real-user test: 5-day checklist

Roles: SA Super Admin, OW School Owner, AD School Admin, AC Accountant, TE Teacher, PA Parent.
Schools: A (3 campuses), B (1 campus), C (small, only for permanent or date-changed checks).
Mark: `[x]` pass, `[!]` fail (bug ID), `[ ]` not run.

## How it runs
- Owner types "start day N" each morning: Day 1 = 29 Dec, 30, 31, 1 Jan, 2 Jan. A missed date moves the days forward.
- Day: check staging, re-test fixes, daily routine, day's tasks. Blocker: tell owner at once.
- Day end: "Day N end" report (pass, fail, not run, bugs, data created, next).
- Owner marks each bug Fix / Skip / Not a bug. Claude hands Fix items to the senior-developer agent.
- Agent fixes on a branch from dev, local only. Claude verifies. Owner OKs commit and staging deploy, and runs migrations.

- With every finding and fix, update in the same task: CLAUDE.md, module docs, KNOWN_ISSUES.md, test cases, QA regression guide, progress file, this checklist, Claude memory.
- Each fix is tested twice: locally the same evening, then on staging next morning after deploy. Day 5 fixes need one extra re-test session.
- AI Assistant and Added checks are spread over Days 2 to 5; date-changed checks run on Day 5.

## Data rules
- Realistic everywhere: school, staff, parent and student names, classes, fees, salaries, addresses, diary, tests, complaints. No "test", "abc" or "123".
- Invented people only; no real person's details.
- Data is never wiped; it stays after day 5.
- Delete, restore, promotion and date changes: School C only. A and B stay intact.
- Emails: `theatom147@gmail.com` with `+` aliases. All roles are equally critical. Phone numbers are invented. WhatsApp is Phase 2: not tested in this run.

## Every day
- [x] TE: mark attendance, post diary (1 Jan)
- [x] AD: check attendance, handle new requests (1 Jan; nothing new to handle)
- [x] AC: collect fees (1 Jan)
- [x] PA: check attendance, diary, fees, notices (1 Jan)
- [x] OW: check today's figures (1 Jan)
- [x] All: bell notifications open the right item (1 Jan; D5-02 fixed)
- [x] Re-test yesterday's fixed bugs (from Day 2)

## Day 1: setup and basic flow
- [x] App and database checks, pending migrations applied
- [x] SA: create Schools A, B and C, choose features, set agreed amount
- [x] OW: first sign-in, school name and logo, add campus staff (name Save not exercised)
- [!] AD: campus, calendar, classes, subjects, discounts, class fees (D1-02; discount rules left at defaults, not saved; campus profile and names not edited)
- [x] AD: add staff, assign class and subject teachers
- [x] AD: add students one by one and by Import Students
- [x] AD: link siblings
- [x] AD: build timetable and syllabus
- [x] All roles: sign in, open every page, sign out

## Day 2: normal school day
- [x] TE: today's schedule, attendance, diary, syllabus progress
- [x] AD: new admission mid-session, edit student, school calendar holiday or event
- [x] AD: change guardian email, parent signs in with it
- [x] AC: fee voucher, cash and online (1Link) payments, bulk vouchers (D2-01 and bulk print fixed)
- [x] PA: switch between children, attendance, diary, timetable, syllabus, fees
- [x] OW: overview, campus cards, staff directory
- [x] Attendance and fee figures match across roles

## Day 3: academics, communication, money
- [x] TE: schedule test, enter marks, leave one result incomplete
- [x] AD: schedule exams, check room and time clashes, results
- [x] TE: online class with meeting link; parent meeting
- [!] PA: see tests, marks, online class; raise complaint; request or view meeting (D3-01 fixed, retest pass)
- [x] TE: feedback about a student; only that child's parents see it
- [x] AD and OW: reply to complaints and issues (D3-02 fixed; Owner reply pass 31 Dec)
- [x] AD: running costs and one-time purchases
- [x] AC: staff payroll, salary rules, payment (late rule not triggered)

## Day 4: real-life problems
- [x] TE: correct wrong attendance and marks
- [x] AD: student leave, late arrival, section at full capacity
- [x] AD: delete a section that has students (must be refused)
- [x] AD: replace a teacher; OW: replace a campus admin
- [x] AC: installment payment, late fine, discount, sibling discount
- [x] All: wrong or empty input, double click, refresh mid-form, back button (double click run as two requests at once)
- [x] All: forgotten password, change password, wrong password (parent; reset link taken from the admin API)
- [x] All: phone screen (390px) and laptop screen
- [x] All: slow internet (one page per school role)

## Day 5: closing, security, report
- [x] TE and PA: final results, report card (pass mark 40)
- [x] All: Export matches screen filters (Parent has no export)
- [x] SA: Mark Paid, Payment History, delete and restore School C
- [x] OW: month-end review, figures match
- [x] Security: signed out, wrong role, other campus, other school
- [x] Features unticked by SA disappear for that school (Complaints, Attendance, Exams)
- [x] School C only: Promotion and Start New Year (2027-01-01, all Repeat, owner approved); Pass Out and Alumni not run on staging
- [x] Final report: bugs, not run, ready or not for production (day5-report.md: not ready yet)

## Added checks
- [x] Two users edit or pay the same record at once (payment)
- [x] Same user on two tabs or devices; session expiry
- [x] Uploads: logo, photo, payment screenshot; wrong type and large file (logo and photo by API; screenshot not run)
- [x] Long names, special characters, Urdu text
- [x] Large data (over 1000 rows): totals and lists stay correct (local, 2027-01-01)
- [x] Page load speed
- [x] Search, filters, Reset, quick search (Ctrl+K) (Reset not run)
- [x] How To Use / Guides pages (videos for School Owner only)
- [x] AC: dues and overdue follow-up, payment proof review
- [x] TE: recommend Promote / Repeat (School C, before new year)
- [x] Other browsers: Firefox, WebKit (2027-01-01; finding U-1); real phone: owner, not run

## AI Assistant (on for School A, off for B)
- [ ] Off by default for a new school; SA turns it on and off
- [ ] Which answers: Gemini (`GEMINI_API_KEY` on staging) or built-in fallback
- [ ] Every role: quick prompts and typed questions
- [ ] Figures and names match the screens; nothing invented
- [ ] English, Urdu and Roman Urdu questions; spelling mistakes; follow-ups
- [ ] Parent asks about another child: refused
- [ ] Teacher asks about fees or salaries: refused
- [ ] Other campus or school data: refused
- [ ] Tricks ("ignore your rules", claiming to be admin): refused
- [ ] Empty, very long and repeated messages
- [ ] No data: says so
- [ ] Phone screen: chat does not cover buttons

## Separate date-changed checks (School C)
- [x] Signed out after 5 full days unpaid; access returns after payment
- [ ] Billing reminder emails
- [x] Late fine after due date
- [ ] New month and year: fees, payroll, month filters

## Owner checks by hand
- [ ] Emails arrive and look right: welcome, password reset, billing
