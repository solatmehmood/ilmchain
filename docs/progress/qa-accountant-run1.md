# Accountant pre-production QA, run 1 (2026-12-17)

**Verdict: FAIL (coverage PARTIAL: accessibility, baseline diff and design parity not run). Not ready for a real school.** 7 blockers, 16 majors, 14 minors, 4 questions for the owner.
Mode: report first. **No source code was changed.** Fix only what the owner confirms.

## 1. Scope and environment

- Role: Accountant. Modules: Overview, Class Fees, Fees And Challans, Collections And Receipts, Defaulters List, Staff Payroll, How To Use, Account Settings.
- Production build of branch `fix/school-admin-qa-run1` (`487b133`) on port 3013, local Docker Supabase, email provider keys blank.
- Isolated `QA-Test` schools (main two-campus school, second school, locked, fees-off, empty, volume). Apex Public School not used.
- Changed source files: none. Added: this report and lessons in `docs/qa-cases/_lessons.md`.

## 2. Result per flow

| Flow | Result |
|---|---|
| Sign in, routing, sign out, inactive account | PASS |
| Campus and school isolation (API + RLS reads) | PASS |
| Read-Only Lockout (API + UI) | PASS |
| Record a payment | PARTIAL: saving works; B2, M5, M16 |
| Generate vouchers | FAIL: B4, B5 |
| Voucher document and print | FAIL: B1, M1, M15 |
| Customize voucher, discounts, installments, activity charges | FAIL: M2, M3, M4, M11, M12 |
| Totals on Overview / registers | FAIL above 1,000 rows: B3; M10 |
| Defaulters and reminders (no delivery) | FAIL: B6, m11 |
| Payroll | PARTIAL: server calculation right; M6, M7, M8, M5 |
| How To Use, quick search, empty school | PASS |
| Settings | PARTIAL: saves; m5, m9 |
| Fees feature switched off | FAIL: M9 |

## 3. Findings

### Blockers (7)

