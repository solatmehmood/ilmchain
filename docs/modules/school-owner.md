# School Owner Module: Knowledge Base

Code, style and API names keep `executive`; the db role is `group`. Routes are `/owner/*`.
Database mode (`NEXT_PUBLIC_BACKEND=supabase`) is described first. Mock mode keeps the locked design `design-preview/executive-principal-locked.html`, described under "Mock (design) mode".
Login (mock): `/beacons/login`, `principal@beacons.edu` / `Beacons@2026`. History and QA runs: `docs/progress/qa-executive-run1.md`, `docs/progress/executive-principal.md`.

## Database mode: what each page shows (source of truth, 2026-12-25)

Every page with filters has one order: heading (Export and main buttons), cards, one bar (tabs left, filters right, campus last), charts, list. Lists of over 20 rows get page buttons. Students are shown by roll number. No campus code anywhere.

### Shell
Sidebar: Overview, Campus Selector, Staff Directory, Students, Fees And Expenses, Attendance, Results, Complaints And Feedback, Alumni, Announcements, How To Use (feature toggles hide pages; a side note lists hidden ones).

| Click | Result |
|---|---|
| Bell: open complaints | Complaints And Feedback, that campus, Not Resolved |
| Bell: students not marked | Attendance, Students, that campus |
| Ctrl/Cmd+K | Pages, campuses (opens its campus view), Open staff directory, Inspect a campus, Compare all campuses |
| Profile menu | Account Settings, Logout |

### Overview (`ExecutiveOverview.tsx`, `OverviewTrends.tsx`, `SyllabusProgressCard.tsx`)
| Click | Result |
|---|---|
| Session menu | Database mode: lists only the running session; picking it just closes the menu. Mock keeps the design's three |
| Total campuses / Total students | Campus Selector |
| Total staff | Staff Directory |
| Fee revenue / Net surplus card | Fees And Expenses, Fees tab, this month |
| Expenses card | Fees And Expenses, Expenses tab, this month |
| Attendance today | Attendance, Students, all campuses |
| Open issues | Complaints And Feedback, Not Resolved |
| Ranking Inspect | That campus's view in Campus Selector |
| Top 5 / Needs Attention, View All (over 5 campuses) | Switches the 5 rows; View All opens Campus Selector |
| Show All / Show Less (syllabus, over 5 campuses) | All campuses or the 5 furthest behind |
| Org chart campus | Staff Directory filtered to it |

Graphs: school-wide monthly fee revenue and expenses and weekly attendance, each with the change and best / weakest campus.

### Campus Selector (`CampusSelectorView.tsx`)
- Directory: Export, **Add Campus** (`AddCampusDrawer`; then assign its School Admin from Staff Directory), search, performance and status filters, Reset. Row or **Explore** opens the campus view.
- Campus view: campus switch, term select, **Edit Campus Info** (drawer, incl. voucher bank account), **Manage Staff** (Staff Directory filtered).
- Six cards, each opening a page with that campus chosen: Students, Staff Directory, Fees, Expenses, Attendance, Results.

### Staff Directory (`StaffDirectoryView.tsx`)
| Click | Result |
|---|---|
| Role tabs, search, campus | Filter the per-campus lists (cards stay school-wide) |
| Export | CSV of the filtered rows |
| Add Staff Member (page head, the only add button in database mode) / Assign School Admin | Staff drawer; after saving, a drawer with login page, email, temporary password |
| Edit | Same drawer; role fixed; a teacher with classes cannot change campus |
| Salary | `AccountantPayDrawer`: set salary, Approve a draft payslip, Mark Paid (asks first) |
| Replace (School Admin row) | Promote existing staff or add a new admin |
| Delete | Confirm, then Undo for 10 s; the last School Admin of a campus is refused |

Teacher assignment: class plus ticked subjects (`TeachingPicker.tsx`, `lib/services/teaching.ts`); directory label only.

