# QA: Executive Principal, run 1 (2026-12-16)

**Verdict: FAIL** (3 blockers). Coverage is PARTIAL, see "Not run". No app code was changed; fixes wait for owner confirmation.

## 1. Scope
- Role: Executive Principal, all pages. Branch `prod` at `89e3601`.
- Backend: local Docker Supabase. Production build (`.next-qa`) on :3013, stopped afterwards. Owner's :3011 untouched.
- Real-data proof: server built with `NEXT_PUBLIC_BACKEND=supabase` against the local Supabase host; rows created in the UI were read back from the DB.
- Data: snapshot, two QA-Test schools (`ex-setup.cjs`), snapshot restored and verified (47 tables identical).
- Mail: provider keys were blank on the QA server. No email was sent.

## 2. Findings

### Blockers
| ID | Finding | Reproduce | Expected | Actual | Where |
|---|---|---|---|---|---|
| B1 | Deactivated staff can re-activate themselves. Pre-existing, DB level: the guard is on `profiles`, so it applies to every school role | Deactivate a teacher. App login is refused. Sign in to Supabase Auth with the public anon key and the same password, then `update profiles set is_active=true where id=<self>` over REST. Sign in to the app again. | Update refused | Update succeeds; teacher lands on `/teacher`, `/api/teacher/diary` 200 | `supabase/migrations/202612080002_rls_and_guards.sql:580` (`enforce_profile_guards` blocks only true to false), policy `profiles_update_self_or_admin` |
| B2 | Invented figures and people shown to a real school. The module doc accepted campus seeds and the students formula as DATA for the mock port; this asks to reclassify them for production (owner's call). Blocker under checklist section 4: Beaconwood persona "Ms. Sarah Ahmed" appears in another tenant's diary rows | New school with its own 15 students, no classes, marks, diary or online classes. Open Campus Selector > Explore. | Real data or an empty state | Students "Ayaan Tariq", "Zara Siddiqui", "Hamza Raza" with scores and fee status; classes "Class One-T", "Prep-T"; diary rows by "Ms. Sarah Ahmed" and others; Zoom/Meet attendance rows; Oct/Nov revenue and expense bars computed as multiples of December; W1-W4 attendance trend; 78% academic score, which also feeds the campus ranking | `CampusSelectorView.tsx:453-457, 644-647, 816-825`; `executiveCampus.ts:228` |
| B3 | Announcement for one campus is published to all campuses | Rename a campus in Edit Campus Info. Without reloading, open Announcements > New Announcement, target the renamed campus, publish. | Stored with that campus id | Stored with `campus_id = null` (all campuses); toast says "Shown to QA-Test South Renamed". The email box is ticked by default, so with a provider the audience of every campus would be mailed (mail path read in code, not run) | `executiveStore.tsx:584` (lookup by name, falls back to null), `executiveApi.ts:202` |

### Major
| ID | Finding | Expected | Actual | Where |
|---|---|---|---|---|
| M1 | Replace Campus Admin does not replace (both "stays as Teacher" and "removed") | One new admin, previous one demoted or removed | PATCH/DELETE of the old admin runs before the POST of the new one and gets 409 last-admin lock. Campus ends with two admins. Toasts: "Campus Admin Replaced ... stays on as a Teacher" and the lock error together | `ExecutiveOverlays.tsx` `ReplaceAdminModal.submit` (un-awaited writes) |
| M2 | New admin created through Replace has no usable handover | Temporary password shown, as in Add Staff | Credentials drawer never opens (it is local state of `StaffFormDrawer`) | `ExecutiveOverlays.tsx` |
| M3 | Status "On Leave" locks the person out | Leave is an HR status | Stored as `is_active=false`; correct password is refused at login | `executiveApi.ts:182` |
| M4 | Undo after deleting staff does not restore them | Same account back | New account id, new password that is never shown, old password dead, and a credentials email is attempted (also for a person created with `notify=false`) | `executiveStore.tsx:565` |
| M5 | "Attendance Today" is always empty | 13 of 15 present (rows exist for today) | "— 0 of 0 present" on Overview, Attendance And Issues, campus pages | `executiveCampus.ts:186` (`marked: 0` whenever there is no demo seed) |
| M6 | Staff attendance is stored only in the browser | Saved for the school | Toast says updated; a second browser shows 0 absent. Ripple (code read): School Admin's Attendance page uses the same browser store, and Accountant payroll reads the same key (`accountantStore.tsx:336`) alongside `attendanceByStaff` from its API | `lib/services/staffAttendance.ts:38` |
| M7 | Editing a staff member's email is silently dropped | Saved, or field read-only | "Staff Member Updated" toast; DB and list keep the old email | `executiveApi.ts:183` |
| M8 | Date of a one-time purchase is ignored | Purchase dated 12 Nov counts in November | Listed as 16 Dec (today) and counted in December totals | `api/executive/expenses/route.ts:51,143` (assets have no date column; `created_at` is used) |
| M9 | Feature toggles are not enforced by the Executive API | 403 when the module is off | With complaints off `GET /api/executive/issues` 200; with expenses off `POST /api/executive/expenses` 201 (pages themselves are blocked) | `app/api/executive/*` |
| M10 | API only, no UI path triggers it (the Edit form always sends the head): `PATCH /api/executive/campuses` without `head_name` erases the campus head | Untouched fields kept | `{campusId, city}` returns 200 and sets `head_name` to `""` | `api/executive/campuses/route.ts:141-144` |

### Minor
| ID | Finding | Evidence |
|---|---|---|
| m1 | Announcement with empty details shows an error and a success toast; nothing is saved | "Notice Title And Summary Are Required" + "Announcement Published", 0 rows |
| m2 | Profile save shows two success toasts (carried over) | "Account Settings Saved" + "Profile Updated" |
| m3 | Profile phone cannot be cleared (carried over) | Saved empty, DB keeps old number, success toasts shown |
| m4 | Staff phone accepts letters | `abcdef` stored |
| m5 | Expense amount 99.9 is stored as 99 | `parseInt`, success toast |
| m6 | API returns 500 or raw DB text on bad input | amount 99999999999: 500 `out of range for type integer`; numeric `title` / `full_name`: 500; issue id `not-a-uuid`: `invalid input syntax for type uuid` |
| m7 | Open Issues sub-counts do not add up | "2 open: 1 student/parent, 2 staff, 1 to Executive" (staff count includes a resolved issue) |
| m8 | "To Executive" tag is positional | Given to the first issue of each campus, not to issues addressed to the Executive (`OperationsAttendanceView.tsx:83`) |
| m9 | Issue reference is a raw UUID | Issues Center rows, drawer title, "Response Sent" toast |
| m10 | Campus table clipped at 1024px | 114px hidden on Campus Selector (name wraps one word per line), 5-6px on Staff Directory |
| m11 | Campus code badge contrast 2.98:1 | `rgb(184,134,43)` on `rgb(251,245,230)` |
| m12 | Change Password card narrower than the cards above it (carried over F1) | 480px vs 551px |
| m13 | Announcement and issue-reply checkboxes say email "is not connected yet" | The routes do send when a provider key is set (code read) |
| m14 | Read notifications come back as unread after a reload (carried over) | Badge 1, open and close: 0, reload: 1 |

### Questions for the owner
- `web/issues/principle.png` "modules are missing" still reproduces: a one-campus school with Multi-Campus Oversight off shows only Complaints And Feedback and How To Use ("6 pages hidden"), including no Overview, Staff or Fees. Should that switch hide those pages for a single-campus school?
- Executive announcements: no Teacher, Parent or Accountant code reads the `notices` table (grep), yet the page says "Notices shown in campus portals". Should they appear in those portals? Not run in the browser.

## 3. Passed
- Role x API grid: 6 routes x 5 methods x 6 contexts = 180 calls, no unauthorised 2xx for anonymous, accountant, teacher, parent; no 5xx on empty bodies.
- Page routes: 36/36 (admin, accountant, teacher, parent redirected to their own home from all 9 Executive URLs).
- Tenant isolation: no foreign rows in 5 GETs; foreign issue PATCH, staff PATCH/DELETE, campus PATCH, notice POST, expense POST refused; `school_id` in body ignored.
- Escalation: `role=superadmin` refused by API and REST; moving a profile to another school, reading another school's issues, changing own plan refused.
- Locked school: 5/5 write APIs 403; branding unchanged.
- Cross-role: campus-scoped notice seen only by that campus admin; issue reply seen by campus admin and reporting parent; Executive expense seen only by that campus admin.
- Stored XSS in notice and staff name: not executed on 6 pages.
- 5 parallel staff POSTs created 1 account; double click on Save Expense created 1 row.
- Password change: wrong current, weak, mismatch refused; valid change works and old password fails.
- Logout: API 401, portal URL redirects to login.
- Forced first sign-in (re-run on an Active school): lands on settings, URL bypass blocked, no failed requests.
- Single-campus school with Multi-Campus on shows all 8 modules. 3/3 password fields have an eye button, also in the forced layout (`web/issues/principle.png`, eye mark PASS; modules mark is a question above).
- Fee totals match the DB for December (150,000 billed, 80,000 collected; North 60%, South 40%); term attendance matches (90% / 80%).

## 4. Toast truth table
| Action | Toast | Stored | After reload | Result |
|---|---|---|---|---|
| Add staff | Staff Member Added | profile row; temp password signs in | present | PASS |
| Edit staff phone, assignment | Staff Member Updated | yes | yes | PASS |
| Edit staff email | Staff Member Updated | no | old email | FAIL (M7) |
| Change role inline | (role changed) | `accountant` | n/a | PASS (DB) |
| Replace admin | Campus Admin Replaced | old admin unchanged | two admins | FAIL (M1) |
| Delete staff + Undo | Staff member restored | different account | different id | FAIL (M4) |
| Add running cost | Expense Recorded | 1 row | present | PASS |
| Add one-time purchase, past date | Expense Recorded | today's date | December | FAIL (M8) |
| Announcement to a campus | Announcement Published | correct campus id | n/a | PASS |
| Announcement after rename | Announcement Published | `campus_id` null | n/a | FAIL (B3) |
| Issue reply | Response Sent | status + reply | Resolved | PASS |
| Edit campus info | Campus Information Updated | city in DB | email, phone, status present in a second browser | PASS |
| Mark staff absent | Staff Attendance Updated | localStorage only | same browser only | FAIL (M6) |
| Save profile | two toasts | phone stored; clearing not stored | n/a | FAIL (m2, m3) |
| Accent colour | none observed | `schools.accent_color` | n/a | PASS (DB) |

## 5. Scripted passes
These ran with the QA school's slug set to `beacons` (the scripts' login path), so their frames show the Beaconwood demo ticker, which other tenants do not get.
- `layout-audit.cjs`: `SUMMARY screens=56 findings=3 widths=375,768,1024,1280,1366,1440,1920` (m10). Sideways table scroll at 375/768 is INFO.
- `ux-checks.cjs`: 8 pages, 2 findings: m11, and "Add Staff" appearing once per campus block (judged intended).
- `element-inventory.cjs`: 8 pages, 238 rows, no zero-enumeration pages.
- `controls-sweep.cjs` (MAX=120): hit its 580s limit. Completed overview, campuses, staff, finance, ops, notices, guides. NO-EFFECT hits were already-selected tabs (false alarms); the one 409 was the last-admin lock.
- Screens opened by eye: 1440 overview, campus detail, campus students, issues, settings, Add Staff drawer; 1024 campuses; 375 finance; 768 announcements; 1920 attendance. The remaining audit frames were not reviewed by eye.

