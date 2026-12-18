# Parent role - market-launch QA (report only)
App :3013 prod build, Supabase local. Logins: parent1 (2 sibling children Amna/Huzaifa, Class One-A), parent4 (1 child Iqra, Class Three-A). Shots: /tmp/qa-launch/shots/parent/

## Coverage counts
- Pages 12/12 walked x 2 widths x 2 parents (overview, fees, diary, online, tests, report-card, complaints, ptm, guides, settings, timetable, syllabus). 0 horizontal overflow, 0 broken images, 0 raw undefined/NaN/null.
- Login: right password OK, wrong password shows "Invalid email or password for QA-Test Al-Noor Grammar School." inside the card (OK).
- Forms: complaint drawer (empty, whitespace, 5000 chars -> capped 160/2000, <script>/<img onerror>, Urdu, emoji, double-click, valid submit + reload). 
- Actions: child switch, voucher drawer, receipts, report card terms (First/Mid/Final), tests results, bell, complaint submit.
- API: ~35 calls (IDOR, wrong role, anon, validation).
- Cleanup: my 3 QA-Test complaints deleted (3 ids).

## Findings
| ID | Sev | Page | Steps | Expected | Actual | Evidence |
|---|---|---|---|---|---|---|
| P-1 | major | API GET /api/parent/children (report card, all pages) | code `web/src/app/api/parent/children/route.ts` ~L243: `exam_marks` select `.in(student_id, classmates)` with no paging for class rank | rank correct for any class size | PostgREST caps at 1000 rows (verified: unpaged select on this DB returns 1000 of 4544). Seed class (31 pupils x 4 subjects x 2 terms = 248 rows) is fine, but a real class of 40-50 pupils x 8-10 subjects x 3 terms is >1000 rows, so rank / "of N" silently wrong (rows dropped). Not reproduced live (would need bulk writes); code + cap proven | code + mr.cjs output |
| P-2 | major | /api/parent/children under load | 30 sequential GETs as parent4 | all 200 | 2 of 30 returned 500 (once also /api/public/school 500, page load 24 s on 375 guides); latency 250 ms normal, up to 10 s. Second run 30/30 OK. Box load avg ~17 (other agents), so likely contention, cause not found (no stack in log). Retest on quiet box | parent4-walk.json, rep.cjs output |
| P-3 | minor | Fees / voucher | Huzaifa, Dec challan: due 10 Dec, today 18 Dec | overdue shows total with late fine | Banner "PKR 6,000 due", Amount Due 6,000, status Overdue, but voucher says "After due date PKR 6,500". Fine is only added at payment time (accountant doc: by design), so parent is told a lower balance than the voucher. Same for parent4 child. Decide: show pending fine or label "late fine applies at payment" | huz-voucher.png |
| P-4 | minor | Overview | Huzaifa: 14 present + 1 late | Rate consistent | "Attendance Rate 100%" while Present 14 (late counted as attended). Convention to confirm | text dump |
| P-5 | minor | Report card | Total row | one value per column | Total row repeats 36.3% under Remarks column | report-card txt |
| P-6 | minor | Report card 375px | table has 6 columns | readable | Percentage clipped ("PERCENTA"), Grade/Remarks need horizontal scroll inside card (no scroll hint) | parent1-375-report-card.png |
| P-7 | minor | Tests | Completed Math quiz | score shown | "Not recorded", Class avg "—", Average Score "—": no per-student scores table (KNOWN). DB test avg_score is 32/38/34 on total 25 (>100%), seed data bug, hidden by UI | tests-results.png |
| P-8 | cosmetic | Fees voucher | Huzaifa guardian | matches parent | Voucher guardian "Kamran Iqbal" while logged-in parent is "Muhammad Butt" (seed names; check linking logic only) | huz-voucher.png |
| P-9 | info | Timetable / Syllabus / PTM | no data seeded | empty state | Clean empty states ("not published yet", "No subjects assigned", "No meetings here"). The seeded PTM notice (24 Dec) appears in the bell and /api/notices but Parent Meetings shows 0 (meetings come from ptms API, none created) - owner may expect the PTM announcement to show there | ptm txt |
| P-10 | info | Duplicate seed rows | DB has 2 identical diary entries, 2 tests, 2 online classes (one "Completed" dated 19 Dec future) per class | - | UI shows each once (OK) but the Completed online class dated tomorrow is hidden; seed artifact | db4 output |

