# School Admin Module — Knowledge Base

Status: **ALL PAGES + OVERLAYS PORTED** (dev self-diff DATA only), awaiting QA overlay sign-off. Layout-only parity; app store and mock data kept (user decision). Handoff: `docs/progress/school-admin.md`.
Design: `design-preview/school-admin-locked.html` (role `admin`, `ui.page.admin`). Final `P['…']` definitions are the spec.
Login: `/beacons/login` → `admin.c1@beacons.edu` / `Beacons@2026`. Demo today `DEMO_TODAY` 2026-12-08 (design 2026-12-04).

| Design page | Route | File |
|---|---|---|
| ad-overview | `/admin` | `components/admin/AdminOverview.tsx` |
| ad-setup | `/admin/setup` | `SchoolSetupView.tsx` |
| ad-students | `/admin/students` | `StudentsAdmissionsView.tsx` |
| ad-siblings | `/admin/siblings` | `SiblingLinksView.tsx` |
| ad-online | `/admin/online` | `OnlineClassesView.tsx` |
| ad-tests | `/admin/test-schedule` | `TestScheduleView.tsx` |
| ad-test-reports | `/admin/test-reports` | `TestReportsView.tsx` |
| **app-only** Exams & Results | `/admin/exams` | `ExamsResultsView.tsx` (tracking, rankings, individual & bulk A4 result card print) |
| ad-ptm | `/admin/ptm` | `PtmView.tsx` |
| ad-reports | `/admin/reports` | `OperationalReportsView.tsx` |
| ad-expenses | `/admin/expenses` | `ExpensesAssetsView.tsx` |
| ad-complaints | `/admin/complaints` | `AdminComplaintsView.tsx` |
| ad-guides | `/admin/guides` | `AdminGuidesView.tsx` → shared `super-admin/SuperAdminGuidesView` (viewer `admin`) |
| account-settings | `/admin/settings` | `AdminAccountView.tsx` → shared `executive/ExecutiveAccountView` |
| **app-only** Attendance | `/admin/attendance` | `AttendanceView.tsx` (teacher daily-attendance grammar) |

## Architecture
- Shell: `ROLE_SHELL.admin = useAdminShell` (`components/admin/adminShellConfig.tsx`). `ShellFrame` opt-ins used: `navGroups` (design `.nav-grp`), `appOnlyNavIds:["ad-attendance"]`, `shortLabels` (admin "How To Use" → bnav "More"). Ticker + Grace/Locked banner from shared `components/design/schoolChrome.tsx` (exec uses it too).
- CSS: `admin/layout.tsx` → `design.css` + `styles/design-admin.css` (exec diff + admin-only: `.ad-kpi-grid`, `.sg-date-wrap` (neutralises legacy tokens.css rules), form polish).
- `PortalShell` `DESIGN_SHELL_PREFIXES` includes `/admin`. Layout nesting: `AdminProvider > AdminUiProvider > DesignShell role="admin"`.
- Kit extensions: `DateWrap` (`.sg-date-wrap`), `Chart onClick`, `SER_DIM`, ExecutiveAccountView `homeHref/roleLabel/head`, guides `guideRolesFor` for admin.

## Data sources
| Source | Holds |
|---|---|
| `useAdmin()` `lib/services/adminStore.tsx` | classes, staff, students, onlineClasses, tests, expenses, assets, issues, discountRules, lateFinePKR + actions (addStudent, addStaffMember, updateStaffRole, toggleStaffStatus, updateClassFee, updateDiscountRules, addExpense, addAsset, addTest, updateIssue). |
| `useAdminUi()` `components/admin/adminUi.tsx` | overlay (`AdOverlay` kinds), `ui` filters, notif reads, ticker pause, `guard()` (locked toast), `locked`, session-only `ext` {events, delEvents, delStaff, delTests, fam, profile, session, ptms}. Never persisted. |
| `useAdminView()` same file | store + ext merged: students (fam overrides), staff (minus deleted), tests (minus removed), profile (CAMPUS_SEEDS), sess, events (ticker-derived + ext), challans (`MOCK_CHALLANS` by campus), `feat()`, class labels. |
| `adDerive.ts` | DEMO_NOW 10:20, OC_DUR 40, ocStatus/ocHost/ocSum, testClashDays, families, famSuggestions. |
| `adKit.tsx` | AdHead (crumbs), AdStat/StatClick, CardHead, dlCSV ("Report exported" toast), AdExportBtn (injectExport), money, re-exports. |

Data mapping: tests type from title, 09:00, 20 min, teacher = class teacher; no per-student scores ("—"); no attendance registers (0% / unmarked); expenses all OpEx; complaint category = issue type; PTMs none in store (empty branch; Schedule PTM adds session rows).

