# Accountant, database mode (test copy, port 3012)

Run 2026-12-28 on a throwaway school (`qa-acc`). Runners: `web/scripts/qa-knowledge/acc-cases/` (seed, api, ui, history, values, more, drawers, cleanup); `more` needs a fresh seed.

| ID | Tag | Case | Expected | Result |
|---|---|---|---|---|
| API-FEE-01 | Smoke | Generate Nov and Dec vouchers for Main Campus | 7 each, totals 42,700 | Pass 2026-12-28 |
| API-FEE-02 | Regression | Generate the same month again | nothing new | Pass 2026-12-28 |
| API-PAY-01 | Smoke | Cash pays an overdue voucher with late fine | 5,500 + 500 fine = 6,000, Paid | Pass 2026-12-28 |
| API-PAY-02 | Regression | Late fine waived | 5,500 settles it, no fine | Pass 2026-12-28 |
| API-PAY-03 | Regression | Online (1Link) with reference | saved with method and reference | Pass 2026-12-28 |
| API-PAY-04 | Security | Cheque, card or bank transfer | refused 400 | Pass 2026-12-28 |
| API-PAY-05 | Security | Future date, 0, negative, decimal, over balance | all refused 400 | Pass 2026-12-28 |
| API-PAY-06 | Regression | Pay a Paid voucher again | refused, paid amount unchanged | Pass 2026-12-28 |
| API-PAY-07 | Regression | Two payments of one voucher at the same time | one accepted, one receipt | Pass 2026-12-28 |
| API-PAY-08 | Regression | Receipt numbers | all unique | Pass 2026-12-28 |
| API-PAY-09 | Security | Part amount that is neither the full balance nor the next installment | refused 400, nothing saved; the installment is accepted | Pass 2026-12-29 |
| API-SEC-01 | Security | Other campus accountant pays a Main Campus voucher | 404 | Pass 2026-12-28 |
| API-SAL-01 | Smoke | Save salaries with a deduction type | stored | Pass 2026-12-28 |
| API-SAL-02 | Security | Own salary, other campus staff, bad figures | 403, 404, 400 | Pass 2026-12-28 |
| API-RUL-01 | Security | Invalid rules | each refused 400 | Pass 2026-12-28 |
| API-RUL-02 | Security | Teacher, parent, owner use the rules API | 403 | Pass 2026-12-28 |
| API-RUL-03 | Regression | Save rules; other campus reads its own | saved; campus 2 still empty | Pass 2026-12-28 |
| API-RUN-01 | Smoke | Preview then generate Dec payroll | preview equals inserted; staff without salary listed | Pass 2026-12-28 |
| API-RUN-02 | Smoke | Base 52,000 / 26 days, 3 absent, 4 late, 1 free, every 2 late cut 1 day | absent 3, cut 8,000, net 51,000, note names EOBI | Pass 2026-12-28 |
| API-RUN-03 | Regression | Generate Dec again | no duplicates | Pass 2026-12-28 |
| API-RUL-04 | Regression | 3 late (or 1 leave), 33% of a day | cut 660 | Pass 2026-12-28 |
| API-RUL-05 | Regression | 3 late (or 1 leave), 33% of basic | cut 17160 | Pass 2026-12-28 |
| API-RUL-06 | Regression | 3 late (or 1 leave), PKR 750 | cut 750 | Pass 2026-12-28 |
| API-RUL-07 | Regression | 3 late (or 1 leave), 33% of a day plus PKR 750 | cut 1410 | Pass 2026-12-28 |
| API-RUL-08 | Regression | 3 late (or 1 leave), cut larger than basic | cut 52000 | Pass 2026-12-28 |
| API-RUL-09 | Regression | 3 late (or 1 leave), leave rule: every 1 leave cuts 2 days | cut 4000 | Pass 2026-12-28 |
| API-RUL-10 | Regression | Attendance deductions switched off | no cut | Pass 2026-12-28 |
| API-RUN-04 | Smoke | Approve with bonus 2,000, then pay | net 53,000, Paid with method and date | Pass 2026-12-28 |
| API-SEC-02 | Security | Edit a Paid payslip; other campus edits one; teacher generates | refused, unchanged | Pass 2026-12-28 |
| API-SEC-03 | Security | Accountant approves or pays their own payslip | refused | Pass 2026-12-28 |
| API-SEC-04 | Security | Signed out, teacher and parent read accountant APIs | 401 or 403 | Pass 2026-12-28 |
| UI-OV-01 | Smoke | Read the four cards | collected 24,900; outstanding 62,000; Dec rate 0% of 42,700; 7 overdue | Pass 2026-12-28 |
| UI-OV-02 | Smoke | Click card Collected this month | opens its page | Pass 2026-12-28 |
| UI-OV-03 | Smoke | Click card Outstanding balance | opens its page | Pass 2026-12-28 |
| UI-OV-04 | Smoke | Click card Dec collection rate | opens its page | Pass 2026-12-28 |
| UI-OV-05 | Smoke | Click card Overdue students | opens its page | Pass 2026-12-28 |
| UI-OV-06 | Regression | Each Needs attention Open button | opens a page | Pass 2026-12-28 |
| UI-OV-07 | Regression | Voucher status and dues pies | counts add to 7; Class One-A 22,000 and Two-A 20,700 | Pass 2026-12-28 |
| UI-FEE-01 | Smoke | Class list and cards | 2 classes, billed 42,700, due 42,700, fees 5,500 and 6,900 | Pass 2026-12-28 |
| UI-FEE-02 | Regression | Search a class; Export | one row; CSV has that class only | Pass 2026-12-28 |
| UI-FEE-03 | Smoke | Open a class then All Classes | sheet shows its 4 students and returns | Pass 2026-12-28 |
| UI-FEE-04 | Regression | Sheet search, status pills, Export | filters and CSV agree | Pass 2026-12-28 |
| UI-FEE-05 | Regression | Voucher number opens the voucher; printer icon | drawer shows the student and 5,500 | Pass 2026-12-28 |
| UI-FEE-06 | Regression | Bulk vouchers button | lists the class vouchers | Pass 2026-12-28 |
| UI-FEE-07 | Regression | Fee rules: three pills and back | class fees, discounts and fine, activity charges | Pass 2026-12-28 |
| UI-FEE-08 | Regression | Edit fee: change activity to 600 and save | stored; old vouchers unchanged | Pass 2026-12-28 |
| UI-FEE-09 | Regression | Old /accountant/class-fees | lands on Fees And Challans | Pass 2026-12-28 |
| UI-FEE-10 | Regression | Overview voucher slice opens the challan list | list with status filter; All Classes returns | Pass 2026-12-28 |
| UI-FEE-11 | Regression | Remind all in a class | every unpaid student reminded, toast shown | Pass 2026-12-28 |
| UI-COL-01 | Smoke | Cards and receipt list | 4 receipts, billed 42,700 | Pass 2026-12-28 |
| UI-COL-02 | Regression | Method filter, search, Reset, Export | list and CSV follow filters | Pass 2026-12-28 |
| UI-COL-03 | Smoke | Receipt number opens the receipt | drawer shows amount | Pass 2026-12-28 |
| UI-COL-04 | Smoke | Two months unpaid: pay only the oldest in cash | 6,900 + 500 fine = 7,400, one receipt, Dec still due | Pass 2026-12-28 |
| UI-COL-05 | Regression | Both months, late fine waived, 1Link with reference and screenshot | two receipts 13,800 in total; reference and proof saved | Pass 2026-12-28 |
| AC-COL-MONTH-01 | Regression | Collections: a month in which vouchers of other months were paid | Collected = receipts dated that month; Billed and Balance Due are that month's vouchers | Pass 2027-01-01 (local) |
| AC-REF-01 | Security | Record a 1Link reference already used (other case, unrelated student, same child later, other campus) | Refused with the existing receipt number | Pass 2027-01-01 (local) |
| AC-REF-02 | Regression | One student, several months saved together with one reference; blank references; a near-match | All saved | Pass 2027-01-01 (local) |
| AC-REF-03 | Regression | Brother or sister paid the same day with the same reference (also other campus); then on a later day | Same day saved; later day refused | Pass 2027-01-01 (local) |
| UI-COL-06 | Regression | Pay with no student chosen | error, nothing saved | Pass 2026-12-28 |
| UI-DEF-01 | Smoke | Cards match the vouchers in the database | total overdue and student count equal SQL | Pass 2026-12-28 |
| UI-DEF-02 | Regression | Ageing card, pills, search, Export | table and CSV agree | Pass 2026-12-28 |
| UI-DEF-03 | Regression | Remind one student | "Reminded <date>" shows | Pass 2026-12-28 |
| UI-DEF-04 | Regression | Collect opens that student | no class or student dropdown; all months ticked | Pass 2026-12-28 |
| UI-PAY-01 | Smoke | Monthly payroll cards and rows | totals equal the Dec payslips | Pass 2026-12-28 |
| UI-PAY-02 | Regression | Status pills, search, Export | table and CSV agree | Pass 2026-12-28 |
| UI-PAY-03 | Regression | Salary structure: Other deduction without a note, then with one | refused, then saved and shown | Pass 2026-12-28 |
| UI-PAY-04 | Smoke | Salary rules: add, save, reload, remove | rule survives reload, then removed | Pass 2026-12-28 |
| UI-PAY-05 | Regression | Salary rules: empty number and 150% | refused, nothing stored | Pass 2026-12-28 |
| UI-PAY-06 | Smoke | Pay drawer of a draft: locked and auto-filled | salary fields locked at 30,000 / 1,000 / 26 / 500; absent 2; cut 1,154; net 29,346 | Pass 2026-12-28 |
| UI-PAY-07 | Regression | Type 4 absent days, then more than working days | cut 3,462 (1 free day); 27 refused | Pass 2026-12-28 |
| UI-PAY-08 | Smoke | Approve, pay later with bonus 1,000 | Approved, net 30,346 | Pass 2026-12-28 |
| UI-PAY-09 | Smoke | Pay the approved slip in cash | no Approve button; Paid, Cash, today | Pass 2026-12-28 |
| UI-PAY-10 | Smoke | Generate Payroll drawer for Nov | preview count equals new rows; no duplicates | Pass 2026-12-28 |
| UI-PAY-11 | Regression | Printer icon opens the payslip | name and net shown | Pass 2026-12-28 |
| UI-PAY-12 | Regression | Pay Approved (bulk) | every approved slip Paid | Pass 2026-12-28 |
| UI-SH-01 | Regression | Settings and How To Use pages | open with content | Pass 2026-12-28 |
| UI-SH-02 | Regression | Ctrl+K quick search | opens and Escape closes | Pass 2026-12-28 |
| UI-SH-03 | Regression | Layout at 1440, 1100, 768, 375 on every page | no sideways page scroll | Pass 2026-12-28 |
| UI-SH-04 | Security | Accountant opens other role pages | not shown | Pass 2026-12-28 |
| UI-SH-05 | Security | Fees feature switched off | API 403; restored after | Pass 2026-12-28 |
| UI-SH-06 | Regression | Console and failed requests during the run | none unexpected | Pass 2026-12-28 |
| UI-SH-07 | Security | Sign out, then Back | login page; API 401 | Pass 2026-12-28 |
| VAL-OV-01 | Regression | Overview cards | equal database sums | Pass 2026-12-28 |
| VAL-OV-02 | Regression | Billed vs collected graph, 6 months | every bar equals the database | Pass 2026-12-28 |
| VAL-OV-03 | Regression | Staff payroll graph, 6 months | paid and to-pay equal the database | Pass 2026-12-28 |
| VAL-OV-04 | Regression | Voucher status pie and dues pie | legend equals the database | Pass 2026-12-28 |
| VAL-FEE-07 | Regression | Fees And Challans Jul 2026: cards and class rows | equal database sums | Pass 2026-12-28 |
| VAL-FEE-08 | Regression | Fees And Challans Aug 2026: cards and class rows | equal database sums | Pass 2026-12-28 |
| VAL-FEE-09 | Regression | Fees And Challans Sep 2026: cards and class rows | equal database sums | Pass 2026-12-28 |
| VAL-FEE-10 | Regression | Fees And Challans Oct 2026: cards and class rows | equal database sums | Pass 2026-12-28 |
| VAL-FEE-11 | Regression | Fees And Challans Nov 2026: cards and class rows | equal database sums | Pass 2026-12-28 |
| VAL-FEE-12 | Regression | Fees And Challans Dec 2026: cards and class rows | equal database sums | Pass 2026-12-28 |
| VAL-COL-07 | Regression | Collections Jul 2026: cards, then Cash, then one class | equal database sums | Pass 2026-12-28 |
| VAL-COL-08 | Regression | Collections Aug 2026: cards, then Cash, then one class | equal database sums | Pass 2026-12-28 |
| VAL-COL-09 | Regression | Collections Sep 2026: cards, then Cash, then one class | equal database sums | Pass 2026-12-28 |
| VAL-COL-10 | Regression | Collections Oct 2026: cards, then Cash, then one class | equal database sums | Pass 2026-12-28 |
| VAL-COL-11 | Regression | Collections Nov 2026: cards, then Cash, then one class | equal database sums | Pass 2026-12-28 |
| VAL-COL-12 | Regression | Collections Dec 2026: cards, then Cash, then one class | equal database sums | Pass 2026-12-28 |
| VAL-DEF-01 | Regression | Defaulters: total and ageing cards | equal database sums | Pass 2026-12-28 |
| VAL-DEF-02 | Regression | Click the 1–30 days card | the rows shown add up to the amount on the card | Pass 2026-12-28 |
| VAL-NAV-01 | Regression | Overview Outstanding balance card | opens a list with the same total | Pass 2026-12-28 |
| VAL-NAV-02 | Regression | Fees And Challans, Oct, Total due card | opens the Oct list with the same total | Pass 2026-12-28 |
| VAL-PAY-07 | Regression | Staff Payroll Jul 2026: four cards | equal database sums | Pass 2026-12-28 |
| VAL-PAY-08 | Regression | Staff Payroll Aug 2026: four cards | equal database sums | Pass 2026-12-28 |
| VAL-PAY-09 | Regression | Staff Payroll Sep 2026: four cards | equal database sums | Pass 2026-12-28 |
| VAL-PAY-10 | Regression | Staff Payroll Oct 2026: four cards | equal database sums | Pass 2026-12-28 |
| VAL-PAY-11 | Regression | Staff Payroll Nov 2026: four cards | equal database sums | Pass 2026-12-28 |
| VAL-PAY-12 | Regression | Staff Payroll Dec 2026: four cards | equal database sums | Pass 2026-12-28 |
| MORE-ACT-01 | Regression | Fee rules > Activity charges: add 300 for Class One-A, Dec | saved | Pass 2026-12-28 |
| MORE-GEN-01 | Smoke | Class sheet Generate drawer, due 31 Dec, with concessions 10% and PKR 1,000 | vouchers 5,300 / 4,800 / 5,800 / 5,800 | Pass 2026-12-28 |
| MORE-GEN-02 | Regression | Generate on a single student row | that voucher only | Pass 2026-12-28 |
| MORE-QS-01 | Regression | Quick search "Generate bulk challans", then generate | bulk drawer opens; Class Two vouchers 6,900 | Pass 2026-12-28 |
| MORE-POL-01 | Regression | Fee rules > Discounts and fine: late fine 500 to 750 | saved | Pass 2026-12-28 |
| MORE-POL-02 | Smoke | Pay an overdue voucher after the change | 6,900 + 750 = 7,650 | Pass 2026-12-28 |
| MORE-CUS-01 | Regression | Customize voucher: discount 500, reason, extra charge 200 | net 5,800 - 500 + 200 = 5,500 | Pass 2026-12-28 |
| MORE-CUS-02 | Regression | Payment schedule: 2 installments | 2 parts adding up to the net | Pass 2026-12-28 |
| MORE-CUS-03 | Regression | Payment schedule: 3 installments | 3 parts adding up to the net | Pass 2026-12-28 |
| MORE-INS-01 | Smoke | Record payment on a 3-part voucher past its date, next part not due: pay part 1, then part 2 | one part each, no late fine, Partly paid | Pass 2026-12-28 |
| MORE-INS-02 | Regression | Part 1 paid, voucher date past, part 2 due later: Defaulters | not listed until the next part is past its date | Pass 2026-12-28 |
| MORE-CUS-04 | Regression | Open a Paid voucher | no Customize button | Pass 2026-12-28 |
| MORE-PRN-01 | Regression | Print on a voucher | print is called | Pass 2026-12-28 |
| MORE-PRF-01 | Regression | 1Link receipt: view the screenshot, then remove it | opens, then deleted | Pass 2026-12-28 |
| MORE-API-01 | Security | Send a payment above the balance straight to the API | refused | Pass 2026-12-28 |
| MORE-BELL-01 | Regression | Bell: overdue and partly paid notices | open Defaulters and the partial challan list | Pass 2026-12-28 |
| MORE-API-02 | Security | Send a back-dated payment straight to the API | refused (owner rule: no back-dating) | Pass 2026-12-28 |
| MORE-ST-01 | Regression | Overview voucher pie with Due, Partly paid, Paid, Overdue | counts equal the database | Pass 2026-12-28 |
| MORE-LIST-01 | Regression | Challan list: status, class, search, Export | rows and CSV follow the filters | Pass 2026-12-28 |
| MORE-SAL-01 | Regression | Salary structure: role filter and Export | teachers only | Pass 2026-12-28 |
| MORE-SET-01 | Regression | Account Settings: change phone and save | stored | Pass 2026-12-28 |
| MORE-NET-01 | Regression | Server errors and dropped requests during this run | no 5xx, no console errors | Pass 2026-12-28 |
| MORE-DRW-01 | Regression | Voucher drawer at 1440 and 375 | opens; no sideways scroll | Pass 2026-12-29 |
| MORE-DRW-02 | Regression | Customize voucher drawer at 1440 and 375 | opens; no sideways scroll | Pass 2026-12-29 |
| MORE-DRW-03 | Regression | Generate (class) drawer at 1440 and 375 | opens; no sideways scroll | Pass 2026-12-29 |
| MORE-DRW-04 | Regression | Edit fee drawer at 1440 and 375 | opens; no sideways scroll | Pass 2026-12-29 |
| MORE-DRW-05 | Regression | Bulk vouchers drawer at 1440 and 375 | opens; no sideways scroll | Pass 2026-12-29 |
| MORE-DRW-06 | Regression | Late fine and discounts drawer at 1440 and 375 | opens; no sideways scroll | Pass 2026-12-29 |
| MORE-DRW-07 | Regression | Activity charge drawer at 1440 and 375 | opens; no sideways scroll | Pass 2026-12-29 |
| MORE-DRW-08 | Regression | Record Payment drawer at 1440 and 375 | opens; no sideways scroll | Pass 2026-12-29 |
| MORE-DRW-09 | Regression | Receipt drawer at 1440 and 375 | opens; no sideways scroll | Pass 2026-12-29 |
| MORE-DRW-10 | Regression | Collect from Defaulters drawer at 1440 and 375 | opens; no sideways scroll | Pass 2026-12-29 |
| MORE-DRW-11 | Regression | Salary structure drawer at 1440 and 375 | opens; no sideways scroll | Pass 2026-12-29 |
| MORE-DRW-12 | Regression | Pay salary drawer at 1440 and 375 | opens; no sideways scroll | Pass 2026-12-29 |
| MORE-DRW-13 | Regression | Generate Payroll drawer at 1440 and 375 | opens; no sideways scroll | Pass 2026-12-29 |
| MORE-DRW-14 | Regression | Payslip drawer at 1440 and 375 | opens; no sideways scroll | Pass 2026-12-29 |
| MORE-DRW-NET | Regression | Console during the drawer run | no errors | Pass 2026-12-29 |
| AC-ORD-01 | Regression | Every page with stat cards, 1440 and 390 wide | Order: head, stat cards, pills / search / dropdowns, list | Pass 2026-12-29 |
| AC-ORD-02 | Regression | Every tab bar on pages and in drawers | Pills; no tray or underline tabs | Pass 2026-12-29 |
| AC-UI-90 | Regression | Salary Structure drawer and Staff Payroll rows for a teacher | Role shown once ("Teacher", not "Teacher · Teacher") | Pass 2026-12-29 |
| AC-VCH-DUE-01 | Regression | Early in the month and late in it, generate a voucher (row Generate, class Generate, Bulk challans) | Due date defaults to exactly 7 days from today; changing the month keeps it; not overdue next day | Not run in full (class Generate Pass 2027-01-02 local; row, bulk not run) |
| AC-TAB-01 | Regression | Overview, Fees And Challans, Staff Payroll at 820 and 1024px | No sideways scroll | Pass 2026-12-30 (local) |
| AC-PRN-BULK-01 | Regression | Fee rules class sheet > Bulk vouchers > Print, save as PDF | One page per student, every student of the class | Pass 2026-12-31 (staging) |
| AC-PRN-SLIP-01 | Regression | Payslip > Print | Whole payslip on the page | Pass 2026-12-31 (staging) |
| AC-FINE-ROW-01 | Regression | Class sheet with an overdue voucher; then paid or not yet due | Overdue row shows "+ PKR 500 late fine" under Balance; others do not | Pass 2026-12-31 (staging) |

