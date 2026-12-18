# Parent QA run 1 (2026-12-18, whole role, report only)

Scope: Parent role, all 10 pages, Supabase mode on a local production build (port 3014, local Docker DB), triggered by the uncommitted work on `fix/teacher-open-issues` (pass mark 40 in every role, `ocState` midnight fix, teacher student-table privacy). No app code was changed. The developer fixes only what the owner confirms.

Verdict: **PARTIAL**. Pass-mark, midnight-live and isolation targets pass. Several Parent-specific findings below need owner decisions. NOT RUN items are listed at the end.

## Environment and cleanup
- Build output `.next-parentqa`, env from `web/.env.localdb.local`. The client bundle contained `127.0.0.1:54321` and not the remote Supabase host.
- Fixture created by `web/scripts/qa-knowledge/pa-setup.cjs` (schools `qa-test-parent`, `-b`, `-lock`, `-off`, `-noportal`; users `qa-test-pa-*@ilmchain.test`; students `QAPA-*`). Snapshot taken before, restored after with `qa-db.cjs restore` and `verify`. Restore does not remove `platform_settings` key `ptms:<qa school>:<campus>`; it was deleted by hand. Apex, rereer, protected users and the owner's :3011 server were not touched. `exam_marks` row unchanged (80/100, A). Schools back to 2.
- Migrations: 202612210002 was already live locally; 202612210001 is a no-op on the single existing row. Nothing applied by QA.

## Target change verification
| Check | Result | Evidence |
|---|---|---|
| Pass mark 40 on Parent report/results (First Term 39/40/49/50 of 100) | PASS in Supabase mode (F, D, D, D) | operator walk, report tab |
| Online class past midnight stays Live (`page.clock`: 23:55 and 00:10 PKT Live, 00:31 Ended) | PASS | `pa-clock.cjs` |
| Parent cannot read private student columns through teacher policy change | n/a for Parent (own children readable by design, includes guardian_email, date_of_birth, address) | `pa-sec.cjs` OBS |
| Mock mode keeps design behaviour | PASS (complaint toast `CF-1007 Submitted`) | manual check on mock server |

## Findings (Parent)
Severity: Major = wrong or misleading data shown to a parent; Minor = cosmetic or edge.

1. **Major. Report card ignores `total_marks`.** `pcUi.tsx` `reportRows` treats `obtained` as a percentage. Mid-Term Computer 18/40 (45%) shows 18 → F; Islamiyat 45/50 (90%) shows 45 → D; Final Term History 25/25 (100%) shows 25 → F "Requires additional support". Total reads "63 / 200". Expected: percentage = obtained / total, grade from that.
2. **Major/Minor. Invented Written/70 and Practical/30 split** (e.g. 28/12) that was never recorded.
3. **Minor.** Remarks column is generic per grade, ignores stored `exam_marks.remark`.
4. **Minor.** Card-foot "Keep up the consistent effort." is hard-coded and shows even for a child with no marks.
5. **Minor.** Class Position "1 of 1" ranks only the parent's own children, hiding real classmates.
6. **Major.** Completed test with no per-student score shows Score "Absent", 0%, Class Avg "0%", Result "Absent". Child is falsely labelled absent; the test's `avg_score` / `pass_pct` are ignored.
7. **Major (owner QUESTION).** Online Classes shows "Missed 2", "Attended 0/2" and past classes "Absent" because no join logs exist. Documented derivation, but it fabricates absence.
8. **Major.** Complaint date is a day early between 00:00 and 05:00 PKT (`parentApi.ts:140` uses `created_at.slice(0,10)`, UTC). Use `appDate()`.
9. **Minor.** Complaint Category and "About" child are shown before reload and lost after (list says "General").
10. **Minor.** Subject over 160 and details over 2000 characters are silently truncated by the API; the inputs have no maxlength (controls sweep NO-MAXLENGTH).
11. **Major.** Fees page hard-codes "Pay via 1Link, Meezan Bank, or at the school office (Mon–Fri, 8:00 am – 2:00 pm)" for every school although the campus has its own bank details.
12. **Minor.** Overview header "Week 20 of 43 · Term 2" comes from `DEFAULT_SESSION` demo dates, not the real session.
13. **Minor.** PTM page: stat counters are per child (0/0/0) while the list shows all 3 meetings; subtitle uses first names only.
14. **Minor (confirmed).** "Class Teacher" comes from the first online class of that class name (`pcUi.tsx:192`). Setting `classes_sections.teacher_id` for Class Two-W did not change "—".
15. **Minor (API).** `POST /api/parent/feedback` with a numeric `subject` returns 500 (no JSON error). Expected 400.
16. **Major (API).** `GET /api/parent/children` does not honour module flags: in a school with fees and exams modules off it still returns challans and marks (1 each). The route guard hides the pages, the API does not. Complaints GET also answers 200 with the module off (POST is correctly 403).
17. **Minor.** Forced-password parent: the change-password page fires 403 on `/api/academic-session` (x2) and `/api/admin/ptms` (known issue in KNOWN_ISSUES, now confirmed on a production build).
18. **Minor.** Refused write: when the school is locked mid-session the toast sequence is "CF-1009 Submitted | Status: Open." then "Submission Not Saved | School account is in Read-Only Lockout." (two contradictory toasts; DB row count unchanged, not left in the list).
19. **Minor.** Settings phone accepts `abc` (saved as "abc", toast "Profile Updated"). Empty name is refused correctly.
20. **Minor (UX).** Settings: stacked cards unequal width (640 vs 480) and "Back To Overview" floats at x=1256 while content ends at x=924. Overview calendar weekend/future dates low contrast (2.02:1).
21. **Minor (layout).** Complaints table hides 366-782px sideways at 1024-1440 widths (layout-audit FINDING x3); topic column is centred and the table does not fit.
22. **Info.** Bell: opening shows "Notifications (4 unread)", closing marks all read, badge disappears. Works. Child detail API exposes `meeting_url` to the parent (needed for Join).