## Pages — buttons → behaviour
- **Overview**: four KPI cards (Students, Staff, Attendance today → `/admin/attendance`, Fee collection); charts: fee collection (up to 6 months), challan status, attendance today, students by gender, complaints by status, enrolment by section, spending; Needs attention; Add Student. No calendar card.
- **Setup**: four tabs (Campus And Calendar, Classes, Subjects, Discounts; `?tab=classes|subjects|discounts` opens one). Subjects tab has two buttons: Subjects (campus list table with the classes that use each, add, delete) and Subject Teachers (per class: assign, edit, remove). Edit profile → `edit-profile`; Edit session → `edit-session`; Add event / delete event (Undo, ext); Add section / Edit → `add-class`/`edit-class`; fees are three fields inside the section drawer (grade-wide; a grade with no fee needs tuition); Edit Rules → `rules`; subjects.
- **Staff** (app-only, `/admin/staff`, `StaffView.tsx`): four count cards filter the table; one card with Segx filter and name/email search; Add Staff / Edit / Delete; CSV (`staff.csv`, filtered rows). Drawer: Assignment field for teachers only; teacher picks one Class and Subject (no add button), which replaces any saved pairs; several pairs are managed in School Setup > Subjects > Subject Teachers.
- **Students**: Export → `export-students` modal; CSV; Add Student; filters (Segx class, selects, month DateWrap); row → `student` drawer (Profile / Attendance / Fees tabs).
- **Student drawer > Attendance tab** (fixed 2026-12-28): Supabase mode reads the student's current-session marks (`apiFetchOneStudentAttendance`, `GET /api/teacher/attendance?studentId=`): Present/Absent/Late/Leave counts and the last 10 school days; "—" while loading. Mock mode unchanged.
- **Siblings**: four count cards; tabs Needs Review (table: guardian with phone numbers, children, Link / Find Sibling; matching needs the same guardian name and the same phone, 2026-12-26) and Linked Families (search, family cards, Manage, Unlink with Undo). Link Siblings and Export Families in the header. "Apply sibling discount" sets the Sibling concession (campus sibling %, from the next voucher) on every linked child except the one in the highest class; an existing concession is kept.
- **Online** (look 2026-12-26, `styles/admin-pages.css`): view-only; stat cards filter; live cards; tabs All / Today / Live / Scheduled / History (opens on All); one filter row + Reset; CSV only; row/Monitor → `online` drawer (status, four facts, attendance bar, student list in demo mode; Export log).
- **Expenses And Assets** (look 2026-12-26): type tabs, month and year picker + category + search, three cards (Running costs, One-time purchases, Total spend), running-cost trend (bar click picks the month) and category donut, one records table.
- **Complaints And Feedback** (look 2026-12-26): status tabs, role and type dropdowns + search, three cards (Open, In review, Resolved), table opened by an eye icon; tabs and cards follow the dropdowns and search. A Resolved message is read only for the School Admin (drawer and API). Replies show the author, role and reply date (`issues.responded_*`, migration `202612340001`; older replies show "School reply").
- **School Reports** (look 2026-12-26): head with one Export (the open report), report tabs, month and year picker (clearing it shows the full session), cards for that report only, two charts (Fees: by class and challan status; Attendance: daily % and split, one month at a time; Expenses: 6-month trend and categories; Complaints: by type and status), tables; rows open by an eye icon.
- **Parent Meetings** (look 2026-12-26): head, status tabs, class + search, three cards (upcoming, completed, needs update), table (two students then "+n more"); no next-meeting banner. Schedule form has Start time only (end is set 20 minutes later) and no Status or Outcome notes (Edit has both); venue or meeting link follows Format.
- **Results** (user, 2026-12-26): `/admin/exams` (`ResultsView`) replaces Test Reports and Exams And Results, tabs Tests / Exams (only enabled features), same order on both: head, tabs, filters, four figure cards, view switch, content. Tests tab mirrors Exams: filters class, test, student (Exams: term, class, student); three cards; views Student Results (marks summed over the filtered tests, from `GET /api/teacher/test-marks`) and Test Progress; one view icon per row (print from the card drawer) plus Bulk Print. `/admin/test-reports` redirects. A completed test's "Open test report" opens `?tab=tests&test=<id>` on that test.
- **Tests** (look 2026-12-26): tabs Tests / Exams (exams = types matching /exam/i; no two papers for a class at the same time); month nav and Calendar/List above the card; class, subject and type filters under the tabs; three figure cards (upcoming 14 days, this / next week, clashes) (date in List only); month nav is the calendar card header; Calendar is a month grid with each paper on its date (+n more opens that day in List); Export only; Schedule test → `add-test`; chip/row → `test` (done → result drawer; upcoming → edit form + Remove/Undo). Opening a test (calendar or list): upcoming shows a details drawer with Edit (opens the form); completed shows the report drawer (database mode: highest, lowest and each student's mark via `GET /api/teacher/test-marks`) with Edit (no Remove; its past date may stay). A class cannot have two papers at overlapping times (tests and exams together): refused in the Admin and Teacher forms and in `api/admin/tests` and `api/teacher/tests` (`lib/supabase/testSlot.ts`, `lib/utils/paperSlot.ts`); edits are checked only when class, date, time or length changes. Two classes sharing a classroom (the section's Room) cannot have papers at overlapping times either (server and Admin form; the Teacher form relies on the server). Same-day papers at different times are allowed. No overlaps box. Undo of a deleted paper from an old double booking is refused.
- **Timetable**, **Syllabus**: see "Timetable, Syllabus, Subjects" below.
- **Promotion**, **Alumni**: see "Promotion and Alumni" below.