| ID | Tag | Steps | Expected | Result |
|---|---|---|---|---|
| AC-SESSION-END-01 | Security | Delete cookies on Account Settings, press Save Changes | Login page; "Your session ended. Sign in again." | Pass 2027-01-01 (staging) |
| AC-FINE-01 | Regression | Overdue voucher without a fine: Defaulters row, cards, Export, reminder and Overview Outstanding | All equal balance plus the campus late fine, same as Collect | Not run in full (Defaulters, Overview Pass 2027-01-02 local; Export, reminder not run) |
| AC-FINE-02 | Regression | Installment voucher, next part not yet due | No late fine in any overdue figure | Pass 2027-01-02 (local) |
| AC-RCPT-01 | Smoke | Record a fee payment for a student with a guardian e-mail | Payment saved; one receipt e-mail (amount, receipt number, remaining) logged and sent | Pass 2027-01-02 |
| AC-RCPT-02 | Regression | Record a payment for a student with no guardian e-mail | Payment saved; no e-mail, no error | Pass 2027-01-02 |
| AC-REM-01 | Regression | Send an overdue reminder for a student with an unpaid past-due fee | One e-mail logged and sent; names the student, amount and due date | Pass 2027-01-02 (staging, log only; new wording not checked) |
| AC-PRF-01 | Regression | Collections: a parent's proof is listed; View, Reject with a reason, or Record Payment | File opens; reason reaches the parent; recorded payment carries the file and the proof leaves the list | Pass 2027-01-02 (local; reject also staging) |
