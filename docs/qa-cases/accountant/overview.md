# Accountant Overview

| ID | Tag | Case | Result |
|---|---|---|---|
| OV-1 | Smoke | Each of 4 cards opens its page; no Export, Bulk Challans or Record Payment on Overview | |
| OV-9 | Regression | Pie slice opens that status or class; legend rows, centre, bar charts and card background do nothing | |
| OV-2 | Regression | Billed vs collected shows 6 months ending this month; labels do not overlap | |
| OV-3 | Regression | Staff payroll chart shows paid and to-pay net per month | |
| OV-4 | Regression | Voucher status counts add up to this month's vouchers | |
| OV-5 | Regression | Dues pie: top 3 classes + Other equals this month's total balance | |
| OV-6 | Regression | Each Needs attention Open button opens its page | |
| OV-7 | Regression | No sideways scroll at 375, 768, 1100, 1440, 1920 | 1440, 1100, 768, 375 Pass 2026-12-27; 1920 not run |
| OV-10 | Regression | Outstanding balance opens the challan list with the same total; Fees And Challans Total due opens the same month | Pass 2026-12-27 (VAL-NAV-01, VAL-NAV-02) |

Rows with a blank Result were not run one by one; database-mode results are in `test-cases.md`.