## 6. Carried-over items
F1 settings layout FAIL (m12; Back To Overview works when not forced). Two toasts FAIL (m2). Forced landing and 403s PASS. Muted-grey contrast: no finding. Password policy PASS. Bell: open and close marks read, reload brings the badge back, FAIL (m14); Mark All Read button NOT RUN. Deep-link `next` restore: NOT RUN (redirect carries `next`, return not tested).

## 7. Not run
Real email delivery; `qa-fuzz` (no `fuzz-targets/group.json`); `qa-gate` row fill; mock-mode `snapshot.cjs` baselines and design strict/overlay diffs; `smoke.cjs`; logo and picture uploads; CSV export contents; offline / slow network; two tabs; session expiry mid-action; Forgot Password; keyboard walk; click-through of every control on Complaints and Settings.

## 8. Tooling note
`npm run qa:run` serves with `next start` (production mode), where `lib/supabase/emailDryRun.ts` ignores both `EMAIL_DRY_RUN` and the `.test` rule, and Next loads the provider keys from `web/.env.local`. A `qa:run` flow that reaches the mail layer can therefore call the real provider. This run exported `BREVO_API_KEY=` and `RESEND_API_KEY=` for the server, and `qa-run.cjs` now blanks both. Earlier Super Admin `qa:run` write runs may have handed `.test` mail to the real provider.