### Students (`CampusPageView.tsx`, `LiveStudentsBody`)
Search name or roll number, class filter with counts, campus filter. Columns Student + roll number, Class (All Classes only), Guardian. Loading, error and no-student states keep the campus filter.

### Fees And Expenses (`FinanceSummaryView.tsx`)
Tabs Fees / Expenses; month, campus, (Expenses: type) filters; **Reset** appears after a change. View only.
- Fees: fee revenue, pending fees, net surplus (minus expenses and approved / paid payroll); graph per campus with collection % above.
- Expenses: total, running costs, one-time purchases; graph by campus; expense records.

### Attendance (`AttendanceLive.tsx`, `/owner/ops`)
Tabs Students / Staff, date, campus; **Export** follows everything chosen. View only.
- Students, all campuses: cards and one row per campus (click to choose it).
- Students, one campus: class chips, cards, search, status filter; that day and this month per student.
- Staff: role chips, cards, search, status filter; that day's mark and remark.

Figure rules: a one-time purchase belongs to the date picked when the School Admin records it (stored in `assets.created_at`); Pending expenses count in totals and net surplus; fee rate is of the chosen month; a money graph with nothing to show says "No figures recorded yet"; the campus view term list holds only terms with marks (latest first chosen); weekly school attendance is present and late over all marks; attendance counts the current session.

### Results (`CampusResultsView.tsx`)
Changing campus keeps the chosen tab.

| Tab | Filters | Shows |
|---|---|---|
| Exams | class, term, campus | Overall average, pass rate, strongest subject, needs support; bar graph (by class, or by subject for one class); grade pie; Student Results with search |
| Tests | class, type, campus | Same as Exams, by test type |
| Meetings | class, status, campus | Count cards and meeting list; **Join** on online meetings with a link |

**View** on a student: every subject across all terms or types. A chosen class also lists unmarked students as "Not marked". Pass mark 40. Pass rate = students who passed every subject; lowest grade is E. Tabs follow the campus features.
Sources: `GET /api/executive/campus-detail` (`exam_marks`, `tests`, `test_marks`, `platform_settings` `ptms:<school>:<campus>`, no student ids).

### Complaints And Feedback (`ComplaintsFeedbackView.tsx`)
- Line under "Open" (this page, campus page, bell): `openNote()` in `executiveCampus.ts`; an Open issue that already has a reply reads "Replied, not yet resolved".
Type tabs, status and campus filters; cards Total / Open / In review / Resolved (follow type and campus); search. Row or **View**: drawer with status and response (max 2000; Resolved needs one). The bell and Overview open it pre-filtered (`ui.cf*`).

### Alumni (`OwnerAlumniView.tsx`)
Tabs All / Passed Out / Left School, session and campus filters, cards, search, **Export**. View only; promotion and Move Back belong to the School Admin.

### Announcements (`NoticesPtmView.tsx`)
**New Announcement** (title, message, all campuses or one, audience). Tabs All / Published / Upcoming, campus filter, search. In-app only: they appear in the Teacher, Accountant and Parent bell.

