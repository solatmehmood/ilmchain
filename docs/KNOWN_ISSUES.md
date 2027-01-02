# Known issues, traps and open decisions (2026-12-12)

Check here before debugging. Items are classified: **APP** (real, open), **DATA** (dummy-data limitation), **HARNESS** (QA tooling), **DOC** (stale text), **DECISION** (waiting on the user).

## Open now
- 2027-01-02 staging run (`docs/qa-staging-2027-01-02/REPORT.md`): bugs fixed on `fix/pre-prod-bugs`. Open: production not set up (paused project resumed, old schema, Ireland region, Vercel env missing). Signup is off on staging and production. Another session can still read for up to 8 s after a password change (profile cache in `apiGuard.ts`).
- 2027-01-02 support login: no screen for the entry log (`support_sessions`); password cannot be changed in a support session (owner to confirm).
- 2027-01-01 `fix/open-items`: blank screen on a failed or hung profile check fixed; dropped reads retried; original cause of the stuck placeholder still unproven. Accountant and Admin still load all vouchers at once (702 students: about 2 MB, page ready 4-5 s locally); a fix needs server-side totals. (collected 2026-12-30 from this file and the module docs; only the 2026-12-30 work was retested)

**Bugs**
- D5-01..03 fixed 2027-01-01 (`fix/day5-bugs`), checked locally and on staging: Tests And Exams calendar month, Parent bell read state, replied-complaint wording.
- Fixed 2027-01-01 (`fix/known-problems`, passed on staging): an ended session returns to the login page with "Your session ended. Sign in again." in every role.
- How To Use (2027-01-01): staging shows the cards in 2.4 s, network quiet at 5-7 s; the earlier 12 s came through the test tool's request relay. Thumbnails now load only near the screen (phones: 2 of 10 at first).
- "Could Not Load Your Data": likely the test laptop's crash-looping Docker container (`ERR_NETWORK_CHANGED`); not proven.
- Fixed 2026-12-31, checked on staging: report card print heading; late fine shown on the class sheet row.
- Some 2026-12-30 fixes were checked on staging 2026-12-31. Not checked there: same-name teachers and students, meeting ownership and drawer spacing, class-subject session rule, School Admin results by class subjects, Promotion "Goes to", trial dates, Super Admin activity log, import phone check and preview, Brevo batch (no `BREVO_WEBHOOK_SECRET` on staging).

**Not built / limits**
- Brevo bounces are stored as `failed`; there is no `bounced` status.
- No invoices table; parent payment-proof upload and reject-with-reason; automatic Start New Year copy of subjects and timetable.
- Accountant and Admin load every challan and student at once (slow at scale).

**Before production**
- Password policy and Auth rate limits set by hand in the Supabase dashboard; pending migrations (`docs/OPEN_ITEMS_LOG.md`); own Supabase project and first Super Admin.

**Not tested**
- E-mail inbox arrival (log shows sent); Gemini answers (no `GEMINI_API_KEY` on staging); Promote / Pass Out / Alumni on staging (passed locally; School C Start New Year run 2027-01-01 with all Repeat); replace campus admin; 2-3 Jan dates. Findings U-1 to U-3 of 2027-01-01: `docs/qa-staging-2026-12-29/day5-report.md`, fixed locally on `fix/test-findings`, staging check pending; U-1 cause unknown (parent reads now time out after 30 s).

## Super Admin (2026-12-25)
High-priority bugs fixed and flat pricing built (branch `feat/flat-pricing`, local, not committed or deployed). Apply migration `202612280001_flat_pricing.sql` before deploying. Open: medium/low bugs under "Known bugs" in `docs/modules/super-admin.md`; `docs/qa-specs/superadmin` baselines still show the plan screens (re-baseline on a mock server).

