# Accountant QA report (market-launch run), 2026-12-18
Env: production build :3013, Supabase local, tenant qa-alnoor, user acct1 (Gulberg). Server was shared with other agents, so timings are inflated and DB totals drift (compared at the same instant).

## Coverage counts
- Pages: 8/8 (overview, class-fees (+sheet), challans (register + fee structure), collections, defaulters, payroll (monthly + salary tab), guides, settings) at 1440 and 375; overflow/clip scan at 375/768/1024/1280/1920 on all 8 (0 horizontal overflow). Screenshots: /tmp/qa-launch/shots/accountant/
- Forms/drawers exercised: Record Payment, Receipt, Voucher view/print, Generate class vouchers, Add Activity Charge + Remove, Edit Fee (validation), Edit Rules (validation), Payslip view/Edit/Approve/Disburse, Profile settings, Bulk Challans (opened only), login wrong password.
- Actions end to end: 4 payments (DB verified, reload verified), double-click payment (1 receipt = guard OK), class generate Jan 2027 (26 challans, double-click = 1 POST), activity charge add/remove, payslip edit/approve/pay.
- Scripts: /tmp/qa-launch/acct/*.cjs

## Findings
| ID | Sev | Page | Steps | Expected | Actual | Evidence |
|---|---|---|---|---|---|---|
| ACC-1 | major | Payroll > Edit Payslip | Absent Days = 40 (working days 26), Save | Rejected (absent <= working days) | Saved. DB: absent_days 40, attendance_deduction 75,385, net clamped to 0 silently | DB row PAY-202612-646509 (restored) |
| ACC-2 | major | Payroll > Edit Payslip | Other Deductions = 999,999 on 54,000 salary | Rejected or warned | Saved, net silently clamped to 0 | DB (restored) |
| ACC-3 | major | Fees > Fee Structure > Edit | Class Four tuition = 0, Save | Warn/reject zero tuition (empty and negative are rejected) | Saved; fee_structures tuition 0, no confirm. Future vouchers would bill 0 | DB (restored to 7000) |
| ACC-4 | major | Fees > Edit Rules | Clear "Sibling" % field, Save | "Required" error | Empty saved as 0: sibling discount silently set to 0 | DB discount_rules (restored to 10) |
| ACC-5 | major | Record Payment | Partial amount 0.5 | Reject decimals or show rounding | Accepted, stored as PKR 1 (silent rounding; 3 receipts of PKR 1 created) | fee_payments RC-95987166 etc. |
| ACC-6 | minor | Record Payment / Generate / Remove charge / Save payslip | Click save | Immediate feedback | Responses take 4-7s here, drawer stays open with only a greyed button; Remove charge updates challans visibly one batch at a time (20 of 26 stale for seconds) | pay-after.png; timings below |
| ACC-7 | minor | Defaulters, Challans, Payroll first paint | Open page | Skeleton or last value | KPI cards show "PKR 0" (Defaulters "395 students" with PKR 0; Challans "0 / Dec 2026") for 1-4s then jump; numbers settle only after ~4-8s | defaulters-late.png, st.cjs output |
| ACC-8 | minor | Settings (direct load) | Hard load /accountant/settings after 9s wait | Breadcrumb "School / Campus / Accountant", tenant card with name | Once: breadcrumb "/ / Accountant", tenant card without name/slug, bell no badge. Not reproduced on retry | settings-1440.png |
| ACC-9 | minor | Session | Second login of same user shortly after first context closed | Stay signed in | One run: 375 context redirected to login, console 403 on /auth/v1/user. Not reproduced | walk.cjs run 1 |
| ACC-10 | minor | Challans register | Status of a part-paid, past-due Dec challan | Same label across pages | Challans shows Overdue (Partial tab always 0 for Dec), Collections shows Partial for the same challan | challans-1440.png, collections-1440.png |
| ACC-11 | minor | Overview | "Collected This Month" 2,854,183 vs "Dec Collection Rate ... 2,853,180 of 4,011,800" | One basis | Two different Dec collected figures (payments dated Dec vs payments on Dec challans) shown side by side. Both match DB for their own definition | rec.cjs |
| ACC-12 | minor | Overview | Outstanding Balance after generating Jan 2027 vouchers | Overdue vs total clear | Outstanding 1,610,467 / 572 open includes not-yet-due Jan vouchers; Defaulters/Collections show 1,405,067 / 546 for past-due | rec.cjs |
| ACC-13 | cosmetic | Activity charge / Receipt | Activity name 120 chars unbroken; Reference 120 chars unbroken | Wrap/ellipsis | Name overflows its table cell and the remove-confirm box; receipt Reference runs past the card edge (inputs silently cut at about 120 chars) | fs-activities.png, receipt.png |
| ACC-14 | cosmetic | Add Activity drawer | Open | Empty amount | Amount pre-filled 1500, month pre-set to next month | act-drawer.png |
| ACC-15 | cosmetic | Add Activity | Amount 99999999999 | Friendly text | Server error shown as "Amount_pkr Must Be A Positive Number" (raw field name, title-cased) | act.cjs output |
| ACC-16 | cosmetic | Payroll | Role column | "Teacher" | "Teacher · teacher" (role repeated as assignment) | payroll-1440.png |
| ACC-17 | cosmetic | Challans row / Voucher | Challan with fine | Clear label | "PKR 8,900 + PKR 500 fine" while 8,900 already includes the fine; voucher says "Payable by due date PKR 8,900" though it contains the late fine | challans-1440.png, voucher.png |
| ACC-18 | cosmetic | Collections | Search placeholder | Fully visible | "Search receipt, challan or stude" truncated; month picker defaults "Select Month" while KPI says December | collections-1440.png |
| ACC-19 | cosmetic | Generate class vouchers toast | Generate | Button name matches | Toast says "Print them from Print all vouchers"; button is "Print Vouchers" | toast text |
| ACC-20 | observation | Sidebar | After Jan generation | Explained badge | Class Fees shows an amber "2" badge with no tooltip; Staff Payroll badge = pending slips (12 after one paid) | L-class-fees screenshots |

Not bugs, checked: wrong password message ("Invalid email or password for ..."), form validation on payment (empty/0/negative/over-balance/future date rejected), XSS in reference escaped on receipt, 5000-char reference cut at about 120 chars, API unauth 401, cross-campus payment 404, other-role routes 403/redirect, bad API bodies 400, duplicate guard on double-click (1 receipt, 1 generate POST, 1 disburse), settings validation (name required, phone format), CSV exports download (zipped = known policy). Late fine (500) added on first late payment as documented. No console errors, page errors, 4xx/5xx or broken images across all pages (except the one 403 in ACC-9 and ERR_NETWORK_CHANGED noise at 375/defaulters under load).

## Numbers reconciled (same-instant DB, campus Gulberg)
| Page | Number | UI | DB | Match |
|---|---|---|---|---|
| Overview | Collected this month / payments / today | 2,846,250 / 505 / 601,300 | same | yes (re-checked later 2,854,183 / 510 / 609,233) |
| Overview | Dec collection rate | 71% (2,853,180 of 4,011,800) | 2,853,180 / 4,011,800 | yes |
| Overview | Outstanding / open vouchers | 1,412,000 / 546 | 1,412,000 / 546 | yes |
| Overview | Overdue students | 395 | 395 | yes |
| Defaulters | 395 rows, each balance | all rows | per-student sum | 395/395 match, 0 missing |
| Defaulters | Total / 1-30 / 31-60 / 61+ | 1,405,067 / 1,158,620 / 218,147 / 28,300 | same | yes |
| Challans | Dec billed / collected / outstanding | 4,011,300 / 2,846,250 / 1,165,050 | same | yes |
| Collections | Receipts / total / older-than-Dec | 2,172 / 10,712,900 / 246,950 | same | yes |
| Payroll | Dec net / slip rows | 775,000, 13/13 rows | 775,000, 13 | yes; after payment: paid 56,000, pending 719,000 |
| Executive overview (cross-role) | Gulberg overdue / Dec collected | 1,405,067 / 2,853,180 | same | yes |
| Fee structure | Class totals | 7,900 etc. | fee_structures | yes |
Early mismatch 1,411,997 vs 1,412,000 on Defaulters was other agents writing payments while the page loaded, not an app bug.

## Timings (shared server; data visible)
overview 2.0s, class-fees 1.3-2.2s, challans 3.2s (once 17.6s), collections 3.2s (once 12.8-17s), defaulters 2.6s (once 16s, first cold hit), payroll 2-3.4s, guides 0.7s, settings 0.7s (once 9s). Login 2.4-8s. Over 2s: all data pages. Writes 4-7s (ACC-6).

## 700-student scale
Challan register holds 1431 rows (all months) in the DOM with a 20-per-page pager; Collections shows "latest 60 of 2177 receipts" with server search (old receipt RCP-20261017-3562 found by number and by name); defaulters 395 rows paginated. No truncation errors, no overflow.

## State left behind (QA data, qa-alnoor only)
- Challan CH-202611-157720 (Alina Mirza): 4 receipts (RC-95987166, RC-96055710, RC-96131310 = PKR 1 each; RC-96217007 = PKR 1,000), paid 1,003, late fine 500 applied, status Partial.
- 26 vouchers for Jan 2027 (Class Four-A, due 10 Jan 2027). Activity charge "QA-Test Trip" added and removed (clean).
- Payslip PAY-202612-646503 (Areeba Qureshi) Approved then Paid 18 Dec (irreversible).
- Restored: payslip PAY-202612-646509, Class Four tuition 7000, sibling discount 10, profile phone empty.

## Not run (reason)
Bulk Challans generate for all students (bulk write, other agents running); Remind / Remind All (sends email); Print Vouchers for a class, Customize Voucher save, Edit Salary Structure save, Generate Payroll submit, change password (auth/password lockout), payment proof upload (storage/upload), forgot password; valid-save of Edit Fee/Rules (would change shared fee data); parent-side view of a payment (parent role is another agent's turn; DB and Executive agree); staff attendance deduction (no staff_attendance rows seeded, so all slips 26/26 and "0 staff with absent days"); 1000+ row scale (only 693 students seeded); Urdu/emoji tested in reference only.
