# Teacher Module — Knowledge Base

Status: **ALL PAGES + OVERLAYS PORTED** (dev self-diff: pages DATA only; overlays: see the progress file), awaiting QA sign-off. Layout-only parity; the app store and mock data are kept (user decision). Handoff: `docs/progress/teacher.md`.
Design: `design-preview/teacher-locked.html` (role `teacher`). The final `P['t-*']` definitions are the spec (`t-overview` final ~8857, `t-online` ~9941, `t-tests` ~9988, `t-marks` ~6302, `t-feedback` ~6350, `t-ptm` ~7958, `t-attendance` ~6137, `t-diary` ~6221).
Login: `/beacons/login` → `sarah.ahmed@beacons.edu` / `Beacons@2026`. Demo today `DEMO_TODAY` 2026-12-08 (design 2026-12-04), demo now 10:20.

| Design page | Route | File |
|---|---|---|
| t-overview | `/teacher` | `components/teacher/TeacherOverview.tsx` (+ `TC_ROUTE`, `useTGo`) |
| t-attendance | `/teacher/attendance` | `MarkAttendanceView.tsx` |
| t-diary | `/teacher/diary` | `DailyDiaryView.tsx` (+ `Seg`) |
| t-online | `/teacher/online` | `TeacherOnlineView.tsx` |
| t-tests | `/teacher/tests` | `TeacherTestsView.tsx` |
| t-marks | `/teacher/exams` (app route kept; nav id `t-exams`) | `ExamMarksView.tsx` |
| t-feedback | `/teacher/feedback` | `TeacherFeedbackView.tsx` |
| t-ptm | `/teacher/ptm` (new route) | `TeacherPtmView.tsx` |
| t-guides | `/teacher/guides` | `TeacherGuidesView.tsx` → shared `SuperAdminGuidesView` (viewer `teacher`) |
| account-settings | `/teacher/settings` | `TeacherAccountView.tsx` → shared `ExecutiveAccountView` (`canBrand={false}`) |
| **app-only** | `/teacher/students` (nav `t-students`) | legacy view inside the design shell; skipped in guides (`GUIDE_SKIP`). `/teacher/[...slug]` redirects to Overview |

## Architecture
- Shell: `ROLE_SHELL.teacher = useTeacherShell` (`teacher/teacherShellConfig.tsx`): design nav with feature gates, BNAV overview/attendance/diary, nav counts (`t-attendance` "Due" amber when the home class has no register today; `t-ptm` = meetings in the next 7 days), bell = design `notifications()` teacher branch, quick-search actions (Post diary or notice / Schedule online class / Schedule a test / Submit teacher feedback), campus tenant pill, ticker + banner, extras `QuickSearchBox` + `TeacherOverlayHost`.
- CSS: `teacher/layout.tsx` → `design.css` + `styles/design-teacher.css` (accountant override rules + teacher-only rules: `.marks-in`, drawer url/search inputs, the teacher "Pass #5" block `.t-ov-*`, `.t-att-*`, `.t-diary-*`, `.t-marks-tbl`, `.ptm-sec-head`, `.t-ptm-tbl`, `#ptm-form`).
- `PortalShell` prefix `/teacher`. Nesting: `TeacherProvider > TeacherUiProvider > DesignShell role="teacher"`.
- Inline design colours (raw hex) live in `lib/design/tcMarkup.ts` (`TC_HEX`).
- Shared kit changes: `design/kit.tsx` `DesignDrawer` autofocuses the first editable `.d-body` field after 220ms (design openDrawer; `noAutofocus` when `DesignModal` renders it — design openModal has none); `Field` accepts `style` (design toggles `display:none` on diary subject / due fields); `SuperAdminGuidesView` maps `t-exams`→`t-marks` and skips `t-students`; `FormError` + `markInvalidFields` = design `formError()` (message `.show` replay, scroll into view, `.invalid` on empty required fields, cleared on next input) — used by every role's form errors (teacher `FormErr` is an alias).

