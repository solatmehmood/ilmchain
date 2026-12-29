# Ilmchain — Project Instructions

Multi-campus school SaaS. App lives in `web/` (Next.js 15 App Router, React 19, TypeScript, Tailwind for non-ported roles).
Backend: Supabase (`supabase/migrations`), API routes in `web/src/app/api/*`. Product spec: `ILMCHAIN_BIBLE.md`. Running log: `MEMORY.md`. Module workflows: `docs/modules/*.md`.

## Knowledge base (read before working — user wants full app knowledge, no minor detail missed)

`docs/README.md` indexes everything: `docs/ARCHITECTURE.md` (how the app works), `docs/WORKFLOW.md` (procedure, decisions, pitfalls),
`docs/QA_REGRESSION_GUIDE.md` (read before any QA: steps to follow for every role, what connects to what), `docs/QA_PLAYBOOK.md` (verification), `docs/KNOWN_ISSUES.md` (open items/traps), `docs/modules/<role>.md` (per role), `docs/progress/<role>.md` (handoff).
Any change that alters behaviour, shared code, decisions or QA method must update the matching doc in the same task.

## Skills index

`SKILLS.md` (repo root) lists every skill, reference skill doc and agent. Update it whenever a skill or agent is added, renamed or removed.
QA skills load `.claude/skills/_shared/app-knowledge.md`, `docs/modules/<role>.md` and UI baselines `docs/qa-specs/<role>/*.json` (`web/scripts/qa-knowledge/snapshot.cjs`, see `docs/qa-specs/README.md`).
Any approved UI change must re-baseline (`UPDATE=1`) and update the module doc in the same task.

## Golden rule: the locked design is the spec

`design-preview/*-locked.html` is the single source of truth for UI. Ports must be an **exact copy** —
same DOM tags, same class names, same icons, same text, same order, same animations, same behaviour.
"Close enough" is a failure. Never re-interpret a design in Tailwind.

