# Calculations (phase 4): every figure recomputed from SQL, compared to every screen

> Where this file differs, `CLAUDE.md` wins: no subscription plans or size limits, grace or read-only mode (rules 15, 16); no forced password change; no SMS; one Export button, CSV only; school/person columns left-aligned (rule 6).

Method: for each number a user can see (card, table cell, chart point, export, print, e-mail text), (1) write the SQL that defines it from raw rows, (2) read the screen/API/CSV value, (3) compare exactly (money: whole PKR, no rounding tolerance; percentages: state the rounding rule and check it). Do it for **every campus and for the school-wide total**, for each role that shows it, for at least 3 months, after a reload, and after each write that should change it. Mismatch = finding (blocker if money). Use `STAGING_DB_URL` with `psql` read-only.

Schema reference (verified on staging 2026-12-21): `fee_challans(challan_no, student_id, campus_id, billing_month, due_date, tuition_pkr, activity_pkr, computer_pkr, extra_charges, discount_type, discount_amount_pkr, fine_pkr, installments, paid_pkr, status)`, `fee_payments(receipt_no, challan_id, amount_pkr, method, paid_date)`, `fee_structures(grade, tuition_pkr, activity_pkr, computer_pkr)`, `discount_rules(sibling_second_child_pct, sibling_third_plus_pct, teacher_child_pct, merit_default_pct, reference_*_pct, custom_max_pct, late_fine_pkr)`, `students(concession_type/value/unit, family_id, status, class_name)`, `attendance(att_date, status)`, `staff_attendance`, `exam_marks(term, subject, obtained_marks, total_marks, written_marks, practical_marks)`, `tests`, `payroll_slips(base, allowances, bonus, working_days, absent_days, attendance_deduction, other_deduction, net_payable, status)`, `expenses(category, amount_pkr, expense_month)`, `assets`, `promotion_items`.

## A. Money (accountant, admin, owner, parent, super admin)
1. Challan total = tuition + activity + computer + extra − discount (+ fine when overdue). Recompute per challan: `billed = tuition_pkr+activity_pkr+computer_pkr+extra_charges-discount_amount_pkr+fine_pkr`; due = `billed - paid_pkr`. No negative, no decimals.
2. `fee_challans.paid_pkr = sum(fee_payments.amount_pkr)` per challan; status derived by the **single shared fee-status rule** (unpaid / partial / paid / overdue — one rule on every page; check Admin Students "Overdue", Accountant Challans/Collections/Defaulters, Owner Fees, Parent Fees agree on counts).
3. Late fine: `late_fine_pkr` applied once, only after `due_date` (PKT), shown in parent "Amount Due" and in the voucher/receipt identically.
4. Discounts: sibling 2nd/3rd+, teacher child, merit, reference (max), custom (max + reason required), fixed vs percent; verify the order of application and caps; a rule edit changes only future challans (state the expected behaviour and check it).
5. Receipts: unique `receipt_no`, sums per day/method; 20 parallel payments on different challans = 20 × created, 0 duplicates; 5 parallel on one challan = 1 accepted + 4 rejected, never over-paid; decimals/zero/negative/over-amount rejected with clean text.
6. Totals: collected, outstanding, collection %, per campus, per month (Apr…now), per class, per method; Executive month filter values for **earlier months** (known gap: shows current figures) ; Accountant overview vs collections vs defaulters (counts and PKR); revenue chart points.
7. Family/sibling concession: concessions applied per child, family totals on Parent Fees.
8. Reports (admin) fees tab default month; CSV/PDF exports equal screen (row count, sum).

## B. Payroll and expenses
1. `net_payable = base + allowances + bonus − attendance_deduction − other_deduction`, never negative (known gap fixed? verify absent days > working days and other deduction > gross are rejected, not silently 0).
2. `attendance_deduction` = absent days × (base ÷ working_days) (confirm the app's formula in `docs/modules/accountant.md`; recompute with `staff_attendance`, including on-leave and >1000-row staff attendance months).
3. Draft → approved by School Owner → disbursed; state transitions only in order; disbursed slips immutable; double disburse blocked.
4. Expenses: per-category/per-month totals; asset amount per unit vs total (owner decision recorded 2026-12-18: per unit — confirm what the UI says); running costs vs one-time purchases labels; Net Surplus = collected fees − expenses − paid payroll (confirm the shipped rule and that Owner Overview, Finance page and Reports agree).

## C. Attendance
`present%` = present ÷ marked per student/class/campus/day/month/term (state whether Late counts as attended and check every page uses the same rule). Verify: class register totals, student attendance %, Monthly Track days (month with > 1000 rows must show **all** days), "Needs Attention" list, Owner "Attendance today" (stable across reloads, never > 100 %, "unmarked" computed), Parent child attendance, term attendance, staff attendance on payroll. Compare with `select … from attendance` grouped by day.

## D. Exams and results
Pass mark 40 % everywhere (`lib/config/passMark.ts`): marks entry, result cards, printed cards, report card, test reports, promotion suggestions. Verify: grade boundaries, total/percentage/rank (rank over the *whole* class > 1000-row case, ties), written+practical = obtained, `tests.avg_score` ≤ `total_marks`, `pass_pct`, highest/lowest, "evaluated n/N", Final Term, report-card print (Percentage column not clipped), Parent rank "of N" = class size.

## E. Counts and rosters
Student/staff/class/campus counts on every overview (Owner, Admin, Super Admin tenant list, plan `student_limit` enforcement: adding beyond the limit blocked with a clear message; Super Admin "enrolled N" = DB count excluding left/alumni/inactive per rule), siblings count, families, alumni counts, promotion plan counts (promote + repeat = class size), after Start New Year: new session rows, challans for new year, attendance reset, alumni moved.

## F. Billing (Super Admin)
Plan price × schools; Revenue page "expected subscription" = sum of `schools.monthly_fee_pkr` for Active (states honestly that invoices don't exist); Trial end dates (`trial_ends_at`), Locked/force sign-out behaviour, billing status e-mail trigger, Deleted schools list and restore.

## G. Time
All dates in `Asia/Karachi`: boundaries 00:00–05:00 PKT (UTC yesterday), month rollover (challan `billing_month`, payroll month, attendance month), 31-day months, February, session boundary 31 Mar → 1 Apr, "this month" defaults (Admin Reports > Fees, Owner finance, Parent overview). Do a date-shifted check by reading the code paths and, where possible, creating rows dated in other months.

## Output
A reconciliation table per area: `figure · role/page · SQL value · screen value · export value · match?` with the SQL text saved in `docs/qa-staging-<date>/sql/`. Totals checked after the final write of the run, not only after seeding.