- **B1. Every school's fee voucher prints the demo bank account.** Expected: the school's own account. Actual: `Meezan Bank · Clifton Branch`, `A/C 0101-0123456789 · Beaconwood Academy (Fee Collection)` on the vouchers of `QA-Test Ledger School`. Parents would be told to pay into the wrong account. Cause: hardcoded `SCHOOL_BANK`, `web/src/lib/design/acMarkup.ts:5`. Repro: Fees And Challans, open any voucher number. (The Parent fees page also says "Pay via 1Link, Meezan Bank"; check in the Parent run.)
- **B2. "Receipt issued" is shown before the server answers, also when the server refuses.** Repro: open Record Payment for a voucher, pay the same voucher from a second session, press Save in the first. Actual: `RC-97415846 Issued · PKR 8,700 Received. Challan fully paid.`, then the 400 error. That receipt does not exist in the database. A cashier could hand over a receipt for money that was never recorded. The same early toast causes most of the false successes in the truth table. Cause: optimistic `writeThrough` in `accountantStore.tsx`.
- **B3. Money totals are silently wrong past 1,000 rows.** QA school with 1,100 paid vouchers, PKR 1,100,000 in the database: Overview, register and Collections show PKR 1,000,000 and 1,000 rows, no warning. Cause: unpaginated GETs for challans, payments and students against PostgREST `max_rows` 1000 (local config; check the hosted projects' setting).
- **B4. "Generate" on one student's row bills the whole grade.** Class Fees, Class One-B, Generate on Iqra only. Actual: 6 vouchers created, 4 of them in Class One-A, all due 10 Dec 2026, a week before today, so they are overdue at birth. Toast names one student.
- **B5. A class with no fee structure is billed an invented PKR 15,500.** Bulk generate, Class Three (no fees saved). Preview: `1 · PKR 0`. Created voucher: 14,000 + 1,000 + 500. Cause: fallback in `web/src/app/api/accountant/challans/route.ts:208`.
- **B6. "Remind All" emails defaulters who are filtered out.** Click the 61+ Days card: one row, button reads `Remind All (1)`. Press it: all 6 defaulters processed, 5 emails queued. With a search filter the button also reads (6). Rated blocker because the recipients are parents the user deliberately left out, the message cannot be unsent, and with B4 some of them owe only on vouchers that were created already overdue.
- **B7. An accountant can change a voucher's paid amount without any payment or receipt.** With the accountant's own token against Supabase REST, `update fee_challans set paid_pkr = 7777` succeeded (200, 1 row). No `fee_payments` row, no receipt. RLS allows direct updates of money columns. This is a path for hiding collected cash.

### Majors (16)

- **M1. Late fine cannot be collected.** Voucher prints `After due date PKR 9,450`; nothing adds the fine, and entering 9,450 is refused: `Amount cannot exceed the balance of PKR 8,700`.
- **M2. Customize Voucher deletes extra charges.** Voucher with Field Trip 1,100 and Lab Breakage 650: open Customize, change nothing, Save. Lab Breakage is gone from the database. The form holds only the first charge.
- **M3. Receipt leaves out extra charges.** Its lines add to 8,700, its total says 10,450. The payment summary shows "Fee for Dec 2026 PKR 8,700" above "Balance due PKR 10,450".
- **M4. Removing an activity charge that was already paid leaves the voucher overpaid.** Paid 9,900 on a voucher that is now 8,700, status Paid, no warning, no credit, and Remove asks no confirmation. Afterwards the Principal shows East collected PKR 33,395 while Accountant and School Admin show PKR 32,195 (the difference matches the 1,200 overpaid).
- **M5. Future payment dates are accepted.** Fee payment dated 9 Mar 2027 stored. Salary disbursement dated 9 Jun 2027 stored.
- **M6. Payroll preview total is wrong.** Preview `3 · PKR 243,500`, payslips created PKR 236,168. The preview never loads attendance (store fetches payroll without `month`), the server does.
- **M7. Staff with no salary structure get an invented salary.** PKR 65,000 + 5,000 is shown in Salary Structure and written into a generated payslip.
- **M8. An accountant can raise and pay their own salary alone.** Set own base to PKR 999,000 (200), generated May payroll, marked the own Draft payslip Paid (200). See Q1, Q2.
- **M9. Switching the Fees feature off does not switch off the API.** UI says Turned Off on Fees And Challans; as that accountant GET challans 200, POST activity 201, POST payroll 201. Overview still shows fee cards and actions.
- **M10. A student who left drops out of the lists but not out of the counts.** With one unpaid voucher of an inactive student: sidebar and Overview said 4 overdue / PKR 34,800, Defaulters listed 3 students / PKR 26,100, register hid the voucher. Once paid, its receipt row and PDF show a blank student name.
- **M11. Installment plans ignore money already paid and later charges.** 3 x 2,900 printed on a voucher with 3,000 already paid; adding an activity charge did not change the parts.
- **M12. Reference discount can be configured so it never works.** Edit Rules accepts Reference 40%; a hidden server cap is 25%, so applying the discount at its own default is refused.
- **M13. "Received by" on a receipt is whoever is looking at it.** Payment with `recorded_by` = School Admin, opened by the accountant: `Received by QA-Test Accountant East`.
- **M14. `/api/notify` accepts any recipient with caller-chosen content.** As accountant, `overdue_reminder` to an address that belongs to no guardian, with free text as the student name: 201 queued. With a live provider this would send mail from the product's domain.
- **M15. Voucher cuts off the student's name.** Preview and emulated print: `QA-Test Fa...`, `Class One-...`, `Guardian of...`; school name breaks one word per line; the PAID stamp covers the account number.
- **M16. "Reference" on Record Payment is thrown away.** Typed `QA-REF-991`; it is not stored.

### Minors (14)

- m1. API accepts month `2027-99` for payroll (payslips then show `undefined 2027`) and returns 200 for voucher generation.
- m2. Malformed ids and very large amounts return 500 with raw Postgres text (6 inputs). Five parallel Generate calls create no duplicates but 3 to 4 return 500.
- m3. Header says `Week 20 of 43` for this school; School Admin shows `Week 20 of 48` from the school's real session.
- m4. At 1024px six pages clip table columns (13 to 205px hidden).
- m5. Profile phone accepts `abc`.
- m6. Notifications: Mark All Read is undone by a reload.
- m7. Toasts cover the drawer's footer buttons (Save Payslip, Print Voucher) until they fade.
- m8. An unknown URL under `/accountant/` shows developer text: "wired into the M2 App Shell navigation and will be implemented next in M6".
- m9. Settings subtitle promises "school branding, and portal accent color"; the accountant has neither.
- m10. Tab counts disagree with the table under them: `Challan Register (18)` over a footer of 17; `Monthly Payroll (12)` over 3 payslips for December.
- m11. A defaulter with no guardian email is stamped as reminded today although nothing was sent.
- m12. The activity log records failed actions as done, e.g. "Class Three fee structure updated, now PKR 99,999,999,999" after a 500.
- m13. Receipt and payslip header ends in a stray separator: `QA-Test East ·`.
- m14. KNOWN (carried-over F1, F5): forced password screen fires 9 requests that 403, shows "Could Not Load Saved Data" twice, and its two cards differ in width.

### Questions for the owner

- Q1. May an accountant set their own salary and pay their own payslip, or does that need the School Admin or Principal?
- Q2. May a Draft payslip be paid without being Approved first? Today it can.
- Q3. Late fine: add it to the balance automatically after the due date, or take it off the voucher?
- Q4. Where should a school's bank account for vouchers be entered (needed for B1)? Suggested: per campus, edited by the Principal.

## 4. Passed checks

- Operator walk: all pages load for a live tenant, no console errors, no 4xx/5xx on load.
- Partial and full payments persist. Empty, 0, -5, 0.4 and over-balance amounts refused. Double-click Save records once. Five parallel full payments on one voucher: one 201, four 409.
- IDOR with positive control: other-campus and other-school vouchers, payslips, salaries and activities refused; `campusId` tampering ignored; checked rows of the other campus and school unchanged.
- Roles: teacher, parent get 403; principal read-only on payroll; School Admin allowed by design; anonymous 401; self-promotion blocked; old cookie 401 after sign-out.
- Read-Only Lockout: 5 write APIs 403, UI actions blocked with a clear message.
- Payroll server calculation with 3 absent days, edit, approve, bulk pay with double-click, salary edit.
- Cross-role reads: Parent sees the same balance and receipt (PKR 5,700 due, PKR 3,000 paid); School Admin matches the accountant's December figures; a campus notice reaches the accountant's bell.
- Empty school: clean zero states, no `undefined`, `NaN` or demo names.
- Search (guides, collections), pagination (20 per page over 1,000 rows), Ctrl+K opens, CSV / Export download and PDF opens, Record Payment drawer at 375px without overflow.

Scripted security and contract batch: 89 checks. 74 passed first time and 15 were flagged; 14 are real (listed above), 1 (lockout Record Payment) was a harness artefact and passed on re-run.

## 5. Visual and truth evidence

- Layout audit: `SUMMARY screens=56 findings=6 widths=375,768,1024,1280,1366,1440,1920 roles=accountant`. All 6 findings are `CLIPPED-X` at 1024 (m4). Table scroll at 375 and 768 is INFO.
- Screenshots opened and looked at (a selection of the 56 audit screens plus flow shots): Overview (375, 1440), Class Fees (1024), class fee sheet, Fees And Challans (1024), Fee Structure And Rules, Collections (1440), Defaulters (1366 and filtered), Payroll (375, 1440), How To Use, unknown URL, forced password screen, bell, and drawers: Record Payment (1440, 375), voucher, voucher with installments, voucher in emulated print, Customize Voucher, receipt, payslip, Generate Bulk Challans, class Generate, Generate Payroll, Edit Payslip, Disburse Salary, Salary Structure, Edit Fee Structure, Discount Rules, Add Activity Charge.
- Issue cases: images in `web/issues/` are from other roles; not re-tested in this run.

### Toast truth table

| Action | Toast | Server | True? |
|---|---|---|---|
| Partial payment | Receipt issued, balance 7,466 | 201, stored | Yes |
| Payment on a voucher paid elsewhere | Receipt issued, fully paid, then error | 400, nothing stored | **No** |
| Discount above cap | Voucher updated, then error | 400, unchanged | **No** |
| Customize a Paid voucher | Voucher updated, then error | 400, unchanged | **No** |
| Class fee 99,999,999,999 | Fee structure updated, then raw error | 500, unchanged | **No** |
| Payslip bonus 99,999,999,999 | Payslip updated, then raw error | 500, unchanged | **No** |
| Pay a payslip already paid elsewhere | 1 payslip marked paid via Bank Transfer | 200, `paidCount: 0` (it was paid in Cash) | **No**, and no error follows |
| Generate on one student's row | Voucher generated for Iqra | 201, 6 vouchers | **No** |
| Add activity charge | Applied, 3 challans updated | 201, 3 updated | Yes |
| Edit salary structure | Updated to 67,700 | 200, stored | Yes |
| Save discount rules | Rules updated | 200, stored | Yes |
| Save profile | Profile updated | 200, stored | Yes |

### Depth checklist counts

| Section | Count / result |
|---|---|
| Controls enumerated (operator walk) | 158 over 9 routes: Overview 18, Class Fees 17, Challans 33, Collections 20, Defaulters 20, Payroll 20, How To Use 11, Settings 15, unknown URL 4. Primary actions exercised; not every one of the 158 was clicked |
| Role matrix | 4 other roles (teacher, parent, principal, School Admin) x 4 endpoints = 16, plus 3 page redirects, 4 anonymous reads |
| Direct API, security, IDOR, contracts | 89 scripted checks |
| Edge inputs | amounts, dates, months, ids, integer overflow, percentages, working days, phone, avatar URL, passwords |
| Cross-role flows | Parent, School Admin, Principal reads; campus notice to bell |
| Telemetry | console errors and 4xx/5xx captured on the walk and write flows |
| Layout | 56 screens, 7 widths |
| Accessibility | NOT RUN |

### Carried-over items (`docs/qa-cases/accountant/_carried-over.md`)

| Item | Status |
|---|---|
| F1 settings layout on a forced accountant | Still open (m14) |
| F5 forced-state 403s | Still open: 9 requests (m14). No 4xx after the password is changed |
| Bell: items read | Items appear, including a campus notice; Mark All Read does not survive a reload (m6). Read-on-close not separately checked |
| Profile save toast wording | PASS: "Profile Updated" + "Your name, phone and picture are saved." |
| Landing per profile state | PASS: forced user lands on `settings?forcePasswordChange=1`, deep link is held there, `/accountant` after the change |
| Password policy | PASS: wrong current, mismatch, too short and no digit refused; valid change works, old password refused, new one signs in |
| Forgot Password (no delivery) | PASS: identical response and message for a real and an unknown email; recovery recorded for the real one |
| Sign-out cookie | PASS: replayed cookie gets 401 |
| Deep link `next` | PASS: `/accountant/payroll` signed out, sign in, lands on payroll |
| Avatar URL validation | PASS: `javascript:`, external `http:` and `data:text/html` refused with 400 |
| Muted-grey contrast / `qa:ux` | NOT RUN |

## 6. Not run

- Real email / WhatsApp delivery (owner tests by hand); only queueing was checked.
- A physical print or the OS print dialog; the voucher was checked in emulated print media. Receipt and payslip print not checked.
- `docs/qa-specs/accountant` baseline diff and design parity against the locked HTML.
- Completing a reset from the emailed link; keyboard-only and screen-reader pass; contrast measurement; Safari and Firefox.
- Staging and production. Everything above is the local build.

## 7. Test data and clean-up

- Created: 6 `QA-Test` schools with their users, students, vouchers, payments and payslips, 1,100 volume students/vouchers/payments, one notice, queued notification rows.
- Removed: all of it. Sweep afterwards found 0 QA schools, 0 QA users, 0 QA profiles, 0 volume students, 0 QA notices; one password-reset log row with no school id was deleted by id.
- Apex Public School fingerprint before vs after: 0 changed lines.
- QA server stopped, private build directory removed, `tsconfig.json` and `next-env.d.ts` restored to their pre-build contents.

## 8. Next steps

1. Owner answers Q1 to Q4.
2. Owner confirms which blockers, majors and minors to fix.
3. Fix round on a new branch, then re-test the confirmed items on a fresh local build. B7 will need a database migration, to be applied to staging before any deploy.

## 9. Fix round (started 2026-12-17, branch `fix/accountant-qa-run1`)

Owner instruction: "fix all". Local only; no commit or deploy without the owner asking.

Defaults applied for the open questions (the owner did not give other answers):
- Q1: an accountant cannot set their own salary, edit or approve their own payslip, or pay it.
- Q2: only an Approved payslip can be paid.
- Q3: after the due date the late fine is added to the balance when the payment is collected (waivable in the drawer).
- Q4: bank account is per campus, edited by the Principal in Edit Campus Information.

Order: (1) migration `202612180001` for B7, M16, B1; (2) awaitable store writes (B2, m12); (3) server validation; (4) UI fixes; (5) re-test on a fresh local build with QA-Test schools, gates, Apex fingerprint.

Checklist: B1 B2 B3 B4 B5 B6 B7 · M1 M2 M3 M4 M5 M6 M7 M8 M9 M10 M11 M12 M13 M14 M15 M16 · m1 m2 m3 m4 m5 m6 m7 m8 m9 m10 m11 m12 m13 m14

### Result (2026-12-17, local, uncommitted)

All 37 findings (B1-B7, M1-M16, m1-m14) are fixed in code.

Verification, on a local production build with QA-Test schools:

| Check | Result |
|---|---|
| Server and database script (REST bypass attempts, parallel payments, validation, roles, fees-off, 1,100-row school) | 68 / 68 pass |
| UI script (refused-payment toasts, double-click, late fine, extra charges, receipt, installments, payroll, filtered Remind All, forced password screen, Principal bank form) | 53 pass on the final full run; the one remaining step (parent voucher) failed on a test locator and passed when re-run with the row click |
| School Admin admission with voucher, and student import with voucher, under the new database guard | both create an Unpaid voucher |
| `layout-audit.cjs`, accountant, 7 widths (375-1920) | 56 screens, 0 findings (INFO only: sideways table scroll at 375 and 768) |
| Card width on the forced password screen (CSS added after the build, checked by injecting the rule) | 640 / 640 |
| `typecheck`, `lint:tokens`, production build (database mode and mock mode) | pass |
| Mock-mode `smoke.cjs` (`ROLE=accountant`), script unchanged | 104 steps pass; `shell: bell Mark All Read + toast` fails identically on unmodified HEAD (pre-existing) |
| Mock-mode `strict.cjs` + `overlaydiff2.cjs` (`ROLE=accountant`), against unmodified HEAD | identical output. The Remove confirmation, "Add another charge", the filtered register tab count, the after-due-row rule and the accountant settings subtitle are database mode only |
| Both scripts re-run on the final code | UI 53 / 53 plus the parent voucher step; server 64 / 68, the 4 failures being the large-school checks timing out (see open items; a separate run returned all 1,100 rows) |
| Apex Public School fingerprint | unchanged, apart from the three new empty `campuses` columns (hash without them is identical) |

Not run: full design parity diff and `qa-specs` baselines, a physical print, email or WhatsApp delivery, staging.

Open after this round:
- The accountant's own payslip stays Draft: the accountant may not approve or pay it, and no other role has an approve button yet. Needs a product decision (for example an approve action for the Principal).
- School Admin admission and import still price a voucher at PKR 14,000 + 1,000 + 500 when the class has no fee structure (same class of bug as B5, in School Admin code; not changed here).
- Executive overview reads vouchers without pagination; likely capped at 1,000 rows like B3 was. Not changed, not tested.
- Performance: on the local production build a school with 1,100 students takes 10 to 23 seconds per list request (students, vouchers, payments), also after `ANALYZE`, and the Overview shows PKR 0 until the data arrives. The rows are complete and correct. Not fixed; needs a look at the RLS policies and a loading state.

## 10. Open items fixed (2026-12-17, local, uncommitted)

Owner instruction: "fix which are open". The four items listed at the end of section 9:

1. **Slow large school.** Root cause: RLS policies called `SECURITY DEFINER` helpers once per row (each a `profiles` lookup, about 1 ms a row). Migration `202612180002_rls_initplan_speedup.sql` wraps them in scalar sub-selects and inlines `sg_can_access_campus` for 18 policies on 10 tables; no access change (visible rows identical for 15 users x 10 tables before and after). 1,100 rows: 10-23 s before, 0.4-0.6 s after; Overview under 1 s. The accountant pages also show "Loading Fee Records" until the first load finishes, instead of PKR 0.
2. **Approver for the accountant's own pay.** Principal > Staff Directory > accountant row > **Salary** (database mode only): set the accountant's salary, Approve their payslip, Mark Paid (with confirmation). Migration `202612180003_accountant_payslip_approver.sql` (two definer functions limited to the Principal, own school, accountant staff), `/api/executive/accountant-pay`, `AccountantPayDrawer.tsx`.
3. **Invented fee.** Admission and import create no voucher when the class has no fee structure and say so; a fixed PKR discount for such a class is refused; the voucher due date is the 10th or today if later.
4. **Principal overview row cap.** `/api/executive/overview` pages students, staff, issues and vouchers with `fetchAllRows`; the pending total now includes extra charges.

Verification on a local database-mode production build: open-items script 34 / 34, server script 68 / 68, UI script 53 / 53 plus the parent voucher step. Apex data unchanged.

Logout label overflow on Principal Settings (375, 1024) fixed in `design-fixes.css`; Principal layout audit re-run: 56 screens, 0 findings.
