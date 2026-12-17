# Teacher pre-production QA, run 1 (2026-12-17)

**Verdict: FAIL. 4 blockers, 11 majors, 15 minors (30 findings: 27 new, 3 KNOWN from earlier docs or runs: M9, m10, m11).** Depth is PARTIAL (see section 4, "Not run").
Sections 1 to 5 describe the app before the fixes. All 30 findings were then fixed on branch `fix/teacher-qa-run1`; see section 6.

## 1. Selected roles, modules and changed files

- Role: Teacher. Modules: all 12 routes (Overview, Attendance, Diary, Online Classes, Tests And Exams, Exam Marks, My Students, Promotion, Feedback, Parent Meetings, How To Use, Account Settings).
- Code under test: `16daa30` (`feat/alumni-immediate-move`), branch `qa/teacher-run1`. No source file was changed.
- Target: dev server :3011, Supabase mode (`NEXT_PUBLIC_BACKEND=supabase`, `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321` in the server process), writes read back from the local database.
- Data: throwaway `qa-test-admin*` schools and users. Teachers used: class teacher of Class One-A, class teacher of Class Two-A, teacher with no class, forced-password teacher, inactive teacher, teacher of another school.

## 2. Target flow verification

| Flow | Result | Evidence |
|---|---|---|
| Sign in, landing, sign out | PASS | lands on `/teacher`; after logout Back stays on login; old cookie replay returns 401 |
| Wrong password, unknown email, inactive teacher | PASS | all three refused with the same message |
| Mark attendance for own class | PASS (wrong message, M5) | row in `attendance`, still Absent after reload |
| Post diary / notice | FAIL | saved, but parent sees both as Homework (M4) |
| Schedule online class | FAIL | saved with an invented meeting link (B4) |
| Cancel online class | FAIL | DB and parent still Scheduled (M2) |
| Schedule test, custom type, edit drawer after reload | PASS | type, date, time, duration, marks, topics all round-trip |
| Remove test | FAIL | rows 2 before, 2 after; parent still sees them (M3) |
| Enter exam marks | PARTIAL | totals saved; written/practical split changes after reload (M9) |
| Promotion: recommend with remark | PASS | recommendation and remark still there after reload |
| Start New Year, teacher side | PASS | session 2027-28; tests, diary, online, attendance, marks empty; class teacher kept; recommendations reset |
| Feedback to school | PASS | row in `issues`; School Admin API returns it |
| Schedule parent meeting | FAIL | admin sees it, parent of the selected student sees 0 (M1) |
| Exports, 7 pages | PASS | 7/7 CSV (zip) downloaded, 7/7 PDF print views opened |
| Settings: phone save and clear | PASS (no format check, m10) | DB read back for 3 saves |
| Read-only lockout | PASS | 7/7 write endpoints returned 403 |
| Role gate | PASS | 7/7 foreign portal URLs redirect to `/teacher`; 15/15 anonymous calls 401 (plus one 405 for a wrong method); parent, accountant, principal get 403 on 6/6 writes |
| Promotion admin actions as teacher | PASS | move to alumni, move back, save, submit, reopen, start year: 6/6 returned 403 |
| Other school | PASS | recommend 404, test edit 404, attendance 403; no rows of other schools or the other campus readable |

## 3. Findings

### Blockers

**B1. Any teacher can change any student's exam marks, which changes the promotion result.**
- Where: `web/src/app/api/teacher/exam-marks/route.ts` POST checks campus only.
- Repro: class teacher saves Final Term Mathematics 82 for QAAD-5. School Admin > Promotion shows `82% Pass`. Sign in as a teacher with no classes, `POST /api/teacher/exam-marks` with 12 for the same student. School Admin > Promotion now shows `12% Fail`.
- Expected: refused unless the teacher teaches that class (see owner question Q1). Actual: 201.

**B2. Any teacher can mark or change attendance for any class on the campus.**
- Where: `web/src/app/api/teacher/attendance/route.ts` POST checks campus only; the page offers Save to teachers who are not the class teacher.
- Repro: as a teacher with no classes, open `/teacher/attendance` (Class One-A register with Save Attendance), or POST Absent for a One-A student. The class teacher of One-A can also mark Class Two-A.
- Expected: class teacher only (the Overview already says "attendance is marked by the class teacher"). Actual: 201.

