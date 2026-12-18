# School Owner QA report (market launch, :3013, tenant qa-alnoor, 2026-12-18)
Method: Playwright (Chrome) 1440 + 375, DB truth via psql. Other agents wrote to the same DB during the run, so figures were reconciled at the time of capture and re-checked against DB.

## Coverage counts
Pages 10/10 walked at 1440 and 375 (overview, campuses, staff, finance, ops, complaints, notices, alumni, guides, settings). Campus L2 + Students sub opened; Fees/Expenses/Attendance/Results cards navigate to Finance/Ops pages (as doc). Forms: Edit staff, Replace admin (open+Esc), Issue drawer, New Announcement, Account Settings profile/password (bad input only; valid password NOT submitted). Actions run: issue status change (+revert), notice create x4 (notify off, deleted afterwards), month filter Oct/Nov/Dec/Sep, staff search/role filter. Console/pageerror/4xx-5xx/overflow/NaN checks per page: only the 500s in F9.

## Findings
| ID | Sev | Page | Steps / Actual | Expected | Evidence |
|---|---|---|---|---|---|
| F1 | blocker | Overview, Ops (Students tab), Campus L2 | "Attendance today" is non-deterministic: `/api/executive/overview` repeated 3x returned todayMarked/todayPresent as (Gulberg 0/0, DHA 216/209), (352/0, 0/209), (0/0, 216/0). UI showed "248.6% - 537 of 216 present", "36.8% - 209 of 568 present", "0% - 0 of 352 students present", and (when complete) 94.5% - 537 of 568. Same silent partial counts feed sections (8 vs real 24), students (411 then 693), staff (14 then 24). | Correct figure or explicit "unavailable"; never >100% | shots/owner/poll-overview-1440.png, ops-Students.png, m-overview.png, api-_api_executive_overview.json |
| F2 | blocker | Overview, Campuses, Finance, Ops, Staff | For ~10-30 s after navigation every KPI renders as real zeros: "Total Students 0", "PKR 0", "0% of PKR 0 billed", "No data yet", "0 sections", then values pop in (staged: students 411 -> 693). No skeleton/loading state. Owner reads zeros as the truth. | Loading placeholder until data arrives | shots/owner/overview-1440.txt, overview-375.png, campuses-1440.txt |
| F3 | major | Overview, Campus list/L2, Ops | Term attendance is "—" everywhere (bars empty, "Not enough attendance yet. The trend appears after two weeks of marking.") although 15 days of attendance exist (API attendancePct 0, attendanceMarked 0, weeks []). Message is wrong; campus score (59/100, 69/100) silently ignores attendance. Confirms the known RLS head-count issue; user-visible effect = false "no data" message + scores without attendance. | Real % or "could not load" | poll-overview-1440.png, camp-L2.png |
| F4 | major | Overview | "Attendance Today ... · 0 unmarked" is hard-coded (executiveCampus.ts:189 `secUn: 0`) while 125 students (693-568) have no mark today. | Real unmarked count | DB: 568 distinct students marked on 2026-12-18 of 693 |
| F5 | major | Announcements | Publish: POST /api/executive/notices answers 201 in ~0.4 s, but the drawer stays open ~17 s with the button enabled, no spinner, and the success toast only then. Double click would create duplicates. | Busy state, drawer closes fast | not3.cjs run (closed at 17339 ms) |
| F6 | major | Fees And Expenses | "Net Surplus" = collected - expenses only. Dec payroll in DB (payroll_slips, 13 slips, PKR 775,000 net payable) is not counted, so surplus is overstated. QUESTION for owner: should payroll be an expense here? | Decide | payroll_slips vs Finance 3,334,580 |
| F7 | major | Ops > Issues | Stale pager "Showing 1-20 of 24 / Page 1 of 2 / Prev / Next" (the staff register pager) appears under the Issues chart on the Issues tab. | No pager | shots/owner/ops-Issues.png |
| F8 | minor | Ops > Issues | Open Issues card "3 student/parent · 3 staff" while the tabs show Students/Parents (4), Staff/Teachers (2); card counted the In-Review issue as open. Inconsistent split. | Same totals | ops-Issues.png vs later run "4 / 2" |
| F9 | minor | all pages | Intermittent HTTP 500 on shared endpoints during load (`/api/academic-session`, `/api/super-admin/guides`, one 504 from Supabase profiles at 375). No UI error shown. | graceful retry | walk output |
| F10 | minor | Overview 375 | Campus Performance Ranking: campus name wraps one letter per line ("Q-A-T-e-s-t ..."); chart axis text tiny. | readable names | m-overview.png |
| F11 | minor | Issue drawer | Response of 5008 chars is accepted and silently truncated to 2000 in DB; "Resolved" saves with empty response (only Ops drawer is described as requiring one). | maxlength/counter | DB length(official_response)=2000 |
| F12 | minor | Staff Directory | Assignment column (and Edit field) shows raw role text "admin/accountant/teacher" duplicating Role (seed data, but empty-assignment fallback is the role). Head has no "Add Staff Member" (doc says it does; owner manages admins only) - doc drift. | | poll-staff-1440.png |
| F13 | cosmetic | Settings | Email field truncated; "Custom Color" chip swatch sits above text (misaligned); validation toasts are Title Case sentences ("Enter A Valid Phone Number: ..."). | | poll-settings-1440.png |
| F14 | cosmetic | Campus L2 | "School Admin, Accountants & Teachers · CRUD" jargon on Campus Staff card; session select says "First Term" while header says "Term 2"; Finance/overview empty chart axis "0 0 1 1 1" for zero months. | | camp-L2.png |
| F15 | minor | Campus > Students | 477/482 students paginated 20/page, only a class filter, no name/admission-no search. | search box | camp-students.png |

