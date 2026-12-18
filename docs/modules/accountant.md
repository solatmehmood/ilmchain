# Accountant Module — Knowledge Base

Status: **ALL PAGES + OVERLAYS PORTED** (dev self-diff: DATA only), awaiting QA sign-off. Layout-only parity; app store and mock data kept (user decision). Handoff: `docs/progress/accountant.md`.
Design: `design-preview/accountant-locked.html` (role `accountant`). Final `P['ac-*']` definitions are the spec.
Login: `/beacons/login` → `accounts.c1@beacons.edu` / `Beacons@2026`. Demo today `DEMO_TODAY` 2026-12-08 (design 2026-12-04).

| Design page | Route | File |
|---|---|---|
| ac-overview | `/accountant` | `components/accountant/AccountantOverview.tsx` |
| ac-classes (directory + sheet) | `/accountant/class-fees` | `ClassFeesView.tsx` |
| ac-challans (Register / Fee Structure tabs) | `/accountant/challans` | `FeesChallansView.tsx` |
| ac-collections | `/accountant/collections` | `CollectionsView.tsx` |
| ac-defaulters | `/accountant/defaulters` | `DefaultersListView.tsx` |
| **app-only** (ac-payroll) | `/accountant/payroll` | `PayrollView.tsx` (Monthly Payroll + Salary Structure tabs; printable payslips, attendance-linked deductions, bulk/single disbursement) |
| ac-guides | `/accountant/guides` | `AccountantGuidesView.tsx` → shared `SuperAdminGuidesView` (viewer `accountant`) |
| account-settings | `/accountant/settings` | `AccountantAccountView.tsx` → shared `ExecutiveAccountView` (`canBrand={false}`) |
| **app-only** | `/accountant/[...slug]` | placeholder catch-all (no design page) |