**B3. The database lets any teacher edit or delete a colleague's records, bypassing the app.**
- Where: `supabase/migrations/202612080002_rls_and_guards.sql`, write policies on `diary_entries`, `online_classes`, `tests`, `exam_marks`, `attendance` check campus and role only.
- Repro: sign in to Supabase with teacher B's own email and password (anon key), then on teacher A's rows: rewrite the online class `meeting_url` to another site, rewrite and then delete a diary entry, delete a test, delete exam marks, delete an attendance row. All succeeded.
- Expected: 0 rows. Actual: every statement changed or deleted rows. The API ownership checks on diary DELETE and online PATCH do not help, because this path does not go through the API.
- Needs a migration.

**B4. Scheduling an online class invents the meeting link.**
- Where: `web/src/components/teacher/TeacherOverlays.tsx:314`. The form has no link field; the app builds `https://zoom.us/j/8<digits of the clock>` (or a made-up Meet code).
- Repro: Online Classes > Schedule Online Class > save. DB `meeting_url = https://zoom.us/j/8529965727`.
- Expected: the teacher pastes their real Zoom or Meet link. Actual: parents get a Join link to a meeting nobody created, or to a stranger's meeting.

### Majors

| ID | Finding | Evidence / where |
|---|---|---|
| M1 | Parents never see a meeting a teacher schedules for selected students. Toast says "Families see it in the parent portal." | Meeting stored with `sids: ["QAAD-1"]` (admission numbers); `parentMeetings()` in `api/admin/ptms/route.ts` matches on student UUID. Parent page: 0 meetings. |
| M2 | Cancel Class is saved for the teacher's own screen only. Toast says "Host, students and parents were notified." | DB `status = Scheduled` after cancel; parent page shows Scheduled, Upcoming. |
| M3 | Removing a test is not saved. It disappears from the teacher's list only. | 2 rows before, 2 after 11 s; parent Tests page still lists both. |
| M4 | Diary entry type is not stored with the entry. A Notice and a Class Diary post both reach parents as Homework. | Saved `diary_entries` row has no type; parent Diary page: both rows "Homework". |
| M5 | Success messages claim parents were notified when nothing is sent. | "1 parent notified of absence", "Parents notified.", "families were notified". `notification_logs` for the school: 0 rows after the attendance save. Attendance subtitle also says parents are notified automatically. |
| M6 | A teacher can edit another teacher's test through the app API, including marking it Completed with average 0. | `PATCH /api/teacher/tests` has no owner filter (online-classes PATCH has one). Returned 200. |
| M7 | Online class status uses a fixed clock of 10:20 am. | At 22:43 PKT a class that started at 22:30 showed "Scheduled". Overview agenda header reads "10:20 am" in the evening. `DEMO_NOW` in `tcUi.tsx` `ocStatus`. |
| M8 | Online Classes shows attendance data that does not exist. | "attendance is captured automatically from join logs", "0/8 joined", "Join Rate 0%". Nothing records joins. School Admin had the same wording removed in Supabase mode. |
| M9 | KNOWN. Written and practical marks change after reload. | Typed 70 + 5, reload shows 53 + 22. Typed 33.5 + 10.5, reload shows 31 + 13. Only the total is stored and it is re-split 70:30. Listed as a known gap in the module doc, but a teacher will read it as wrong data. |
| M10 | Saving marks erases an existing remark on that row. | Set `remark` on a Final Term row, re-save the mark as teacher: `remark = null`. School Admin result cards read this column. `exam-marks/route.ts` upserts `remark: null`. |
| M11 | At 1024px the Promote and Repeat buttons are cut off. | `/teacher/promotion` at 1024: table overflows 114px, Actions column hidden (82px at 768). No overflow at 1280, 1366, 1440, 1920. |

### Minors

