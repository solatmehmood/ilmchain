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