## Architecture
- Shell: `ROLE_SHELL.accountant = useAccountantShell` (`accountant/accountantShellConfig.tsx`): design nav (no groups), BNAV overview/class-fees/collections, nav counts (defaulters red, class-fees amber), bell (overdue students → defaulters, partial challans → challans), quick-search actions Record a payment / Generate bulk challans, ticker + banner from `design/schoolChrome.tsx`.
- CSS: `accountant/layout.tsx` → `design.css` + `styles/design-accountant.css` (accountant `<style>` is byte-identical to school-admin's → same override rules).
- `PortalShell` prefix `/accountant`. Nesting: `AccountantProvider > AccountantUiProvider > DesignShell role="accountant"`.
- Shared extensions: `AdHead role` prop, `ExecutiveAccountView canBrand`, AdminOverlays form primitives exported (`FI`, `Sel`, `FSeg labels`, `CancelBtn`, `FormErr`, `FIELD_IC`), guides `thumbTone` maps `ac-class-fees`→`ac-classes`. Voucher hex/bank consts in `lib/design/acMarkup.ts`.

## Data sources
| Source | Holds |
|---|---|
| `useAccountant()` `lib/services/accountantStore.tsx` | students, classFees, discountRules, lateFinePKR, monthlyActivities, challans, payments, remindedIds + actions (updateClassFee, updateDiscountRules, add/removeMonthlyActivity, generateBulkChallans, customizeChallan, recordPayment, markReminded); plus Staff Payroll: staff, staffSalaries, payrollSlips + actions (getStaff, getStaffSalary, getStaffAttendanceTally, updateStaffSalary, generateMonthlyPayroll, customizePayslip, markPayslipsPaid). |
| `useAcUi()` `accountant/acUi.tsx` | overlay (`AcOverlay`), `ui` filters (design defaults), notif reads, ticker pause, `guard()` locked toast, session-only `acLog`. |
| `useAcView()` same file | store + school/campus/session, today, class labels, `clsFee`, `policy`, lookups. Status from balance + DEMO_TODAY (`feeSt`, `cStatus`). |
| `acKit.tsx` | AcHead, chList/collList/defaulterGroups/acFeed/acClassRows, runExport (injectExport), sgCSV/sgPDF. |

## Pages — buttons → behaviour
- **Overview**: Export (accounts-activity.csv), Bulk Challans → `bulk`, Record Payment → `pay`; stats → pages; "{Mon} by class" → class sheet; recent payment row → `receipt`.
- **Class fees**: directory (month, CSV/PDF, search, row/Open → sheet); sheet (class select, month, Segx, search, Print vouchers → `print-class`, Remind N unpaid, Generate N vouchers → `gen-class`, row voucher/Collect/remind/receipt/Generate).
- **Challans**: Register (CSV/PDF/Generate Bulk, Segx status, class, month, search, Reset, id → `voucher`); Fee Structure (Edit → `edit-fee`, Edit Rules → `policy`, activities Remove); Add Activity Charge → `activity`.
- **Collections**: search, month, method, class, Reset; row → `receipt`; Record Payment.
- **Defaulters**: Remind All, overdue/all seg, class, search; Remind / Collect → `pay` / Last receipt.
- **Staff Payroll (`/accountant/payroll`)**: Two tabs — **Monthly Payroll** (Export/CSV/PDF, Pay Approved bulk → `pay-slip`, Generate Payroll → `gen-payroll`, Segx Draft/Approved/Paid, role filter, month picker, search, Reset; row payslip link/printer → `payslip`, Edit → `edit-payslip`, Pay → `pay-slip`) and **Salary Structure** (role filter, search, Reset; row Edit Salary → `edit-salary`).
- Voucher footer: Customize Voucher → `customize` (Back To Voucher / Save & Preview), Record payment, Print (printEl `.print-target`). Payslip footer: Edit Payslip → `edit-payslip`, Mark Paid → `pay-slip`, Print payslip (printEl `.print-target`).

## Toasts (design text)
`{RC} issued · PKR x received. Balance …|Challan fully paid.` · All challans are fully paid. · `{n} challans generated for {Mon}…, due {date}.` · `{grade} fee structure updated to … per month.` · Discount & concession rules updated. · Voucher updated with discounts, activity charges & installment plan. · `{label} (PKR) applied to …` · `{n} vouchers generated` · reminders "WhatsApp and email" · Report exported · locked "Action blocked — read-only lockout".

## Known gaps (intentional)
- Modals render as right-side drawers (user rule) → `.m-*` vs `.d-*`.
- Reminder/SMS wording → "WhatsApp and email". CSV exports zipped (app policy). Per-class generate uses `generateBulkChallans` by grade (no per-student store action). `acLog` session-only. Issued date = month-01.

## Fee reminders
- Class Fees and Defaulters both use `lib/services/feeReminder.ts`. Supabase mode: real email via `/api/notify`, toast states sent / queued / failed / no guardian email, max 25 per batch. Mock Defaulters keeps the design toast.

## Troubleshooting
- Overlay not opening: `AcOverlay` in `acUi.tsx`, switch in `AccountantOverlays.tsx` `AccountantOverlayHost`; writes blocked when Locked (`guard()`).
- QA: `ROLE=accountant` `strict.cjs` (pages + subviews class-sheet, challans-structure, account-settings), `overlaydiff2.cjs` (10 `ac-*` cases).

## Final sign-off (2026-12-11) — DONE
QA layout-only PASS: 6 pages + 3 sub-views + account settings strict data-only; 10 overlays data-only (+ approved modal→drawer classes); anim 0 GAP; smoke 95/95 (design 92/92); 375px OK. Last fix: defaulters CSV toast pluralFix (`DefaultersListView.tsx`). Note: design `toast()` runs titleFix+pluralFix on every toast; app `toasts.ts` does not — apply `pf()` at the call site for count toasts. Typecheck, lint:tokens, production build clean.

## Supabase mode (`NEXT_PUBLIC_BACKEND=supabase`, 2026-12-12 · Payroll added 2026-12-14)
`lib/services/accountantApi.ts` + `accountantStore.tsx` (`syncFromDb` / `writeThrough`). Mock mode unchanged.
Persisted: payments, voucher customize, monthly activity add/remove, bulk and per-class challans, fee structure, discount rules + late fine, **staff salary structures (`staff_salaries`) and monthly payroll slips (`payroll_slips`, auto-linked to `staff_attendance`)**.
Local only: fee reminders, activity log. Details and API changes: `docs/progress/backend.md`.
QA: `scripts/supabase/seed-demo-data.mjs`, migration `supabase/migrations/202612140001_staff_payroll.sql`, then `scripts/qa-knowledge/supabase-accountant-check.cjs` and `scripts/qa-knowledge/supabase-payroll-security-check.cjs` (19/19 API, RBAC, isolation, validation, lifecycle & lockout checks).

## 2026-12-15
Activity log and reminder dates persist; month lists follow today.

## School announcements in the bell (2026-12-16)
In Supabase mode the bell lists Executive announcements for this role first (`GET /api/notices` via `lib/services/useSchoolNotices.ts`, merged in the role's shell config). Added during Executive QA; verify in this role's own QA turn.

## Money rules and database-mode behaviour (QA run 1 fixes, 2026-12-17)

- **Payments** are recorded only through the database function `sg_record_fee_payment` (`POST /api/accountant/payments`). It locks the voucher, refuses overpayment, inserts the receipt with `recorded_by` and `reference`, and updates paid / fine / status in one transaction. Signed-in users cannot insert `fee_payments` or change `fee_challans.paid_pkr` directly. Migration `202612180001_accountant_money_guards.sql`.
- **Late fine**: if the payment date is after the due date and the voucher has no fine yet, `discount_rules.late_fine_pkr` is added when the payment is collected. The Record Payment drawer shows it and offers a waive checkbox. Future payment dates are refused.
- **Voucher generation** skips classes without a fee structure (400 if none is left). Row Generate bills that student only; class Generate bills that section only. A monthly activity charge cannot be removed if a voucher was already paid more than the total without it; Remove asks for confirmation.
- **Payroll**: staff without a saved salary structure are skipped (shown as "Not set"). The Generate drawer total comes from the server (`dry_run`). Only an Approved payslip can be paid; a Paid payslip is immutable. An accountant cannot set their own salary or edit, approve or pay their own payslip (API and database triggers).
- **Voucher bank account** is `campuses.bank_name / bank_account_title / bank_account_no`, edited by the Principal in Edit Campus Information. With no account saved the voucher says to pay at the school office. Parent vouchers read the same values through `/api/parent/children`.
- **Receipts** show the name of the user who recorded the payment and the stored reference.
- **Reminders**: Remind All covers the rows currently shown (age, class, search). `/api/notify` accepts from an accountant only the guardian contact on file for a student of their campus.
- **Saves are awaited**: success toasts and activity-log entries appear only after the server accepts; a refused save shows the server message. Submit buttons ignore a second click while the first is running (`useSubmit` in `acUi.tsx`).
- **Fees module off**: accountant APIs answer 403 and the Overview shows "Fees And Challans Is Turned Off".
- Lists load past 1,000 rows (`fetchAllRows` in `lib/supabase/apiGuard.ts`). Students who left the school keep their name on old vouchers (`formerStudents`).
- Unknown `/accountant/<path>` redirects to the Overview. Week and term on the Overview come from the school's academic session.
- Mock mode keeps the locked design: Remove has no confirmation, no "Add another charge", register tab shows the total count, settings subtitle unchanged.
- The accountant's own salary and payslip approval/payment belong to the Principal: Staff Directory > accountant row > Salary (`executive/AccountantPayDrawer.tsx`, `/api/executive/accountant-pay`, migration `202612180003`).
- Database mode shows "Loading Fee Records" on Overview and fee pages until the first sync finishes (`AccountantFeatureGuard`, store `loadState`).
- RLS rule for new policies on large tables: wrap per-user helpers as `(select public.sg_role())` etc. and do not call `sg_can_access_campus(school_id, campus_id)` in a policy, or every row costs about 1 ms (migration `202612180002`).

## Bell notification targets (user, 2026-12-17)

Clicking a bell item opens what it is about:

- Overdue fees: `/accountant/defaulters`.
- Partially paid challans: `/accountant/challans`, Partial filter, all months and classes.
- School announcement (Supabase mode): right-side drawer with the full text (`ShellBellItem.body`, rendered by `design/ShellFrame.tsx`).

## Payment proof (2026-12-18)
Record Payment drawer has an optional "Payment proof" file (PNG/JPG/WebP or a small PDF). The receipt preview has a "Payment proof" row: View proof, Add proof / Replace, Remove. Images are compressed in the browser to under 500 KB; stored in the private `receipts` bucket; viewed through a 5-minute signed link. An upload never changes the challan; a failed upload keeps the payment and shows a warning. Details: `docs/progress/payment-proof.md`, cases `docs/qa-cases/accountant/payment-proof.md`.


## Launch accuracy fixes (2026-12-18, branch `fix/launch-accuracy`, QA `docs/qa-launch-2026-12-18/report-accountant.md`)
- Payslip (ACC-1/2): Edit Payslip rejects absent days above working days and total deductions above gross pay (`AccountantOverlays.tsx` `EditPayslipForm`).
- Fee structure (ACC-3): tuition must be more than 0. Rules (ACC-4): every field required; enter 0 to switch a discount off.
- Payments (ACC-5): whole PKR only, decimals rejected with a message. Add Activity (ACC-14/15): empty amount, decimals and over PKR 100,000,000 rejected on the form.
- Status (ACC-10): Collections badge and the bell "partially paid" item use `feeSt` (past-due with balance = Overdue) like Challans.
- Overview (ACC-11/12): Outstanding balance = past-due balance (same as Defaulters); sub-lines say "received this month" and "paid on <month> vouchers".
- Loading (ACC-6/7): payroll load failure is no longer swallowed into PKR 0 (`accountantApi.ts`); save buttons in drawers show a spinner (`design-fixes.css`). The route gate `AccountantFeatureGuard` already holds data pages until `loadState` is ready.
- ACC-13 wrap long text in drawers (`design-fixes.css`); ACC-16 payroll role no longer repeated; ACC-17 "incl. PKR n late fine" and voucher total label; ACC-18 shorter search placeholder; ACC-19 toast names "Print vouchers".
- Not fixed: ACC-8/9 (not reproducible), ACC-20 (nav badge tooltip needs a shared shell change), ACC-18 month picker default label.

## Launch QA round 2 (2026-12-18)
- One challan status `feeSt` (`acUi.tsx`): Paid (balance 0), Partial (paid > 0 with a balance, even past due; the row keeps its "Overdue Nd" tag and Defaulters still count it), Overdue (nothing paid, past due), Due (nothing paid, not due). Used by Challans, Collections, Class Fees, exports, bell, Overview. Differs from the design, where Overdue won over Partial.
- Overview "Collected this month" = payments dated in the month ("dated <Month>"); the rate card is labelled "paid on <Month> vouchers". Collections month picker defaults to the current month; no month shows "All months".
