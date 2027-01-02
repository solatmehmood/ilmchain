# Parent Module — Knowledge Base

Status: **ALL PAGES + OVERLAYS PORTED** (dev self-diff: pages DATA only), awaiting QA sign-off. Layout-only parity; the app store and mock data are kept (user decision). Handoff: `docs/progress/parent.md`.
Design: `design-preview/parent-locked.html` (role `parent`). The final `P['p-*']` definitions are the spec (`p-overview` ~6415, `p-fees` ~6467, `p-diary` ~6503, `p-report` ~6541, `p-complaints` ~6577, `p-ptm` ~8118, `p-online` ~10293, `p-tests` ~10331; child bar `CHILD_PAGES` ~9457; handlers `A['p-*']` ~9253–9440).
Login: `/beacons/login` → `imran.malik@family.pk` / `Beacons@2026`. Demo today `DEMO_TODAY` 2026-12-08 (design 2026-12-04), demo now 10:20.

| Design page | Route | File |
|---|---|---|
| p-overview | `/parent` | `components/parent/ParentOverview.tsx` |
| p-fees | `/parent/fees` | `ParentFeesView.tsx` |
| p-diary | `/parent/diary` | `ParentDiaryView.tsx` |
| p-online | `/parent/online` | `ParentOnlineView.tsx` |
| p-tests | `/parent/tests` (new) | `ParentTestsView.tsx` |
| p-report | `/parent/report-card` | `ParentReportCardView.tsx` |
| p-complaints | `/parent/complaints` (new) | `ParentComplaintsView.tsx` |
| p-ptm | `/parent/ptm` (new) | `ParentPtmView.tsx` |
| p-guides | `/parent/guides` | `ParentGuidesView.tsx` → shared `SuperAdminGuidesView` (viewer `parent`) |
| account-settings | `/parent/settings` | `ParentAccountView.tsx` → shared `ExecutiveAccountView` (`canBrand={false}`) |
| legacy | `/parent/exams` → `/parent/tests`, `/parent/feedback` → `/parent/complaints`, `/parent/attendance` → `/parent` (redirects), `/parent/[...slug]` redirects to Overview | — |

## Architecture
- Shell: `ROLE_SHELL.parent = useParentShell` (`parent/parentShellConfig.tsx`): design NAV.parent with feature gates (`fees diary online testsched exams complaints ptm guides`), portal feature off → no pages + side-note, nav counts (`p-fees` unpaid challans of the shown child, `p-ptm` upcoming meetings; both amber), BNAV overview / fees / diary, bell = design `notifications()` parent branch (fee due + 2 latest diary items), quick-search action "Submit complaint or feedback", campus tenant pill, ticker + banner, extras `QuickSearchBox` + `ParentOverlayHost`.
- CSS: `parent/layout.tsx` → `design.css` + `styles/design-parent.css` (= `design-teacher.css`; the parent `<style>` blocks are byte-identical to teacher-locked) + Ilmchain theme imports (`theme-ilmchain-parent.css` generated).
- `PortalShell` prefix `/parent`. Nesting: `ParentProvider > ParentUiProvider > DesignShell role="parent"`.
- Inline design colours (raw hex): `lib/design/pcMarkup.ts` (`PC_HEX`).
- Shared kit changes: `AccountantOverlays.tsx` exports `ReceiptDoc` + `VoucherDoc` (narrow `FeeDocCtx`) so the parent receipt/voucher drawers reuse the printable documents; `accountantStore.tsx` exports `INITIAL_PAYMENTS`.

## Data sources
| Source | Holds |
|---|---|
| `useParent()` `lib/services/parentStore.tsx` | children, active child, attendance, diary cards, online sessions, tests, report cards, challans, messages + `sendMessage` (returns the new id `CF-1007…`, optional `category` / `childId`). Seed consts are exported for the view model. |
| `usePcUi()` `parent/pcUi.tsx` | overlay (`PcOverlay`), `ui` filters (design defaults: month 2026-12, tabs, term "First Term"…), notif reads, ticker pause, `guard()` locked toast. |
| `usePcView()` same file | design getters over the store: kids / child, attRecs / attSummary, challansOf / paymentsOf (accountant `INITIAL_PAYMENTS`), diary, online (+ocStatus/ocAtt), tests (+tsDone/tsAvg), reportRows / posOf, complaints, ptms (none). |
| `pcKit.tsx` | `PcHead`, `PcStat` (runtime STAT_META), `ChildBar` (CHILD_PAGES post-processor), `Seg`, `PSel`, `exportDef` (injectExport EXPORTS: childatt / pfees / diary / mycf), `usePcExport`, `pcCSV` / `pcPDF`, `printEl`. |