## Data sources
| Source | Holds |
|---|---|
| `useTeacher()` `lib/services/teacherStore.tsx` | students, attendance (today), diary, onlineClasses, tests, examMarks, feedback + actions (setStudentAttendance, addDiaryEntry, addOnlineClass, addTest, setExamMark, addFeedback). |
| `useTcUi()` `teacher/tcUi.tsx` | overlay (`TcOverlay`), `ui` filters (design defaults), notif reads, ticker pause, `guard()` locked toast, session-only `ext` (att registers, diary/online/test/feedback meta, deleted tests, marks sheets, PTMs). |
| `useTcView()` same file | design getters over store + ext: myTeach / myClasses / ctClasses / mySubjects, registers, attSummary, diary, online (+ocStatus/ocSum), tests, complaints, marks, ptms / ptmScope. |
| `tcKit.tsx` | TcHead, TcStat (runtime STAT_META), kindCls, rowCalc/validW/validP, ptmFiltered/ptmKids, diaryVisible, `exportDef` (injectExport EXPORTS), `tcCSV` / `tcPDF`. |

Display derivations (app data never changed): diary type Homework / no due / by the teacher; online 40 min, host = teacher, no join logs; tests kind from title, 09:00, 20 min; feedback category "General", admin response → one thread message; exam score split 70:30 on the Mid-Term sheet; PTMs session-only (none in the app).

## Shell — buttons → behaviour (shared `DesignShell` + `teacherShellConfig.tsx`)
- **Bell**: opens the menu; items come from the design `notifications()` teacher branch ("Attendance not marked · <class>" → `/teacher/attendance`; "Reply on “<subject>”" → `/teacher/feedback`; max 6); item click → its page (data-dependent: today's register already saved → no "not marked" item). **Mark All Read** → toast "All notifications marked as read" (titleFix'd) and clears the dot.
- **Quick search** (Ctrl/Cmd+K, `/`, topbar box): pages + actions "Post diary or notice" → `add-diary`, "Schedule online class" → `add-online`, "Schedule a test" → `add-test`, "Submit teacher feedback" → `add-feedback`; Esc closes. No "Switch role" entries (preview-only).
- **Profile menu**: Account Settings → `/teacher/settings`; Logout. Sidebar collapse, ticker pause toggle, mobile bnav (Overview / Attendance / Diary / More → opens sidebar). Esc closes any drawer.
- **Drawers** autofocus the first editable `.d-body` field after 220ms (design openDrawer); modal-as-drawer (Export) keeps focus on the opener (design openModal).

## Pages — buttons → behaviour
- **Overview** (app-only, user 2026-12-28): 4 stat cards; Attendance Trend (one line, last 10 days) beside Needs Attention; Today's Schedule, Test Results and Syllabus Progress (horizontal bars by class, or by subject with one class). No pies, dropdowns, list tabs or card header buttons. Announcements, meetings and tests scroll in the top ticker. Stat clicks: attendance → `useTGo`, My Classes → Timetable, Tests, PTM.
- **Daily Attendance** (app-only layout, user 2026-12-28): same as School Admin Attendance; no stat cards, progress bar or percentage bars. Replaces any stat-card filter described below.
- **Attendance**: Export CSV → `export att` overlay (This Day / Monthly Register / Term Summary); Export PDF; Mark All Present (draft); stat filters; class / date / search / Reset; Segx filter; per-student Present/Absent/Late/Leave (draft); Discard; Save Attendance (validation toasts; persists any selected date including `Leave` to store/DB).
- **Diary**: Export CSV / Export PDF; Post Diary / Notice → `add-diary`; stats filter type; seg tabs; class / subject / search / Reset; row → `diary-view`.
- **Online**: Export CSV / Export PDF; Schedule Online Class → `add-online`; stats → Today/All/Upcoming; Segx; class / platform / search / Reset; row / Log → `online`.
- **Tests**: Export CSV / Export PDF; Schedule Test → `add-test`; stats; Segx; class / subject / search / Reset; row / Edit / View → `test` (edits persist to DB via `PATCH /api/teacher/tests`).
- **Exam marks**: Export CSV → `export marks` overlay (Current Subject / All Subjects); Export PDF; term / class / subject; pending chips; inputs (draft, invalid class); Save Marks (validation toasts; `ext.marks` + DB).
- **Feedback**: Export CSV / Export PDF; Submit Feedback → `add-feedback`; stats; Segx; category / search / Reset; row → `fb-view`.
- **PTM**: Export CSV / Export PDF; Schedule PTM → `ptm`; stats; Segx; class / search / Reset; row → `ptm {id}` (online links require `https://`).
- **Guides** (`SuperAdminGuidesView` viewer `teacher`): search; card → player (design guide modal as drawer); player "Open <page>" button → that teacher page (`t-exams`→`t-marks` mapping, `t-students` skipped); Esc closes.
- **Settings** (`ExecutiveAccountView`, `canBrand={false}`): avatar upload / remove, Full Name / Phone / Email, Save → "Account settings saved." (desc "Your name, phone, email, and picture have been updated."); empty name → error "Full Name is required."; bad email → "Enter a valid email address." (design `sgSaveAccountSettings`); Back → overview; Logout.