| ID | Finding |
|---|---|
| m1 | Promotion: a remark typed without then clicking Promote or Repeat is lost on reload, with no hint that it was not saved. |
| m2 | Promotion: a teacher can still change a recommendation after the School Admin has confirmed the plan (200; `sg_promotion_recommend` has no plan-status check). |
| m3 | Exam Marks: a row with only the written mark filled is dropped on Save; the toast counts the other rows as saved and does not mention it. |
| m4 | Exam Marks: unsaved marks are discarded without warning when the term is switched. |
| m5 | Tests: editing Total Marks to 7.5 shows two toasts at once, "Saved — but it clashes" and "Not saved". Nothing was saved. |
| m6 | API validation gaps, all returned 201: attendance dated 2027-06-01 and 2019-01-01; attendance and marks for a passed-out student; `obtained_marks: null` accepted; any text as term or subject; a test for a class that does not exist; a test dated 2020; class time `banana` (parent then sees "12:an pm"). |
| m7 | `PATCH /api/teacher/tests` with a malformed id returns 500 and the raw database message `invalid input syntax for type uuid`. |
| m8 | With Daily Diary switched off for the school, the page is blocked but `POST /api/teacher/diary` still returns 201. |
| m9 | Teachers receive more than their screens need: class fee amounts from `/api/admin/classes`; date of birth, address and fee concession fields of campus students from `/api/admin/students`; colleagues' emails from `profiles`. |
| m10 | KNOWN. Account Settings accepts `abc` as a phone number (already listed in KNOWN_ISSUES for Teacher). |
| m11 | KNOWN. Forced first sign-in fires 27 requests that return 403, with 27 console errors (dev server). Back To Overview is also shown while the password change is forced. Both carried over from the Super Admin runs. |
| m12 | 1024px: Diary table hides 32px (Posted By cut), Parent Meetings table hides 9px (Status pill cut). |
| m13 | The search box overlaps its neighbour: it covers the Reset button on Diary at 1440 and the start of "Click any row to view auto-attendance log" on Online Classes at 1280. |
| m14 | How To Use drawer shows a broken date: `ADDED 14T21:40:17.409Z Dec 2026`. |
| m15 | Copy: the lockout banner offers a teacher "Open Billing"; the Overview agenda subtitle reads "attendance And tests". |

### Questions for the owner

- **Q1.** Who may enter marks for a class? There is no subject-to-teacher assignment in the database. Options: class teacher only; or add subject assignments in School Admin and allow those teachers too. B1's fix depends on this.
- **Q2.** Exam Marks grades below 50 as F and shows "Pass rate (≥ 50)", while Promotion passes at 40%. Which pass mark is right?
- **Q3.** Every teacher sees all classes and students of the campus (current documented scope). Keep, or limit to assigned classes?

## 4. Passed checks, gaps and next steps

Gates on this code: `npm run typecheck` PASS, `npm run lint:tokens` PASS, production `next build` PASS.

Coverage per depth-checklist section:

| Section | Coverage |
|---|---|
| 0. Enumerate controls | NOT RUN as a full inventory; 12/12 routes walked |
| 1. Control-level checks | NOT RUN per control; primary actions only |
| 2. Real flows with persistence | 19 flow rows in section 2 above, 12 rows in the toast truth table |
| 3. Direct API tests | all teacher write endpoints and `/api/promotion`; 15 anonymous calls; 7 lockout calls; edge inputs listed in m6, m7 |
| 4. Security | 7 foreign portals, 6 admin-only promotion actions, 6 writes x 3 foreign roles, other-school probes, direct RLS statements on 5 tables |
| 5. Telemetry and environment | partial: forced-password console and 403s only; production server NOT RUN |
| 6. Layout and visual | 11 screens opened; overflow measurement partial (see below) |
| 7. Accessibility | NOT RUN (only Esc on a drawer and Ctrl+K) |
| 8. Data integrity and regression | Start New Year on teacher data; typecheck, lint:tokens, build |
| 10. Write-flow protocol | writes read back from the local DB; fixture removed and snapshot compared |
| 12. Operator-experience checks | partial: landing per profile state, toast count, Add to Edit round trip on tests |
| 13. Element-level matrix | NOT RUN |

