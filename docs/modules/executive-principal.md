# School Owner Module — Knowledge Base

Status: **ALL PAGES PORTED**; pre-production QA run 1 (2026-12-16) findings fixed locally, see `docs/progress/qa-executive-run1.md`. Data is dummy app data by user decision (layout-only parity; 08 Dec date and seeds kept). Handoff: `docs/progress/executive-principal.md`.
Design: `design-preview/executive-principal-locked.html` (role `group`, `ui.page.group`). Final `P['…']` definitions are the spec.
Routes: `/owner` (gp-overview), `/owner/campuses` (gp-campus), `/owner/staff` (gp-staff), `/owner/finance` (gp-finance), `/owner/ops` (gp-ops), `/owner/complaints` (app-only). `/owner/notices` (gp-notices), `/owner/guides` (gp-guides), `/owner/settings` (account-settings).
Login: `/beacons/login` → `principal@beacons.edu` / `Beacons@2026`.
Demo "today": `DEMO_TODAY` (2026-12-08). The design uses 2026-12-04 (open question for the user).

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

## Shell (`components/executive/executiveShellConfig.tsx`)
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

## Overview (`executive/ExecutiveOverview.tsx`, design `gp-overview`)
- Page head: greeting, crumbs, greet-date (week of session from `DEFAULT_SESSION`), **Export** → `ExportCampusesModal`, session select (toast), **New Announcement** → `NewAnnouncementModal`.
- 8 clickable stats: campuses / students / staff / complaints count up; each links to the related page. Fee revenue opens Fees And Expenses on the Fees tab, expenses on the Expenses tab, Attendance today opens Attendance And Issues on the Students tab, Open issues opens it on the Issues tab with status "open" and other issue filters cleared (`ui.gpFinView`, `ui.gpOpsView`).
- `gp-charts` grid-3: fee colChart, attendance `gp-bars` (tooltips), stacked expense colChart.
- Performance Ranking table: **Inspect** → sets `ui` to that campus at L2 → `/owner/campuses`.
- Org chart: a campus node sets `ui.gsCampus` and goes to `/owner/staff`.
- The design's unreturned `cmp`/`cards` blocks are intentionally not ported (the final definition does not render them).

## Campuses (`executive/CampusSelectorView.tsx`, design `gp-campus`)
| Level | Content / buttons |
|---|---|
| L1 directory | Head "Campuses Directory" + Export. No stat cards (owner, 2026-12-16: they repeated Overview and the Performance filter). Table with search, performance + status selects, Reset. A row click or **Explore →** opens L2. |
| L2 campus | Top bar: ← All Campuses, campus switch select, term select, standing pill. `gp-hero`: Edit Campus Info → `EditCampusModal`, Add Staff → `StaffFormDrawer`, Manage Staff → L3 staff. 6 stat buttons → L3 subs. Charts: revenue vs expenses (Oct/Nov/Dec ×0.84/0.92/1 and ×0.88/0.95/1), weekly attendance line (target 90). |
| L3 subs | Sub bar: ← Back To {campus} Overview, All Campuses, sub buttons (active = `btn-primary`). Head `{campus} · {title}` + Export. `#gp-body`: **students** (class progress + student table, design non-live formula), **staff** (search, role filter, Add Staff, inline role select → toast "Staff role updated.", Edit → drawer, Delete → `StaffDeleteModal` with Undo), **fees** (month filter ×1/0.92/0.85 + billed/collected chart and table), **expenses** (Add Expense → `AddExpenseModal`, OpEx/CapEx segx), **attendance** (stats, weekly line, week table, diary + Zoom/Meet tables), **results** (subjects, tests, PTMs, complaints segx). Feature-off campuses show an EmptyState. |