Display derivations (app data never changed): diary type Homework / no due / by the class teacher; online 40 min, platform from the link, no join logs (past classes "Absent"); tests kind from title, 09:00, 20 min, class average = the child's own %; report card held under "First Term", marks split 70:30; complaint reply → one thread message by "Administration"; PTMs none (empty states).

## Supabase mode (`NEXT_PUBLIC_BACKEND=supabase`, wired 2026-12-12)
- `ParentProvider` (`parentStore.tsx`) holds `data` for all linked children; mock mode starts from the seed consts, Supabase mode starts empty and hydrates (role `parent`) through `parentApi.ts`. `pcUi.tsx` reads `store.data`, never the consts.
- Reads: `GET /api/parent/children` (once per child: attendance, diary, online + teacher name, exam marks, challans, tests, receipts) and `GET /api/parent/feedback`. Write: `POST /api/parent/feedback` (re-sync after save or failure).
- Ids: child = admission no, challan = challan no, receipt = receipt no, complaint = `CF-<1000 + age rank>` (the DB id is a uuid).
- Not persisted: complaint category and child (no columns), PTMs (none), online join logs.
- Seed: `seed-demo-data.mjs`, then `seed-parent-data.mjs`.
- QA suites: `qa-knowledge/supabase-parent-check.cjs` (DB E2E), `qa-knowledge/supabase-parent-security-check.cjs` (API contract, RBAC, child/family isolation, reporter isolation, lockout), `qa-knowledge/parent-ui-flow-check.cjs` (UI, routes, redirects, alignment, flows), `design-qa/smoke-parent.cjs`.

## Shell — buttons → behaviour
- **Bell**: items from the design parent branch ("PKR … fee due" → `/parent/fees`; diary/notice items → `/parent/diary`); item click → its page; **Mark All Read** → toast "All notifications marked as read" and clears the dot. Supabase mode: read state is saved per parent (`/api/ui-state`).
- **Quick search** (Ctrl/Cmd+K, `/`): pages + action "Submit complaint or feedback" → `add-cf`. No "Switch role" entries.
- **Profile menu**: Account Settings → `/parent/settings`; Logout. Sidebar collapse, ticker pause, mobile bnav (Children / Fees / Diary / More).

## Pages — buttons → behaviour
- **Overview**: Export (childatt → direct CSV `attendance-<Child>.csv`, "Report exported" toast); child bar (2+ children) `pick-child`; 4 stat buttons (`p-att-f`: all / P / A / L toggle); month select + prev/next (Oct–Dec 2026); attendance log filter select.
- **Fees**: Export (pfees → "Download fee statement" drawer with 2 options: vouchers / receipts) · Download PDF (toast "Fees & Receipts · <child> PDF opened"); 3 KPI buttons (`p-fees-kpi` tab/status); tabs Fee Challans / Payment Receipts; Segx All / Due / Paid; challan row → voucher drawer (3-copy voucher, Print voucher); receipt row / View → receipt drawer (Print receipt).
- **Diary**: Export (diary.csv); 3 KPI buttons toggle the type; seg All / Homework / Diary / Notice; subject select; row → diary-view drawer.
- **Online**: stats (Attended / Missed / Upcoming → status filter); Segx All / Upcoming / Past; subject select; live card + Join links; row → oc-view drawer.
- **Tests**: stats → tab; tabs Upcoming Tests / Test Results (results gated by `testreports`); subject select; row → ts-view drawer.
- **Report card**: Download PDF (toast) · Print (`printEl(#report-doc)`); 4 stat buttons (`p-rep-kpi` filter; Class Position → `/parent/tests` results tab); term seg First Term / Mid-Term.
  - Database mode: a term with some class subjects not marked lists them as Pending and shows "Incomplete" with no grade or class position; position counts only fully marked students (same rule as School Admin Results).
- **Complaints**: Export (my-submissions.csv) · Submit Complaint / Feedback → `add-cf`; stats toggle the status filter; Segx All / Open / In Review / Resolved; row → fb-view drawer.
- **PTM**: stats / Segx All / Upcoming / Past; child select (2+ children); row → ptm-view drawer; online upcoming meeting shows Join.
- **Guides** (`SuperAdminGuidesView` viewer `parent`): search; card → player; "Open <page>" → that parent page.
- **Settings**: shared `ExecutiveAccountView` (Personal Profile only).