## Toasts (design text)
Report exported · Student admitted · Staff member added / Staff details saved · `{name} deleted` (+Undo) · Section added/updated · `{grade} fee structure updated…` · Discount & concession rules updated. · School profile saved · Academic session updated · Added to calendar · Expense/Asset recorded · `Issue {id} updated ({status}).` · Test scheduled / Scheduled — but it clashes / Test removed from the schedule (+Undo) · PTM scheduled / Meeting saved · Siblings linked / Family saved / Family unlinked (+Undo) · Attendance saved · locked: "Action blocked — read-only lockout".

## Form validation (2026-12-11, teacher round 4 fixes)
- All admin form errors use `FormErr` = shared kit `FormError` (design `formError()`: message, `.show`, scroll, `.invalid` on empty required fields). Checks and messages copied verbatim from school-admin-locked `save-*` actions (profile, session, class incl. capacity/duplicate/fee, fee, policy, student, staff incl. duplicate email, expense, test incl. past date, family). Fixed A1, A2, T4; awaiting QA re-check.

## Known gaps (intentional)
- Modals render as right-side drawers (user rule) → `.m-*` vs `.d-*` wrappers.
- Supabase mode (user-approved 2026-12-23): student "Edit details" opens the admit drawer prefilled (`PATCH /api/admin/students`; no new challan; a section move gives a new roll number and checks capacity). A section with students cannot be deleted (409). Admission and CSV import refuse a full section. Mock mode keeps the design.
- Guardian e-mail in "Edit details" (user, 2026-12-28): editable. A parent login follows it (same password), as do siblings on that login with the old address, any campus. No login yet: one is created if the Parent portal is on. 409: address used by another account, clearing a login's e-mail, or several parent logins with none matching. Code: `changeGuardianEmail` in `lib/supabase/guardianLogin.ts`. Cases AD-STU-26 to 34 (`ad-cases/guardian-email.cjs`).
- Student drawer Gender is a dropdown; Students / Class Summary tabs are pills (user, 2026-12-28).
- No store action: expense Delete/Edit, online Copy link are disabled; class teacher/room/capacity edits toast only.
- Test-report per-student scores, attendance registers, meeting links, vendor/method/invoice absent in app data → "—".
- Design writes with no store action are session-only (`ext`), lost on reload.

## Parent logins (2026-12-25)

- A parent login is made and emailed at admission or sibling linking only while the school's Parent / Student role is on. Off: the guardian's name, phone and email are saved; nothing is sent.
- Students page: "Send Parent Logins (N)" appears when the role is on and N students with a guardian email have no login (includes imported students). It works in batches of 25; siblings with one email share one login. The student drawer has "Send parent login".
- Code: `components/admin/ParentLogins.tsx`, `api/admin/students/parent-logins` (GET pending, POST send), `lib/supabase/guardianLogin.ts`.

## Troubleshooting
- Page blank/redirect: role guard in `ShellFrame` (admin login). Stale `.next/types/validator.ts` route error → let dev server compile the new route.
- Date filter looks boxed: `.sg-date-wrap` reset in `design-admin.css` must load after `tokens.css`.
- Bnav label wrong: `shortLabels` in `adminShellConfig.tsx`; shared map `SHORT` in `ShellFrame.tsx`.
- Overlay not opening: `AdOverlay` kind in `adminUi.tsx`, switch in `AdminOverlays.tsx` `AdminOverlayHost`; writes blocked when school Locked (`guard()`).
- QA: `ROLE=admin node web/scripts/design-qa/strict.cjs`, `overlaydiff2.cjs` (24 admin cases), `smoke-admin.cjs`.

