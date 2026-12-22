# PHASE 2 Per-role walk: PARTIAL (stopped at owner request; backend degraded)
Time spent: about 13 h wall clock (sweeps are 25-50 min each).

## Done (staging controls sweep: every control clicked, drawers opened, forms fed edge values, console/network telemetry)
| School | Role | Result |
|---|---|---|
| Al-Hira (A) | Parent fam1 | complete, 12 pages, 188 controls enumerated / 177 exercised |
| Al-Hira (A) | Owner | complete, 8 pages, 126 / 117 |
| Al-Hira (A) | Teacher1 | complete, 13 pages, 372 / 270 |
| Roshan (B) | Owner | complete, 8 pages, 159 / 145 |
| Roshan (B) | Teacher1 | complete, 13 pages, 354 / 259 |
## Incomplete (killed by the old 50-minute script timeout; no summary written; NOT a pass)
- Al-Hira and Roshan **School Admin**: Overview ... Complaints and Guides were covered (about 11 of 20 pages); the remaining admin pages (settings, timetable, syllabus, attendance, alumni, promotion, etc.) were not reached.
- Al-Hira and Roshan **Accountant**: only Overview and Class Fees reached (2 of about 8 pages).
## Not run
- Roshan Parent (fam1): first run hit a 504 and every later page showed 0 controls (P2-06); re-run failed at sign-in.
- Roshan admin2 / admin3 (Gulberg is admin1; DHA and Johar Town campuses), accountant2, Super Admin, Al-Hira Parent settings re-run.
- Phase 2 parts beyond the sweep: operator-eye walk, states and reload persistence per role, first-use checks (wrong password, wrong portal, nonexistent slug, sign-out kills session), screenshots judged.
Reason: sweeps timed out (fixed: timeout now 3 h) and then Supabase staging became very slow (P2-06), so sign-in itself timed out.

## Ledger
No phase 2 row is marked PASS: sweeps are incomplete and results are not yet judged page by page. `ledger.cjs status`: 5 PASS, 1,889 OPEN, 0 FAIL (unchanged). Verdict is not stated.

## Findings (details in `findings.md`)
- P2-06 major (to size): staging Supabase slow in bursts (REST 1.3-127 s, API 36-82 s, session pooler `ECHECKOUTTIMEOUT`) while Postgres runs the query in 0.4 ms. Needs the Supabase dashboard (compute size, pooler limits). Question Q9.
- P2-01 minor-major: `GET /api/admin/attendance-summary` 500 once (RPC took 10 s cold, role timeout 8 s). Likely same root cause as P2-06; re-measure after it is fixed.
- P2-02 info: sweep "empty submit" recorded one prefilled payment (RC-87056031, PKR 5,000) on Al-Hira. Counted in phase 4.
- P2-04 tool: Al-Hira parent settings ENUM-ZERO (page itself fine). P2-05 info: teacher syllabus empty state is correct.
- Sweep NO-EFFECT items (PDF buttons because the sweep stubs `window.print`; active tab or filter re-select; unchanged "Save School Name") are not app bugs but PDF/print must be verified for real in phase 7. No dead control, XSS execution or console error was reported on the completed roles.
- No application code was changed in phase 2, so no redeploy was needed.

## Data created
Only the 1 payment above (sweeps use prefilled values). Nothing deleted.

## Notice
The staging database password appeared once in a terminal error message (a failed `psql` call printed its connection string). It is not written in any file or doc. Rotate it if this session log is shared.

## Needs from owner
Answers to `open-questions.md` after all phases (Q9 added).

## Next phase
Resume phase 2 in the new session (see `progress.md` "Next action"), then phase 3.