### How To Use, Account Settings
How To Use: School Owner guides only, no editing. Account Settings: picture, name, phone (email read only); school name, logo, accent colour (feed the school's login page); Logout.

### Rules
- View only for teaching data: no Add Expense, no attendance marking. The Owner adds campuses and manages every staff member.
- Test marks are entered by the teacher (Tests And Exams > **Marks**, `design/TestMarksDrawer.tsx`, `api/teacher/test-marks`).
- One-campus schools see every page whatever Multi-Campus Oversight says.
- Figures load before pages show (`ExecutiveFeatureGuard`; "Could Not Load The Figures" with Try Again).
- A 401 shows "Your session ended" and signs out. A failed save shows "Could not save to the server." and reloads.
- Migrations to apply before deploying: `202612160001`, `202612180003`, `202612320001`, `202612330001`.
- Trap: `qa-db.cjs restore` on the local DB signs out anyone testing and erases what they created.

## Architecture (user-approved 2026-12-10)
- **Shared shell**: `components/design/DesignShell.tsx` holds `ROLE_SHELL = { superadmin: useSuperAdminShell, group: useExecutiveShell }`. Each entry is a hook that returns a `ShellConfig` (= `ShellFrameProps` without children). `components/design/ShellFrame.tsx` renders the generic DOM (topbar, sidebar, `nav-ind`, bell, profile menu, bnav, toasts host, ticker slot, banner slot, `body.is-locked`) and runs the same auth/role guard as `AppShell`. A new role only adds a config hook. The SA DOM was proven byte-identical to the pre-refactor baseline with `strict.cjs`.
- `ShellFrame` `appOnlyNavIds`: app-only nav items are skipped when numbering the design tile tones (`tn-i`), so design items keep their design tones.
- **CSS**: `executive/layout.tsx` imports the base `styles/design.css` (SA verbatim, never edited) and then `styles/design-executive.css`, which holds only the rules that differ in the EP design: `.sg-login-*`, `.toasts` z-index 150, the extra `@media` 960/640 rules (without the menu-width line that the later BUG-028 rule in the base replaces), grid `min-width:0`, and chart svg `max-width`.
- `PortalShell.tsx` `DESIGN_SHELL_PREFIXES = ["/super-admin", "/executive"]` bypasses the legacy `AppShell`.
- `QuickSearch.tsx` exports `QuickSearchBox({all})` (the `#cmdk` DOM and keys). SA's `QuickSearch` and the executive config both build items and pass them in.
- Kit `Stat` has a `noCount` prop. Design `countUpStats()` runs only on a page change, never on an in-page level change.

## Data sources
| Store | File | Holds |
|---|---|---|
| `useExecutive()` | `lib/services/executiveStore.tsx` | Seeded campuses, staff, notices, issues, ticker. `ui` (design global `ui`: `gpCampusOpen`, `gpCampus`, `gpCampusSub`, filters, `tkPaused`, `gsCampus`) + `setUi`. `sessionName`, `readNotifs`/`markNotifsRead`. Staff CRUD `addStaffMember` (prepends), `updateStaffMember`, `deleteStaffMember` → `{member,index}`, `restoreStaffMember`. `addNotice`, `updateIssue`, `updateCampusInfo` (overrides), `addExpense`. localStorage: `ilmchain_ex_campus_overrides_v1`, `ilmchain_ex_expenses_v1` (plus the existing staff/notices keys). |
| `useGpCampuses()` | same file | `{C, V, sfeat, cfeat}` — design `C` (campus list built from `useAuth().activeSchool.campuses`) and `V` (per-campus view), plus school and campus feature gates. |
| View model | `lib/services/executiveCampus.ts` | `CAMPUS_SEEDS` (code, area, email, phone, opened, sections, weekly attendance, results, tests, expenses, PTMs per campus), `buildGpCampus`, `campusView`, `campusScore` (att / fee / acad / open → score, standing, pill class, bar colour), `cvRate`, `cvOpen`, `cvToday`, `gpGrade`, `CTONE`, `OPEX_CATS`, `CAPEX_CATS`. |
| `useAuth()` | `components/auth/AuthProvider.tsx` | session, active school and campuses, `signOut`. |
| Markup | `lib/design/markup.ts` | `crestSVG(size)`, `ACCENT_PRESETS`, `DEFAULT_ACCENT` (raw hex stays outside `src/components`). |

Formulas: December fees = app billed/collected. Term attendance = app `attendancePct`. Overdue students = round(overdue PKR ÷ (billed ÷ students)). Complaints come from app issues. Staff counts come from the store.

## Mock (design) mode

### Shell (`components/executive/executiveShellConfig.tsx`)
| Element | Behaviour |
|---|---|
| Sidebar | Design NAV.group order: Overview, Campuses, Staff, Revenue And Expenses, Attendance And Issues, **Complaints And Feedback (app-only, user-approved)**, Announcements, How To Use. Feature-gated (`campuses`, `complaints`, `guides`). A side note lists hidden modules ("N page(s) hidden — … turned off by the platform admin."). Tenant pill: crest, school name, "{n} Campuses · Session {session}", globe `ilmchain.com/{slug}`. |
| Bell | Per campus: open complaints (inbox, t-red) and unmarked sections (check, t-amber), max 6. A click sets `ui.gpCampus` and goes to `/owner/campuses` (it lands on L1, as in the design, because `gpCampusOpen` is not set). Read / Mark All Read (toast "All notifications marked as read."), empty "You’re all caught up.". |
| Ticker | `SCHOOL_TICKER_EVENTS`; duration max(28, n×9)s; the pause/play `tk-btn` toggles `ui.tkPaused`. |
| Banner | Grace / Locked (school status). "Open billing" shows the info toast "Billing is managed by Ilmchain" (the design switches to the SA role instead; intentional). Locked → `body.is-locked`, and `useGuard()` blocks writes with the toast "Action blocked — read-only lockout". |
| Bottom nav | Overview, Campuses, Staff + More. |
| Ctrl/Cmd+K | Pages, 4 actions, campuses. |
| Profile | Account Settings → `/owner/settings`; Logout. |
| Extras | Staff form drawer (quick action "Add staff"). |

### Overview (`executive/ExecutiveOverview.tsx`, design `gp-overview`)
- Page head: greeting, crumbs, greet-date (week of session from `DEFAULT_SESSION`), no Export button (owner, 2026-12-28; export is on Campus Selector); Attendance Today counts current students only, not someone who passed out or left that day, session select (toast), **New Announcement** → `NewAnnouncementModal`.
- 8 clickable stats: campuses / students / staff / complaints count up; each links to the related page. Fee revenue opens Fees And Expenses on the Fees tab, expenses on the Expenses tab, Attendance today opens Attendance And Issues on the Students tab, Open issues opens it on the Issues tab with status "open" and other issue filters cleared (`ui.gpFinView`, `ui.gpOpsView`).
- `gp-charts` grid-3: fee colChart, attendance `gp-bars` (tooltips), stacked expense colChart.
- Performance Ranking table: **Inspect** → sets `ui` to that campus at L2 → `/owner/campuses`.
- Org chart: a campus node sets `ui.gsCampus` and goes to `/owner/staff`.
- The design's unreturned `cmp`/`cards` blocks are intentionally not ported (the final definition does not render them).

### Campuses (`executive/CampusSelectorView.tsx`, design `gp-campus`)
| Level | Content / buttons |
|---|---|
| L1 directory | Head "Campuses Directory" + Export. No stat cards (owner, 2026-12-16: they repeated Overview and the Performance filter). Table with search, performance + status selects, Reset. A row click or **Explore →** opens L2. |
| L2 campus | Top bar: ← All Campuses, campus switch select, term select, standing pill. `gp-hero`: Edit Campus Info → `EditCampusModal`, Add Staff → `StaffFormDrawer`, Manage Staff → L3 staff. 6 stat buttons → L3 subs. Charts: revenue vs expenses (Oct/Nov/Dec ×0.84/0.92/1 and ×0.88/0.95/1), weekly attendance line (target 90). |
| L3 subs | Sub bar: ← Back To {campus} Overview, All Campuses, sub buttons (active = `btn-primary`). Head `{campus} · {title}` + Export. `#gp-body`: **students** (class progress + student table, design non-live formula), **staff** (search, role filter, Add Staff, inline role select → toast "Staff role updated.", Edit → drawer, Delete → `StaffDeleteModal` with Undo), **fees** (month filter ×1/0.92/0.85 + billed/collected chart and table), **expenses** (Add Expense → `AddExpenseModal`, OpEx/CapEx segx), **attendance** (stats, weekly line, week table, diary + Zoom/Meet tables), **results** (subjects, tests, PTMs, complaints segx). Feature-off campuses show an EmptyState. |

### Staff Directory (`executive/StaffDirectoryView.tsx`, design `gp-staff` + `gsBlocks()`)
- Database mode order (owner, 2026-12-29): head, stat cards, role pills + search + campus, campus tables. Rows have no Replace button: the Campus Admin's Edit drawer has **Replace Campus Admin**.
- Head: **Export** (single option → downloads `staff-directory-all-campuses.csv` directly, like design `openExport`), **Add Staff Member** → `StaffFormDrawer` (campus = filter campus or first).
- Stats: Total staff / Teachers / Accountants tween (`gs-all`, `gs-t`, `gs-a`); Campus admins `covered/total`.
- No School Admins card strip (owner, 2026-12-16). **Replace** is an action on the campus's School Admin row → `useReplaceCheck` (demo admin login → info toast) → `ReplaceAdminModal` (promote existing / add new person, previous admin stays as Teacher/Accountant or is removed; toast "Campus Admin replaced"). A campus with no admin shows **Assign School Admin** in its table block head (drawer preset role).
- Filter bar (`gs-bar`): search (`ui.gsQ`), campus select (`ui.gsCampus`, also set by the overview org chart), role segx (`ui.gsRole`). Per-campus tables sorted admin → accountant → teacher, then name. Edit / Delete (`useStaffDeleteCheck` → `StaffDeleteModal` + Undo).
- `RoleBadge` (gpKit) shows "Campus Admin" for the app role value "School Admin" (design badge text).

### Fees And Expenses (`executive/FinanceSummaryView.tsx`, design `gp-finance`)
- Head: the only **Add Expense** → `AddExpenseModal` (default campus = campus filter), Back To Overview → `/owner`. No Export (design has none).
- Two tabs (owner, 2026-12-16), `ui.gpFinView`. Shared filter card: month (`ui.gpFinMon`; multiplier 1 / 0.92 Nov / 0.85 older), campus, Reset; expense type select on the Expenses tab only.
- **Fees:** stats fee revenue, Pending fees, Net surplus (ignores the type filter), billed vs collected chart, Campus Fee Collection Summary for the selected month (**Inspect Campus** → gp-campus L2).
- **Expenses:** stats total, Running costs, One-time purchases, stacked chart by campus, all expense records for the month (global 20-row pagination).
- The design's defaulters sample was removed (hardcoded fake students).
- Wording: stored types `OpEx` / `CapEx` are displayed as "Running costs" and "One-time purchases" everywhere in Executive and School Admin UI.

### Attendance And Issues (`executive/OperationsAttendanceView.tsx`, design `gp-ops`)
- Head: Back To Overview. Three tabs (owner, 2026-12-16), `ui.gpOpsView`: **Students** (Attendance today, term attendance bars with 90% target), **Staff** (staff stat, daily register with date/role filters, marking, Export CSV), **Issues** (Open/Resolved stats, stacked chart, Issues Center).
- Issues Center: tabs All / Students-Parents / Staff-Teachers / To Executive (`ui.gpOpsTab`; first complaint per campus = "To Executive", as design), search, campus + status selects, Reset. Row or button → `IssueDetailDrawer` (status + Executive response + email checkbox; empty reply → error toast; saved reply shows under the issue and the button becomes "View / Reply"). Replies are stored as the issue `response` (shared with the Complaints page).

### Complaints And Feedback (`executive/ComplaintsFeedbackView.tsx`, app-only, user-approved)
- Not in the locked design: built only from kit + gpKit in the design page grammar. Keeps app logic: type segx (`ui.cfType`), campus select (`ui.cfCamp`), table Type / Subject / Reporter / Date / Status / Open, drawer with status + response → `updateIssue`, toast "Updated issue status to X.".

### Announcements (`executive/NoticesPtmView.tsx`, design `gp-notices`)
- Head: **New Announcement** → `NewAnnouncementModal` (writes `addNotice`). Stats: Announcements, All-campus broadcasts, Email alerts sent.
- Table from store notices (date desc): scope + audience, title + summary, "Email Sent" pill (app notices are always emailed), status Upcoming (date after `DEMO_TODAY`) / Published. Scope filter `ui.gpNotScope` (All Scopes / All Campuses Only / each campus name).

### How To Use (`executive/ExecutiveGuidesView.tsx`, design `guidesPage()` for group)
- Reuses `super-admin/SuperAdminGuidesView` with `viewer="group"` and a `GpHead` head: only group guides (`useShell().guides`), no role tabs, no Add / Edit / Remove (design `guideMgr()`), empty text "Try another topic.", player button "Open {module}" → module page. SA renders the same component with defaults (DOM unchanged).

### Account Settings (`executive/ExecutiveAccountView.tsx`, design `account-settings` with `canBrand`)
- Personal Profile: upload/remove picture (compressed), name, phone, email (read-only: sign-in identity) → **Save Changes** (`updateProfileSelf`, toast "Account settings saved."); Cancel / Back To Overview → `/owner`. A picture is an uploaded PNG, JPEG or WebP only; links are refused by the API and the database (all roles, 2026-12-31).
- School Logo And Portal Accent Color: upload logo (`school-logo` compression) / Reset To Crest → `updateSchoolState(logoUrl)`; 4 presets + custom picker → `updateSchoolState(accentColor)` and `--school-accent` (feeds the branded `/<slug>/login`); hex values in `lib/design/markup.ts` `ACCENT_PRESETS`. Logout box → `signOut()`; shows `ilmchain.com/<slug>/login`.

Overlays live in `executive/ExecutiveOverlays.tsx`. Shared bits (`GpStat` icon/tone map, `GpHead`, `ExportBtn`, `GpBadge`, `Person`, `Segx`, `pf` pluralFix, `amp` titleFix) live in `executive/gpKit.tsx`.

## Troubleshooting map
| Symptom | Look at |
|---|---|
| Executive page shows legacy AppShell | `PortalShell.tsx` `DESIGN_SHELL_PREFIXES`. |
| Shell change affected SA | `ShellFrame.tsx` is shared — re-run `strict.cjs` (default role) and compare with the baseline. |
| Style off only for executive | `styles/design-executive.css` override (import order in `executive/layout.tsx`). |
| Wrong nav tile colour | `appOnlyNavIds` in `executiveShellConfig.tsx`. |
| Campus level resets / wrong campus | `ui.gpCampusOpen/gpCampus/gpCampusSub` in `executiveStore.tsx`; `onNav` resets the level for gp-campus. |
| Stats count up on level change | `noCount` gate in `CampusSelectorView.tsx`. |
| Write allowed while Locked | `useGuard()` in `ExecutiveOverlays.tsx`. |
| Campus numbers odd | `executiveCampus.ts` `campusView` / `CAMPUS_SEEDS`. |

## 2026-12-26 (found in School Admin QA)
- Syllabus progress (campus rows and overall) is covered topics over total topics, the same as the School Admin figure (`ScheduleStore.coverage`).
- Open: Campus Results still shows "Passed" for a student with marks in only some subjects; School Admin shows "Incomplete".

- 2026-12-30: Staff Directory says "School Admin" instead of the design's "principal".

## Fixes 2026-12-30

- Staff Directory Assignment shows the classes the person is class teacher of (current session), else the stored assignment (`api/executive/staff`).
- Results > Exams: marks for only some of the class's subjects show "Incomplete" and are left out of pass rate and grades (`classSubjects` from `api/executive/campus-detail`).

- Net Surplus (2027-01-01, database mode): fee money received in the month (payment date) minus expenses of that month and salaries paid in it (by payment date). Fee Revenue stays by voucher month.