## Final sign-off (2026-12-11) — DONE
QA layout-only PASS: 12 pages + account settings strict data-only; 26 overlay cases data-only (except approved modal→drawer classes); anim data-only; smoke 104/104; 375px match. Last fixes: `.sg-date-wrap input` border (`design-admin.css`), fee drawer Activity + Computer lab fields (`AdminOverlays.tsx`, session-only). Typecheck, lint:tokens, production build clean.

## Form errors (QA verified 2026-12-11)
A1/A2 verified with `formcheck.cjs` (ROLE=admin): expense, admit, family, test, class add/edit (capacity, duplicate), profile, session, policy, staff (duplicate email), fee, siblings. Error text verbatim vs school-admin-locked, `.show` replay, `.invalid` marks, invalid input not saved. Known DATA: session term options fall back to hardcoded "Term 1/2/3" (design seed: First Term / Mid-Term / Final Term).

## Backend (Supabase mode, 2026-12-12)
With `NEXT_PUBLIC_BACKEND=supabase` `adminStore.tsx` loads rules, classes, students, expenses, assets and complaints from the API (`lib/services/adminApi.ts`) and writes through (rules, class fee, admit student, expense, asset, complaint reply). Staff and tests are also loaded from and written to the API; online classes are loaded from `/api/teacher/online-classes` (view only). Some `adminUi` extras persist per campus through `/api/ui-state` (events, session), family links (`fam`) are not persisted; open defects: `docs/progress/qa-admin-run1.md`. Troubleshooting: failed write → red toast with the API error + store reloads from DB. Check: `scripts/qa-knowledge/supabase-admin-check.cjs`; seed: `scripts/supabase/seed-demo-data.mjs`. See `docs/progress/backend.md`.

## Major Enhancements & Cross-Role Standards (2026-12-14)
- **Live APIs & Security**:
  - `GET/PATCH /api/admin/branding` persists `schools.name`, `schools.logo_url`, `schools.accent_color`, and `campus_profile:<schoolId>:<campusId>`.
  - `GET/PUT /api/admin/subjects` persists campus subjects (`subjects:<schoolId>:<campusId>`); managed in School Setup and synced into Staff, Teacher, and Exam Marks forms.
  - `DELETE /api/admin/classes` deletes classes via centered `ConfirmPopup` (`No / Yes, Delete`).
  - Server-side **Last-Active-Admin Lock** on `/api/executive/staff`; campus-scoped PTMs + URL sanitization on `/api/admin/ptms`.
  - Monthly attendance query (`?month=YYYY-MM`) on `/api/admin/staff-attendance` and `/api/teacher/attendance`; campus exam marks query limit raised to `5000` on `/api/teacher/exam-marks`.
- **New & Redesigned Admin Views**:
  - **Exams & Result Cards** (`/admin/exams`, `ExamsResultsView.tsx` + `lib/utils/resultCardPrint.ts`): Student Results with class rankings, Exam Progress tracker per class, Student Result Card drawer, and **individual + bulk A4 result card printing** (`page-break-after: always`) + CSV export.
  - **Monthly Attendance Track** (`AttendanceView.tsx`): `Daily Register` / `Monthly Track` toggle for both Students (monthly totals) and Staff Payroll (`Payable Days = P + L + Lv` ; both views have one `Export` button, CSV).
  - **School Reports** (`OperationalReportsView.tsx`): Redesigned into a clean executive KPI strip + tabbed workspace (`Fees & Defaulters`, `Attendance`, `Expenses & Assets`, `Complaints`) wired to live monthly attendance and campus assets.
  - **Overview**: Caps upcoming events display at 4.
  - **Students & Admissions**: `Concession` column header, full admission date (`DD Mon YYYY`), short search placeholders, fixed filterbar layout, and sibling-link search icon padding.
- **Shared Cross-Role UI Standards**:
  - `TablePagination.tsx` (`DEFAULT_PAGE_SIZE = 20`) mounted in `ShellFrame.tsx`: every table across all 6 roles with >20 rows auto-paginates from one constant.
  - `SearchSelect.tsx`: single inline type-and-search combobox (no inner search box, no auto-open on bare `onFocus`).
  - `ConfirmPopup.tsx`: centered `No / Yes, Delete` confirmation popup across Super Admin, School Admin, and School Owner.
  - `CalendarFilter.tsx`: portaled to `document.body` (`z-index: 9999`, viewport-clamped, upward flip).
  - `minTodayIso()` (`lib/design/charts.ts`): disables past dates on all future/current-date forms (Tests, PTMs, Events, Online Classes, Homework Due Dates, Challan Due Dates) across all roles.
  - Add Staff displays a hardcoded email-credentials info notice (no checkbox) and Teacher Class + Subject dropdowns (no add button since 2026-12-26).