## Product / backend
- **DECISION** (owner, 2026-12-29) WhatsApp is Phase 2: backend exists (`/api/notify`, `/api/admin/whatsapp-config`), no send button or settings screen.
- **APP** Month defaults: main pages of all five school roles follow Jan 2027; empty pickers and the Campus Summary export fixed 2026-12-31. Super Admin pages and create drawers checked on staging with the browser clock at 5 Jan 2027. Not checked: server-side dates.
- **APP** (Supabase mode) SA-R0..R10 fixed 2026-12-13. Open: no invoices table for DB schools.
- **FIXED 2026-12-14** (Supabase mode) Upcoming ticker (`schoolChrome.tsx`) no longer shows Beaconwood demo events on non-Beaconwood / brand-new schools; `TeacherFeatureGuard`, `ParentFeatureGuard`, and `ExecutiveFeatureGuard` added to match Admin/Accountant route-level feature gates.
- **QA** `docs/qa-specs` baselines predate the current mock data for group, admin, accountant, teacher, parent (diffs identical before and after the 2026-12-13 fixes). Re-baseline after review. Settings and app-only baselines added 2026-12-13.
- **APP** Layout defects found by `layout-audit.cjs` fixed 2026-12-13 (tab wrap and table tightening via `lib/design/fit.ts` + `design-fixes.css`). Phones keep sideways table scroll (intended).
- **APP** Fee reminders need `guardian_email`; DEV demo students have none, so reminders report "No guardian email on file".
- **APP** (2026-12-14) Supabase wiring is merged into `main`; mock stays the default without `NEXT_PUBLIC_BACKEND=supabase`. Demo deploy OK. Production blockers: own Supabase project with no demo users, no first-super-admin bootstrap script, `supabase/cloud-setup.sql` lacks `platform_settings` and staff payroll (run `supabase/migrations/*.sql` in order).
- **APP** In **mock mode** (without `NEXT_PUBLIC_BACKEND=supabase`), many writes are session-only (lost on reload). In **Supabase mode**, core writes persist to DB; remaining partial/unpersisted items are SA plan "included features" & DB `invoices` table, Accountant fee reminders, and Teacher/Parent PTMs.
- **FIXED 2026-12-12** `favicon.ico` added at `web/src/app/favicon.ico`; pages now load it from `/favicon.ico` (200) and the console is clean.
- CSV exports download as plain `.csv`, like the design (user decision 2026-12-25; replaces the earlier zip policy).
- **APP** Legacy Tailwind `AppShell`, legacy `components/parent/Parent{Attendance,Exams,Feedback}View.tsx`, `ChildSwitcher.tsx` still in the tree (unused by ported routes). Safe cleanup candidates only after the user agrees.
- **APP** Admin session term options are hardcoded "Term 1/2/3" (`AdminOverlays.tsx` ~1029); the design shows seed terms "First Term/Mid-Term/Final Term" (classified DATA).
- **APP** `NoticesPtmView.tsx` contains the word SMS in a code comment only (UI is clean).
- **APP** Toast close button in the design toast DOM lacks the design's `data-action` (QA treated as no GAP).
- **DECISION** Parent voucher "Record payment" intentionally not ported (design opens the accountant pay form listing every school challan = cross-family leak + writes accountant data). QA accepted as app-only exception; a family-scoped version would need a user decision.

## Data-dependent behaviours that QA cannot exercise (app data lacks them)
Notice diary drawer (no Notice rows), Live and Ended online-class drawers (no live/ended class at the demo time), PTM upcoming/past drawers + row click + Join + stopPropagation
(parent has 0 PTMs; teacher/admin have 0 until one is created in-page), teacher completed-test Highest/Lowest/Passed shown "—" (no per-student scores), some `ac-*` receipt/voucher
baselines. Treat as **DATA**, but a human should eyeball them once.

## Harness (see QA_PLAYBOOK §5)
SA smoke "cmdk quick search" after the 375px step; "Account Settings" / "logout" waitForURL timeouts on first compile; parallel QA runs time out; `GROUPS=` not always honoured;
`/tmp/ilmchain-qa` baselines get wiped (regenerate with `strict.cjs` per role: `baseline-r5-*`, `baseline-p1-*`); `invalid.cjs`/`fe.cjs` scratch scripts were lost and replaced by `formcheck.cjs`.
Production build kills any dev server on the same `.next`.

## Docs / naming
- **DOC** Brand is Ilmchain; many older notes (`ILMCHAIN_BIBLE.md`, `MEMORY.md`, `skills/*.md`, SQL comments, `sg-*` ids) say SkolGrid. Same product.
- **DOC** `MEMORY.md` (repo root) is an older running log with SkolGrid-era phase text ("no backend yet"); the true current status is in `CLAUDE.md` + `docs/WORKFLOW.md §7`.
- **DOC** Some old notes use the path `/home/user-0067/Desktop/skolgrid`; the folder was renamed to `/home/user-0067/Desktop/ilmchain`.
- **DOC** `skills/qa-and-regression.md` holds old BUG-xxx matrices (SA-LOG-xx, EP-MOD-xx …) from the pre-port locked HTML designs — historical reference, not the current verification method.