## Staff Directory (`executive/StaffDirectoryView.tsx`, design `gp-staff` + `gsBlocks()`)
- Head: **Export** (single option → downloads `staff-directory-all-campuses.csv` directly, like design `openExport`), **Add Staff Member** → `StaffFormDrawer` (campus = filter campus or first).
- Stats: Total staff / Teachers / Accountants tween (`gs-all`, `gs-t`, `gs-a`); Campus admins `covered/total`.
- No School Admins card strip (owner, 2026-12-16). **Replace** is an action on the campus's School Admin row → `useReplaceCheck` (demo admin login → info toast) → `ReplaceAdminModal` (promote existing / add new person, previous admin stays as Teacher/Accountant or is removed; toast "Campus Admin replaced"). A campus with no admin shows **Assign School Admin** in its table block head (drawer preset role).
- Filter bar (`gs-bar`): search (`ui.gsQ`), campus select (`ui.gsCampus`, also set by the overview org chart), role segx (`ui.gsRole`). Per-campus tables sorted admin → accountant → teacher, then name. Edit / Delete (`useStaffDeleteCheck` → `StaffDeleteModal` + Undo).
- `RoleBadge` (gpKit) shows "Campus Admin" for the app role value "School Admin" (design badge text).

## Fees And Expenses (`executive/FinanceSummaryView.tsx`, design `gp-finance`)
- Head: the only **Add Expense** → `AddExpenseModal` (default campus = campus filter), Back To Overview → `/owner`. No Export (design has none).
- Two tabs (owner, 2026-12-16), `ui.gpFinView`. Shared filter card: month (`ui.gpFinMon`; multiplier 1 / 0.92 Nov / 0.85 older), campus, Reset; expense type select on the Expenses tab only.
- **Fees:** stats fee revenue, Pending fees, Net surplus (ignores the type filter), billed vs collected chart, Campus Fee Collection Summary for the selected month (**Inspect Campus** → gp-campus L2).
- **Expenses:** stats total, Running costs, One-time purchases, stacked chart by campus, all expense records for the month (global 20-row pagination).
- The design's defaulters sample was removed (hardcoded fake students).
- Wording: stored types `OpEx` / `CapEx` are displayed as "Running costs" and "One-time purchases" everywhere in Executive and School Admin UI.

## Attendance And Issues (`executive/OperationsAttendanceView.tsx`, design `gp-ops`)
- Head: Back To Overview. Three tabs (owner, 2026-12-16), `ui.gpOpsView`: **Students** (Attendance today, term attendance bars with 90% target), **Staff** (staff stat, daily register with date/role filters, marking, Export CSV), **Issues** (Open/Resolved stats, stacked chart, Issues Center).
- Issues Center: tabs All / Students-Parents / Staff-Teachers / To Executive (`ui.gpOpsTab`; first complaint per campus = "To Executive", as design), search, campus + status selects, Reset. Row or button → `IssueDetailDrawer` (status + Executive response + email checkbox; empty reply → error toast; saved reply shows under the issue and the button becomes "View / Reply"). Replies are stored as the issue `response` (shared with the Complaints page).

## Complaints And Feedback (`executive/ComplaintsFeedbackView.tsx`, app-only, user-approved)
- Not in the locked design: built only from kit + gpKit in the design page grammar. Keeps app logic: type segx (`ui.cfType`), campus select (`ui.cfCamp`), table Type / Subject / Reporter / Date / Status / Open, drawer with status + response → `updateIssue`, toast "Updated issue status to X.".

## Announcements (`executive/NoticesPtmView.tsx`, design `gp-notices`)
- Head: **New Announcement** → `NewAnnouncementModal` (writes `addNotice`). Stats: Announcements, All-campus broadcasts, Email alerts sent.
- Table from store notices (date desc): scope + audience, title + summary, "Email Sent" pill (app notices are always emailed), status Upcoming (date after `DEMO_TODAY`) / Published. Scope filter `ui.gpNotScope` (All Scopes / All Campuses Only / each campus name).

## How To Use (`executive/ExecutiveGuidesView.tsx`, design `guidesPage()` for group)
- Reuses `super-admin/SuperAdminGuidesView` with `viewer="group"` and a `GpHead` head: only group guides (`useShell().guides`), no role tabs, no Add / Edit / Remove (design `guideMgr()`), empty text "Try another topic.", player button "Open {module}" → module page. SA renders the same component with defaults (DOM unchanged).

