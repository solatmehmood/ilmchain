# Teacher QA report (market-launch, qa-alnoor, :3013 prod build, local DB)
Login used: t_0_4_A (Laiba Butt, class teacher Class Five-A Gulberg). Scripts: /tmp/qa-launch/t/*.cjs. Shots: /tmp/qa-launch/shots/teacher/.

## Coverage counts
- Pages walked 1440+375: 14/14 (overview, attendance, diary, timetable, syllabus, online, tests, exams, students(URL only), promotion, feedback, ptm, guides, settings). 13 OK, 1 crash (F1).
- Console/pageerror/4xx/5xx/broken images/horizontal doc overflow: 0 on all pages except /teacher/students crash (F1). No undefined/NaN/null text.
- Forms exercised with bad input: diary, online class, test, feedback, PTM, exam marks, settings, promotion remark. Actions end to end: attendance edit+save+reload+restore, Final Term marks (pass/fail/boundary 40), online class with link, diary post, test schedule+list+edit drawer, feedback, PTM, promotion recommend, settings validation. API probes: 26 + unauth 3.
- Security: other-class and other-campus attendance and marks writes -> 403 (PASS); unauth 401/307; wrong-role APIs 403.

## Findings
| ID | Sev | Page | Steps | Expected | Actual | Evidence |
|---|---|---|---|---|---|---|
| F1 | major | /teacher/students (URL only, not in sidebar) | open URL | page or redirect | "We Couldn't Load This Page"; TypeError null.toFixed in page chunk | console in walk.out |
| F2 | major | Overview > Attendance trend, Low Attendance; Attendance > Term Attendance column | DB has 15 days history for Five-A | trend + real term % | only today loaded: "Last 1 school days / Not enough data yet"; Rida Raza 0% (DB 13/15=87%), everyone else 100%; Low Attendance lists 0% students and from other classes | overview-1440.png, attendance-1440.png |
| F3 | major | Overview To Do | open Overview | no pending marks | "Mid-Term marks to enter (16)" lists 16 class-subjects incl. classes not taught; DB has Mid-Term marks for all; contradicts Exam Marks "All your Mid-Term marks are entered" | overview-1440.png |
| F4 | major | Tests And Exams KPI | open page | avg score <=100% | "Average Test Score 144%". DB tests.avg_score 32-39 on total_marks 25 (seed stores % but app divides by marks). Decide contract; app should clamp/validate. Also 12 "Completed" tests dated 21 Dec (future) and Completed online class dated tomorrow (seed) | tests-1440.png |
| F5 | major | Diary list default filter | first open Diary | own class or All | class filter defaults to "Class One-A" (not teacher's) -> "0 entries / No diary entries match" while KPI says Total Posts 1-2; newly posted entry not visible until Reset | diary-1440.png, diary-after.png |
| F6 | major | Feedback drawer, 5000 chars | submit long text | block before submit, or one clear error | two contradictory toasts "CF-1001 Submitted Status: Open." + "Not Saved Details can be at most 2000 characters."; drawer closes, text lost, nothing saved | f-run log |
| F7 | major | Tests drawer, Duration 5000 | submit | validation message in drawer | toasts "Scheduled — But It Clashes" + "Not Saved duration_min must be ..." (raw API field name), drawer closes, data lost. Duration 0 silently saved as 20 | t2 log |
| F8 | major | Scope: diary | POST /api/teacher/diary class_name=Class One-A (not own) | 403 like attendance/marks | 201, entry created in another teacher's class (removed by me). Tests/online likely same (not probed) -- owner decision whether allowed | api.cjs |
| F9 | minor | Teacher scope in UI | open Online/PTM/Tests/Diary | own classes | page subtitles/KPIs say "16 assigned classes" and list all 16 campus classes in one run-on sentence ("Class Five-A and Class Three-B and ..."); test form defaults to Class One-A. Teacher has 0 class_subjects rows (seed) yet shows "2 subjects" | online-after.png, tests-1440.png |
| F10 | minor | Attendance KPI | any | numerator/percent consistent | "30 / 32" with "97%" (97% counts Late as present, numerator does not); after edit "28 / 32 · 94%" | f6 log |
| F11 | minor | Attendance 375 | open at 375 | usable | Late/Leave buttons off-screen, need inner swipe (table 665px in 349px wrap); search box collapses to icon | c-attendance-375.png |
| F12 | cosmetic | Overview 375 | open at 375 | no overlap | class/subject select pills overlap the "16 classes - 477 students" pill (y 920-954 vs 944-974) | c-overview-375.png |
| F13 | minor | Diary / Test / Feedback long text | 300-char title, 5000-char body | message or counter | silently truncated (title 160, body 2000), no notice | f4 log |
| F14 | minor | Promotion | page | same breadcrumb as other pages | breadcrumb lacks campus level; remark typed then Tab does not save (needs click away or Promote/Repeat) | promotion.png |
| F15 | minor | Online Classes | schedule a future class | visible after save | default tab "Today (0)" so new class (21 Dec) not visible until Upcoming tab; PTM toast names only "Rida" for Rida Mirza (ambiguous) | online-after.png |
| F16 | minor | Timetable, Syllabus | open | usable | empty ("school has not set up periods", "No subjects assigned"): seed has 0 timetable_periods and 0 class_subjects, so these pages could not be tested. Real schools need admin setup first | content-*.txt |
| F17 | minor | Page load | each page fires ~19 API calls (admin/students full roster with guardian phone x477, academic-session x3-4, parent/feedback, super-admin/guides) | lean | content visible 0.4s idle, 2.7-12s under load avg 26; login 4-13s under load. Teacher can read guardian phones of whole campus via /api/admin/students (same campus only) | perf.cjs |
| F18 | needs-recheck | Attendance save | edit Rida Mirza Late->Present, save | DB updated | in 2 of 5 runs API returned 201 and toast "saved" but DB row stayed Late (verified 6 min later). Not reproduced in 3 later runs; parallel agents may have written the same class. Re-test when server is quiet | f6, f8 |

## Numbers reconciled
| Page/number | UI | DB | match |
|---|---|---|---|
| Overview Today's attendance | 31/32, 97% | 30P+1L+1A (Late counted present) | yes |
| Attendance Present/Absent/Late | 30 / 1 / 1 | 30/1/1 | yes (F10 ratio) |
| Students in class / campus | 32 / 477 | 32 / 477 | yes |
| Exam marks Mid-Term Maths Five-A | 70,86,85,78 totals | 70,86,85,78 (written/practical NULL, UI splits 70:30) | yes |
| Final Term entered 70 / 30 / 40 | B / F / D | 70,30,40 with 50+20, 20+10, 28+12 | yes (pass mark 40) |
| Attendance saved 28P/2L/2A | UI = DB | yes |
| Overview Upcoming tests | 12 | 12 Scheduled (campus-wide) | yes |
| Avg test score | 144% | avg_score 32-39 of 25 | NO (F4) |
| Term attendance Rida Raza | 0% | 13/15 present | NO (F2) |
| Overview trend | 1 day | 15 days | NO (F2) |
| Mid-Term marks to enter | 16 | 0 pending | NO (F3) |

## Not run
Email/WhatsApp delivery (out of scope). Timetable/Syllabus flows (no seed data, F16). Test Edit save and Remove, online Cancel, Export CSV/PDF content, avatar upload, guides player, Forgot Password. Cross-role views (Parent/Admin seeing Final Term marks, the online class, diary) not checked. 700-student scale: teacher tables max 32 rows (paginated 20/page, Prev/Next present), no 700-row table exists in this role.

## Data left behind (qa-alnoor, all mine)
Final Term Mathematics marks for Rida Mirza 70, Daniyal Khan 30, Faisal Khan 40 (Five-A); online class a5ef8a0d (21 Dec, link zoom.us/j/QA-Test-123456); test d994f5ee "QA-Test Weekly Quiz" 24 Dec; diary "QA-Test <script>..." 8cf23651; 2 feedback issues "QA-Test feedback ..." (CF-1001/1002 duplicate from re-run); PTM-301 (22 Dec, agenda QA-Test PTM agenda). Removed: my other-class diary, 300/2000-char diary, "QA-Test bad" test, promotion recommendations. Attendance restored to seed (Alina Late, Rida Raza Absent). XSS strings rendered as text (PASS).