## Traps when changing code
- Never edit `design.css` or `design-preview/*-locked.html`. Never hand-edit `theme-ilmchain*.css`.
- Never change dummy data to "fix" a diff.
- `sg-*` DOM ids and `data-*` hooks are relied on by QA scripts and design CSS.
- Shared file edits ripple to all roles (see QA_PLAYBOOK §8).
- Accountant and admin share localStorage `ilmchain_ad_discount_rules_v1` (mock mode only; Supabase mode uses the DB).
- `DEMO_TODAY` (2026-12-08) drives all date logic; a challan with `dueDate < 2026-12-08` is Overdue.


## 2026-12-15: saved data in Supabase mode
- Screen data without a table is stored per tenant and role in `platform_settings` via `/api/ui-state` + `usePersistedState` (admin and teacher extras, accountant activity log and reminder dates, Executive campus info and session name, SA plan "included features"). Mock mode is unchanged (session state).
- Session-only on purpose: teacher attendance and marks extras (real data is in tables), admin family link extras (the links themselves are saved in `students.family_id`).
- Meetings are shared through `/api/admin/ptms` (admin and teacher write, parent reads own children only). Last write wins.
- Executive campus figures come from `campusStats` in `/api/executive/overview`.
- Still not saved: SA invoices (no invoices table and nothing issues them), teacher written/practical split beyond the stored extras, parent complaint category/child (no columns).
- Saved admin extras (events, deleted tests, family links, profile, session) are seen by School Admin only; other roles read their own tables.
- Fixed 2027-01-01 (checked on staging): School Owner month filters showed 0 beyond six months; the overview API now returns twelve (charts still six). Older than a year still shows 0.

## 2026-12-15: Super Admin design deviations (approved by the owner, baselines not yet updated)
- Revenue: only the page-head Export exists (the ledger-card "Export CSV" was removed).
- Add School: Students (approx.) is empty with placeholder "e.g. 800" and optional; Edit has an editable "Students (approx.)" plus "Enrolled: N" (Supabase mode).
- Edit School: payment method is a select (same options as Add); slug follows the name until edited, with a warning hint; changing the admin email asks for confirmation.
- Account Settings: Back To Overview and Cancel are hidden while a password change is forced.
- Bell (all roles): notifications are marked read when the panel closes; read ones are not dimmed.
- Open: Brevo bounce webhook + `bounced` status needs a migration (`notification_logs.status` CHECK). Production Supabase must set the password policy (min 8, letters + digits) and Auth rate limits by hand in the dashboard (local `supabase/config.jsonc` only affects local).
- Optimistic UI stays after a failed Edit save (error toast shown; the school list re-syncs when the server is reachable).

## Open after Super Admin QA (2026-12-16)
- (Obsolete 2027-01-01: no forced password change) Forced first sign-in fires blocked (403) requests in Teacher (`teacherStore.tsx`; Accountant fixed 2026-12-17, Parent fixed 2026-12-18); fix as in `adminStore.tsx` when each role is taken up.
- **FIXED 2026-12-17** Teacher Overview "undefined · no homeroom duty": class teacher is read from `classes_sections.teacher_id`; no-class and loading states have their own text.
- Password policy (8 characters, letters and digits) is set only in local `supabase/config.jsonc`; staging and production need it in the Supabase dashboard.

## 2026-12-16: Executive declutter (approved by the owner; qa-specs re-baselined in mock mode for gp-overview, gp-campus, gp-staff, gp-finance, gp-ops, ad-overview, ad-expenses, ad-reports, which also absorbed older drift such as sidebar links and the muted-grey token)
- Campus Selector has no stat cards; Staff Directory has no School Admins card strip (Replace is a row action, Assign is in the campus block).
- Fees And Expenses has Fees / Expenses tabs and no defaulters sample table; Attendance And Issues has Students / Staff / Issues tabs.
- `OpEx` / `CapEx` are displayed as "Running costs" / "One-time purchases" in Executive and School Admin. Stored values are unchanged.
- `strict.cjs` / `overlaydiff2.cjs` against the locked design will differ on these areas by design. Spec: `docs/superpowers/specs/2026-12-16-executive-declutter-design.md`.

## After Executive QA (2026-12-16)
Run 1 findings are fixed locally; details in `docs/progress/qa-executive-run1.md` section 10.
- **Release step:** apply `supabase/migrations/202612160001_profile_reactivation_guard.sql` before deploying (self-reactivation guard, `profiles.on_leave`, `staff_attendance` table, parent notice policy).
- **Trap:** staff delete removes the row 10s after suspending it (Undo window), or at once on `pagehide`.
- **Trap:** never render `CAMPUS_SEEDS` or other demo rows when `isSupabaseConfigured()`.