Allowed differences only:
1. **Data** — app mock/store data instead of the design's seed data (user decision 2026-12-10).
2. **Preview-only chrome** — `#sg-preview-role-nav` select and "Switch role" quick-search entries are never ported.
3. **No SMS** wording anywhere (email + WhatsApp only).
4. App-only needs, each approved by the user (e.g. the Change Password card in every role's Account Settings).
5. **All modals open as the right-side drawer** in every role (user, 2026-12-11) — `kit.tsx` `ModalAsDrawerContext` default `true`; `DesignModal` renders `DesignDrawer`. Port design modals with `DesignModal`; never hand-build a centre modal. Exception (user, 2026-12-29): confirmation popups (Yes/No) appear in the centre; Add and Edit forms stay right-side drawers.
6. **Visual fixes over the design** live only in `web/src/styles/design-fixes.css` (imported last by every portal layout): school/person columns left-aligned (supersedes the earlier centre alignment, BUG-024), plan badge spacing, feature tile icon alignment, Peak High/Low pill, school tables fitted to laptop widths; tab bars that do not fit wrap, and tables that would scroll on laptops tighten (`lib/design/fit.ts`, run by `ShellFrame`, sets `data-wrap` / `data-tight`). Also app-only: Revenue graph covers 6 months. School Admin at 901-1320px (QA 2026-12-17): tables that still overflow tighten further (smaller text, no avatars, button icons or pill dots) and the test week grid narrows without its class-code chip. All roles, staging QA 2026-12-25: from 901px money in stat cards wraps instead of being cut off; at 901-1180px the Super Admin and School Owner phone and email fields stack (rule keyed on `#sg-prof-phone`, shared by profile forms).

7. User-approved (2026-12-16): at 641-900px the sidebar is a closed overlay drawer (all roles); SA Schools rows are cards at 901-1300px; SA campus drawer has no email, phone or status fields.

8. User-approved (2026-12-16), Executive declutter: no stat cards on Campus Selector, no School Admins strip on Staff Directory, tabs on Fees And Expenses and Attendance And Issues, no defaulters sample; OpEx/CapEx displayed as "Running costs" / "One-time purchases" (Executive + School Admin); Executive Add Staff has no Status field (Edit keeps it) and campus "Manage Staff" opens Staff Directory filtered to that campus. See `docs/modules/school-owner.md`.

9. School Admin in Supabase mode only (QA run 1 fixes, 2026-12-16; mock mode keeps the design): no "absence alerts sent to parents" clause on Attendance; Online Classes shows the stored attendee count only (no per-student log, log export, host join status or "auto-attendance" wording) and opens on the All tab; list pages show CSV + PDF without the design Export button (superseded: rule 17 and Export rule, one Export button, CSV only); database ids display as short references; no "asset tag will be assigned" line. A failed live sign-in shows its error inside the shared login card (all roles). See `docs/modules/school-admin.md`.
9. User-approved (2026-12-17): the profile menu's Logout subtitle reads "Sign out of <school name>" for every school role ("Ilmchain" for Super Admin), in the shared `design/ShellFrame.tsx`.

10. User-approved (2026-12-17), Supabase mode: only the School Owner renames the school (School Name field on Executive Account Settings; read-only in School Admin > Edit Profile).

11. User-approved (2026-12-17): "Test Schedule" is named "Tests And Exams" (Teacher, School Admin, Parent, feature name); test Type offers exam types plus "Other" (free text, saved in `tests.test_type`); Exam Marks and Report Card have a "Final Term"; Teacher Overview empty-state and To Do rows restyled in `design-fixes.css`.

12. User-approved (2026-12-17), app-only, Supabase mode: **Promotion** and **Alumni** pages. Teacher (class teacher) recommends Promote / Repeat at `/teacher/promotion`; each School Admin confirms their campus plan at `/admin/promotion` and, once every campus is confirmed, starts the new year. The School Owner has no part in promotion (owner, 2026-12-17). Alumni at `/admin/alumni` and `/owner/alumni`. Parents keep access to a passed-out child. Code: `components/promotion/*`, `api/promotion`, `api/alumni`, migration `202612190001_student_promotion.sql`.

13. User-approved (2026-12-17, Teacher QA run 1), Teacher in Supabase mode only (mock keeps the design): attendance and exam marks are for the class teacher's own classes only; pass mark is 40 in every role (marks, result cards, printed cards, report card, test reports; `lib/config/passMark.ts`); Schedule Online Class has a required Meeting Link field; no "parents notified" or auto-attendance / join-log wording or columns; tests scheduled by someone else open read-only.

14. User-approved (2026-12-17), all roles: clicking a bell notification opens what it is about (page, filter or drawer); school announcements open in a drawer; the empty bell menu shows a centred icon and "You’re all caught up." (also Super Admin; `design-fixes.css`). Targets per role: "Bell notification targets" in `docs/modules/<role>.md`.

15. User-approved (2026-12-25): no subscription plans or size limits; each school has an agreed amount billed monthly or yearly, gets all features (any can be unticked), and Students And Admissions is always on. Replaces the design's Plans And Pricing page, plan badges and plan locks (branch `feat/flat-pricing`, migration `202612280001_flat_pricing.sql`).

16. User-approved (2026-12-25): one payment rule: signed out after 5 full days unpaid; no grace settings or read-only mode. Billing emails are set up on Billing And Lockout Rules (on/off, text, sender; reminder defaults to 2 days before). Super Admin records payment with Mark Paid (amount, method, screenshot), listed on Payment History (month and school filters, migration `202612300001_school_payments.sql`) (migration `202612290001_payment_due_lockout.sql`, daily job needs `CRON_SECRET`).

17. User-approved (2026-12-26), School Admin: the admission button, drawer title and quick search all read "Add Student"; CSV only, no PDF button in any role (Parent Report Card and Fees therefore have no download). School Admin Overview is app-only: KPI cards, bar and donut charts, no calendar card; upcoming calendar entries and tests scroll in the top ticker. Staff have their own app-only page `/admin/staff` (no longer on School Setup). School Setup is split into four tabs (Campus And Calendar, Classes, Subjects, Discounts). Students And Admissions has Students / Class Summary tabs and buttons "Export Students" / "Import Students"; Sibling Links has Needs Review / Linked Families tabs. School Admin sets class fees (tuition, activity, computer lab) in the section drawer, with or without an Accountant; no separate Edit Fee button. School Admin Timetable (2026-12-26): every class has its own subjects, breaks, times and school days; School Admin uses the current-week board (`schedule/WeekBoard.tsx`). Test Reports and Exams And Results are one page, **Results** (`/admin/exams`, tabs Tests / Exams, 2026-12-26). A class cannot have two papers at overlapping times, nor two classes in the same classroom.

18. User-approved (2026-12-26): Accountant Overview is app-only: 4 stat cards, billed/collected and staff payroll charts (6 months), voucher status and dues-by-class pies, Needs attention; no class grid, recent payments or header buttons.
19. User-approved (2026-12-26): Accountant Class Fees is app-only: head, filter row, cards, table; fewer columns (no Vouchers/Roll/Discount/Action columns).
20. User-approved (2026-12-26): Accountant Fees And Challans is app-only: head, tabs, cards, filter row, table; status is a dropdown; no Month column or totals footer; Add Activity Charge only on the structure tab.
21. User-approved (2026-12-26): Accountant Class Fees is merged into Fees And Challans (no tabs; the challan list opens only from Overview and bell clicks; a Fee rules button on the class list opens that screen and each class sheet has Edit fee; class list shows the monthly fee; class sheet has Bulk vouchers); `/accountant/class-fees` redirects there.

22. User-approved (2026-12-26): fee payments are Cash or Online (1Link) only (no cheque, card or bank transfer); older records keep their method. Payroll methods unchanged.
23. User-approved (2026-12-26): Record Payment has no amount or payment-date fields: ticked months are paid in full, dated today. No back-dating. Part payment only as one installment (user, 2026-12-27): a single month with a 2/3-part plan offers "Installment n of m" or "Full balance", and the late fine and every overdue count follow the next unpaid part's date (`lib/services/installments.ts`). The payments API accepts today's date only.
24. User-approved (2026-12-26): Staff Payroll has a Salary rules tab (free absent days plus user-added rules: every N late/absent/leave days cut days, PKR, % of a day's pay or % of basic) and a deduction type per salary; the Pay drawer locks the Salary Structure figures. Both modes. Apply migration `202612370001_salary_rules.sql` to staging/prod before deploying (saving a salary fails without it).
25. User-approved (2026-12-28): Teacher Overview is app-only: 4 stat cards; Attendance Trend (one line, last 10 days) beside Needs Attention; Today's Schedule, Test Results and Syllabus Progress (horizontal bars by class, or by subject with one class). No pies, dropdowns, list tabs or card header buttons. Announcements, meetings and tests scroll in the top ticker.
26. User-approved (2026-12-28): Teacher Daily Attendance is laid out like School Admin Attendance: head (Export, Mark All Present), class / date / search filter row, one card with status tabs, table, save bar; no stat cards or progress bar.
27. User-approved (2026-12-28): Teacher list pages (Attendance, Diary, Tests, Online, Parent Meetings, Feedback) use the shared Admin/Accountant filter row (`.pg-filters`) with no stat cards (tab counts carry the figures), outside the table card; status / type tabs sit at the top of the table card; no row hints.

28. User-approved (2026-12-28): School Admin can change a student's guardian e-mail (the parent's sign-in moves with it, siblings too); Gender is a dropdown in the student drawer; Students / Class Summary tabs are pills.

29. User-approved (2026-12-28), Parent: menu is Overview, Fees And Payments, Homework And Notices, Studies And Results (tabs: Timetable, Syllabus, Tests, Online Classes, Report Card), Feedback And Meetings (tabs: Teacher Feedback, Complaints, Meetings); How To Use is in the profile menu. Overview is app-only: 4 stat cards, child pills, this month's attendance strip (no export), Needs Attention, Announcements (calendar entries, meetings, online classes, notices), Latest Results. School Admin calendar entries are shown to parents; holidays are marked on the strip (read by `lib/supabase/calendarEvents.ts`, no migration).

30. User-approved (2026-12-28): School Setup has a month calendar; entry types are Holiday, Event, Exam, Academic (no Trip type), for all or selected classes, one or many days; a Holiday may be back-dated within the current month and closes teacher attendance for those classes (`lib/calendar/offDays.ts`). Parent attendance shows Leave apart from Absent.

31. User-approved (2026-12-28), Parent Fees is app-only: 3 stat cards, child pills, To Pay / Paid rows; month filter; no table or Due/Paid filter.

32. User-approved (2026-12-28), Parent Diary is app-only, same layout as Fees: cards, child pills, type pills, month filter, rows. Studies tabs follow the same layout. Parent Timetable and Syllabus look like the Teacher pages (week grid `schedule/LessonWeek.tsx` + `styles/week-grid.css`; `SyllabusPanel plain`).

33. User-approved (2026-12-28), Parent Contact School is app-only, same layout as Diary: Complaints (cards, status pills, month, rows) and Meetings (cards, child pills, All/Upcoming/Past, month, rows).

34. User-approved (2026-12-28), app-only, Supabase mode: teacher feedback about one student. Teacher > Feedback > About Students (class teacher or subject teacher); only that child’s parents read it (Parent > Teacher Feedback, Overview, bell). Table `student_feedback` (service role only, API checks access).

35. User-approved (2026-12-28), all roles: drawers share one body look: forms and detail lists in white rounded cards (`design-fixes.css`); detail drawers use `design/Detail.tsx`.

36. User-approved (2026-12-28), School Owner: the Overview has no Export button (Campus Selector keeps it).

37. User-approved (2026-12-29), all roles: every tab bar, on pages and in drawers, is pills (`design-fixes.css` styles every `.segx` / `.seg` / `.dtabs`; no tray or underline tabs). School Owner Staff Directory has one add button, in the page head (no "Add Staff" on campus cards). There the role pills, search and campus filter sit below the stat cards. Every page in every role uses one order: head, stat cards, pills / search / dropdowns, list (`design-fixes.css`; replaces the 2026-12-25 tabs-above-cards order). No Replace button on rows: "Replace Campus Admin" is inside that admin's Edit drawer.

## Export rule (user, 2026-12-26)
Every download button reads **Export** (never "CSV"); it downloads CSV. One export button per view. Every Export / CSV button exports what the screen filters show: pass the same list the table renders, via `exportList()` in `web/src/lib/design/exportList.ts` for new exports.

## Architecture decision (user-approved 2026-12-10) — shared shell for all roles

- **One shell**: `components/design/DesignShell.tsx` is role-config driven (nav, tenant pill, bell source, profile, bnav, quick-search actions).
  New roles add config only — never a copied shell. A shell fix must apply to every role at once.
- **One base CSS** `web/src/styles/design.css` + tiny per-role override `design-<role>.css` holding ONLY that role's diff vs `super-admin-locked.html`.
- **Pages per role**, built only from the shared kit (`kit.tsx`, `charts.ts`, `toasts.ts`, `AddSchoolDrawer` patterns). Extend the kit, don't fork it.
- Executive keeps the app-only **Complaints And Feedback** page in its sidebar (after "Attendance & Issues").

## Super Admin module (DONE · reference implementation)

Route group: `web/src/app/(portal)/super-admin/*` — Overview, revenue, schools, features, billing, deleted, guides, settings.

| Piece | File | Notes |
|---|---|---|
| Design CSS | `web/src/styles/design.css` | Verbatim `<style>` of `super-admin-locked.html`. Loaded **only** by `super-admin/layout.tsx` (superseded: base CSS, every role layout imports it). Never hand-edit; re-copy. |
| Icons | `web/src/components/design/icons.ts`, `Icon.tsx` | Verbatim design `ICONS` + `icon()`. No lucide in ported roles. |
| Shell | `web/src/components/design/DesignShell.tsx` | topbar, sidebar (`nav-ind`), bnav, bell (billing notifs), profile menu, toasts host, `view-enter`, body classes `side-open`/`side-collapsed`/`has-savebar`. |
| Shell switch | `web/src/components/layout/PortalShell.tsx` | `/super-admin` bypasses legacy `AppShell`. |
| Kit | `web/src/components/design/kit.tsx` | `PageHead`, `Stat`, `Badge`, `PlanBadge`, `Tween` (tw), `CountUpText` (countUpStats), `Chart`, `HeadTitle`, `DesignModal`, `DesignDrawer`, `EmptyState`, `Field`. |
| Charts | `web/src/lib/design/charts.ts` | Ported `colChart`, `lineChart`, tooltips, `usd`/`fdate`/`monthLabel`. |
| Toasts | `web/src/lib/design/toasts.ts` | Design toast DOM; `useToast()` routes here via `setDesignToastSink`. Supports actions `{label, onClick, icon}`. |
| Quick search | `web/src/components/design/QuickSearch.tsx` | Ctrl/Cmd+K `#cmdk`. |
| Markup helpers | `web/src/lib/design/markup.ts` | Brand mark, demo crest, `avatarTone`, `initials`, date chip. Raw hex allowed here (outside `src/components`). |
| Shared forms | `web/src/components/super-admin/AddSchoolDrawer.tsx` | Add School drawer (opens in place on any page), `Segx`, `RolesSection`, `SlugField`. |
| Pages | `web/src/components/super-admin/*View.tsx` | One file per design `P['sa-*']` (final definition — later redefinitions in the file win). |

Port conventions learned the hard way:
- Use the **final** `P['…']` definition (design redefines several pages; later script blocks patch earlier ones).
- Reproduce design post-processors: `iconizeButtons()` (BTN_IC / FORM_IC / Cancel|Close → `x`), `headIcons()`,
  `titleFix()` (`&` → `And` **only** inside `TC_SEL` elements), `pluralFix()`, `toneAvatars()`, `injectExport()`.
- Buttons stay `<button>` (not `<Link>`); overlays portal to `document.body`; savebar lives on body.
- Store callbacks must read latest state (refs in `superAdminStore.tsx`) — toast Undo fires later.
- Colors only via design CSS vars / `styles/tokens.css`; `npm run lint:tokens` must pass (no raw hex in `src/components`).

## School Owner module (DONE 2026-12-11)

Route group `web/src/app/(portal)/owner/*` (role `group`, login `/beacons/login` · `principal@beacons.edu` / `Beacons@2026`).
Shell config `components/executive/executiveShellConfig.tsx` (via `DesignShell` `ROLE_SHELL` + shared `design/ShellFrame.tsx`),
override CSS `styles/design-executive.css`, kit extension `executive/gpKit.tsx`, overlays `executive/ExecutiveOverlays.tsx`,
view model `lib/services/executiveCampus.ts`, store `lib/services/executiveStore.tsx`. Guides reuse `SuperAdminGuidesView` (`viewer`/`head` props).
Full knowledge base: `docs/modules/school-owner.md`. QA: `ROLE=group` on every `web/scripts/design-qa/` script.

App-only since 2026-12-25 (user, database mode): every campus card opens a sidebar page filtered to that campus, incl. new `/owner/students` and `/owner/results`; School Owner screens show no campus code.
Page URL is `/owner` since 2026-12-25 (user); `/executive/*` redirects. Component, style and API names keep `executive`. A school without an uploaded logo shows a neutral book crest in Supabase mode (mock keeps the design crest).

## School Admin module (DONE 2026-12-11)

Route group `web/src/app/(portal)/admin/*` (role `admin`, login `/beacons/login` · `admin.c1@beacons.edu` / `Beacons@2026`).
Shell config `components/admin/adminShellConfig.tsx` (`ShellFrame` opt-ins `navGroups`, `shortLabels`), override CSS `styles/design-admin.css`,
kit `admin/adKit.tsx`, UI state + session-only writes `admin/adminUi.tsx`, derivations `admin/adDerive.ts`, overlays `admin/AdminOverlays.tsx`.
App-only pages: `/admin/attendance`, `/admin/staff`. Full knowledge base: `docs/modules/school-admin.md`. QA: `ROLE=admin`.

## Accountant module (DONE 2026-12-11)

Route group `web/src/app/(portal)/accountant/*` (role `accountant`, login `/beacons/login` · `accounts.c1@beacons.edu` / `Beacons@2026`).
Shell config `components/accountant/accountantShellConfig.tsx`, CSS `styles/design-accountant.css`, kit `accountant/acKit.tsx`, UI state `accountant/acUi.tsx`,
overlays `accountant/AccountantOverlays.tsx`. App-only: `/accountant/payroll` (`PayrollView.tsx`, full-stack Staff Payroll) + `[...slug]` placeholder. Knowledge base: `docs/modules/accountant.md`. QA: `ROLE=accountant`.

**Data rule (user, 2026-12-11):** app data is dummy — never change or reseed it during a port; only layout is verified. QA reports structural GAPs only.

## Verification (mandatory before claiming "done")

Scripts: `web/scripts/design-qa/` (see its README). Dev server: `cd web && npm run dev` → `http://127.0.0.1:3010`.
Mock login: `owner@ilmchain.com` / `Ilmchain@2026`.
1. `strict.cjs` — pages: tag + class + text + icon diff. 2. `overlaydiff2.cjs` — drawers/modals.
3. `anim.cjs` — running animations. 4. `smoke.cjs` — click-through + console errors.
5. `npm run typecheck`, `npm run lint:tokens`, `NODE_ENV=production npx next build` (stop dev server first; restart after).
Every non-zero diff line is classified DATA or GAP; zero GAPs = done. Never report "match" without the diff output.

## Pre-production QA and release (user, 2026-12-16)

One role at a time (Super Admin closed locally 2026-12-16). Developer self-QA, then QA reports to the owner, developer fixes only what the owner confirms. Email flows are tested by the owner manually.
QA run: `cd web && npm run qa:run` (see `docs/QA_PLAYBOOK.md`); open items per role: `docs/KNOWN_ISSUES.md`, `docs/qa-cases/<role>/_carried-over.md`.
Release: owner tests local → deploy to staging only on owner OK → production only after owner says staging is fully tested.

## Team workflow (senior agents, parallel)

Agents: `.claude/agents/senior-developer.md` and `.claude/agents/senior-qa.md`.
Run as a pipeline so both work at the same time: developer ports page **N** while QA verifies page **N−1**;
QA GAP reports go back to the developer as the next fix item (after the owner confirms them, see "Pre-production QA"). Order per role: shell → Overview → remaining pages → overlays.
All six roles ported and QA-passed: Super Admin, School Owner, School Admin, Accountant, Teacher, Parent. Next: wire backend (still mock auth/data). (Done: see "Backend wiring".)
Diff each role's `<style>` block against `super-admin-locked.html` first — they differ slightly; scope CSS per role layout.

## Resuming work in a new session

In-progress modules keep a handoff file in `docs/progress/<role>.md` (plan, decisions, status log, next action).
A new session starts by reading it, then relaunches the `senior-developer` and `senior-qa` agents for the next round.
Agents must update that file at every checkpoint, so nothing depends on a single session.

## Test cases and docs rule (user, 2026-12-25, mandatory)

Writing, updating or running cases: follow the `write-test-cases` skill (user, 2026-12-28).

- Keep cases, docs and code short, concise and optimised. One line per case, no duplicates, no stale text.
- Every change updates the role's cases in `docs/qa-cases/<role>/test-cases.md` in the same task: add new ones, edit changed ones, delete cases for removed behaviour.
- Every bug fix adds a case for that bug, plus cases for every screen, role or module linked to it, so regression catches it.
- Write the expected result from the owner's rule, not from what the app does now. If the correct result is unclear, ask.
- Tag every case Smoke (run after every change), Regression (changed area and linked ones; all before release) or Security (sign-in, roles, APIs).
- A case is "verified" only after it has been run; record Pass / Fail and the date. Never claim coverage without running it.

## Module knowledge base (mandatory)

Every completed module/task must update `docs/modules/<role>.md` (template: `docs/modules/super-admin.md` —
data sources, every page's buttons → behaviour → file/store function, toasts, known gaps, troubleshooting map),
the role status in `MEMORY.md`, this `CLAUDE.md` (module table, status, open items), every other relevant file (agents, `web/scripts/design-qa/` cases/README), and Claude's memory. A module is not "done" until its knowledge doc is current.
When debugging, read the module doc first.

## Teacher module (DONE 2026-12-11 · QA PASS round 5c)

Route group `web/src/app/(portal)/teacher/*` (role `teacher`, login `/beacons/login` · `sarah.ahmed@beacons.edu` / `Beacons@2026`).
Shell config `components/teacher/teacherShellConfig.tsx`, CSS `styles/design-teacher.css`, kit `teacher/tcKit.tsx`, UI state + view model `teacher/tcUi.tsx`,
overlays `teacher/TeacherOverlays.tsx`, inline hex `lib/design/tcMarkup.ts`. Design t-marks → `/teacher/exams`; new `/teacher/ptm`; app-only `/teacher/students`.
Knowledge base: `docs/modules/teacher.md`. QA: `ROLE=teacher`.

## Parent module (DONE 2026-12-12 · QA PASS, 0 GAP, build OK)

Route group `web/src/app/(portal)/parent/*` (role `parent`, login `/beacons/login` · `imran.malik@family.pk` / `Beacons@2026`).
Shell config `components/parent/parentShellConfig.tsx`, CSS `styles/design-parent.css`, kit `parent/pcKit.tsx`, UI state + view model `parent/pcUi.tsx`, overlays `parent/ParentOverlays.tsx`, inline hex `lib/design/pcMarkup.ts`.
New routes `/parent/tests`, `/parent/complaints`, `/parent/ptm`; legacy `/parent/exams|feedback|attendance` redirect. Knowledge base: `docs/modules/parent.md`. QA: `ROLE=parent`.

## AI Assistant (user, 2026-12-25)
Floating chat on every school portal with a Feature Toggles switch `assistant`, on by default. Database mode answers only via `/api/mushir`, never demo data.

## Sign-in passwords (user, 2026-12-25)
Every new account gets its own random temporary password. No forced change: first sign-in and sign-in after a reset open Overview; changing it is optional (the `must_change_password` column is ignored).

## One control style (user, 2026-12-25)
Dropdowns, calendars and upload buttons look the same everywhere. Date fields use `DateField` (or `FI type="date"`) from the shared calendar, never a native date input. Search, dropdown and date controls are 38px on pages and 44px in forms (`design-fixes.css`); filter clear buttons read **Reset**. Every dropdown is searchable and a second click closes it (user, 2026-12-26): use `design/Select.tsx` (same props as `<select>`) or `SearchSelect`, never a native `<select>` (except inside `CalendarFilter`). Upload: `label.btn.btn-sm` with the `upload` icon and a hidden file input.

## Ilmchain colour theme (user, 2026-12-11) — ALL ported roles (SA, Executive, Admin, Accountant, Teacher, Parent) + login pages

Landing-page palette (forest green / ivory / brass) applied over the locked design without editing `design.css` (an approved difference from the locked design).
- **Edit colours in ONE file:** `web/src/styles/ilmchain-palette.css` (design tokens + `--ic-*` vars). Every themed role updates.
- Generated, never hand-edit: `theme-ilmchain.css` (common, from design.css) + `theme-ilmchain-<role>.css`, built by `node web/scripts/theme/build-ilmchain-theme.cjs` (re-run after re-copying design CSS).
- Role layout import order: `design.css`, `design-<role>.css`, `theme-ilmchain.css`, `theme-ilmchain-<role>.css`, `ilmchain-palette.css`.
- Login pages: `app/(auth)/layout.tsx` imports `theme-ilmchain-login.css` (no colour values; maps the design-navy school accent #162B4D to `--navy`) + `ilmchain-palette.css`. Background is `web/public/assets/login-bg-ilmchain.svg` (forest/ivory/brass with the Ilmchain mark watermark).
- To theme a new role: add it to `ROLES` in the generator, run it, add the imports. Super Admin has no override file → imports only `design.css`, `theme-ilmchain.css`, `ilmchain-palette.css`. Chart colours (`charts.ts` `SER`) are recoloured by CSS in the theme, so shared `charts.ts` stays unchanged.

## Form-error rules (shared kit, learned in Teacher QA)
- Use `FormError` / `markInvalidFields` from `design/kit.tsx` (design `formError()`: `.show` replay, `.invalid` marks on empty required fields, scroll into view).
- Foot buttons that are `type="button"` must call `form.requestSubmit()`; forms need `noValidate`. `DesignDrawer` autofocuses first input after 220ms.
- Parent exception: voucher "Record payment" not ported (design form lists all school challans = data leak). QA script: `formcheck.cjs`.

## Backend wiring (Supabase) — wired for all 6 roles on branch `feat/supabase-backend`
Flag `NEXT_PUBLIC_BACKEND=supabase` (+ keys in `web/.env.local` / Vercel env) switches from mock to live Supabase DB; without the flag, default stays mock.
- **Done & E2E-verified on production build (2026-12-14/15):** Auth (all 6 roles + multi-tenant + Forgot Password), DB-created school login, Super Admin, Executive (staff/notices/issues/expenses), School Admin, Accountant (incl. Staff Payroll), Teacher, Parent.
- **Security & Isolation verified:** Route-level FeatureGuards active on ALL 5 school roles (`AdminFeatureGuard`, `AccountantFeatureGuard`, `TeacherFeatureGuard`, `ParentFeatureGuard`, `ExecutiveFeatureGuard`), `#ticker` demo-event leak fixed for non-Beaconwood tenants, `TenantNotFoundCard` hides `Open Beaconwood Login` in Supabase mode, live date/month used in `ShellFrame` topbar & `schoolBanner`, SA sidebar pill shows `IC` + dynamic `saSchools.length`.
- **Verification:** `tsc --noEmit` PASS, `lint:tokens` PASS, `next build` (117/117 pages) PASS, 385/385 Supabase E2E/Security/UI assertions PASS, 360/360 6-width `layout-audit.cjs` PASS.
- **Remaining gaps:** DB `invoices` table not persisted (nothing issues invoices); parent complaint category/child columns; admin family links not written to `students.family_id`; earlier months show 0 in Executive month filters. Executive campus figures are live; screen data persists via `/api/ui-state`; meetings are shared via `/api/admin/ptms` (2026-12-15).
Full handoff, commands and rules: `docs/progress/backend.md`. Deploy notes: `docs/DEPLOYMENT.md`.

## Known open items
- Student feedback (2026-12-28, local, branch `feat/student-feedback`): apply migration `202612390001_student_feedback.sql` to staging/prod before deploying. School Admin does not see these notes (not asked).
- Super Admin (2026-12-25, `feat/flat-pricing`): changes after commit `a5721a4` are uncommitted; apply migration `202612310001_guide_text_flat_pricing.sql` too. Revenue uses recorded payments; no ledger table; card "MoM revenue change". Tests: `web/scripts/qa-knowledge/sa-cases/run.sh smoke|full` (local only; full takes over 10 minutes, run in background; `extra.cjs` never run yet). All roles are finalised locally before staging (owner).
- Staging QA full-run fixes (2026-12-23, branch `fix/staging-qa-findings`): migration `202612270001_session_alive.sql` is on staging (2026-12-23), apply to prod before deploying (signed-out and password-changed sessions stop at once; the API guard tolerates its absence). User-approved app-only changes (Supabase mode): student "Edit details", section capacity enforced, sections with students cannot be deleted, lockout rules screen says lockout is manual ("Read-Only Lockout"). (Superseded by rule 16.)
- Market-launch QA fixes (2026-12-18, local, branch `fix/launch-accuracy`, uncommitted): apply migrations `202612250001_rls_initplan_part2.sql` and `202612250002_avatar_url_text.sql` to staging/prod before deploying (RLS speed-up, avatar column). Report and per-role v1/v2: `docs/qa-launch-2026-12-18/`. Seeded test school `qa-alnoor` (693 students) is kept on the local DB.
- Parent QA run 1 fixes (2026-12-18, local, branch `fix/parent-qa-run1`): apply migration `202612220001_issue_category_child.sql` to staging/prod before deploying. Details: `docs/progress/qa-parent-run1.md`, `docs/modules/parent.md`.
- Teacher QA run 1 fixes (2026-12-17/18, local, branch `fix/teacher-qa-run1`): on staging/prod apply any earlier pending migrations and `202612200001`, deploy the code, then apply `202612210001` and `202612210002`. Details: `docs/progress/qa-teacher-run1.md` sections 6-7.
- Promotion / Alumni (2026-12-17, local, branch `feat/student-promotion`): apply migrations `202612190001_student_promotion.sql` and `202612190002_alumni_move.sql` in order to staging/prod before deploying. Reads that match rows by class name must be scoped to the current session (`lib/supabase/currentSession.ts`).
- "Today" is Pakistan time: use `getAppToday()` / `appDate()` from `lib/config/demoDate.ts`, never `toISOString().slice(0, 10)` (UTC, yesterday until 05:00 PKT).
- School Admin QA run 1 fixes (2026-12-16/17, committed on `fix/school-admin-qa-run1`): apply migration `202612170001_school_admin_fields.sql` to staging/prod before deploying. Minors m1-m15 fixed 2026-12-17. Details: `docs/progress/qa-admin-run1.md` sections 11-14.
- Executive QA run 1 fixes (2026-12-16, local, uncommitted): apply migration `202612160001_profile_reactivation_guard.sql` to staging/prod before deploying. One-campus principal sees every page regardless of Multi-Campus Oversight (user decision). Details: `docs/progress/qa-executive-run1.md`.
- Accountant QA run 1 fixes (2026-12-17, local, branch `fix/accountant-qa-run1`): apply migrations `202612180001`, `202612180002`, `202612180003` in order to staging/prod before deploying (payments and the Principal's payslip approval use database functions they create). App-only addition: "Salary" drawer on accountant rows in Executive Staff Directory (Supabase mode). Details: `docs/progress/qa-accountant-run1.md` sections 9-10.
- `favicon.ico` added (`web/src/app/favicon.ico`) — the console 404 on every page is resolved (2026-12-12).
- SA `smoke.cjs` step "cmdk quick search" times out after the 375px mobile step; manual check at 1440 + 375 works (opens `?open=sch-2` drawer) — harness timing, not app.
- App `students` module shows "Students & Admissions" where the design shows "Parent Portal" (awaiting user decision).
- CSV exports download as plain `.csv` (user, 2026-12-25; replaces the earlier zip policy).
- Default mode stays mock unless `NEXT_PUBLIC_BACKEND=supabase` is set; `feat/supabase-backend` is **Conditional GO for Soft Launch / Pilot** once merged to `main` with Vercel env vars + clean Production Supabase DB + verified custom-domain `EMAIL_FROM`. Remaining DB gaps: see "Remaining gaps" above.
- Staging E2E fixes (2026-12-22, branch `fix/staging-qa-findings`): apply migration `202612260001_anon_function_hardening.sql` to staging/prod before deploying. (The plan campus limit added there was removed by flat pricing, 2026-12-25.) Teachers read attendance and exam marks of their own classes only. State: `docs/qa-staging-2026-12-21/progress.md`.

- School Owner QA (2026-12-25, `fix/school-owner-qa`): apply migrations `202612320001_owner_sets_any_staff_salary.sql` and `202612330001_test_marks.sql` to staging/prod before deploying.

- Issue reply author (2026-12-26): apply migration `202612340001_issue_reply_author.sql` to staging/prod before deploying (replying fails without it).

- School Admin QA run 2 (2026-12-26, local, branch `fix/admin-qa-changes`): apply migrations `202612350001_syllabus_topic_campus.sql` and `202612360001_row_reference_scope.sql` to staging/prod before deploying. Cases and runners: `docs/qa-cases/admin/test-cases.md`, `web/scripts/qa-knowledge/ad-cases/`.
- Owner rules (2026-12-26): class fee is per grade; sibling suggestions need same guardian name and phone; syllabus percentages are covered topics over total topics; a part-marked result shows "Incomplete".

- Teacher QA run 2 (2026-12-28, local, branch `feat/teacher-overview`): apply migration `202612380001_topic_note_staff_only.sql` to staging/prod **after** deploying the code. Cases and runners: `docs/qa-cases/teacher/`, `web/scripts/qa-knowledge/tc-cases/`.

## School Owner staff access (user, 2026-12-25)
Database mode: the School Owner can add, edit, delete and pay any staff member; Staff Directory Export follows the filters.
