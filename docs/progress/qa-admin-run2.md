# School Admin QA run 2 (2026-12-26, owner asked: every module, every control, figures, cross-role; then GO / NO-GO)

- Test copy: production build of the working tree on `http://127.0.0.1:3012` (scratchpad `webcopy`, local DB, `RESEND_API_KEY` empty). Never test on 3011; never change Apex data.
- Test school `qa-citygrammar` (2 campuses, 24 classes, about 700 students) + `qa-sunrise` for isolation. Seed: `web/scripts/qa-knowledge/ad-cases/seed.cjs`, then `pay.cjs`. Passwords: `sa-lib.cjs` `TP`.
- Runners: `web/scripts/qa-knowledge/ad-cases/<module>.cjs` (`APP_URL=http://127.0.0.1:3012 SA_OUT=<dir>`); results written into `docs/qa-cases/admin/test-cases.md` by `report.cjs`.
- Order: shell+settings+guides, setup, staff, students, siblings, attendance, timetable, syllabus, online, tests, results, ptm, expenses, complaints, reports, overview, promotion, alumni, security, layout.
- Email delivery is the owner's manual test; not covered here.

## Status
- [x] Build, seed, first walk of 22 pages (no console errors, failed requests or overflow at 1440).

## Findings (ID · severity · state)
- F1 major · fixed 2026-12-26 · Bell said every section was "not marked today" after registers were saved (`adminShellConfig.tsx`).
- F2 question · Class drawer: editing a fee on one section changes it for the whole grade.
- F3 minor · Assign Subject opens with an empty list when every subject is already assigned.
- [x] shell 14/14, settings 13/13, guides 5/5, setup 26/26.
- [x] staff 13/13.
- F4 major · fixed 2026-12-26 · Admission and import took a percentage concession off the whole fee; monthly billing takes it off tuition only (both now tuition only). Vouchers already issued keep their old discount.
- F5 minor · fixed 2026-12-26 · A future date of birth was saved (form and API now refuse it).
- [x] students 25/25.
- F6 major · fixed 2026-12-26 · "Apply sibling discount" while linking did nothing in database mode (younger children now get the Sibling concession; an existing concession is kept).
- F7 major · fixed 2026-12-26 · Sibling Links knew classes only up to Three, so "eldest" was wrong above it (`lib/utils/gradeRank.ts`).
- F8 question · Link suggestions group by guardian name only (phones shown); common names give many false suggestions.
- [x] siblings 14/14.
- F9 major · fixed 2026-12-26 · "Term attendance" on the daily register was a dash for every student.
- F10 minor · fixed 2026-12-26 · Future dates could be picked in the attendance calendars; the staff register API also accepted them.
- F11 minor · fixed 2026-12-26 · Staff register said "today's default register" though database mode has no default.
- [x] attendance 18/18.
- [x] timetable 13/13.
- F12 blocker · fixed 2026-12-26 · An admin of another campus could add a syllabus topic to this campus's class subject (route check + trigger, migration `202612350001_syllabus_topic_campus.sql`; apply to staging/prod).
- F13 question · Syllabus "Whole campus" averages subject percentages, while the class figure is covered topics over all topics (25% vs 33% on the same screen).
- [x] syllabus 13/13.
- F14 major · fixed 2026-12-26 · School Admin treated every online class as 40 minutes: a longer class showed Ended (and counted in attendance) while still running.
- [x] online 11/11.
- [x] tests and exams 17/17.
- F15 question · A student with marks in only 3 of 6 subjects shows "Passed", gets a class position and counts in the pass rate.
- [x] results 11/11.
- [x] parent meetings 11/11.
- F16 minor · fixed 2026-12-26 · A typed future date was saved for an expense or purchase.
- [x] expenses 12/12.
- [x] complaints 8/8.
- [x] school reports 9/9 (+1 earlier), overview 8/8.
- F17 blocker · fixed 2026-12-26 · Direct database writes: an admin of another campus (or school) could add subjects, attendance and marks against this campus's class and students (triggers, migration `202612360001_row_reference_scope.sql`; apply to staging/prod).
- [x] security 8/8.

- F18 minor · fixed · Admission API with only a class name saved the student without a class link.
- Owner answers 2026-12-26: F2 keep (fee is per grade); F3, F8, F13, F15 changed as asked.
- F19 minor · fixed 2026-12-27 · Promotion class screen had two "select all" checkboxes; header one removed.
- F20 major · fixed 2026-12-27 · Phones (up to 640px), all school roles: the top ticker covered the page title (`design-fixes.css`).
- F21 major · fixed 2026-12-27 · Overview and menu badge counted two tests on one day as a clash; now only overlapping times, as on Tests And Exams.
- F22 minor · fixed 2026-12-27 · Reports chart read "1 categories".
- F23 major · fixed 2026-12-27 · Promotion: a "Pass Out (last class)" choice was not restored after Save Draft and reload.
- Open, minor: a class choice is stored only through student decisions, so a class where no student has a decision goes back to the suggested class on reload.
- F24 major · fixed 2026-12-27 · Overview overdue count included students who left (480 against 477 on Students). Count is now current students; billed and collected keep every challan.
- F26 major · fixed 2026-12-27 · School Reports cards and class table dropped the fees of students who left while the status chart counted them; they now show in a "Left school" row.
- F25 major · fixed 2026-12-27 · Teacher portal: a class teacher of a class with no students saw no class and no tests (entry class after New Year).
