# Day 3 report (run 30 Dec night to 31 Dec 2026)

Target: https://ilmchain-staging.vercel.app (commit `aad1962`). Preflight and database check passed.

## Data created (kept)
Tests with marks and upcoming tests for one class teacher in each school, Final Term marks (one subject part-marked), 5 mid-term papers, 3 online classes, 3 parent meetings, 3 teacher feedback notes, 2 complaints with replies, 3 running-cost rows and 2 asset purchases, one staff absence, one salary rule, one salary structure, one paid payslip, 31 Dec attendance and homework for 11 teachers.

## Passed
- Teacher: schedule test, enter marks (101 of 100 refused), exam marks, online class (missing link refused), parent meeting, feedback
- School Admin: mid-term papers, same class overlapping refused on screen, back-to-back and other room accepted, expenses and purchases, complaint reply, part-marked results read "Incomplete"
- Parent: tests, online class, meeting, complaint and reply; other families get 403 for another child's feedback
- Accountant: December payroll for one teacher, one absent day = PKR 1,615 (42,000 / 26), plus PKR 500, net PKR 42,885; School Owner payroll figure matches
- Bell: parent feedback item and School Admin complaint item open their drawers

## Bugs
| ID | Severity | Issue | State |
|---|---|---|---|
| D3-01 | Major | Parent report card grades a part-marked result. Ahmad Khan, Final Term (Urdu not marked): parent sees "2 of 2 subjects", 39.5%, grade F, position 8 of 8; School Admin shows 2/3, Incomplete, no grade or position | Fixed `64cbec0`, retested on staging: pass |
| D3-02 | Minor | School Owner still reads "Awaiting a first response" for a complaint already replied to but left Open | Fixed `64cbec0`, retested on staging: pass |
| D3-03 | - | Withdrawn: the tests API already refuses class and room clashes (`lib/supabase/testSlot.ts`) | Not a bug |

## Script faults (not app bugs)
- School A December electricity bill (PKR 48,500) was posted twice (wrong column name in the script). Second row removed 31 Dec; copy in `run/d3-removed-bill.json`.
- Teacher feedback was saved as "Needs Improvement" with a positive note (script left the default type). All three notes set to Appreciation 31 Dec.
- One Teacher run hung for about two hours and was stopped.

## Not run
Room clash (no two classes share a room), School B second-class paper, School Owner reply to a complaint, fee collection for 31 Dec, Bulk voucher print, parent screen of a student on Leave, salary rule for late days (saved, never triggered), second payment tried through the API, D2-01 date retest (run 1 to 3 Jan), AI Assistant, e-mail inbox check.

## Fixed after the run (31 Dec)
- Homework due date defaulted to Sunday 3 Jan (`c0e86c1` had not covered it): now skips Sunday; retested on staging: 4 Jan, pass
- `campus_salary_rules` policies wrapped (migration `202612460001`); access unchanged, database check clean
- School Owner bell reads "Replied, not yet resolved": pass

## Next
Day 4: corrections, leave and late, capacity, wrong input, passwords, phone screen, slow internet.

## Run later on 31 Dec
Room clash, School B second-class paper, School Owner reply, fee for 31 Dec and second payment refused, parent screen for Leave, late-days rule (PKR 1,500 on 39,000): pass. Bulk voucher print: fail (first student only).