## Overlays (`teacher/TeacherOverlays.tsx`, all right-side drawers)
| Kind | Design | Save / actions |
|---|---|---|
| add-diary | diaryForm | store `addDiaryEntry` + `ext.diaryMeta`; toast "<Type> posted to <cls>.( Parents notified.)" |
| diary-view | A['t-diary-view'] | Close |
| add-feedback | feedbackForm('teacher') | store `addFeedback` (returns the new id) + `ext.cfMeta`; toast "<id> submitted. Status: Open." |
| fb-view | A['t-fb-view'] + threadHTML | Close |
| add-online | openOnlineForm + save-online | past / clash validation; store `addOnlineClass` + `ext.onlineMeta` dur; toast "Online class scheduled" |
| online | openOnline | Cancel class (+Undo → "Class restored"), Copy link (design copyText: info toast with link / warn fallback), Export log, log Segx |
| add-test / test | openTest + save-test | edit → `ext.testMeta`, new → store `addTest` + meta; a time the class already has a paper is refused; Remove (+Undo) |
| ptm | openPtm (teacher branch) + save-ptm | validation incl. clash; `ext.ptms`; toast "PTM scheduled" / "Meeting saved" |
| export | openExport('att'/'marks') | radio options → dlCSV + "Report exported" toast |

## Intentional differences
- No SMS: diary checkbox "Notify parents by app and WhatsApp" (design "app and SMS").
- Design CSV buttons call an undefined `downloadCSV` (design bug): app downloads plain `.csv` + shows the handler's toast.
- Completed test drawer: Highest / Lowest / Passed show "—" (app tests carry only the class average).

## Troubleshooting
- Wrong class preselected after Overview click → `useTGo` in `TeacherOverview.tsx` sets `ui.att` / `ui.marks`.
- Row missing after a write → check the `ext` key format in `tcUi.tsx` (date|cls|title etc.).
- QA: `ROLE=teacher` on every `web/scripts/design-qa/` script; overlay cases `CASES_TEACHER` in `overlaydiff2.cjs`; smoke `smoke-teacher.cjs`.

## Form errors (QA verified 2026-12-11)
Teacher forms (diary, feedback, PTM, test) use the shared kit `FormError` = design `formError()`: verbatim message, `.show` replay on same-message resubmit, scroll into view, `.invalid` on empty required fields (cleared on next input), invalid input keeps the drawer open. Verified design vs app with `web/scripts/design-qa/formcheck.cjs` (ROLE=teacher). Foot buttons that are `type="button"` must call `form.requestSubmit()` and the form needs `noValidate`.

## Supabase mode (`NEXT_PUBLIC_BACKEND=supabase`, updated 2026-12-14)
- `TeacherProvider` starts empty and hydrates (role `teacher`) through `teacherApi.ts`; tracks in-flight `pendingWrites` and re-syncs once concurrent writes settle (or on error). Exposes `loading` and `attendanceByDate`. Mock mode unchanged.
- Saved: attendance for today and past dates (batched per date; `"Leave"` stored as `status='Absent', note='Leave'` and re-hydrated as `"Leave"`), exam marks, diary (incl. Notice), new online class, new & edited tests (`PATCH /api/teacher/tests`), feedback.
- API hardening (2026-12-14): attendance `month` validated `01`–`12`; batch attendance & exam-marks deduplicate `student_id` before upsert; `DELETE /api/teacher/diary` returns `404` if no row deleted; `PATCH /api/teacher/online-classes` enforces `teacher_id` ownership for teachers; `PATCH /api/teacher/tests` enforces strict numeric types and bounds.
- Not persisted: written/practical split (total only, re-split 70:30), diary type and due date, online duration and cancel, test deletes, feedback category, PTMs, absence notifications.
- Scope: the teacher sees all students of the campus (not only assigned classes).
- Seed: `seed-demo-data.mjs`, `seed-parent-data.mjs`, then `seed-teacher-data.mjs`.
- QA suites: `qa-knowledge/supabase-teacher-check.cjs` (DB E2E), `qa-knowledge/supabase-teacher-security-check.cjs` (API contract, validation, RBAC, ownership, lockout), `qa-knowledge/teacher-ui-flow-check.cjs` (UI, routes, button alignment/naming, flows), `design-qa/smoke-teacher.cjs`.