## School Admin QA run 1 (2026-12-16)
Blockers B1-B3 and majors M1-M16 (incl. M1b) are fixed locally; details in `docs/progress/qa-admin-run1.md` section 11. Minors m1-m15 are fixed locally too (2026-12-17, section 14; m13 was not a bug). Phone format is checked on admit, edit, import and every role's Account Settings (rechecked on staging 2026-12-31).
- **Release step:** apply `supabase/migrations/202612170001_school_admin_fields.sql` before deploying.
- **Decided 2026-12-17:** only the School Owner renames the school; unlinking a sibling removes the access Sibling Links granted (`parent_students.family_id`; null = own guardian, never revoked).
- **Trap:** in Supabase mode `adminStore` write actions resolve to `false` on failure. Await them before showing a success toast or closing a drawer.
- **Trap:** "today" is the date in `Asia/Karachi`. Use `getAppToday()` / `appDate()` / `appTime()` from `lib/config/demoDate.ts`; `new Date().toISOString().slice(0, 10)` is the UTC date, which is yesterday from 00:00 to 05:00 PKT (fixed 2026-12-17, all roles).
- **Trap:** academic session term and dates are one row per school, so an edit from any campus changes every campus.

- **FIXED 2027-01-01** Session-ended handling for all roles: a 401 fires `lib/services/sessionEnded.ts`; `AuthProvider` signs out once. New API clients must use it.

## Accountant pre-production QA run 1 (2026-12-17), open

All 7 blockers, 16 majors and 14 minors are fixed locally (branch `fix/accountant-qa-run1`); details in `docs/progress/qa-accountant-run1.md` section 9. Migrations `202612180001`, `202612180002` and `202612180003` must be applied to staging/production, in order, before the code is deployed. The four items left open after the first round were fixed the same day (section 10). Still open:
- **QA** Mock `smoke.cjs` step `shell: bell Mark All Read + toast` fails for the accountant (also on HEAD before these fixes).

## Teacher pre-production QA run 1 (2026-12-17), open

All 30 findings fixed on branch `fix/teacher-qa-run1` (details: `docs/progress/qa-teacher-run1.md` section 6). Deploy order: earlier pending migrations, `202612200001`, deploy the code, then `202612210001` and `202612210002` (see section 7 of the report). The three issues left open by the first pass are closed.

## Syllabus + timetable (2026-12-18)
- **APP** Migration `202612240001_syllabus_timetable.sql` must be applied on staging/prod before the code (additive; also backfills the feature flags).
- **APP** No locked design exists for timetable/syllabus pages: built from the shared kit; no design-diff baselines. QA baselines still to add.
- **APP** Syllabus terms are fixed Term 1/2/3 (default Term 2); working days Mon-Sat; no substitutions/rooms.
- **APP** Teacher overview has no "today's periods" card.
- **QA** `web/scripts/qa-knowledge/schedule-live-check.cjs` is the live API+RLS check for these tables (local Docker DB only).
- **APP** Payment proof: parent upload and a reject-with-reason flow are not built (user decision 2026-12-18). Migration `202612240002` pending on staging/prod.
- **QA** Two one-off mock-mode logins landed on the Executive dashboard on the first run after a code change (syllabus UI check, payment-proof UI check); 20/20 clean logins and several clean reruns afterwards. Likely dev-server hot reload; watch for it.
- **APP** Role rename 2026-12-18 (branch `chore/rename-executive-school-owner`): "Executive Principal" is now **School Owner** in all labels. Kept on purpose: db role `group`, routes `/executive/*`, file and component names `Executive*`, Supabase trigger error texts in already-applied migrations ("…assign Executive Principal role", "Boundary lock: Executive Principal cannot…" — rarely shown), the locked design HTML in `design-preview/` (reference only), and the marketing screenshot PNGs, which still show the old label until retaken. Migration `202612240003` updates the stored Enterprise plan wording (local DB only; staging/prod pending). Design-diff tools will flag the new label against the locked HTML: expected.

## Mock login sometimes lands on the School Owner dashboard (seen 2026-12-18, unresolved)
Seen 3+ times in mock mode: admin/accountant/teacher/parent login ends on `/executive` ("Prof. Saima Rehman"). Not reproduced in 100+ scripted logins in isolation; shows up when many contexts log in rapidly against a dev server that is recompiling. UI check scripts retry the login once. Cause not found (AuthProvider restores session in a mount effect).