## Account Settings (`executive/ExecutiveAccountView.tsx`, design `account-settings` with `canBrand`)
- Personal Profile: upload/remove picture (compressed), name, phone, email (read-only: sign-in identity) → **Save Changes** (`updateProfileSelf`, toast "Account settings saved."); Cancel / Back To Overview → `/owner`.
- School Logo And Portal Accent Color: upload logo (`school-logo` compression) / Reset To Crest → `updateSchoolState(logoUrl)`; 4 presets + custom picker → `updateSchoolState(accentColor)` and `--school-accent` (feeds the branded `/<slug>/login`); hex values in `lib/design/markup.ts` `ACCENT_PRESETS`. Logout box → `signOut()`; shows `ilmchain.com/<slug>/login`.

Overlays live in `executive/ExecutiveOverlays.tsx`. Shared bits (`GpStat` icon/tone map, `GpHead`, `ExportBtn`, `GpBadge`, `Person`, `Segx`, `pf` pluralFix, `amp` titleFix) live in `executive/gpKit.tsx`.

## Known gaps / decisions
- **App-only (user, 2026-12-11):** "New Announcement" button removed from Overview and Campuses page heads (redundant) — only on Announcements (`NoticesPtmView.tsx`). Smoke cases updated (`smoke-group.cjs`); `TARGET=design` will fail those 2 steps by design.
- **App-only (user, 2026-12-11), ALL roles:** every modal opens as the right-side drawer (same DOM, style and animation as Add School). `kit.tsx` `ModalAsDrawerContext` (default `true`) → `DesignModal` renders `DesignDrawer`; the design's centre modal (`CentreModal`) only renders inside `<ModalAsDrawerContext.Provider value={false}>`. QA: smoke selectors use `:is(.modal,.drawer).open`; overlaydiff2 modal cases show `modal`/`m-*` vs `drawer`/`d-*` class diffs — expected, not GAP.
- **Approved app-only page**: Complaints And Feedback (`/owner/complaints`) is kept in the sidebar after Attendance And Issues (user, 2026-12-10).
- DATA differences (allowed): app campus names ("Campus 1 — DHA"), app student/fee/attendance numbers, seeded code/area/email/phone/opened/sections/weekly/results/tests/expenses/PTMs. Short chart labels strip "Campus N — ". Staff role value is "School Admin" (design "Campus Admin"; the label is the same). The students sub uses the design's non-live formula for every campus (the app has no per-class data in the executive store).
- Campus-info edits are stored as executive overrides, not written back to AuthProvider schools.
- Greet-date week/term comes from the app session config ("Week 19 of 43 · Term 2" vs design "Week 18 of 48 · Mid-Term").
- "Open billing" banner button → toast (no role switch in the app).
- CSV exports are plain `.csv`.
- No SMS wording (project rule).
- The old app Finance page CSV/PDF export buttons were dropped (design gp-finance has no export).
- Account settings email is read-only (design allows editing; the app's sign-in email is the identity, same decision as SA).

## Final sign-off (2026-12-11) — DONE
- QA rounds 1–3 (layout only): strict 0 structural GAP on 7 gp pages + campus explore + 6 subs + account settings; overlays 15/15 0 structural; anim match; 375px geometry identical; SA strict byte-identical, SA overlays 0, SA anim match.
- Last 2 GAPs fixed: "Report exported" toast after Export Campus Data modal (`ExecutiveOverlays.tsx` `go()`) and Staff Directory Export (`StaffDirectoryView.tsx` `exportStaff`).
- `ROLE=group node scripts/design-qa/smoke.cjs` → 74/74 OK. Only console error: `/favicon.ico` 404 (app-wide, no favicon file; not executive).
- `npm run typecheck`, `npm run lint:tokens` clean; `NODE_ENV=production next build` exit 0 (built in an isolated copy because a dev server was running).
- Rule from user (2026-12-11): data is dummy — never change it; only layout matters.

## Verification (round 1, dev self-check)
- `strict.cjs` default role: all SA `*-a.txt` byte-identical to the pre-refactor baseline.
- `ROLE=group strict.cjs` gp-overview / gp-campus: content, topbar and ticker diffs are all DATA. The sidebar diff is the tenant slug plus the approved Complaints item.
- L2 and the 6 L3 subs diffed against the design (text stripped): structure differs only in row counts / pill tone (DATA).
- Click-through smoke (exports, modals, drawer, delete modal, level navigation, mobile 375px no horizontal scroll): no page errors.
- `npm run typecheck`, `npm run lint:tokens` clean.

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


## Backend wiring (Supabase mode, 2026-12-12)
Flag `NEXT_PUBLIC_BACKEND=supabase`. `executiveStore.tsx` hydrates staff/notices/issues from `/api/executive/{staff,notices,issues}` via `lib/services/executiveApi.ts` and writes through (optimistic, rollback by resync). Mock mode still uses localStorage. Added expenses go through `/api/executive/expenses`, campus figures come from `/api/executive/overview`, campus info and session name persist via `/api/ui-state`. Staff attendance is still browser-only. Check: `node --env-file=.env.local scripts/qa-knowledge/supabase-executive-check.cjs` (dev server :3011, see `docs/progress/backend.md`). Troubleshooting: error toast "Could not save to the server." = API error, store resyncs to DB truth.

## 2026-12-15
Month labels and filters follow `getAppToday()` (`lib/config/months.ts`). Campus figures are live (`campusStats`). Campus info and session name persist via `/api/ui-state`. Multi-Campus is on for every new school.

## Live-mode behaviour (2026-12-16, after QA run 1)
- One-campus schools see every page regardless of the Multi-Campus Oversight switch (`lib/supabase/schoolFeatures.ts` `featureOn`). Multi-campus schools are still gated by it.
- Campus sub-pages Students and Attendance (diary, online classes) read `/api/executive/campus-detail`. `CAMPUS_SEEDS` is mock-only. Without marks, the campus score is 50% attendance + 50% fee collection.
- Staff: On Leave is `profiles.on_leave` (login keeps working); `is_active` means access. Sign-in email is read-only in Edit. Delete suspends, then removes after 10s unless Undo is pressed. Replace Campus Admin is sequential (`replaceCampusAdmin`); the temporary password drawer is `StaffCredentialsDrawer` in the shell.
- Staff attendance is stored in `staff_attendance` (shared by Executive, School Admin, Accountant payroll).
- Announcements target a campus by id and also appear in the Teacher, Accountant and Parent bell (`/api/notices`).
- "To Executive" tag and tab exist only in the mock demo.

## Staff form and Manage Staff (owner, 2026-12-16)
- Add Staff has no Status field (new staff are Active); Edit Staff keeps Status for On Leave.
- Add Staff waits for the server in Supabase mode: success toast and drawer close only after the account is stored; a failure is shown in the form.
- A 401 from any Executive API call shows one "Your session ended" message and signs the user out to their own login page (`SessionEndedError` in `executiveApi.ts`, `failed()` in `executiveStore.tsx`).
- Campus page "Manage Staff" opens `/owner/staff` filtered to that campus (design opens the campus staff sub-page; owner changed the flow). The "Campus staff" stat card still opens the sub-page.
- Trap: `qa-db.cjs restore` on the local DB signs out anyone testing on :3011 and erases what they created since the snapshot.

## 2026-12-17: School Name field (owner decision)
Account Settings > School Logo card has a School Name field with its own Save button (Supabase mode, role `group` only; `ExecutiveAccountView.tsx`, `PATCH /api/admin/branding`). School Admins cannot rename the school.

## Accountant salary and payslips (2026-12-17, database mode only)
Staff Directory shows a **Salary** button on accountant rows. It opens `AccountantPayDrawer`: set that accountant's salary, Approve a Draft payslip, Mark Paid an Approved one (confirmation first). API `/api/executive/accountant-pay`, database functions from migration `202612180003`. Not rendered in mock mode.

## Principal is a monitoring role (user, 2026-12-17; Supabase mode, mock mode keeps the design)

- View only: teachers and accountants, staff attendance registers, expenses. No Add Staff, Add Expense or attendance marking in the Principal portal.
- Principal still: adds a campus (**Add Campus** on Campuses Directory, `executive/AddCampusDrawer.tsx`), edits campuses, adds / edits / replaces / deletes School Admins, handles the accountant's salary and payslip, replies to complaints, sends announcements, edits settings.
- API: `executive/staff` POST/PATCH/DELETE limit role `group` to School Admins; `executive/expenses` POST and `admin/staff-attendance` POST refuse `group`.
- Campus overview cards open the matching sidebar page with that campus preselected in its filter: staff, fees, expenses, attendance, issues (Students stays in the campus view).
- Campus figures (Supabase mode): class count comes from `classes_sections` (`classesCount` in `/api/executive/overview`). `campusScore` scores only recorded components; a campus with no attendance, fees or results shows "No data yet" and ranks last.
- After a refresh, pages wait for `activeSchool` (`ExecutiveFeatureGuard` shows "Loading…", no "pages hidden" side note) so feature switches are not read as off while loading.

## Alumni (app-only, Supabase mode, 2026-12-17)

- The Principal has no promotion page or approval step (owner, 2026-12-17); promotion belongs to the School Admin.
- `/owner/alumni`: passed-out and left students across all campuses.
- The session label comes from the school's default `academic_sessions` row (`useLiveSessionName`); the Overview session menu lists only that session once it differs from the design's three.

## Bell notification targets (user, 2026-12-17)

Clicking a bell item opens what it is about:

- Open complaints: `/owner/ops`, Issues tab, that campus, open only.
- Sections not marked: `/owner/ops`, Students tab, that campus.

## Syllabus progress (added 2026-12-18)
Overview card `SyllabusProgressCard`: per-campus completion (unweighted mean of class %), Term 2, gated by `sfeat("syllabus")`. Read-only; no nav item.

## Renamed to School Owner (2026-12-18)
The role is shown as **School Owner** everywhere (login role chip, breadcrumbs, sidebar group, drawers, plans, How To Use, assistant text, marketing page). Only the label changed: db role `group`, `/owner/*` routes and the `Executive*` code names are unchanged. See `docs/KNOWN_ISSUES.md`.


## Launch accuracy fixes (2026-12-18, branch `fix/launch-accuracy`, QA `docs/qa-launch-2026-12-18/report-owner.md`)
- Live counts gate (F1/F2/F3): `executiveStore` exposes `statsStatus` (`loading` / `ready` / `error`) and `reloadStats`. `apiFetchCampusStats` returns `partial` when the overview API answers `partial: true` or a non-empty `errors`. `ExecutiveFeatureGuard` holds Overview, Campuses, Finance, Ops and Staff behind a skeleton (`.gp-skel` in `design-fixes.css`) and then a "Could Not Load The Figures" card with Try Again; a partial answer never replaces the last good figures. Percentages use `pctOf` / `cvRate` / `cvToday` (clamped 0-100).
- Unmarked today (F4): `att.unmarked` = campus students minus marks today (live). Overview "N unmarked", bell item and campus tile "Students not marked" use it; mock keeps seeded sections.
- Publish / reply busy (F5): `addNotice` and `updateIssue` no longer wait for the full reload (`void syncFromDb()`), the notice shows at once; buttons show "Publishing…" / "Sending…" and are disabled. Issue response has `maxLength` 2000 and a counter (F11).
- Net Surplus (F6): collected minus expenses minus approved/paid payroll (`/api/executive/expenses` returns `payroll` per campus/month; store `payroll`). Overview and Finance subtitles list payroll as its own figure (live only).
- Pager (F7): `TablePagination` removes pagers whose table is gone. Open Issues split (F8): student/parent and staff counts both exclude Resolved.
- F10 ranking name min-width; F12 assignment that only repeats the role is shown as "—" (`executiveApi.ts`); F13 Custom Color chip aligned; F14 "CRUD" jargon removed (live); F15 student search placeholder "Search name or admission no." Doc drift: the Owner head has no Add Staff Member in live mode (it was already hidden; the Staff Directory section above is for the demo).
- Not fixed: F9 (server 500s, API owner), F13 toast Title Case (shared design `titleFix`), F14 "First Term" vs "Term 2" (data).

## Launch QA round 2 (2026-12-18)
- Results (live): `executiveStore.tsx` loads `/api/teacher/exam-marks?campusId=` per campus (`apiFetchCampusMarks`), `executiveCampus.ts` `summarizeMarks` gives subject averages of the latest term plus per-term average and pass rate (pass mark `passPct()`); shown on the campus Results sub-view (`ResultsBody` term table) and in the campus score. Campus cards (owner, 2026-12-25): every card opens a sidebar page with that campus filtered (`openCard`). App-only, database mode: `/owner/students` and `/owner/results` (`CampusPageView.tsx`, filter `ui.gpPageCamp`); mock keeps the campus sub-views. Campus diary and online classes currently have no page.
- Issue drawer (`ComplaintsFeedbackView.tsx`): response max 2000 with counter; Resolved needs a response. Settings: email column wider with title, Custom Color chip aligned. Campus staff title drops "CRUD" in live mode; term select adds Final Term.

## Campus Code removed (owner, 2026-12-25)
School Owner screens show no campus code: no badges, no Edit Campus field, no export column (differs from the locked design). `GpCampus.code` stays internal for mock sample ids. Super Admin Add Campus still has Short code (it makes the campus slug).

Overview ranking (owner, 2026-12-25): more than 5 campuses shows 5 rows with a Top 5 / Needs Attention switch and View All Campuses. Syllabus progress shows the 5 campuses furthest behind, with Show All (no switch).

Overview graphs (owner, 2026-12-25, database mode): school-wide monthly fees and expenses and weekly attendance with change and best/weakest campus (`OverviewTrends.tsx`); mock keeps the per-campus graphs. The overview API returns 6 months of fees.

Staff (owner, 2026-12-25, database mode): the School Owner adds, edits and deletes any staff member, sets salaries, approves and pays payslips (migration `202612320001`, apply before deploying). Role is fixed on Edit; a teacher with classes cannot change campus; the last School Admin of a campus cannot be deleted. Export follows the campus, role and search filters. Payslips are still generated by the campus accountant. This replaces the earlier "School Owner manages School Admins only" rule.

Assignment (owner, 2026-12-25, database mode): for a Teacher the Owner picks a class and ticks subjects (`TeachingPicker.tsx`, format in `lib/services/teaching.ts`, shared with School Admin). Other roles have no field. It is the directory label only; it does not change the timetable.

Students page (owner, 2026-12-25): class chips with counts filter one student list (Class column only under All; long lists use the shared page buttons) (search, 25 rows per step); replaces the class table and class dropdown.

Fees And Expenses (owner, 2026-12-25, database mode): charts use the card width (`FitChart`), tabs and filters share one bar, no Back To Overview button.

Issues (owner, 2026-12-25, database mode): `/owner/ops` is "Attendance" only; issues, complaints and feedback are one list on `/owner/complaints` (bell and Overview card open it). Results no longer repeats complaints.

Attendance (owner, 2026-12-25, database mode): `AttendanceLive.tsx` replaces the graphs with lists. Students: campus summary, then per student that day and the month so far (`/api/executive/attendance`). Staff: that day's status with role and status filters.

Fees tab (owner, 2026-12-25, database mode): the campus summary table is removed; the graph carries each campus's collection %. Students campus filter is the standard `select.input`.
Results page (owner, 2026-12-25, database mode): `executive/CampusResultsView.tsx`, tabs Exams / Tests / Meetings. Exams: class and term filters, Student Results table with search, View drawer (all terms). Marks, tests and meetings come from `GET /api/executive/campus-detail` (`tests` table, current session; `platform_settings` `ptms:<school>:<campus>`, no student ids).
Attendance: one Export in the page header, both tabs, follows the filters.
Page order, every School Owner page with filters (owner, 2026-12-25): heading; one bar (tabs left, filters right, campus last); cards; charts; list. Students are shown by roll number, not admission number. Test marks per student: table `test_marks` (migration `202612330001_test_marks.sql`), API `teacher/test-marks`, drawer `design/TestMarksDrawer.tsx`.
Alumni (`executive/OwnerAlumniView.tsx`) and Announcements (database mode) use the same page order.