No blockers found in the parent data path. KNOWN (not new): no per-student test scores, no join logs, payment proof not built.

## Numbers reconciled
| Page | Number | UI | DB | Match |
|---|---|---|---|---|
| Fees Amna | Amount due | 500 | Dec 6500 total (6000+500 fine) - paid 6000 | yes |
| Fees Amna | Paid so far | 18,500 / 4 receipts | 6500+6000+6000 / 4 fee_payments | yes |
| Fees Huzaifa | Amount due / paid | 6,000 / 13,000 | Dec unpaid 6000 / 6500+6500 | yes |
| Fees | Family balance | 6,500 | 500+6000 | yes |
| Fees | challan statuses/dates | Partial/Paid/Paid, due 10th | same | yes |
| Fees | Voucher breakdown | tuition 5,500 + activity 500 = 6,000 | tuition+activity+computer = 6000 | yes |
| Fees | Receipts list (Huzaifa) | 16 Nov 6000, 14 Nov 500, 17 Oct 6000, 10 Oct 500 | same | yes |
| Overview Amna | Attendance | 15 present 100% | 15 Present | yes |
| Overview Huzaifa | Attendance | 14 present, 1 late | 14 Present 1 Late | yes (rate see P-4) |
| Report Amna First Term | 145/400, 36.3%, F, rank 31 of 31 | | 13+72+52+8=145, pos 31/31 | yes |
| Report Mid-Term | 294/400, 73.5%, B, rank 8 of 31 | | pos 8/31 | yes |
| Report Final | Pending, no marks | | none | yes |
| Grades | 40/100 = D, 13 = F | | pass mark 40 | yes |
| Parent4 child (Iqra) rank | verified in DB only: First 6/26, Mid 8/26 (UI walk of parent4 found no errors; numbers not re-diffed by eye) | | | partial |
| Complaints parent1 | 1 (Van) then 2 after submit | 1/2 | parent1 only own; parent2's "Saturday" not shown | yes |
| Diary / online / tests | 1 homework due 20 Dec, 1 upcoming class 19 Dec 5pm, 1 upcoming test 22 Dec | | rows match (duplicates collapsed) | yes |

## Security / isolation (all PASS)
- GET /api/parent/children?studentId= other family / other parent / fake uuid / sqli string: 403, no data leak. Own sibling: 200.
- POST /api/parent/feedback aboutStudentId of another family's child: 403 "student is not linked to your parent account".
- Spoofed reporter_id/status/campus_id in body: ignored (row reporter = caller, status Open).
- Validation: non-string subject 400, bad type 400, 161-char subject 400, 2001-char details 400, empty 400. DELETE 405.
- Parent -> admin/accountant/executive/super-admin APIs: 403. Parent -> /admin,/accountant,/teacher,/executive,/super-admin pages: 307 to /parent. Anonymous: APIs 401, pages 307 /login?next=.
- XSS: script/img payload stored and rendered as text; no dialog fired.
- /api/schedule returns only own child's class; /api/notices only school notices.
- Double-click submit: 1 POST, 1 DB row, 1 toast "CF-1002 Submitted / Status: Open."

## Performance
Normal loads 1.4-2.8 s at 1440/375 on a quiet moment; during parallel agent load first walk showed 12-41 s per page and 3 failed fetches (ERR_NETWORK_CHANGED, host network blip + load avg 17). Not attributable to the app; re-time on a quiet box.

## Owner-lens
landing (/parent, no forced-password) PASS; composition PASS; dead controls none found (stat cards, filters, drawers, Esc work); toast count 1 PASS; live KPI not applicable (no create flow changes KPIs, complaint Open count 1->2 once); Add->view round trip PASS (category/about child persisted after reload); derived fields n/a; Add/Edit parity n/a; duplicates none; bell read state: items show "Read" action label (clear); contrast PASS by eye.

## Not run
- 700-student scale/pagination: parent sees only own children, N/A.
- Bell Mark All Read, print/PDF/CSV export downloads, Guides player, Settings change-password and profile edit not exercised (password change would alter the shared throwaway login). Export/print not clicked.
- Class-rank >1000 rows (P-1) not reproduced live; would need bulk marks writes.
- Cross-role view of submitted complaint (admin/executive list) not checked here; DB row had correct campus_id and reporter.
- parent4 numbers not diffed against UI text beyond error/overflow scan.