## 2026-12-15
`ext` persists in Supabase mode; meetings use the shared campus list (`useSharedPtms`, `/api/admin/ptms`).

## School announcements in the bell (2026-12-16)
In Supabase mode the bell lists Executive announcements for this role first (`GET /api/notices` via `lib/services/useSchoolNotices.ts`, merged in the role's shell config). Added during Executive QA; verify in this role's own QA turn.

## Tests And Exams, class teacher (2026-12-17, owner UI changes)
- Page and nav label "Tests And Exams" (route, ids and feature key `testsched` unchanged). Type options: `TEST_KINDS` + `Other` (free text, max 40). Type, start time, duration and topics persist through `/api/teacher/tests` (columns from migration `202612170001`).
- Exam Marks terms: First Term, Mid-Term, Final Term.
- Class teacher in Supabase mode = `classes_sections.teacher_id` (`classTeacherOf` in `teacherApi.ts`); the profile-title match is the mock fallback. Today's Attendance card shows "No classes assigned yet" without classes.

## Promotion (app-only, Supabase mode, 2026-12-17)

- `/teacher/promotion`: students of the classes where this teacher is the class teacher, with Promote / Repeat. It is a recommendation only (`sg_promotion_recommend`); the School Admin decides.
- After a new year is started, tests, diary, online classes, attendance and marks show the new session only.

## Supabase mode rules (QA run 1 fixes, 2026-12-17/18)

Mock mode keeps the locked design. With `NEXT_PUBLIC_BACKEND=supabase`:

- **Who may write** (API `lib/supabase/teacherScope.ts` + RLS `202612200001`): attendance and exam marks by the class teacher of the student's class in the running session (School Admin: any class of the campus); diary entries by their author; online classes by their host; tests by `tests.created_by`. A new teacher write path needs both checks.
- **Attendance / Exam Marks**: class pickers list `v.writeClasses`; a teacher with no class sees an empty state. Pass mark 40 (`passPct()`), written and practical stored separately, unsaved marks kept per term/class/subject.
- **Online Classes**: teacher pastes the meeting link; Cancel persists as status `Cancelled` and the class leaves the parent and admin lists; no Join Rate, auto-attendance column or log. Live/Ended uses `nowHM()` (Pakistan time).
- **Tests And Exams**: Remove deletes the row; `t.mine === false` opens read-only.
- **Diary**: type and due date are stored (`entry_type`, `due_date`) and shown to parents.
- **No notification wording**: nothing is sent from these actions, so toasts and subtitles do not say parents were notified.
- **Promotion**: remark saves on blur once a recommendation exists; locked after the School Admin confirms the campus plan.

Teachers have no direct database read on `students` (`202612210002`): API routes read it with the service role, scoped by school and campus. Pass mark comes from `lib/config/passMark.ts`.

## Bell notification targets (user, 2026-12-17)

Clicking a bell item opens what it is about:

- Attendance not marked: `/teacher/attendance`.
- Reply on a feedback item: `/teacher/feedback` with that item's drawer open.
- School announcement (Supabase mode): right-side drawer with the full text (`ShellBellItem.body`, rendered by `design/ShellFrame.tsx`).

## Timetable and Syllabus (added 2026-12-18)
`/teacher/timetable` (`TeacherTimetableView`): My day (day picker, Attendance/Diary links per period) and My week across all classes. `/teacher/syllabus` (`TeacherSyllabusView`): class + term pickers, tick topics (date drawer, note), add/edit/delete topics of own subjects only (RLS + API 403 otherwise). The Schedule Test form has a topic picker. Mock teacher id is `usr-tc`.

### Class-wise times (added 2026-12-18)
"My day" and "My week" show each class's real period time (Friday, early dismissal, staggered breaks); My day is ordered by start time.

## Launch QA fixes (2026-12-18, branch `fix/launch-accuracy`)
Source: `docs/qa-launch-2026-12-18/report-teacher.md`.
- F1 `/teacher/students`: `MyStudentsView.tsx` shows the term attendance from `v.attSummary` and "—" when null (was `null.toFixed`).
- F2: Overview trend / Low Attendance and the Attendance Term column read the whole register history (`teacherApi.ts` computes `attendancePct` over every returned row; needs `GET /api/teacher/attendance` to return all rows).
- F3: Overview To Do "marks to enter" only counts own classes and school subjects (`TeacherOverview.tsx`, same rule as Exam Marks).
- F4: test average = `avg_score` (marks out of `total_marks`) / total, clamped 0-100 in `tcUi.tsx` (also Admin `TestScheduleView.tsx`, Parent `pcUi.tsx`).
- F5: Diary class filter defaults to All in Supabase mode (`tcUi.tsx` `UI0.diaryCls`).
- F6/F13: Title / Subject inputs stop at 160 characters, Details / Topics at 2000 (`maxLength` in `TeacherOverlays.tsx`).
- F7: Test Duration must be a whole number 10-180 (drawer message); server text "Duration must be ..." (`api/teacher/tests`, `online-classes`).
- F8: teacher cannot post diary / tests / online classes for a class that is not theirs: 403 "You can only post for your own class." (`lib/supabase/teacherScope.ts` `teacherClassError`, used by the three routes; admin unaffected).
- F9: Supabase mode `myTeach` = the class teacher's own classes only (`tcUi.tsx`); test form default class no longer "Class One-A".
- F10: Attendance Present sub reads "NN% attended · late counts as attended" (Supabase mode).
- F11/F12: phone CSS in `design-fixes.css` (register hides Term column).
- F14: Promotion breadcrumb has the campus (`PromotionView.tsx`, `PageHead` crumb is a ReactNode). A remark needs Promote or Repeat to save (hint text is shown) - kept.
- F15: scheduling an online class switches the list to the All tab; PTM toast lists full names.
- F18: register saves run one after another (`teacherStore.tsx` `attChain`) so two quick saves cannot land out of order.
- Not changed: F16 (needs admin timetable / subject setup), F17 (page load API fan-out, separate performance task).

## Launch QA round 2 (2026-12-18, branch fix/launch-accuracy)
- F10 attendance numerator: `isAttended` / `attendedCount` in `components/teacher/tcUi.tsx` (Present + Late = attended, denominator = class roster). Used by Overview (`TeacherOverview.tsx`) and the Attendance Present card (`MarkAttendanceView.tsx`, Supabase mode).
- F9: `GET /api/admin/students` for role teacher returns only students of classes where `classes_sections.teacher_id` is the teacher (running session); none -> empty list.
- F13: `CharCount` + `overLimitMsg` (`design/kit.tsx`). Diary, feedback and test drawers have no `maxLength`; live counter, submit blocked with "<Field> must be N characters or fewer."; `/api/teacher/diary` and `/api/teacher/tests` reject over-long title/details/topics with 400 (no silent cut).
- F11/N2: `design-fixes.css` stacks attendance status buttons under the student at <= 640px (term column hidden); loading shows `.sk-line` placeholders instead of "Loading...".
- F4: `PATCH /api/teacher/tests` rejects `avg_score` greater than `total_marks` (new or stored). avg_score unit = marks out of total_marks.

## Read scope (2026-12-22)
`GET /api/teacher/attendance` and `/api/teacher/exam-marks` return only the teacher's own classes (`teacherClassIds` in `lib/supabase/teacherScope.ts`); no classes means an empty list.

## Load states (2026-12-22, Supabase mode)
While the first load runs the portal shows loading placeholders; if it fails with nothing loaded, pages (except settings) show "Could Not Load Your Data" with Try Again, never zero figures. Guard: `components/teacher/TeacherFeatureGuard.tsx`.

Test marks (owner, 2026-12-25, database mode): Tests And Exams has a Marks button on own tests from the test day; saving sets the test average, pass rate and status (`api/teacher/test-marks`, table `test_marks`). Test types include Daily Test and Weekly Test.

## 2026-12-26 (owner)
No PDF buttons; where a page had CSV it remains. Older PDF mentions above are obsolete.

## Syllabus percentage (2026-12-26)
A class percentage is covered topics over total topics (`ScheduleStore.coverage`), not the average of subject percentages.
## Class list (2026-12-27)
The class teacher keeps their class when it has no students yet (`tcUi.tsx`), so tests and timetable stay visible.

## Shared layout (user, 2026-12-28)
List pages: head (no stat cards; tab counts carry the figures), `.pg-filters` (search, dropdowns, Reset), table card headed by the status tabs. `teacher/layout.tsx` imports `admin-pages.css`. Attendance date uses `DateWrap`.

**Daily Diary** (user, 2026-12-28): filter row, table card headed by the type tabs (Title, Class, Type, Posted, Due, View); no preview text or Posted By column.

**Timetable** (user, 2026-12-28): head and one grid (time rows, day columns, one colour per class, today marked) of the teacher's own lessons; no buttons, My Day table or day dropdown.

**Syllabus** (user, 2026-12-28): progress cards, class pills (only if more than one), subject list; School Admin keeps a class dropdown (many classes) (`SyllabusPanel plain` = calmer colours, Teacher only).
The Mark Covered note shows under the topic for Teacher and School Admin; `/api/schedule` does not send it to parents (user, 2026-12-28).
No term switcher on any Syllabus page (user, 2026-12-28): no screen creates terms; topics of all terms show, new ones are still saved as `Term 2`.

**Online Classes** (user, 2026-12-28): same layout as School Admin: status tabs (All, Today, Live, Scheduled, History) with session count, filter row (search, class, platform), four cards, live class cards, table.

**Tests And Exams** (user, 2026-12-28): same layout as School Admin: Tests / Exams tabs, class, subject, type (date in list view) filters, three cards, List (default) / Calendar. Export follows what is shown. No search box.

Row actions (user, 2026-12-28): Teacher lists have no buttons on rows; a row click opens the drawer, which holds **Delete** (one name everywhere; confirmation) and test **Marks**. Deletable: diary entries, own unfinished tests, own online classes not yet started.
A teacher can delete only an own upcoming test without marks (else no button; API 409). List and cards show own tests; Calendar also shows other teachers' tests, read-only (user, 2026-12-28).

**Exam Marks** (user, 2026-12-28): term, class and subject row (✓ = saved), mark sheet headed by a one-line summary; Save Marks sits in a bar above the sheet that stays in view while scrolling; no stat cards. The pending chips, class-teacher note and grading banner are removed.

**Promotion** (user, 2026-12-28): search and class filter, pills (All, Not Given, Promote, Repeat), table with roll, one Promote / Repeat switch and a remark. **Promote Remaining (n)** (with a confirm) promotes every shown student not yet marked. School Admin's page: info box hidden while drafting; class view has search, result pills and bulk select.

**Feedback To School** (user, 2026-12-28): table Subject (+reply count), Category, Date, Status; category dropdown only with 2+ categories; drawer has Type and Category dropdowns, no Priority (never stored). Category is saved to `issues.category`.

**Parent Meetings** (user, 2026-12-28): no meeting count in the filter row (pills carry it); date tile with times, as on Online Classes.

**Data rules** (QA 2026-12-28): a teacher gets only own diary posts and online classes, tests of own classes or own, and may invite only own-class families to a meeting. A test cannot move to a past date, drop below a saved mark or change class once marked; emptying an exam mark removes it. Syllabus notes are readable by staff only. Overview subjects and missing marks come from class subjects; a subject-only teacher sees their taught classes. Drawers preselect the teacher's own subject; tests refuse Sunday only.

**QA runners** (local only, `web/scripts/qa-knowledge/tc-cases/`): `seed.cjs` (fixture school `qa-teacher`; `down` removes), `api.cjs`, `flows.cjs`, `extra.cjs`, `ui.cjs`, `report.cjs`; `APP_URL`, `SA_OUT` as for Super Admin. Reseed before each runner.

A teacher with no class of their own gets no Post / Schedule buttons and no attendance Due badge. Read bell items survive a reload (`ilm:tc-bell-read:<user>`).

## Feedback about students (2026-12-28, database mode)
`/teacher/feedback` has To School and About Students tabs (`StudentFeedbackPanel.tsx`). API `api/teacher/student-feedback` (GET, POST): only students of classes the teacher teaches. No edit, delete or parent reply yet. Menu name is "Feedback".
Add drawer shows the chosen child on top; a row opens a read-only drawer (`design/Detail.tsx`, shared with Parent).

## Fixes 2026-12-30

- Parent meetings belong to the teacher's account (`teacherId`), not the name; older records resolve by name, then by class teacher.
- Another teacher's meeting for your class opens read only.
- Meeting drawer: fields sit in a `fieldset`, so their gap is set in `design-fixes.css` (`form#ptm-form > fieldset > .field`).

`PATCH /api/auth/me` refuses an invalid phone for every role (2026-12-30).

Form dates (online class, test, meeting, homework due) default to Monday to Saturday; only Sunday is skipped (owner, 2026-12-30).

- Meetings API (2027-01-01): a teacher is sent only own-class, "All classes" and own meetings; a new id that matches an unsent one gets the next free number.