## 9. Re-run
From `web/`: snapshot with `qa-db.cjs snapshot`, `SA_OUT=<dir> node scripts/qa-knowledge/ex-setup.cjs`, start a Supabase-mode build on :3013, then `ex-walk.cjs`, `ex-flows.cjs`, `ex-sec.cjs` with the same `SA_OUT` and `APP_URL=http://localhost:3013`; finish with `qa-db.cjs restore`.

---

## 10. Fixes (2026-12-16, after owner said "fix all")
The owner confirmed all findings, and confirmed that a one-campus principal must see every page. Email delivery is left to the owner's manual test.

| Finding | Fix |
|---|---|
| B1 | Migration `202612160001`: a user cannot change their own `is_active`, and a deactivated user cannot edit their own profile |
| B2 | Seeds are mock-only. Students, diary and online classes come from `/api/executive/campus-detail`; charts use real months and weeks; no academic share in the score until results exist |
| B3 | Announcement scope is carried by campus id |
| One-campus pages | `featureOn()` in `lib/supabase/schoolFeatures.ts`: Multi-Campus Oversight does not gate a school with one campus |
| M1, M2 | `replaceCampusAdmin` awaits create/promote before demote/remove; one `StaffCredentialsDrawer` in the shell |
| M3 | `profiles.on_leave` column (same migration) |
| M4 | Delete suspends the account and removes it after a 10s Undo window |
| M5 | Today's counts added to `/api/executive/overview` |
| M6 | `staff_attendance` table was missing; added in the same migration. Failed saves now show an error |
| M7 | Sign-in email is read-only in Edit Staff |
| M8 | Purchase date is written to `assets.created_at` |
| M9 | `schoolModuleOn()` checks in the issues and expenses routes |
| M10 | `head_name` is only patched when present in the body |
| m1-m14 | All fixed; layout items are in `design-fixes.css` |
| Owner question 3 | Announcements appear in the Teacher, Accountant and Parent bell (`/api/notices`); RLS hides staff-only notices from parents |
| Found while re-testing | Session expiry and deep links sent school users to the Super Admin login, which refuses them. Middleware now remembers the school slug and returns them to their own login and page. Complaints CSV printed raw UUIDs |