- **Performance at scale (2026-12-18):** Accountant portal still loads every challan and payment on mount; `/api/admin/students` returns all students; whole-session reports load every challan. Needs server-side pagination/aggregates. See `docs/ARCHITECTURE.md` "Performance notes".

## Market-launch QA (2026-12-18)
See `docs/qa-launch-2026-12-18/REPORT.md` (section 12 = fixed vs still open). Rules learned: PostgREST caps one response at 1000 rows, so every campus-wide read must use `fetchAllRows` with a unique order; a failed count must never be returned as 0; RLS policies must wrap `sg_role()/sg_school_id()/sg_campus_id()/auth.uid()` in `(select ...)`.

## Staging E2E phase 1 fixes (2026-12-21, local, NOT yet deployed to staging)
- (Removed 2026-12-25 with plans) Plan `campus_limit` was enforced: `api/executive/campuses` POST (403 with upgrade message) and `api/super-admin/schools` POST (400 when campusCount > plan limit). Before, Starter could add a 2nd campus and Growth a 3rd. Re-test after `npm run deploy:staging`.
- Single-campus schools get campus slug `main` (was `campus-1`); multi-campus stay `campus-N`.
- Student names collapse repeated inner spaces (Add Student, CSV import).
- CSV import: Import button disabled with a split-the-file message above 500 valid rows; cap-blocked import returns 400 (was 500).
- Add School pre-checks (name, domain, plan, slug) run in parallel to cut the create time.
- Open owner decisions: P1-11 slow lists (fixed on staging 2026-12-22 by region `sin1`; confirm prod DB region), P1-12 teachers read campus-wide attendance/marks. Details: `docs/qa-staging-2026-12-21/findings.md`.
- Teacher reads (owner, 2026-12-21): `GET /api/teacher/attendance` and `/exam-marks` return only the class teacher's own classes (was whole campus). Admin/owner unchanged. Update `docs/modules/teacher.md` after the staging re-test.

## Staging QA 2026-12 (see `qa-staging-2026-12-21/REPORT.md`)
- Open: staging slowness on 2026-12-25 unexplained.
- Fixed and verified on staging (`4bb9c93`): SA demo schools on load failure, clipped stat values and phone field, Promotion load error, public `/design-system`, no `robots.txt`.

## School Admin QA run 2 (2026-12-26), open
- Fixed 2026-12-30 (`722931a`): part-marked "Passed" on School Owner, Promotion "Goes to" lost on reload, tablet sideways scroll, and three more (Staff Directory Assignment, Add Staff e-mail placeholder, unused subject making results Incomplete).
- "Could Not Load Your Data" appeared a few times on a heavily loaded local machine with `ERR_NETWORK_CHANGED` and no server error; cause not proven.
- Email delivery not tested (owner tests by hand).

## School Admin QA run 2, open (2026-12-27)
- Question for owner: Start New Year copies sections and class fees, not subjects, subject teachers or timetables.

## Teacher QA run 2 (2026-12-28)
- Migration `202612380001_topic_note_staff_only.sql`: deploy the code first, then apply. Applying it first breaks syllabus loading (old code reads `note` with the user's client).
- Fixed 2026-12-30 (owner): Teacher form dates default to Monday to Saturday.
- Fixed 2026-12-31: a profile picture is an uploaded image only; links are refused (API and database).
- New academic year copies classes and fees only: class subjects, timetable and syllabus must be set up again.


## 2027-01-02 (branch `fix/open-items-jan`, not deployed)
- Fixed: a signed-out session could read for up to 8 s (`apiGuard`); a school logo could be a link to another site (`lib/config/logoUrl.ts`); all e-mails now share `lib/services/emailLayout.ts`.
- Rechecked on staging, no fault: cleared phone, single save toast, bell read after reload, deep link after sign-in (returning browser; a brand-new browser lands on `/login`, the Super Admin page).
- 2027-01-02 staging: support-login saves (5 portals), Export files, overdue reminder, Mark Paid, Firefox and WebKit (phone and laptop width) and slow network passed (`docs/qa-staging-2027-01-02/run/untested/`). Print not tested. New wording for the overdue, notice and reply e-mails.
- 2027-01-02 `fix/security-login`: database refuses ended sessions and turned-off roles; content security policy limits outside scripts and data (inline scripts still allowed); `/login` asks a school user for their school address. A stolen token still works while its owner stays signed in.
- 2027-01-02: sign-in cookies are HttpOnly (`/api/auth/session`). A token already copied out of a device (malware, shared computer) still works while its owner is signed in; sign-out ends it. Signing out while offline leaves the cookie until the next sign-out.