## Passed
- 72 pass, 3 findings in `pa-sec.cjs`: role x route matrix (11 APIs and 7 routes), `studentId` tampering (other family, other school, garbage), tamper fields ignored on feedback POST, RLS with the parent's own token (cannot read other family data, cannot write payments, marks, attendance, role, links, or other reporters' issues), locked school blocks writes, module-off complaints POST blocked, portal-off page, inactive and wrong-password login messages equal, forced-password redirect, anonymous 401.
- Left child hidden, passed-out child shown, other family data never shown, STAFFONLY and west-campus notices hidden, voucher uses real bank and late fine, receipt shows real recorder, complaint empty submit shows form error, exactly one success toast, XSS escaped.
- Controls sweep: 0 findings (counts per page in log). Element inventory: 10 pages, 388 rows, enumZero 0. Console and network telemetry: 0 errors in walks and flows.

## Visual evidence
`layout-audit.cjs` (via `pa-audit.cjs`): 60 screens at 375/768/1024/1280/1440/1920, 3 FINDING (complaints table, finding 21), INFO overflow at 375 (tables scroll). Opened: overview 375 and 1440, fees 1440, report 1440 and 375, complaints 1280, online 768, settings 1440. `ux-checks.cjs`: 3 findings (finding 20). `web/issues/` holds only Executive and Super Admin screenshots; none are in Parent scope.

## Toast truth table
| Action | Toast | API | DB read-back | After reload |
|---|---|---|---|---|
| Submit complaint | `CF-1002 Submitted | Status: Open.` (once) | 201 | row present, status Open, category lost | present |
| Submit while locked | Submitted, then Not Saved | 403 | no row | absent |
| Save profile phone `abc` | Profile Updated | 200 | phone "abc" | persists |
| Save profile empty name | Full Name Is Required | none | unchanged | n/a |

## Baselines and harness
- `snapshot.cjs ROLE=parent` fails on all 20 baselines (28-45 diffs each): the stored `docs/qa-specs/parent` baselines date from 2026-12-14 and predate the shell change (sidebar `button` to `a`) and the "Tests And Results" to "Tests And Exams" rename. Not a regression; needs a re-baseline when the owner approves. Not re-baselined by QA.
- `design-qa/smoke-parent.cjs` mock mode: 69/78 OK, 0 console errors. The 9 FAILs are stale harness steps (searchable selects replaced native selects; sidebar label still "Tests And Results"). Mock complaint toast verified by hand.
- `roles.cjs` swaps in live logins from `.env.qa.local` when `APP_URL` is not :3010; a mock run on another port must set `QA_EMAIL` and `QA_PASSWORD`.
- New scripts: `pa-setup.cjs`, `pa-walk.cjs`, `pa-flows.cjs`, `pa-sec.cjs`, `pa-clock.cjs`, `pa-audit.cjs`, `pa-run.cjs`, `pa-more.cjs` (all in `web/scripts/qa-knowledge/`).

## NOT RUN
- Old suites `supabase-parent-security-check`, `parent-ui-flow-check`, `supabase-parent-check` (fixed Apex ids, write data).
- `qa:gate`, print preview, 20-per-page pagination (fixture too small), month picker rolling into January, expired-session duplicate "Unauthorized." toasts, real cross-role writers (teacher/admin create diary, class, test, PTM, then parent sees them), email delivery (owner tests).

## Next steps for the owner
Confirm which findings to fix (suggest 1, 6, 8, 11, 16 first; 7 needs a product decision), then re-baseline `docs/qa-specs/parent` after approved UI changes and refresh the stale smoke steps.

## Fix round (2026-12-18, branch `fix/parent-qa-run1`, owner: "fix all findings")
All findings were fixed in Supabase mode (mock mode keeps the design), except: finding 13 (PTM counters) was a count-up animation in the QA reading and the code was already correct; finding 22 is informational; finding 7 was fixed as: Attended/Missed counters replaced by Past Classes and "Not recorded" badges (owner can still choose another wording); the floating Back To Overview button is fixed by placing the password card beside the profile card (shared view, also affects Admin, Accountant and Teacher settings, check in their own turns). Migration `202612220001_issue_category_child.sql` is applied on the local DB only. What changed is listed in `docs/modules/parent.md` section "Changes from Parent QA run 1". Re-test: `pa-sec.cjs` 1 expected FINDING only on re-runs (feedback list grows), `pa-audit.cjs` 0 findings, `ux-checks` 0 after the settings change (see final status in the chat report).