- **Full-Coverage QA Suite**: `cd web && APP_URL=http://127.0.0.1:3011 node --env-file=.env.local scripts/qa-knowledge/supabase-admin-full-qa.cjs`.

## 2026-12-15
`ext` persists in Supabase mode (`usePersistedState`, `/api/ui-state`).

## 2026-12-16: expense wording (owner-approved)
Expense types are displayed as "Running costs" (bills, stationery, repairs) and "One-time purchases" (furniture, computers, vehicles) on Overview, Expenses And Assets, the expense drawers and Operational Reports. Stored values stay `OpEx` / `CapEx`.

## 2026-12-16: QA run 1 fixes (Supabase mode)
- Store writes (`adminStore.tsx` `writeThrough`) resolve to `true`/`false`. Overlays await them; on failure the drawer stays open and only the error toast shows.
- Students: `gender`, `date_of_birth`, `guardian_relation`, `address`, `roll_no` are stored (migration `202612170001`; roll assignment in `lib/supabase/studentFields.ts`). Attendance percent comes from `GET /api/admin/attendance-summary` (SQL function `campus_attendance_summary`, access checked once per call); no marks shows as empty.
- Tests: type, start time, duration and syllabus are stored on `tests`.
- Academic session: `GET/PATCH /api/admin/session`, school-wide. Working days stay in campus ui-state.
- Sibling links: `POST /api/admin/families` (link + shared parent login, or `assign` for unlink / Undo). Unlink removes the access that family granted to the child (`parent_students.family_id`); Undo restores it; a child's own guardian link is never touched.
- School name is read-only here; only the School Owner (or Super Admin) renames the school. The import sample downloads as a plain `.csv`.
- Staff delete: suspend, 10s Undo window, then delete (also flushed on `pagehide`). Login email is read-only on edit.
- Online classes: stored attendee count only; no per-student log, export or host join status; live status uses the browser clock.
- Attendance: no "alerts sent" claim. Calendar: demo events only in mock mode and for the `beacons` slug.
- Regression checks: `web/scripts/qa-knowledge/ad-fixes.cjs`.

## 2026-12-17 · QA run 1 minors (Supabase mode)
- Page actions on Students, Online Classes, Test Schedule, Expenses, Complaints: `CSV` only (`AdExportBtn` hidden when `isSupabaseConfigured()`).
- Database ids are displayed through `shortRef()` (`lib/utils/shortRef.ts`); CSV exports keep full ids.
- Expenses and assets store vendor, payment method, invoice no.; assets also location and useful life. Amounts are whole rupees. `DELETE /api/admin/expenses-assets` answers 404 for a row outside the campus.
- Inactive staff: not counted on Overview, not in the daily staff register unless marked that day, kept in the monthly track when they have marks.
- Bell read state: localStorage `ilm:admin-bell-read:<userId>`, ids keyed by complaint id and date.
- Narrow laptops (901-1320px): admin-scoped table and week-grid fit rules in `styles/design-fixes.css`.
- Regression: `scripts/qa-knowledge/ad-fixes.cjs` (steps `m*`), `scripts/qa-knowledge/ad-visual.cjs`.

## Admission and import vouchers without a fee structure (2026-12-17, database mode)
No price is invented. Admission saves the student and shows a warning toast; import reports the classes that got no voucher (`skippedGrades`); a fixed PKR discount for such a class is refused. Voucher due date is 7 days after admission (owner, 2026-12-30). A percentage concession applies to tuition only, as in Accountant billing; a fixed PKR one is capped at the whole fee. Date of birth cannot be in the future.

## Tests And Exams (2026-12-17, owner UI changes)
- "Test Schedule" is labelled "Tests And Exams". Types come from `TEST_KINDS` plus `Other` (free text, max 40); `/api/admin/tests` accepts any 1-40 character `test_type`. Types matching /exam/i use the `k-exam` colour.

## Promotion and Alumni (app-only, Supabase mode, 2026-12-17)

- `/admin/promotion` (`components/promotion/PromotionView.tsx`, `GET|POST /api/promotion`): set the next class per class, override single students (Promote, Repeat, Pass Out, Left School), Save Draft, Confirm Promotion. Teacher recommendations and unpaid challan counts are shown; unpaid fees never block. A confirmed plan is read-only; Edit Plan reopens it until the new year starts.
- Start New Year is on the same page, enabled once every campus with students has confirmed. The Principal has no part in promotion.
- `/admin/alumni` (`AlumniView.tsx`, `GET /api/alumni`): own campus, Passed Out / Left School, session filter, search.
- Rules live in the database functions of migration `202612190001` (no write policies on the promotion tables).
- Start New Year, one transaction for the whole school: new default session, sections and fee amounts copied, students moved, roll numbers renumbered, pass-outs and leavers set inactive with `students.status`, history in `student_enrollments`. Not reversible.
- Classes, tests, diary, online classes, attendance and marks APIs read the current session only. Challans and receipts are not session-scoped.

