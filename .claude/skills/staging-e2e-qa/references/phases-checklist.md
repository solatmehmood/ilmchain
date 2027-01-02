# Phase checklists (2, 3, 7, 8). Counts per section in the report; a section not run = `NOT RUN + reason`.

Roles: Super Admin (`/login`), School Owner (`group`, `/owner/*`), School Admin (`/admin/*`), Accountant, Teacher, Parent (`/<slug>/login`). Both schools, every campus (admin/accountant/teacher scoped to own campus). Pages per role: `.claude/skills/_shared/app-knowledge.md` §3 + `docs/modules/<role>.md`. Expected behaviour of every button: the module doc; anything undocumented is itself a finding (add it to the doc).

## A. Per-role walk (phase 2) — repeat for each role × school
Order: operator walk → controls enumeration → forms/edges → states → reload.
1. **First use**: login URL for the role; wrong password / unknown e-mail give the same generic text; wrong portal (parent on admin URL) refused; inactive profile refused; slug that doesn't exist shows `TenantNotFoundCard` (no demo login link); temporary password opens Overview (no forced change); sign-out kills session (back button, replayed cookie → 401); expired/garbage cookie.
2. **Landing + every page**: enumerate pages from sidebar, bottom nav (375px), quick search (Ctrl/Cmd+K, `/`), bell items (each opens what it is about), profile menu (Logout subtitle "Sign out of <school>"), settings, guides. `enumerated 0` on any page = tool failure.
3. **Every control** (`controls-sweep.cjs` pattern, staging copy): buttons, links, tabs, switches, filters, sort headers, row clicks, pagers, Export buttons (CSV only), print views. For each: effect = module doc? Double-click guard? One toast, correct text/tone/actions, Undo restores.
4. **Every form/drawer** (`element-inventory.cjs`, `qa-gate.cjs` rows): per field — label, type, placeholder vs prefilled, required marker, maxlength, bad inputs (empty, whitespace, 1 char, max+1, 5,000 chars, decimals, negatives, 0, 1e9, text in number, past/future dates, invalid e-mail/phone/CNIC, `<script>`, `' OR 1=1 --`, emoji, Urdu/RTL, leading/trailing spaces, duplicates), error wording (no raw field names `Amount_pkr…`, no `undefined/null/NaN`), nothing saved on invalid, Add vs Edit parity, persisted after save+reload, shown in list/KPI/export, focus order, Esc/outside-click/back mid-form (no partial save, scroll restored), 375px rendering.
5. **States per page**: loading (no fake zeros — loading ≠ empty), empty, 1 row, 20+ rows, 1,000+ rows (paging), error (API 503 shows "could not load", not 0), disabled/read-only, long text, overdue banner, school signed out.
6. **Role-specific must-checks**
 - *Super Admin*: Add School (fee, monthly/yearly, features, roles, slug, duplicate, bad e-mail, XSS name), Edit (slug follows name until edited, students approx field), Lock/Unlock, Mark Paid, Payment History, Roles tab support login for every role, delete → Deleted → restore, features toggles → school's roles gain/lose the feature (route + API), billing e-mail settings, revenue (no duplicate Export), guides upload, settings/change password, credentials resend, onboarding and billing-status mail triggers.
 - *School Owner*: campus selector, students, results, staff directory (add/edit/suspend/reactivate/delete with Undo; Replace Campus Admin inside Edit; Add/Pay salary), finance (Fees/Expenses tabs, month filters incl. past months), ops (Students/Staff/Issues tabs), complaints, notices (publish once — double-click must not duplicate), school rename in Account Settings (only owner), one-campus vs multi-campus visibility, alumni.
 - *School Admin*: staff page, School Setup tabs (calendar, classes and fees, subjects, discounts), setup (timetable + Class timings drawer, syllabus, session/term, discount rules), students (add/edit/CSV import/transfer/leave/siblings/families), attendance (students + staff), online classes, Results (tabs Tests / Exams), PTM, reports (every tab, default month), expenses/assets, complaints (reply; "Notify via Email" default), promotion confirm for own campus, alumni, branding/logo upload, Account/profile.
 - *Accountant*: Fees And Challans (class list, fee rules, class sheet, bulk vouchers, challans (generate month/campus/class, regenerate = no duplicates), collections, record payment (Cash / 1Link, installments, proof view, receipt print), defaulters (counts equal everywhere), reminders (needs guardian e-mail → clear message when absent), Staff Payroll (salaries, salary rules, pay), activity log.
 - *Teacher*: own classes only (attendance, marks, diary, tests, online class require meeting link), students roster (private fields), feedback incl. About Students, PTM, syllabus progress, timetable view, promotion recommendation (Promote/Repeat), overview cards (no "undefined", no `toFixed` crash, trends over the period not just today).
 - *Parent*: menu of 6 items, child pills, fees (To Pay / Paid), (voucher, Amount Due incl. fine, receipt, proof view; no "Record payment"), Overview attendance strip, Homework And Notices, Studies And Results tabs, teacher feedback, complaints, meetings, passed-out child still accessible.
7. **Reload persistence**: after every write, `page.reload()` shows it; second browser/tab sees it; open the same page in 2 tabs, edit in one.
8. **Telemetry** (zero tolerance): `console.error/warn` from our code, `pageerror`, unhandled rejection, any unexpected 4xx/5xx, failed asset, `naturalWidth===0`, hydration/React key warnings, blocked 403s on forced first sign-in (known in Teacher), duplicate "Unauthorized." toasts on session end.
9. **Operator-eye list** (`docs/qa-cases/_tester-eye.md`, checklist §12): landing per profile state, toast count, KPI change-then-revert polling, Add→Edit round trip, derived fields, duplicate controls, read/unread bell, contrast, composition.

## B. Cross-portal sync matrix (phase 3)
For each row: create in the origin role → reload → verify in every listed role (exact figure/text) → verify roles that must NOT see it → edit → delete/Undo → re-verify → totals reconcile. Check both schools and, for School B, each campus boundary (campus 1 data absent for campus 2 admin/accountant/teacher; present for the owner).
| Origin write | Must appear / update in |
|---|---|
| Super Admin: add school, feature/role toggle, Mark Paid, lock | School login works; features/routes/menus appear/disappear for every school role; locked = signed out; Super Admin Overview/Schools/Revenue/Payment History |
| Super Admin / owner / admin: add campus, change head | Owner campus selector, admin campus list, teacher/parent campus labels |
| Owner/Admin: add staff, change role/status/leave | Staff directory, login access (inactive refused), teacher class assignment, payroll staff list, bell, counts on overviews |
| Admin: classes/sections/subjects/timetable/class timings | Teacher timetable/classes, parent timetable/diary, attendance registers, test class pickers |
| Admin: admit/edit/transfer/leave student, CSV import, siblings/family link | Class lists, teacher roster, accountant fee lists/defaulters, parent children switcher + family concession, owner counts, Super Admin enrolled |
| Accountant: fee structure, discount rules | New challans only; Admin discount rules page (shared); parent voucher |
| Accountant: generate challans | Parent fees, admin reports/overdue, owner finance, defaulters, WhatsApp/e-mail reminder logs |
| Accountant: record/refund payment, proof | Challan status everywhere (one rule), parent receipt + balance, owner collected/outstanding, admin reports, accountant collections/overview, activity log, `notification_logs` |
| Teacher: attendance | Admin register/Monthly Track/Needs Attention, parent attendance, owner attendance today/term, student % everywhere |
| Teacher: exam marks, tests, diary, online class | Admin exams/test reports, parent report card/tests/diary/online, promotion suggestions, owner ops |
| School Admin: calendar entry or holiday | Parent Overview, attendance strip, teacher attendance closed |
| Teacher: feedback about a student | Only that child's parents (page, Overview, bell) |
| Super Admin: support login as any account | Same screens and rights as that account; banner; Exit |
| Teacher: promotion recommendation → admin confirm per campus → Start New Year (only when all campuses confirmed) | New session, class rosters, alumni, parent access to passed-out child, challans for new year; owner has no part |
| Admin/Owner: notices | Audience roles' bell + Notices; non-audience absent |
| Parent: complaint / PTM request | Admin/owner complaints with category + child, replies back to parent, PTM approve/decline both sides |
| Admin: expenses/assets; Accountant: payroll approve/disburse | Owner finance/Net Surplus, reports, payroll slip view for staff, accountant overview |
| Settings: profile, avatar, branding/logo, school rename (owner), change password | Topbar, sidebar, login page branding, all roles of that school |
Also: realtime/consistency when two roles act on the same record at once (admin edits student while accountant pays); stale page after another role's write refreshes on reload.

## C. UI, layout, accessibility, performance (phase 7)
- `layout-audit.cjs` per role at 375/768/1024/1280/1366/1440/**1920** (staging copy; finish with a `SUMMARY` line). Open **every** screenshot with the Read tool and answer the rubric (alignment, legibility/contrast ≥ 4.5:1, duplicates, completeness, consistency, polish). Also capture drawers, menus, tabs, empty/error/loading, print views. Past-defect cases (`_shared/visual-and-truth-checks.md`) each named PASS/FAIL.
- Known 375px fixes to re-check: report card Percentage column, attendance register, promotion table, Overview pills.
- `ux-checks.cjs` (duplicates, contrast, opacity, unequal cards, floating actions, form parity, prefilled defaults, bell read-state, ENUM-ZERO).
- Exports/print: Export (plain `.csv`, filtered rows, Urdu text), result card, challan, receipt, report card.
- A11y: labels, accessible names, focus ring, `aria` on tabs/drawers, Tab trapped inside open drawer, keyboard-only flow.
- Network: Slow 3G and offline mid-submit (clear error, no silent loss, retry safe), refresh mid-flow, session expiry mid-action (one message, return to login with `?next=`).
- Performance at seed volume: median/p95 of every API route and page load per role; any > 2 s noted, > 8 s = major; compare to function-region finding.
- Wording: no "SMS" anywhere (`grep -ri sms` over rendered text and e-mail templates), brand "Ilmchain", "Tests And Exams", "Running costs"/"One-time purchases", "School Owner" (not Executive Principal) in all labels.

## D. Time, year and edge flows (phase 8)
Session rollover (April), January rollover, Feb 28/29, PKT midnight window (00:00–05:00 PKT), month filters on past months, new school session = current April–March, promotion/Start New Year (irreversible on seed data → run it on a **throwaway school** created for this, then verify, never on School A/B), alumni, student transfer/leave mid-month fee effects, school overdue/locked/trial end, deleted school restore, sibling discount after a sibling leaves, concession change mid-year, class with 0 students, school with 0 campuses data, campus with 1 student, 5,000-char text fields, concurrent admin edits.
