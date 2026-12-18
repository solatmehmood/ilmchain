# Parent v2 re-verify (:3013, load avg 4 -> 24 during run; page loads 1.6-5.8 s under load)
Method: login parent1 (Amna, Huzaifa) + parent4 (Iqra); 12 pages x 2 widths x 2 parents walked (pv2c.cjs): 0 overflow, 0 broken img, 0 undefined/NaN, 0 4xx/5xx; only 3x ERR_NETWORK_CHANGED console lines on parent1 /fees 1440 (host network blip, same as v1, not app).
## v1 findings
| ID | Status | Evidence |
|---|---|---|
| P-1 rank paging | FIXED (code) / live >1000 rows CANNOT TEST (needs bulk writes) | route now uses fetchAllRows paged read. Independent DB recompute (paged, own code) == API for every child/term: Amna First 31/31 (36.3%), Mid 8/31 (73.5%); Huzaifa First 7/31 (75.0%), Mid 25/31 (58.8%); Iqra First 6/26 (73.8%), Mid 8/26 (73.3%). Ranks and "of N" exact. |
| P-2 500s under load | FIXED/not reproduced | parent1 30/30 200, parent4 30/30 200 (load avg 24, max 3.4 s, no 500) |
| P-3 late fine hidden | FIXED | Huzaifa Dec: banner 6,500, table "PKR 6,500 incl. PKR 500 late fine", bell "PKR 6,500 fee due", child tab 6,500, voucher "After due date 6,500"; family balance 7,000 = 500 (Amna) + 6,500. Iqra: 7,500 on banner/table/bell/child tab, voucher 7,500. DB: Huz Dec base 6000 fine 0 paid 0; Iqra 7000/0/0. Amna Dec (fine already stored 500, paid 6000) balance 500 everywhere. |
| P-4 attendance rate | FIXED | label "15 school days recorded · late counts as attended" |
| P-5 total row remarks | FIXED | Total row: 145 / 400 / 36.3% / F, no stray % under Remarks |
| P-6 report card 375 | NOT FIXED | table 533px in 349px box (overflow-x:auto, no hint): "PERCENTAGE" header clipped, Grade + Remarks off-screen (shots/parent2/p1-375-rc.png) |
| P-7 tests no scores / avg "—" | NOT FIXED (KNOWN, no per-student scores) | Completed 1, Average Score "—" |
| P-8 guardian name on voucher | NOT FIXED (cosmetic, seed: voucher "Kamran Iqbal" vs login "Muhammad Butt") | |
| P-9 PTM notice vs meetings 0 | NOT FIXED (info, no meetings seeded) | |
| P-10 dup seed rows | NOT FIXED (seed artifact, info) | |
## NEW
| ID | Sev | Finding |
|---|---|---|
| N-1 | minor | Zero/placeholder flash while loading (~1.4 s under load): tests "Upcoming 0 / Average —", online "No online classes here", ptm "Meetings with teachers for ." and "No meetings here", diary "Homework Due 0", overview "Attendance Rate —"/"0 school days recorded", report card "Grade — Pending", fees title "— · —". No skeleton; reads as real zeros. |
| N-2 | minor | POST /api/parent/feedback returns the same 400 "subject and detail are required." for empty, 161-char subject, 2001-char details, bad type, non-string subject. Correct rejection, misleading text for length/type (client UI caps at 160/2000 so only direct API users see it). |
## Other checks
IDOR parent4 -> parent1 child: 403. Numbers reconciled: fees paid 18,500 / 13,000 / 15,000 (4 receipts each) == fee_payments sums; challan statuses match DB. No writes made in this run (no cleanup needed).