### Promotion class screen (owner, 2026-12-17)

- `Open` on a class shows Final % (Final Term marks of the current session, summed over the subjects entered), Result, Teacher remarks, Fees, Decision and Next class.
- Default decision: 40% and above is Promote (Pass Out if the class is set to Pass Out), below 40% is Repeat, no marks is left for the School Admin and blocks Confirm Promotion. `PASS_PERCENT` in `components/promotion/PromotionView.tsx`.
- Filters All / Pass / Fail / No Marks, search, and checkboxes with bulk Promote, Repeat, Pass Out, Left School.
- Teacher remarks are the recommendation and remark the class teacher saves on `/teacher/promotion`; they are shown only and do not change the default decision.

### Move to Alumni (owner, 2026-12-17)

- Choosing Pass Out or Left School for a student (row dropdown or bulk button) asks "Move to Alumni?" and, on Yes, moves the student immediately (`sg_alumni_move`, migration `202612190002`): inactive, `students.status` set, removed from the draft plan. Refused while the campus plan is confirmed.
- A class set to "Pass Out (last class)" still moves its students at Start New Year.
- `/admin/alumni` has Move Back for students who left in the current session (`sg_alumni_restore`); it returns a confirmed plan of that campus to draft. Alumni of earlier sessions cannot be moved back.

## Changes from Teacher QA run 1 (2026-12-18, Supabase mode)
Online classes a teacher cancels are filtered out of the School Admin snapshot (`adminApi.ts`). Tests created by the office are read-only for teachers (`tests.created_by`). Details: `docs/progress/qa-teacher-run1.md` section 6.

Exams, result cards, printed cards and Test Reports pass at 40 (`lib/config/passMark.ts`); online class Live/Ended holds across midnight.

## Bell notification targets (user, 2026-12-17)

Clicking a bell item opens what it is about:

- Open issue: `/admin/complaints` with that issue's drawer open.
- Sections not marked today: `/admin/attendance`.

## Timetable, Syllabus, Subjects (added 2026-12-18)
Pages `/admin/timetable` (`TimetableView`: class picker, weekly grid via `TimetableGrid`, cell drawer with clash check, Periods drawer), `/admin/syllabus` (`SyllabusView` + `SyllabusPanel`: topics of all terms, topics add/edit/delete, tick), and the "Subjects and teachers" card in School Setup (`ClassSubjectsCard`). All state in `useSchedule()` (`lib/services/scheduleStore.tsx`). Clash/break/mismatch are rejected locally by `findSlotError` and by the DB trigger (409). No locked design exists for these pages. See `docs/progress/syllabus-timetable.md`.

### Class timings (added 2026-12-18)
"Class timings" button on `/admin/timetable` opens a drawer: pick class (or all classes) and day (or every day), edit start/end per period, tick "No period", copy to other classes, or reset to the campus schedule. Week grid / Day list toggle. Cells show their own time when it differs from the campus default. Clash rules use real times; saves/resets that would overlap or clash a teacher are refused. See `docs/progress/class-timetable-times.md`, cases `docs/qa-cases/admin/class-timings.md`.

## Challan loading (2026-12-18, Supabase mode)
The page holds this month's challans plus unpaid arrears only. School Reports tops up older months through `ensureChallansSince`; the student drawer Fees tab loads that student's history through `ensureStudentChallans` (`adminStore.tsx`, `adminApi.apiFetchChallans`). Anything new that reads `v.challans` for a past period must call one of them first. Details: `docs/ARCHITECTURE.md` "Performance notes".