Not run:
- `layout-audit.cjs` did not finish (no SUMMARY line in either attempt); only its partial output up to 1024 is used. A separate overflow measurement covered Promotion at all 7 widths, and Overview, Attendance, Diary, Online Classes, Tests, Exam Marks and My Students at 1280 to 1920 (no table or page overflow). Feedback, Parent Meetings, How To Use and Account Settings have no completed measurement at 1280, 1366, 1440 or 1920.
- `qa-specs` snapshot and design diff scripts: the baselines are mock mode on :3010, and there is no Promotion baseline.
- Per-field element matrix (depth checklist section 13), `qa:ux` contrast scan, keyboard-only walk, slow network and offline, two tabs, session expiry mid-action, avatar upload, CSV formula injection, Forgot Password.
- Console and network behaviour on a running production build (the build was compiled, not served).
- Email and WhatsApp delivery (owner tests these).

Suggested fix order: B3, B1 and B2 together (one permission model, one migration, after Q1), then B4, then M1 to M5.

Cross-role notes for later turns: the Parent report card shows a hardcoded teacher remark ("Keep up the consistent effort.", `pcUi.tsx:288`). Parent meetings from the previous year remain listed for the teacher after Start New Year.

## 5. Visual and truth evidence

Screens opened and looked at: Overview 1280, Online Classes 1280, Daily Diary 1024, Daily Diary 1440 (lockout), Parent Meetings 1024, Exam Marks 375, Promotion 375, Promotion 1024, Promotion 1280, forced-password Settings 1280, How To Use drawer 1440.
Audit findings before it stopped: `t-diary 1024 CLIPPED-X 32px`, `t-ptm 1024 CLIPPED-X 9px`; phone and tablet sideways table scroll reported as INFO.
`web/issues/` screenshots: not re-checked in this run.

Toast truth table:

| Action | Toast | Stored | After reload / for parent | Result |
|---|---|---|---|---|
| Save attendance | Attendance saved... 1 parent notified of absence | row Absent, 0 notifications | still Absent | FAIL (message) |
| Post class diary | Class diary posted... Parents notified. | row without type | parent sees Homework | FAIL |
| Schedule test | Scheduled, but it clashes | row with all details | same in edit drawer | PASS |
| Edit test, 7.5 marks | Saved, but it clashes + Not saved | unchanged | unchanged | FAIL |
| Remove test | Test removed from the schedule | unchanged | parent still sees it | FAIL |
| Schedule online class | Online class scheduled... families were notified | row, invented link | present | FAIL |
| Cancel online class | ...Host, students and parents were notified | unchanged | parent sees Scheduled | FAIL |
| Save marks (2 complete rows, 1 partial) | Mathematics marks saved for 2 students | 2 rows, totals right | split changed, partial row gone | PARTIAL |
| Recommend Repeat | Repeat recommended for QA-Test Student 03 | row + remark | same | PASS |
| Submit feedback | CF-1002 submitted. Status: Open. | row Open | listed, admin gets it | PASS |
| Schedule PTM | PTM scheduled... Families see it in the parent portal | row in `ptms:` settings | admin yes, parent no | FAIL |
| Save profile | Profile updated. | row | same | PASS |

Cleanup: all fixture schools, 18 users and 2 `platform_settings` rows created by the run were deleted. Apex and `rereer` rows, user count, profile count and `platform_settings` keys are identical to the snapshot taken before the run.

## 6. Fixes (2026-12-17/18, branch `fix/teacher-qa-run1`)

Owner: "fix all". Q1 decided: class teacher only. Q2: pass mark 40% (Teacher). Q3: campus-wide viewing unchanged.

**Deploy order:** apply `supabase/migrations/202612200001_teacher_write_guards.sql` before deploying this code (new columns and policies).