### Verification
- `ex-fixes.cjs`: 92/92 on a fresh fixture, production build, local Supabase.
- `ex-more.cjs`: uploads, 3 CSV exports, offline write, session expiry, deep link, two tabs, Mark All Read, Complaints page, School Admin staff attendance, smoke of Admin/Accountant/Teacher/Parent: all pass.
- `ex-sec.cjs`: 93 PASS, 0 findings. Two of its checks were changed for intended new behaviour: GET issues with Complaints off returns `[]` (a 403 would break the store's page sync), and delete suspends the account first (Undo window).
- `layout-audit.cjs`: 56 screens, 7 widths, 0 findings. `ux-checks.cjs`: 1 finding (per-campus Add Staff button, intended).
- `tsc --noEmit`, `lint:tokens`, production build: pass.
- Mock demo (`snapshot.cjs`, ROLE=group) against a clean build of HEAD: 0 differences. The stored baselines are stale and were not re-taken.
- Shared files changed (middleware, `staffAttendance.ts`, `AuthProvider.tsx`, role bells, `design-fixes.css`): check them during each other role's own QA turn.

### Second pass (same day, owner asked for everything except email)
- `ex-rest.cjs`: 87/87 (Forgot/Reset Password without delivery, avatar validation, forced password change, keyboard, bad input, delete then leave page). Found and fixed: Settings accepted letters as a phone number; a delete was not finished if the page was left inside the Undo window.
- Re-run on the final build: `ex-fixes` 92/92, `ex-more` Principal steps 20/20, `ex-sec` 93 PASS.
- `strict.cjs` and `overlaydiff2.cjs` (ROLE=group): output identical to a clean build of HEAD. Five overlay cases cannot run on either build (stale design-side selectors: new-notice x2, edit-admin, replace, issue).

### Not run
Email delivery (owner tests).

### Release note
Apply `supabase/migrations/202612160001_profile_reactivation_guard.sql` to staging and production **before** deploying this code. The staff list reads `profiles.on_leave`.

Before applying: check whether `staff_attendance` already exists there (made by hand); `create table if not exists` would skip it and its unique constraint. Staff set On Leave by the old code have `is_active = false` and stay locked out until set Active.

### Note
Leaving or reloading the page within 10s of deleting a staff member finishes the delete (`pagehide`, keepalive request).