## Launch QA accuracy fixes (2026-12-18, branch fix/launch-accuracy; report `docs/qa-launch-2026-12-18/report-admin.md`)
- **Load state (A17, A1/A2 consumers):** `useAdminView().dataStatus` is `loading | ready | error` (`adminStore.tsx`). Until `ready`, Students, Expenses, Reports > Fees KPI cards show a dash with "Loading…" / "Could not load"; Students, Attendance register and Exams tables show the same instead of "No students...". `apiFetchAdmin` reports optional feeds that failed in `snapshot.failed` (toast + `error`, never silent zeros). Exams marks, Monthly Track and Reports attendance toast the API error when their fetch fails.
- **A3:** `ensureChallansSince` waits for the first sync (students loaded) so Reports opens with Dec challans mapped to students.
- **A4:** overdue = unpaid balance with `dueDate < today` (`StudentsAdmissionsView.isOd`), same rule as Reports.
- **A5:** asset Amount is PER UNIT; total = qty x unit everywhere. Form label "Value per unit (PKR)", toast shows `qty × unit = total`, Expenses ledger/KPIs, asset drawer ("Total value (qty × unit)"), Reports and Executive expenses route (`api/executive/expenses`) use the total.
- **A6/A7/A10/A11:** Add Student gender and DOB start empty; names max 120, address max 300, phone via `isValidPhone`, email format checked (message instead of silent cut). Edit Profile checks phone (client + `api/admin/branding`). API errors show field names as words (`adminApi.readable`).
- **A9:** complaint reply "Notify ... via email" unticked by default.
- **A12/A13:** Schedule Test names every missing field; Schedule PTM requires a class.
- **A14:** CSV import flags a row's class as unknown even when the class list is empty.
- **A15:** shared `CLASS_CODE`/`GRADE_KEYS` (AdminOverview) for Students, Tests, Setup (no "-1A", grade order Nursery..Ten).
- **A18/A20:** Setup campus card hides empty phone/email rows; Expenses chart skips months with no running costs.
- Not changed: A16 (test avg already clamped to 100 in `useTests`; the 128% came from an older build, re-check), A19 (375px table scroll), A21 (not reproducible; create path sends `duration_min`), A22 (seed data), PTM seed notice listing.

## Launch QA round 2 (2026-12-18)
- Reports "Average attendance": the month fetch effect depended on `feat` (new function on every store change) and restarted on each challan load; now depends on the boolean `attendanceOn` (`OperationalReportsView.tsx`).
- Test Reports pass rate = sum of rounded passed head counts / (tests x students), same rounding as the "Passed x/y" box; future-dated tests are excluded (`TestReportsView.tsx`).
- Add Student drawer hides "session —" until the session loads; every overlay `save` clears its error banner first (`AdminOverlays.tsx`).
- 375px: Promotion class table stacks as cards (`promo-cls`), attendance buttons wrap (`design-fixes.css`).

## Load states (2026-12-22, Supabase mode)
While the first load runs the portal shows loading placeholders; if it fails with nothing loaded, pages (except settings) show "Could Not Load Your Data" with Try Again, never zero figures. Guard: `components/admin/AdminFeatureGuard.tsx`.

Exams And Results follows the Examinations switch (2026-12-25): hidden in the menu, guarded page, marks read returns empty.

## Owner changes (2026-12-26)
- Promotion: "Class plan" card with student/undecided counts; row button "Review Students".
- Alumni: same layout as School Owner (filter bar, four counts, search list); Export Alumni; Move Back.
- Attendance: header holds only the export; Students/Staff and Daily/Monthly in one row; register has one controls row and one status filter row (student counts on the filters).
- One label for admission: "Add Student" (Overview, Students, quick search, drawer title and save button).
- Students And Admissions: count cards, filter grid (month picker last), tabs Students / Class Summary; buttons "Export Students", "Import Students", "Add Student".
- School Setup tabs: Campus And Calendar, Classes, Subjects (Subjects / Subject Teachers), Discounts.
- Export rule: every CSV exports the filtered list on screen (`lib/design/exportList.ts`).
- No PDF buttons on any School Admin page; exports are CSV only. Result card printing stays.
- Top ticker (all admin pages): next 8 calendar entries and scheduled tests; hidden when there are none (`adminShellConfig.tsx`).
- Overdue = unpaid balance with due date before today, on Overview too.

## Timetable (2026-12-26)
Saves (Whole Week and One Day) are one request, `kind: "class"`, run by `sg_save_class_timetable` in one transaction (2026-12-30, migration `202612450001`): a refused save stores nothing; a lost connection says the save is unconfirmed and reloads. Empty cells of an unchanged subject are not refilled: use One Day.
`/admin/timetable` (`TimetableView.tsx`, `schedule/WeekBoard.tsx`, `styles/timetable.css`): Class Week (class chips, current week as day columns) or All Classes By Day. Edit Subjects And Timings (`ClassEditor`, store `saveClassTimetable`) sets that class's lessons, breaks, times, Mon–Fri or Mon–Sat and a short Friday; other classes unchanged. The week is read-only; Edit Timetable changes the Whole Week or One Day. One repeating week. Timings are stored as per-class overrides on shared periods (hidden storage). Only mock mode has been run; API and RLS untested for this.

## Syllabus look (2026-12-26)
Class dropdown (no term switch, user 2026-12-28), class and campus percent; four figure cards, one progress row per subject that opens to one line per unit, each opening its topics (edit and delete behind Edit Topics) (`schedule/SyllabusPanel.tsx`, `styles/syllabus.css`; same panel for Teacher and Parent). School Admin only views status (no tick); Teacher uses Mark Covered / Undo.