| ID | Fix |
|---|---|
| B1, B2 | API checks the class teacher (`lib/supabase/teacherScope.ts`); RLS checks it again; Attendance and Exam Marks show only the teacher's own classes |
| B3 | RLS: teachers write only their own diary, online classes and tests (`tests.created_by`), and attendance/marks of their class |
| B4 | Required Meeting Link field; no generated link |
| M1 | Parent meeting lookup matches admission numbers |
| M2, M3 | Cancel is a PATCH to `Cancelled`; Remove is a DELETE; cancelled classes leave the parent and admin lists |
| M4 | `diary_entries.entry_type`, `due_date`, read by the parent portal |
| M5, M8 | Notification and auto-attendance claims removed in Supabase mode |
| M6 | Test PATCH/DELETE filter on `created_by`; other tests open read-only |
| M7 | Pakistan-time clock in Supabase mode (teacher and parent status) |
| M9, M10 | `exam_marks.written_marks`, `practical_marks`; remark untouched unless sent |
| M11, m12, m13 | CSS in `design-fixes.css` |
| m1, m2 | Remark saves on leaving the field; recommendations locked once the plan is confirmed |
| m3, m4, m5 | Half-filled row refused; unsaved draft kept per sheet; whole-number check in the form |
| m6, m7, m8 | API validation, 400 on malformed ids, module switches enforced on writes |
| m9 | Teacher API responses drop address, DOB, guardian email, concessions, fees; teachers read only their own `profiles` row. Residual: the other columns of `students` rows of the campus are still readable with a direct database query (RLS is row-level) |
| m10, m11 | Phone check for teachers; no data calls and no Back To Overview while a password change is forced |
| m14, m15 | Guide date format; no Open Billing for teachers; casing |

Verification on the local database with a fresh fixture, on the final code: 65/65 API and direct-RLS assertions; 49/49 browser checks; all 12 Teacher pages, 3 Parent pages and 4 School Admin pages opened for 4xx/5xx and console errors (one transient `ERR_NETWORK_CHANGED`, clean on re-check); School Admin created meeting visible to the parent; forced password change followed by Attendance and Parent Meetings without a reload; `typecheck`, `lint:tokens`, production build pass. Start New Year followed by attendance, marks and a test was checked earlier in the same session.

Not run: mock-mode design diff scripts (`strict.cjs`) and `qa-specs` snapshots / re-baseline.

### Effects outside the Teacher role
- `design-fixes.css`: the `.t-att-tb1` search-width rule and the 901-1100px table padding also apply to Parent pages that use `t-att-tb1` (Online Classes, Parent Meetings).
- `ExecutiveAccountView.tsx`: Back To Overview is hidden during a forced password change for every role that uses it.
- `SuperAdminGuidesView.tsx`: the guide date fix shows in every role.
- `adminApi.ts`: cancelled online classes no longer appear for School Admin.

### Known after the fixes
- School Admin result screens, printed result cards and the Parent report card pass at 50. Teacher screens pass at 40. The stored `exam_marks.grade` stays on the 50 scale so it agrees with the School Admin card.
- An online class that runs past midnight shows Ended after midnight (the date is compared before the clock).

### Deploy notes
- Existing tests are backfilled to the class teacher, so a subject teacher cannot edit a test they created before the migration.
- Existing diary entries all become Homework.
- Existing marks have no stored written/practical split and are shown re-split 70:30.

## 7. Open issues closed (2026-12-18, branch `fix/teacher-open-issues`)

This section supersedes "Known after the fixes" and "Not run" above.

- **Pass mark 40 in every role** (Supabase mode; mock keeps 50): one helper, `web/src/lib/config/passMark.ts`, used by Teacher, School Admin results and test reports, printed result cards, Parent report card, Executive grades and Promotion. Migration `202612210001_pass_mark_40.sql` regrades stored marks.
- **Private student columns**: migration `202612210002_teacher_students_private.sql` removes the teacher's direct read on `students`. Teacher API reads use the service role with school/campus scope; `TEACHER_STUDENT_COLUMNS` is the only column list a teacher receives. A new teacher read of students must follow the same pattern.
- **Online class past midnight**: `web/src/lib/utils/onlineClassState.ts` compares whole minutes; used by Teacher, Parent and School Admin.
- **Verification**: 65/65 API and RLS, 49/49 browser, 28/28 regression sweep, plus targeted checks for the three fixes. `strict.cjs` (Teacher, Parent) output is byte-identical to the pre-fix commit `16daa30`, and `qa-specs` snapshot output (Teacher, Parent) is identical to the same commit, so no re-baseline was needed.

**Deploy order:**
1. Any earlier migration not yet on that database, in filename order (the code needs columns from `202612170001` and `202612190001`; `202612200001` changes a function from `202612190001`).
2. `202612200001` (the new code writes its columns).
3. Deploy the code.
4. `202612210001` (after the code, or the old code keeps storing 40-49% as F).
5. `202612210002` (after the code, because the old code reads `students` directly as the teacher).