KNOWN / not re-reported: overview API ~16-18 s (fetched on every page, incl. Settings).
Passed: login (wrong password shows "Invalid email or password for QA-Test Al-Noor Grammar School."); XSS payload and emoji/Urdu rendered as text and stored; empty/whitespace notice title blocked ("Announcement Title Is Required"); profile/password validation messages; staff search (Hira=3, zzzz empty state); issue status change persists in DB and shows in Ops; notice persisted after reload; no horizontal page overflow at 375; no broken images.

## Numbers reconciled (steady-state, DB at same time)
| Page / number | UI | DB | Match |
|---|---|---|---|
| Overview students / staff / campuses | 693 / 24 / 2 | 693 / 24 (excl. owner) / 2 | yes (after load settles; transient 411/14 wrong) |
| Dec fee revenue / billed | 4,249,780 / 6,031,200 | sum paid_pkr / billed Dec same | yes |
| Pending Dec | 1,781,420 | 6,031,200-4,249,780 | yes |
| Oct billed/collected | 6,100,200 / 6,036,600 | same | yes |
| Nov | 6,093,700 / 5,749,053 | changing (other agents) | yes at read time |
| Dec expenses | 915,200 (later 927,545/957,545) | expenses table + assets CapEx | yes; Oct 832,000, Nov 873,600 yes |
| Session expenses 3,700,800 | = expenses 2,620,800 + 2 assets dated 2026-06 (1,080,000) | | yes (assets merged as one-time) |
| Attendance today | 94.5% (537/568) good load | 537 of 568 | yes only on good load; F1 otherwise |
| Term attendance | — | 8,520 rows over 15 days | NO (F3) |
| Open issues | 4-6, tracks DB | 4 seeded + others' tests | yes |
| Campus score Gulberg | 59/100 overview vs 57% campus list (different moments) | n/a | not verifiable |
| Staff 14 / 10, teachers 20 | | profiles | yes |

## Not run + reason
Valid password change (blocked by safety rules), email delivery, Replace-admin submit and staff create/delete (would create real accounts/credentials), campus-info edit save, logo upload, Alumni with data (0 alumni), Campus Attendance/Results sub-tabs in detail (cards navigate to Ops/Finance; Results shows "—" with 4,547 exam_marks in DB, unexplained: needs check), 1000-row truncation, other-role cross views (parent/admin seeing notices). Load was very high (parallel agents) so absolute timings are inflated; first data visible 9-33 s.