## Page layout (user, 2026-12-26)
Online Classes, Tests And Exams and Syllabus: head, tabs, one plain filter row (`.pg-filters`; Online Classes: search, class, teacher), figure cards, content; warnings (Overlaps to review) below the content. Keep new pages the same.

## Rules confirmed in QA run 2 (2026-12-26, database mode)
- Class fee is per grade: changing it on one section changes every section of that grade (owner confirmed).
- Sibling suggestions need the same guardian name and phone. Linking with the discount box ticked gives the Sibling concession to all linked children except the highest class; existing concessions are kept.
- A percentage concession applies to tuition only.
- Refused: future date of birth, staff attendance date, expense date (School Admin) and asset purchase date.
- Admission (`POST /api/admin/students`) resolves `class_id` from the class name when it is not sent; an unknown section is refused.
- Syllabus: subject, class, campus and owner percentages are all covered topics over total topics.
- Results: a student with marks in only some subjects shows **Incomplete**: no grade, position or pass, and not counted in pass rate or class average (screen, result card, print, export).
- Assign Subject says so when every subject is already added.
- Bell counts only sections not marked today.
- An issue reply is required with every status change; a resolved issue is read only.
- Attendance table shows term attendance per student.
- Database: triggers `trg_ref_scope` (`202612360001`) and `trg_syllabus_topic_campus` (`202612350001`) stop a row pointing at another school's or campus's student, class, subject, period, test or staff.
- QA: cases in `docs/qa-cases/admin/test-cases.md`, runners in `web/scripts/qa-knowledge/ad-cases/`.
- Test clash (Overview, menu badge, Tests And Exams): same class, same day, overlapping times.
- Promotion keeps each class's "Goes to" (Pass Out too) without any student decision (ui-state `promotionNext`); hand-set student decisions stay as saved.
- Overdue-students counts are current students only; billed, collected and outstanding include students who left (School Reports lists them as "Left school").

**Syllabus layout** (user, 2026-12-28): progress cards, class dropdown, subject list (same as Teacher).

**Promotion** (user, 2026-12-28): class list; inside a class a filter row (All Classes, search, Reset), pills (All, Pass, Fail, No Marks), header checkbox to select all, bulk buttons only while selected, fail % in red (Result column removed). Status box hidden while the plan is a draft.

School calendar (2026-12-28): parents of the campus see its entries on their Overview (`lib/supabase/calendarEvents.ts`).
School Setup > Campus And Calendar: month grid (`admin/MonthCalendar.tsx`), click a day to add. Types Holiday, Event, Exam, Academic; "Applies to" all or selected classes; optional last date (max 31 days). Holidays allowed from the 1st of the current month. A Holiday blocks teacher attendance (screen banner and `POST /api/teacher/attendance` 409). Teacher reads the calendar through `GET /api/calendar`.

## Fixes 2026-12-29
Tests "This week / next week" counts coming tests Monday to Sunday (Saturday included), same in Teacher. Student Profile shows the age chip only with a date of birth.

- 2026-12-30: Save Timetable warns before a reload or tab close while saving. Re-saving does not refill days of an unchanged subject (single-day edits are kept). Parent e-mails with doubled or edge dots are refused by every API.

## Fixes 2026-12-30

- Results > Exams (database mode): a student is expected to have their own class's subjects (else the subjects marked in that class), not every campus subject.
- Promotion: "Goes to" is kept per campus and session in ui-state (`promotionNext`) as soon as it is chosen.
- Tables tighten from 641px (`lib/design/fit.ts`); icon-only buttons keep their icon.

- Same-name students: Add / Edit Student and CSV import warn, never block (database mode).
- Meetings carry `teacherId` (`api/admin/ptms`): two teachers with one name keep separate meetings; the picker shows the e-mail when names repeat. A teacher's GET marks `mine`.
- `POST /api/admin/class-subjects` accepts classes of the running session only.
- Class teacher is chosen and listed by account; the class form shows the e-mail when two teachers share a name.
- Import Students preview (`.csv-preview`): words stay whole, only the guardian contact line may break.

Guardian phone is checked by admit, edit (only when changed) and CSV import (2026-12-30).

Student and guardian names over 120 characters are refused by admit, edit and import (2026-12-31).

- 2027-01-01: Tests calendar opens on today's month. Overview counts only complaints without a reply as "awaiting a reply"; if all Open ones are replied it reads "N open ... Replied, not yet resolved".

## Start New Year (2027-01-02)
Also copies each class's subjects and teachers (a departed teacher is left blank), periods, period times and timetable (`sg_copy_schedule`, migration `202612510001`).
