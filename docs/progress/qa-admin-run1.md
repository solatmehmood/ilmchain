# QA: School Admin, run 1 (2026-12-16)

**Verdict at time of QA: FAIL** (3 blockers). Coverage is PARTIAL, see "Not run". Sections 1-10 describe the report run, before any fix. **Owner then asked to fix the blockers and majors: done locally, see section 11.**

## 1. Scope
- Role: School Admin only, all 15 routes under `/admin` (owner instruction: no other role's modules). Branch `prod` at `68aeb2a`. No uncommitted app source changes.
- Backend: local Docker Supabase. Production build (`.next-qa`) on :3013, stopped afterwards. Owner's :3011 server not touched.
- Real-data proof: server built against `127.0.0.1` Supabase (0 hits for the remote project ref in `.next-qa/static`); rows created in the UI were read back from the local DB.
- Data: snapshot, five QA-Test schools (`ad-setup.cjs`: main with two campuses, foreign, Locked, modules off, empty), snapshot restored and verified (48 tables identical).
- Mail: provider keys blank on the QA server. No email delivery tested.

## 2. Findings

### Blockers
| ID | Finding | Reproduce | Expected | Actual | Where |
|---|---|---|---|---|---|
| B1 | Attendance says absence alerts were sent to parents when nothing was sent or queued | Class with absent marks in the DB that nobody saved in the UI. Attendance > pick the class. Then mark one more Absent > Save Attendance. | Alerts are sent/logged, or no claim is made | Before any save: "2 absence alerts sent to parents". After save: "3 absence alerts sent to parents". `notification_logs` 4 rows before, 4 after. The school can believe a parent knows their child is absent | `components/admin/AttendanceView.tsx:703` (text is derived from the absent count); `app/api/teacher/attendance/route.ts:182-190` returns a count only |
| B2 | Demo calendar events and demo session dates shown to every real school | Sign in as admin of a brand-new empty school > Overview, School Setup | Empty calendar; the school's own session | "18 Dec Last day before winter break, early dismissal 12:00", "21 Dec Winter break (until 01 Jan)", session "03 Aug - 28 May, Term 2", "Week 20 of 43". The DB session is 01 Apr 2026 - 31 Mar 2027 | `components/admin/adminUi.tsx:145` (`AD_EVENTS` from `SCHOOL_TICKER_EVENTS`, not gated by backend mode), `adminUi.tsx:182` (`DEFAULT_SESSION`) |

| B3 | Online class attendance per student is invented and exportable as a record | Ended online class in Class One-A with `attendees_count` 3 and no per-student data > Online Classes > View > Export log | Only the stored count, or "no per-student data" | Drawer and CSV name Students 08, 07, 06 as Present, "8:00 am to 8:40 am, 40 min", and Students 05-01 as Absent. The first N students in the list are marked present. Host is shown "On Time, Joined 8:00 am" with no join data | `components/admin/AdminOverlays.tsx:1985` (rows from list index), `adDerive.ts` `ocHost` |

### Major
| ID | Finding | Expected | Actual | Where |
|---|---|---|---|---|
| M1 | Students page attendance is always 100% | Real percentage | "Average Attendance 100%, 0 below 85%" and 100% in the students CSV, while the DB has 2 of 12 absent. School Reports shows 75% for the same data (mean of the two class rates; per-mark rate is 83%) | `lib/services/adminApi.ts:98` (`attendancePct: 100`) |
| M1b | School Reports attendance is an unweighted mean of class rates | Present marks / all marks | 75% where 10 of 12 marks are present (83%): a 4-student class counts as much as an 8-student class | School Reports page |
| M2 | Overview "Attendance Today" ignores saved marks | 2/2 sections marked | "—, 0/2 sections marked" with 12 marks in the DB for today | `AdminOverview.tsx` |
| M3 | Attendance page opens with no class selected | First class loaded | "Select..." and "No students in this section yet." on a campus with 12 students | `AttendanceView.tsx` |
| M4 | Online class live status uses a fixed clock of 10:20 | A class that started 10 minutes ago is Live | Started at 9:33 pm, viewed 9:43 pm: "Scheduled, Not Started", Live Now 0 | `components/admin/adDerive.ts:9,32` (`DEMO_NOW`) |
| M5 | Link Siblings reports success but saves nothing and creates no login | Family stored; portal login created when the box (ticked by default) is on | Toast "Siblings Linked ... under one login". `students.family_id` null, no profile for the email, 0 families after reload. Missing `family_id` write is KNOWN; the false "one login" claim is new | `adminUi.tsx:95` (`fam` not persisted), family overlay in `AdminOverlays.tsx` |
| M6 | Editing a staff member's login email is silently dropped | Saved, or field read-only | Field editable, toast "Staff Details Saved", DB keeps the old email | Edit Staff drawer, `adminStore.tsx` `updateStaffMember` (patch has no email) |
| M7 | Undo after deleting staff creates a different account | Same account back | Profile id `03cb58db` before, `bcc7da17` after Undo; old password no longer belongs to the account. Undo also queues a new `credentials` email to the staff member | `AdminOverlays.tsx:927-935` (Undo calls `addStaffMember`) |
| M8 | Date of a one-time purchase is ignored | Purchase dated 12 Nov counts in November | Stored with `created_at` 16 Dec (today); `assets` insert has no date | `app/api/admin/expenses-assets/route.ts` |
| M9 | Test type, start time, duration and syllabus are discarded | Saved as entered | Entered 11:30, 45 min, syllabus text: toast says 11:30, after reload 9:00 am, 20 min, no syllabus. Type Practical with a neutral title: toast says practical, after reload Unit Test (type is derived from the title) | Schedule Test drawer, `tests` table |
| M10 | Admit Student discards date of birth, gender, relation and home address | Saved, or fields not shown | "Student Admitted"; profile drawer after reload shows DOB "—", Address "—", relation "Guardian" | Admit drawer, `students` table has no such columns |
| M11 | Roll numbers are wrong in the DB and on screen | Next free roll stored; stored roll displayed | Toast "roll 09", DB `roll_no` 1. Both CSV-imported students stored as `roll_no` 1. Exams shows roll by list position: QAAD-3 as 02 (DB 3), QAAD-99 as 09 (DB 99); a bulk-printed result card read "ROLL NO. 01" for QAAD-3 | `app/api/admin/students/route.ts`, `students/import/route.ts` |
| M12 | Success is shown before the server answers | Error only when the save fails | Offline: "Expense Recorded" + row in the list + "Failed To Fetch" twice; 0 rows in DB. Amount 99999999999: "Expense Recorded" + out-of-range error | `adminStore.tsx` `writeThrough` (optimistic, toast fired by caller) |
| M13 | Feature toggles are not enforced on admin write APIs | 403 when the module is off | With expenses off `POST /api/admin/expenses-assets` 201; with test schedule off `POST /api/admin/tests` 201 (pages themselves are blocked) | `app/api/admin/*` (no module check) |
| M14 | Academic session edit does not change the school's session and differs per campus | One session, stored in `academic_sessions` | East edited to 11 May - 19 Feb: kept for East only (ui-state), DB still 01 Apr - 31 Mar, West admin sees the demo 03 Aug - 28 May | `adminUi.tsx` `ext.session` |
| M15 | Staff attendance API reports success when nothing was written | 403/404 or an error | `POST /api/admin/staff-attendance` with another campus's or another school's staff id: 200 `saved:1, pendingMigration:true`, 0 rows. No data crosses, but any DB error naming the table is treated as "migration pending", so a real failed save would look saved | `app/api/admin/staff-attendance/route.ts` error branch |
| M16 | Online Classes "All" tab shows today's classes only | All classes of the campus | Default view is `today` while the "All" tab is highlighted. A class from 14 Dec is counted in "History" but missing from the list until History is opened | `components/admin/OnlineClassesView.tsx:45,63,213` |

### Minor
| ID | Finding | Evidence |
|---|---|---|
| m1 | API returns 500 on bad input, some with raw DB text | `POST admin/students {"full_name":123}` 500; amount 99999999999: `out of range for type integer`; `DELETE admin/classes?id=not-a-uuid` and `admin/tests?id=not-a-uuid`: `invalid input syntax for type uuid` |
| m2 | `DELETE /api/admin/expenses-assets` for another campus's id answers 200 | Row is untouched; should be 404 |
| m3 | Raw UUIDs shown as references | Online class rows ("40 min · 0277373a-..."), expense rows and drawer, complaint ID column, "Response Sent" toast |
| m4 | Expense amount 99.9 stored as 100 | No warning |
| m5 | Expense vendor, payment method, invoice no. and asset location are not stored | No columns; fields shown in the form |
| m6 | Profile phone accepts letters | `abcdef` stored |
| m7 | Read notifications come back unread after reload | Badge 2, open and close: 0, reload: 2 |
| m8 | Inactive staff appear in the staff attendance register and in the Overview staff count | `QA-Test Admin Inactive` |
| m9 | Tables clipped at 1024px | Setup staff 44px, Students class summary 133px, Students list 35px, Online 97px, Test week grid 258px, Complaints 84px (View / Reply cut off) |
| m10 | Redundant export buttons | `Export` + `CSV` + `PDF` side by side on Students, Online, Test Schedule, Expenses, Complaints |
| m11 | Low contrast | "Holiday" badge 3.13:1 on Overview; "50%" 3.25:1 on School Setup |
| m12 | Empty Test Reports text is missing the class name | "No marked tests for yet." on a school with no classes |
| m13 | Guides grid: last card much narrower than the cards above | 363px vs 1120px (`ux-checks`, UNEQUAL-CARDS; not judged by eye) |
| m14 | Empty Overview chart repeats its y-axis labels | 0, 0, 1, 1, 1 on a school with no data |
| m15 | Login error disappears by itself after about 3 seconds | "Invalid email or password for ..." gone at ~3.6s. Shared login card, so check again in the other roles' turns |

### Questions for the owner
1. A campus admin can rename the **whole school** (Setup > Edit Profile, and `PATCH /api/admin/branding`). East admin's rename changed `schools.name`, the West campus and the login page. Should school name, logo and accent colour be Executive-only? `admin/whatsapp-config` is the same class of school-wide setting (its write was not exercised) and should follow the same answer.
2. For B1: should the app really send absence alerts, or should the sentence be removed? The sentence comes from the locked design, and the Teacher portal has the same page.
3. The import sample CSV downloads as a `.zip` (the existing zipped-export policy), but the import picker needs the unzipped file. Keep it zipped?

### Reuse note for the developer
Commit `7df68e3` fixed Executive findings of the same kind as several items here (staff edit/undo, expense handling, module checks on APIs, raw ids, table fit). `executive/issues` already has the `schoolModuleOn` check that M13 needs. Read that commit before writing new fixes.

## 3. Passed
- Role x API grid: 11 `admin/*` routes x 5 methods x 6 contexts, 318 calls (mutating admin calls on ptms, subjects, whatsapp-config skipped), nothing open to anonymous, no 5xx on empty bodies.
- Page routes: 75/75 requests to `/admin/*` as anonymous, group, accountant, teacher, parent redirected.
- Reads: 37 checks with own, other-campus and other-school parameters, no foreign rows.
- Writes: other-campus class, test, expense, issue, staff and other-school issue, staff untouched. Class room, issue reply, staff attendance and expense delete were re-run with a positive control: the same request succeeds on the admin's own row and changes nothing on the foreign one.
- Escalation: `superadmin` / `group` role refused on create and edit; staff create with another campus id forced to own campus; super-admin APIs 403.
- Locked school: 10/10 write APIs 403.
- Modules off: 6/6 pages show the turned-off card.
- Staff deactivate through the UI blocks sign-in; reactivate restores it.
- Form validation messages shown and nothing stored: rules 250% / -5, PTM end before start, admit with phone `abcdef`.
- Result card of a marked student: 480/600, 80%, grade A, position 1st of 1, correct.
- Auth: same message for wrong password, unknown email, inactive admin and other-school admin; inactive admin refused, forced password change (lands on settings, URL bypass blocked, no failed API calls), signout 401, replayed cookie 401, deep link returns to `/admin/expenses`, Forgot Password same response for known and unknown email.
- Password change: wrong current, weak, mismatch refused; valid works, old fails, new signs in.
- Stored XSS (student name, complaint subject/detail): not executed on 7 pages.
- CSV export: own campus only, formula cell neutralised (`'=1+2`).
- Double click on Admit student: 1 row.
- Bulk result card print opens with the campus's own students.
- Fee figures match DB (PKR 74,000 of 120,000, 62%); expenses match DB (PKR 45,000 this month).
- `npm run typecheck`, `npm run lint:tokens`: pass. Production build: pass.

## 4. Toast truth table
| Action | Toast | Stored | After reload | Result |
|---|---|---|---|---|
| Admit student | Student Admitted | row + December challan; roll 1, DOB/address dropped | present | FAIL (M10, M11) |
| Import CSV (2 valid, 1 bad class) | 2 Students Imported | 2 rows, roll 1 | n/a | FAIL (M11) |
| Add section | Section Added | row | n/a | PASS |
| Delete section with 4 students | Section Deleted (4 students kept) | row gone, students kept | n/a | PASS |
| Add calendar event | Added To Calendar | campus ui-state | present, hidden from other campus | PASS |
| Edit session dates | Academic Session Updated | campus ui-state only, DB unchanged | East only; West sees demo dates | FAIL (M14) |
| Edit discount rules | Discount And Concession Rules Updated | DB 12%, 750 | yes | PASS |
| Edit campus profile (name) | School Profile Saved | `schools.name` | n/a | Question |
| Schedule test | Test Scheduled ... 11:30 am | row without time/duration/syllabus | 9:00 am, 20 min | FAIL (M9) |
| Remove test + Undo | Test Restored | 1 row | present | PASS |
| Schedule PTM | PTM Scheduled | yes | present | PASS |
| Link siblings | Siblings Linked ... under one login | nothing | 0 families | FAIL (M5) |
| Running cost, past month | Expense Recorded | November, amount 100 for 99.9 | present | FAIL (m4) |
| One-time purchase, past month | Asset Recorded | dated today | today | FAIL (M8) |
| Complaint empty reply | Enter A Response Before Sending | nothing | n/a | PASS |
| Complaint reply | Response Sent ... Email queued (no provider connected yet) | reply stored | n/a | PASS |
| Add staff | Staff Member Added + credentials drawer | profile, forced password | present | PASS |
| Edit staff email | Staff Details Saved | no | n/a | FAIL (M6) |
| Delete staff + Undo | Restored | different account id, credentials email queued | listed | FAIL (M7) |
| Staff attendance, 1 absent | Staff Attendance Saved | `staff_attendance` row `A` | n/a | PASS |
| Student attendance | Attendance Saved | marks stored; no alerts | marks present | FAIL (B1) |
| Save profile / clear phone | Profile Updated (one toast) | yes, both | n/a | PASS |
| Change password | Password Updated | yes | new signs in | PASS |

## 5. Carried-over items (`docs/qa-cases/admin/_carried-over.md`)
- Two toasts on profile save: not reproduced (one toast).
- Clearing the phone keeps the old number: not reproduced (DB empty after save).
- 13 x 403 on forced sign-in: not reproduced (0 failed API calls).
- Bell unread after reload: still fails (m7).
- Deep-link `next` restore: PASS.

## 6. Scripted passes
- `layout-audit.cjs`: `SUMMARY screens=98 findings=6 widths=375,768,1024,1280,1366,1440,1920 roles=admin` (all six are m9).
- `ux-checks.cjs`: 14 pages, 6 findings: m11 (2), m13 (2), and 2 DUPLICATE-CONTROL hits on `Export CSV` + `Export PDF`, judged false alarms (different formats).
- For these two scripts the QA school's slug was set to `beacons` (their login path), so their frames show the demo ticker.

## 7. Visual evidence
Opened by eye: 1440 Overview, Attendance, Settings, Online Classes; 1024 Students, Online Classes, Test Schedule, Complaints; 375 Attendance (first viewport). The other audit frames were not reviewed by eye. `web/issues/` holds no School Admin case.

## 8. Not run
Real email and WhatsApp delivery; `qa-fuzz`; `qa-gate` / full element matrix; full `controls-sweep` (every control on every page); `supabase-admin-full-qa.cjs` (written for the Beaconwood seed on :3011; replaced by the `ad-*` scripts below); mock-mode baselines, design strict/overlay diffs, `smoke.cjs`; logo and picture uploads; keyboard walk; two tabs; slow network; 20+ row pagination; individual result card print; Reports and Expenses PDF contents; effects in other roles' portals.

## 9. Test data
Created only in the local DB (five QA-Test schools and their users and rows); all removed by the snapshot restore. The restore also clears auth sessions and refresh tokens in the local DB, and discards anything written to it between a snapshot and its restore. Last code edit: none.

## 10. Re-run
From `web/`, with local-DB env and `APP_URL=http://localhost:3013`, `SA_OUT=<dir>`: `qa-db.cjs snapshot`, start a Supabase-mode build on :3013 with mail keys blank, then `ad-setup.cjs`, `ad-walk.cjs`, `ad-flows.cjs`, `ad-sec.cjs`, `ad-more.cjs`, `ad-verify.cjs` (fresh fixture before `ad-more` and `ad-verify`; the ended online-class drawer and position-based roll were confirmed with a one-off probe); finish with `qa-db.cjs restore`.

## 11. Fixes (2026-12-16, local, uncommitted, not deployed)

**Before deploying:** apply `supabase/migrations/202612170001_school_admin_fields.sql` (additive columns on `tests`, `students` and `parent_students`, and the function `campus_attendance_summary`). The new code needs all of it. It has been applied to the local Docker DB only.

| ID | Status | Change |
|---|---|---|
| B1 | FIXED | The "absence alerts sent to parents" clause is hidden in Supabase mode. Alert sending was not built. |
| B2 | FIXED | Demo events only for mock mode and the Beaconwood slug. Session comes from `academic_sessions`. |
| B3 | FIXED | Supabase mode shows only the stored count: no per-student rows, no log export, no host join claim, no "auto-marked" wording. |
| M1, M1b | FIXED | Per-student percent from attendance rows (`GET /api/admin/attendance-summary`); School Reports average is weighted by marks. |
| M2 | FIXED | Overview reads today's register. |
| M3 | FIXED | First class is selected once classes load. |
| M4 | FIXED | Live / ended status and "today" use Pakistan time in Supabase mode (the UTC-date part was fixed on 2026-12-17, see section 13). |
| M5 | FIXED, with an open question | `POST /api/admin/families` stores `family_id` and creates or reuses the parent login. Unlinking does **not** revoke that login's `parent_students` rows (question 4 below). |
| M6 | FIXED | Login email is read-only when editing staff. |
| M7 | FIXED | Delete suspends at once and removes the row after 10s; Undo reactivates the same account and sends nothing. |
| M8 | FIXED | Purchase date stored as the asset's `created_at`. |
| M9 | FIXED | New columns `test_type`, `start_time`, `duration_min`, `topics`. |
| M10 | FIXED | New columns `gender`, `date_of_birth`, `guardian_relation`, `address`. |
| M11 | FIXED for new rows | Admit and import store the next roll in the class; screens show the stored roll. Existing rows are not rewritten: a class that already holds duplicate roll numbers keeps displaying admission order. |
| M12 | FIXED | Store writes resolve to success/failure; success toast and drawer close only after the server accepts. Offline shows one plain message. |
| M13 | FIXED | Module checks on expenses-assets, tests, ptms (PUT), students, students/import, families. |
| M14 | FIXED | `GET/PATCH /api/admin/session`. Term and dates are **school-wide** (one row per school); working days stay per campus. |
| M15 | FIXED | Staff ids are verified against school and campus; only a missing-table error counts as migration pending. |
| M16 | FIXED | "All" is the default view in Supabase mode. |

Minors m1-m15 and owner questions 1 and 3 were not in scope and are unchanged. Question 2 was resolved as "hide the sentence" (B1).

**New question for the owner**
4. After a child is unlinked from a family, the family's parent login still sees that child in the Parent portal, because access lives in `parent_students` and unlink only clears `students.family_id`. There is no screen to revoke it. Should unlink also remove the child from the shared login? Automatic removal can also cut off a parent who was linked on purpose, so it needs a decision.

**Cross-role impact, for those roles' own QA turns (not tested here)**
- Accountant: `mapStudentRows` is shared, so Accountant roll numbers now come from `roll_no` too; `expenses-assets` POST/DELETE now check the Expenses module; assets can carry a past `created_at`.
- Teacher: `PUT /api/admin/ptms` is used by Teacher and now checks the PTM module; `tests` rows have new nullable columns. The Teacher attendance page has the same design sentence as B1 and was not changed.
- Parent: can receive new logins from Sibling Links.

**Verification**
- `ad-fixes.cjs` on a fresh fixture, production build, local DB: `SUMMARY pass=65 fail=0`. With 50,400 attendance rows on the campus, the summary API answered in 244ms and Record Expense showed its toast in 614ms. The same script against the unfixed build failed on each finding. Two checks (M2, M4) each failed once in an earlier full run; M4 passed unchanged on re-run, M2 got a wait for its async data.
- `ad-sec.cjs` on the fixed build: the only findings are question 1 (branding rename) and the m1 500s.
- `npm run typecheck`, `npm run lint:tokens`, production build: pass.
- Mock mode against an untouched build of `68aeb2a`, `ROLE=admin`: `strict.cjs` output identical; `overlaydiff2.cjs` identical except `ad-stu-profile` 34 -> 32 diff lines (closer to design); `smoke.cjs` fails the same 10 steps as that build (carried over, not caused here).

## 12. Owner decisions (2026-12-17), fixed locally
| Question | Decision | Change |
|---|---|---|
| 1. Campus admin can rename the school | Only the Executive Principal renames it | `PATCH /api/admin/branding` refuses `name` from role `admin` (403); the name field in School Admin > Edit Profile is read-only; Executive > Account Settings has a School Name field. Logo and accent colour were not part of the decision and are unchanged. |
| 3. Import sample CSV is zipped | Plain CSV | `ImportStudentsModal` calls `downloadCSV(..., false)`. Other exports stay zipped. |
| 4. Unlinked child still visible to the parent | Not visible after unlink | `parent_students.family_id` marks access granted by Sibling Links. Unlink, Unlink family, dropping a child in Manage, and changing the family login email remove that access; Undo restores it. A child's own guardian login (from admission, `family_id` null) is never removed. |

Checks: `ad-fixes.cjs` steps D1-D3, 25/25; the earlier 65 checks pass on the same build (run with `TZ=UTC`; in PKT after midnight 3 of them fail on the M4 UTC-date bug). `ad-sec.cjs`: the branding rename finding is gone.

For the Parent portal's QA turn: a parent login can now end up with zero children after an unlink.

## 13. Midnight date bug (2026-12-17), fixed locally
- Cause: `getAppToday()` and a dozen copies used `toISOString()`, the UTC date. From 00:00 to 05:00 PKT that is yesterday.
- Fix: `appDate()` / `appTime()` in `lib/config/demoDate.ts` (`Asia/Karachi`), used by `getAppToday`, the API date defaults of all roles, `minTodayIso` and the online-class clock. `students.admitted_on` default changed in migration `202612170001`. Accountant `addDaysISO` had a separate off-by-one (local parse, UTC format), also fixed.
- Verified live at 00:32-00:45 PKT with the server in UTC: M2, B1, M4 failed before the fix; `ad-fixes.cjs` 90/90 after it. Other roles' screens were not tested separately.
- For each other role's QA turn: check date defaults (payments, payroll, diary, notices, expenses).

## 14. Minors m1-m15 (2026-12-17), fixed locally

Uncommitted, not deployed. Each scriptable item failed on the previous build before it was fixed.

| ID | Result |
|---|---|
| m1 | Fixed. Non-string fields answer 400, non-UUID ids answer 404, amounts outside int4 answer 400 with a readable message. |
| m2 | Fixed. `DELETE /api/admin/expenses-assets` answers 404 when no row of the caller's campus matched. |
| m3 | Fixed. UUIDs display as a short reference (`#1A2B3C4D`, `lib/utils/shortRef.ts`) in rows, drawers, the reply toast and PDF exports. CSV exports keep the full id. |
| m4 | Fixed. Amounts must be whole rupees, checked in the form and in the API. |
| m5 | Fixed. New nullable columns (added to migration `202612170001`): vendor, payment method, invoice no. on expenses and assets; location and useful life on assets. Shown in the list, drawer and exports. The "asset tag will be assigned" line is hidden in Supabase mode, because no tag is stored. |
| m6 | Fixed for School Admin (form and `PATCH /api/auth/me`). Teacher, Accountant and Parent are still unchecked: their own QA turns. |
| m7 | Fixed. Read ids are kept per user in localStorage (same as Super Admin) and keyed by complaint id / date instead of list position. Per browser, not per account across devices. |
| m8 | Fixed. Inactive staff are left out of the Overview count and the daily register (unless marked on that day); the monthly track keeps anyone with marks in that month. |
| m9 | Fixed. Admin tables and the test week grid fit at 901-1320px (`design-fixes.css`), including Exams (293px at 1024, not in the original list). Phones keep the sideways scroll. |
| m10 | Fixed. Supabase mode shows CSV + PDF only; the design's extra Export button (and its "all students" modal) is hidden. |
| m11 | Fixed. Holiday badge 4.88:1, Teacher Child percentage 5.07:1. |
| m12 | Fixed. A school with no classes reads "No classes yet. Add a class in School Setup, ...". |
| m13 | Not a bug. The wide card is the design's featured "Start here" guide (`school-admin-locked.html`); checked by screenshot. |
| m14 | Fixed. An empty expense chart uses integer ticks 0-4. |
| m15 | Fixed. A failed live sign-in shows the message inside the login card until the email or password is edited. Shared card, so it applies to every role. |

Verification on the production build, local database: `ad-fixes.cjs` 132/132 (42 for the minors, 65 blockers and majors, 25 owner decisions; run as `STEPS='^m'`, `'^(?![Dm])'`, `'^D'`), `ad-sec.cjs` 90 PASS and no findings, `ad-visual.cjs` no sideways table scroll at 1024, 1280, 1366, 1440, typecheck, token lint, build. Mock-mode design parity scripts and other roles' suites were not re-run.

Seen while testing, not changed: `POST /api/admin/students` stores `guardian_phone: "abc"` (no format check on guardian phones).

After the fixes, `layout-audit.cjs` at 1024/1280/1366 (fixture login preloaded in place of the `/beacons` one): 1 finding, Logout button on Settings clipped by 6px at 1024, not changed. `ux-checks.cjs`: no contrast findings; remaining hits are unequal cards (Guides = m13, Online live card) and two CSV/PDF "duplicate" false alarms.

Open for the owner or a later run:
- m10 removes a button the locked design has. To confirm with the owner. With it goes the filtered-vs-all modal on Students and the Replies / Last reply columns in the Complaints PDF.
- By code reading, the bell's "N sections not marked today" notice is built from the class count and does not check today's attendance, so it shows on a day when every section is marked.
- Campus contact phone (School Setup > Edit Profile, `PATCH /api/admin/branding`) was not checked for a format rule.
- `docs/qa-specs/admin` baselines (mock) were not re-run after the Holiday badge colour change.