## Overlays (`parent/ParentOverlays.tsx`, all right-side drawers)
| Kind | Design | Save / actions |
|---|---|---|
| voucher | openVoucher / voucherHTML | Close · Print voucher (`printEl(#voucher-doc)`) |
| receipt | openReceipt / receiptHTML | Close · Print receipt |
| diary-view | A['t-diary-view'] | Close |
| fb-view | A['t-fb-view'] + threadHTML | Close |
| add-cf | feedbackForm('parent') | `store.sendMessage` (type, category, subject, details, child); toast "<id> submitted. Status: Open."; error "Add a subject and details." via kit `FormError` |
| ptm-view | A['p-ptm-view'] | Join Online (online upcoming) · Close |
| oc-view | A['p-oc-view'] | Join Class · Close |
| ts-view | A['p-ts-view'] | Close |
| export | openExport('pfees') | radio options → `dlCSV` + "Report exported" toast |

## Intentional differences
- No SMS wording.
- Voucher foot: design shows **Record payment** (`ac-pay`) on a Due voucher (opens the accountant form listing every school challan — cross-family leak, writes accountant data). Not ported (see progress file, QA decides).
- Design CSV buttons that call an undefined `downloadCSV` (design bug) are not present on parent pages.

## Troubleshooting
- Wrong child shown → `store.setActiveChildId` in `ChildBar` (`pcKit.tsx`).
- Row missing → check the derivation in `usePcView` (`pcUi.tsx`).
- Receipt/voucher look different → `ReceiptDoc` / `VoucherDoc` live in `accountant/AccountantOverlays.tsx` (shared with the Accountant role; re-run accountant overlaydiff2).
- QA: `ROLE=parent` on every `web/scripts/design-qa/` script; overlay cases `CASES_PARENT` in `overlaydiff2.cjs`; smoke `smoke-parent.cjs`. The lead's `:3010` may be a stale `next start`; run QA against a fresh build or dev copy.

## 2026-12-15
Meetings come from `/api/admin/ptms`, filtered to own children. Month picker is the last 3 months.

