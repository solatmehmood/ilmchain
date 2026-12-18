# Accountant re-verify v2 (2026-12-18, :3013, load avg 3-26 shared box)
v1 copy: report-accountant-v1.md. Scripts: /tmp/qa-launch/acct/{conc,pay1b,pr2,fee_v2,rec,ld,v2probe,act_v2,walk2}.cjs. Shots: /tmp/qa-launch/shots/accountant-v2/

## Finding status
FIXED: ACC-1 (absent 40 > 26: "Absent days (40) cannot be more than the working days (26)."), ACC-2 (999,999 other deduction: "Total deductions ... cannot be more than the gross pay (PKR 55,000)."; also negative bonus/base, working days 0 rejected; DB unchanged),
 ACC-3 (tuition 0: "Tuition must be more than 0..."), ACC-4 (empty rule: "Fill every field. Enter 0 to switch a discount off."; -5/150/neg fine rejected),
 ACC-5 UI (0.5: "Enter a whole number of PKR. Payments cannot include paisa or decimals."), ACC-6 (API 100-140ms single; 20 parallel in 6.5s),
 ACC-7 (defaulters/challans/payroll/collections/overview show Loading state, then correct figures; no PKR 0 flash. Count-up animation passes through lower values for ~1s, design behaviour),
 ACC-12 (Outstanding card now "546 overdue vouchers · past the due date" = 1,401,367 = Defaulters), ACC-14 (amount empty), ACC-15 ("Amount cannot be more than PKR 100,000,000."),
 ACC-16 (role "Teacher"), ACC-17 ("PKR 8,900 incl. PKR 500 late fine"), ACC-18 placeholder ("Search receipts..."), ACC-19 (old toast text gone from source), ACC-20 (no Class Fees badge; Defaulters 395, Payroll 12 = pending).
NOT FIXED: ACC-10 (Dec Partial tab still 0, part-paid overdue shows Overdue; Collections says Partial), ACC-11 (Collected This Month 2,858,413 vs rate card 2,857,380 paid on Dec vouchers: two bases, label now clearer), Collections month picker still shows "Select Month" while KPIs say December (part of ACC-18).
CANNOT TEST: ACC-8, ACC-9 (not reproducible in v1 either), ACC-13 (long unbroken text wrap; not re-run).
NEW:
 NEW-1 minor: API/UI still accept decimals and silently round: POST payments amount_pkr 0.5/1.4/2.5 -> 201 (stored 1/1/3). Server must reject non-integers (UI blocks it).
 NEW-2 minor: Fee Structure Edit: tuition 7000.5 saved as 7001 (silent rounding) and 99,999,999 saved without any upper cap (Class Four billed 99,999,999; restored to 7000). Suggest max cap like MAX_FEE_PKR + integer check.

## Requested re-checks
- Concurrency: 20 parallel POST /api/accountant/payments (PKR 1, 20 different Jan-2027 challans, session cookie): 20x 201, 0x 409, 20 unique receipts, payments +20. Also 5 parallel on one challan: 5x 201, paid_pkr 6 = sum of payments 6 (no lost update).
- Payroll deductions validation: see ACC-1/2, all rejected before request, DB unchanged. Valid save (bonus 1000, other 500, note) -> net 54,500, toast ok, persisted after reload, KPI 775,500; restored to 54,000.
- Whole-PKR: UI rejects decimals; API does not (NEW-1). Empty/0/-500/over-balance rejected.

## Numbers reconciled (same instant, Gulberg)
Defaulters 395 rows, 0 missing, 0 balance mismatch; total/1-30/31-60/61+ = 1,401,367 / 1,154,920 / 218,147 / 28,300 = DB. Overview collected month 2,858,413 (539 pmts, today 613,463) = DB; Dec rate 2,857,380 of 4,012,300 = DB; outstanding 1,401,367 / 546 = DB; overdue students 395 = DB. Challans Dec billed 4,012,300 / collected 2,857,380 / outstanding 1,154,920 (341) = DB. Collections today 613,463 (150), Dec 2,858,413 (539), Dec outstanding 1,154,920 = DB. Payroll 775,000, 13/13 rows match. Collections all-months total receipts DB 2,206 / 10,725,063.

## Regression walk 1440+375 (8 pages)
0 console errors (only ERR_NETWORK_CHANGED noise at 375 under load), 0 4xx/5xx, 0 overflow, 0 NaN/undefined, 0 broken images, wrong-password message OK. Load times data visible (box loaded): overview 6.1s, class-fees 4.5s, challans 8.0s, collections 7.1s, defaulters 8.0s, payroll 4.7s, guides 0.9s, settings 0.6s at 1440 (probe with lower load: 1.1-2.9s to final values). Over 2s on all data pages under load.

## State left behind
QA payments PKR 1 refs "QA-Test concurrency/val/timing" on Jan-2027 challans (~34 receipts, qa-alnoor). Restored: slip 646509 (54,000), Class Four tuition 7000, discount rules unchanged. Earlier v1 leftovers unchanged.
