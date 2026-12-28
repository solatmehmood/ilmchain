# Accountant Staff Payroll

| ID | Tag | Case | Result |
|---|---|---|---|
| PAY-L1 | Regression | Both payroll tabs: cards above the filter row, printer icon opens the payslip, Edit and Pay work | |
| PAY-R1 | Regression | Rule "every 2 late cut 1 day" with 1 free day: 3 absent and 4 late cut 4 days; no rules cuts absences only; existing payslips unchanged | |
| PAY-P1 | Smoke | Pay on a draft row opens the drawer; Pay marks it Paid with the edited amounts; Approve, pay later leaves it Approved | |
| PAY-P2 | Regression | Pay drawer is pre-filled; a draft shows absent days and cut from current attendance and salary rules | |
| PAY-D1 | Regression | A default deduction needs a type; Other takes a note; the type shows in the table and Pay drawer | |
| PAY-D2 | Regression | Every payslip row with a deduction says what it is for | |
| PAY-S1 | Security | Salary rules API: only accountant and admin, own campus; free days or days over 31, percentages over 100 and empty numbers rejected | |
| PAY-R2 | Regression | Added rules (late, absent or leave; days, PKR, % of day or % of basic; over 100% refused) save, reload and cut a newly generated payslip; an empty number is refused; cut never exceeds basic | |
| PAY-P4 | Regression | Pay drawer: Base Salary, Allowances, Working Days and Other Deductions cannot be clicked and a Draft takes them from Salary Structure; a Draft fills Absent Days and Attendance Deduction from that month's staff attendance and rules, and Net follows | |
| PAY-P5 | Regression | Pay drawer of an Approved payslip has no "Approve, pay later" button, only Cancel and Pay; a Draft has all three | |

Rows with a blank Result were not run one by one; database-mode results are in `test-cases.md`.