## School announcements in the bell (2026-12-16)
In Supabase mode the bell lists Executive announcements for this role first (`GET /api/notices` via `lib/services/useSchoolNotices.ts`, merged in the role's shell config). Added during Executive QA; verify in this role's own QA turn.

## Tests And Exams (2026-12-17, owner UI changes)
- Nav "Tests And Exams", page "Tests, Exams And Results". Type, time, duration and topics come from the `tests` row (title-derived kind is the fallback). Report Card has a "Final Term" tab.

## After promotion (Supabase mode, 2026-12-17)

- `/api/parent/children` returns active children and children with `students.status = 'passed_out'`; children who left the school are not returned.
- Diary, online classes, tests, marks and attendance are read for the child's own `session_id`: a promoted child shows the new year, a passed-out child keeps the final year. Challans and receipts are not session-scoped.
- There is no session picker: a promoted child's previous report card is stored but not shown (owner decision pending).

## Changes from Teacher QA run 1 (2026-12-18, Supabase mode)
Diary rows carry the teacher's type and due date; cancelled online classes are not listed; teacher-scheduled meetings match children by admission number. Shared `t-att-tb1` CSS changes in `design-fixes.css` also reach Online Classes and Parent Meetings. Details: `docs/progress/qa-teacher-run1.md` section 6.

Report card grades pass at 40 (`lib/config/passMark.ts`); online class Live/Ended holds across midnight.

## Changes from Parent QA run 1 (2026-12-18, Supabase mode; mock keeps the design)
Report: `docs/progress/qa-parent-run1.md`. Migration `202612220001_issue_category_child.sql` adds `issues.category` and `issues.about_student_id` (apply before the code on staging/production).
- **Report Card** (`ParentReportCardView.tsx`, `pcUi.tsx` `reportRows`): percentage is obtained / total marks per subject, grade from that. Columns are Marks / Out of / Percentage (no invented Written 70 / Practical 30 split). Remarks column shows the teacher's stored remark ("—" if none); the hard-coded Teacher's Remarks footer is not shown. Class Position comes from the API (`classRanks`, per term, by percentage among active classmates; "—" when the child has no marks that term).
- **Class Teacher** comes from `classes_sections.teacher_id` (API `classTeacher`), then the online-class teacher.
- **Tests And Exams**: a graded test with no score for the child reads "Not recorded" (never "Absent"); Class Avg comes from the test's `avg_score` / total marks, "—" when empty.
- **Online Classes**: no join logs exist, so the Attended/Missed counters are replaced by "Past Classes"; ended classes show a "Not recorded" attendance badge.
- **Complaints**: the submit drawer waits for the server (`parentStore.sendMessageLive`); "Submitted" only after a 201, a refusal (lockout, module off) shows inside the drawer. Category and "About" child are stored and survive reload. Subject max 160, details max 2000 (inputs have `maxLength`, API answers 400 above that, 400 for non-string values). Date uses `appDate()` (PKT).
- **Fees**: the banner shows the campus bank from the database ("Pay at <bank>, account title…") or "Pay at the school office."; the hard-coded 1Link / Meezan text is mock-only.
- **Overview**: week and term come from the school's own session (`/api/academic-session` now returns term and dates; hook `useLiveSession`).
- **API** `GET /api/parent/children`: returns no challans/payments (fees), marks (exams), diary, online classes, tests (testsched) when the module is off, and nothing at all when the Parent Portal is off. `GET /api/parent/feedback` returns an empty list when complaints is off.
- **Settings** (shared `ExecutiveAccountView`, also used by Admin, Accountant, Teacher): phone is validated for Parent too; without a brand card the Change Password card sits beside the profile card (page fills its width).
- **CSS** (`design-fixes.css`): weekend calendar days are readable; long unbroken words in table cells wrap.
- Not changed on purpose: the Parent Meeting stat counters were correct (the QA reading was a count-up animation).

## Bell notification targets (user, 2026-12-17)

Clicking a bell item opens what it is about:

- Fee due: `/parent/fees`, Challans tab, Due filter.
- Diary or homework: `/parent/diary` with that entry's drawer open.
- School announcement (Supabase mode): right-side drawer with the full text (`ShellBellItem.body`, rendered by `design/ShellFrame.tsx`).

## Timetable and Syllabus (added 2026-12-18)
`/parent/timetable` (week grid of the selected child) and `/parent/syllabus` (read-only covered/pending, "In upcoming test" badge from the child's upcoming tests' topics). Class matched by child's `className`. Live mode: server returns only classes of the parent's children.

### Class-wise times (added 2026-12-18)
Timetable shows the child's own class times (week grid, plus a Day list toggle). RLS: parents read campus-wide timing rows and rows for their children's classes only.

## Launch QA fixes (2026-12-18, branch `fix/launch-accuracy`)
Source: `docs/qa-launch-2026-12-18/report-parent.md`.
- P-1: class rank reads `exam_marks` page by page (`fetchAllRows`, order by id) in `api/parent/children/route.ts`; rank and "of N" are exact for classes over 1000 mark rows.
- P-3: Supabase mode, an overdue challan without a fine adds the campus late fine to the balance (`pcUi.tsx` `lateFineOf` / `cBal`): Amount Due, banner, bell, family balance, challan Balance cell ("incl. PKR X late fine"). It matches the voucher's "After due date" line. The accountant still records the fine at payment.
- P-4: Overview Attendance Rate sub says "late counts as attended" (Supabase mode).
- P-5: report card Total row leaves the Remarks cell empty in Supabase mode.
- P-6: report card table fits a phone (`design-fixes.css`, `pc-rep-tbl`).
- P-7: test average is marks / total_marks, clamped 0-100 (`pcUi.tsx`).
- Not changed: P-2 (not reproduced on a quiet box), P-8 (seed guardian names), P-9 / P-10 (seed data).

## Launch QA round 2 (2026-12-18, branch fix/launch-accuracy)
- P-6: report card rows stack as cards at <= 640px (`data-label` on cells in `ParentReportCardView.tsx`, rules in `design-fixes.css`).
- N-1: `parentStore` exposes `loading` (Supabase mode); `ParentFeatureGuard` shows `.sk-line` placeholders until the first load ends (not on Settings).
- N-2: `/api/parent/feedback` messages: "Subject must be 160 characters or fewer.", "Details must be 2000 characters or fewer.", "type must be Complaint, Suggestion or Feedback." Drawer has live counter (`CharCount`) and blocks over-limit submit.

## Load states (2026-12-22, Supabase mode)
While the first load runs the portal shows loading placeholders; if it fails with nothing loaded, pages (except settings) show "Could Not Load Your Data" with Try Again, never zero figures. Guard: `components/parent/ParentFeatureGuard.tsx`.

## 2026-12-26 (owner)
No PDF buttons; where a page had CSV it remains. Older PDF mentions above are obsolete.

## Timetable (2026-12-26)
Child's own class only, the Teacher week grid `LessonWeek` (current week, today highlighted), then today's tests and homework. Holidays reach parents on Overview only, not on this grid.

## Syllabus percentage (2026-12-26)
A class percentage is covered topics over total topics (`ScheduleStore.coverage`), not the average of subject percentages.

Test scores (2026-12-28): `GET /api/parent/children` sends `my_score` for the requested child only (read with the service role; `test_marks` rows stay staff-only). Case TC-XRL-01 in `docs/qa-cases/teacher/`.

Sign-in e-mail (2026-12-28): a parent cannot change it; School Admin does, from the student's "Edit details" (same password).

## Menu and Overview (app-only, user 2026-12-28; replaces the design Overview and 11-item menu)

- Menu: Overview, Fees, Diary, Studies, Contact School, How To Use (sidebar, user 2026-12-29). Groups are `PC_GROUPS` in `components/parent/ParentTabs.tsx` (routes unchanged, tabs on top).
- Overview (`ParentOverview.tsx`): 4 stat cards, child pills (2+ children), attendance strip for the current month only (no export, weekends hidden unless marked or a holiday), Needs Attention, Announcements, Latest Results. Announcements order: coming calendar entries (3), meetings (2), online classes (2), school and class notices, replies.
- School calendar: `GET /api/parent/children` returns `events` of the child's campus (`lib/supabase/calendarEvents.ts`, from the School Admin's saved calendar). Entries are filtered to the child's class. Holidays are filled on the strip; a real attendance mark wins. Leave (stored as Absent with note `Leave`) shows as Leave. Latest Results lists 3, then "See all results".
- Fees (`ParentFeesView.tsx`, app-only, user 2026-12-28): child pills (`KidPills.tsx`), 3 stat cards (Amount Due, Monthly Fee, Paid So Far), how-to-pay line, To Pay (unpaid months) / Paid (receipts) pills, one clickable row per challan or receipt. No Due/Paid filter; month filter (billing month) which Export follows.
- Diary (`ParentDiaryView.tsx`, app-only, user 2026-12-28): 3 stat cards (Homework, Class Diary, Notices: counts for the chosen month; Homework also says how many are due), child pills, type pills, subject (2+ subjects) and month filter, one clickable row per entry. Export follows the filters.
- Studies tabs (app-only, user 2026-12-28): same frame as Fees and Diary (child pills, no breadcrumb); Tests and Online Classes are date rows with pills (subject filter with 2+ subjects); Report Card has term pills above the printed table.
- Timetable and Syllabus (user 2026-12-28): same look as Teacher. Week grid `schedule/LessonWeek.tsx` (shared, styles `week-grid.css`), breaks shown; Syllabus is `SyllabusPanel plain` read-only with child pills as its toolbar.
- Studies tab order: Timetable, Syllabus, Tests, Online Classes, Report Card. Test drawer (`TestView`): score or test date on top, date / duration / marks, topics and teacher; no Close button (header X).
- All detail drawers (diary, complaint, meeting, online class, test) use one `Detail` layout in `ParentOverlays.tsx` (user 2026-12-28; reuse it for new ones). Tests and Online Classes have a month filter with Reset; cards follow it.
- Contact School (user 2026-12-28): `ParentComplaintsView` and `ParentPtmView` use the Diary layout; month filter `cfMonth` / `ptmMonth` (export follows it). Join is in the meeting drawer, not on the row.
- Menu names (user 2026-12-28): Fees And Payments, Homework And Notices, Studies And Results, Complaints And Meetings (short labels unchanged). The Type field in the complaint drawer is a dropdown.
- Teacher Feedback (`/parent/remarks`, `ParentRemarksView`): notes from `student_feedback` for the chosen child, current year; drawer `tf-view`; bell per note; Overview shows Needs Improvement notes of the last 14 days. Gated by `complaints`.

## Tab bar position (2026-12-29)
`ParentTabs` is rendered inside each Studies / Contact view (below the head or the stat cards), not by the layout. The menu links to the group's first enabled tab.

`PATCH /api/auth/me` refuses an invalid phone for every role (2026-12-30).
- Report Card print (2026-12-31): a print-only heading (`.pc-print-head`) shows school, student, class and roll.

- Loading (2027-01-01): each parent read stops after 30 s, then "Could Not Load Your Data" with Try Again.

## Payment proof (2027-01-02, database mode)
Fees > To Pay row: "Upload payment proof" (picture or PDF, 500 KB; `components/parent/ParentProof.tsx`, `/api/parent/payment-proof`, own children only). One waiting proof per challan; uploading changes no balance. Shows waiting, or the rejection reason. Table `fee_payment_proofs` (service role only, migration `202612520001`).
