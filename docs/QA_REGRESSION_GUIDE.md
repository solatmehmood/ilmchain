# QA and regression guide

Read before testing any role or changing shared behaviour. Detail lives in the linked files; do not copy it here.

## Where each role is written down

| Role | Buttons and behaviour | Cases | Runners (`web/scripts/qa-knowledge/`) | State |
|---|---|---|---|---|
| Super Admin | `modules/super-admin.md` | `qa-cases/superadmin/` | `sa-cases/` | verified locally 2026-12-25 |
| School Owner | `modules/school-owner.md` | `qa-cases/executive/`, `qa-cases/group/` | `ex-*.cjs` | QA 2026-12-25; history in `progress/` |
| School Admin | `modules/school-admin.md` | `qa-cases/admin/` | `ad-cases/` | run 2, 2026-12-26: `progress/qa-admin-run2.md` |
| Accountant | `modules/accountant.md` | `qa-cases/accountant/` | `acc-cases/` | earlier run `progress/qa-accountant-run1.md`; not yet re-run module by module |
| Teacher | `modules/teacher.md` | `qa-cases/teacher/` | `teacher-*.cjs` | earlier run; not yet re-run module by module |
| Parent | `modules/parent.md` | `qa-cases/parent/` | `pa-*.cjs` | earlier run; not yet re-run module by module |

File-level impact (which pages import a changed file): `DEPENDENCY_MAP.md`.

## Steps followed for a role
1. Read the role's module doc, progress file, `KNOWN_ISSUES.md` and `qa-cases/_lessons.md`.
2. Test on a production build against the local database, never the remote one, never a server that sends real email.
3. Use a test school made for QA with realistic data; never touch existing data.
4. One module at a time. For each: every button and where it goes; every figure compared with a database query; add, edit, delete, then reload; wrong and empty input; export against the screen filters; console and network errors.
5. Open every connected screen (table below) after a change, as that role.
6. Security: signed out, every other role, other campus, other school; API and direct database writes, including child rows that point at another campus's record.
7. Layout at 390, 768, 1366 and 1920 px.
8. Write one line per case with Pass or Fail and the date. A failure is either an app bug (fix, add a case) or a script fault (fix the script, rerun).
9. Anything with two valid answers is asked as a yes/no question with a small example.
10. Verdict GO only with no case unrun and no blocker or major open.

## What connects to what (re-test these together)

| Change in | Also check |
|---|---|
| Admission, import, student edit | class and campus counts (Setup, Overview, Students, Super Admin and School Owner totals), fee challan, parent login, attendance and marks lists |
| Discount or class fee (per grade) | challan amounts (Accountant, Parent), Collections, School Reports fees, Overview |
| Sibling link or unlink | parent portal children, Sibling discount, Needs Review count |
| Attendance | Overview, bell, Reports, student drawer, Teacher, Parent, School Owner |
| Timetable, subjects, subject teachers | Teacher day/week, Parent timetable, teacher clash, syllabus subjects |
| Syllabus topics | class, campus and School Owner percentages (covered over total), Teacher, Parent |
| Tests and marks | Results (Tests and Exams), Teacher, Parent report card, School Owner results, printed card (pass mark 40; part-marked is Incomplete) |
| Online classes, parent meetings | Teacher, Parent, ticker, bell |
| Expenses and assets | School Reports, Overview, School Owner finance |
| Complaints and replies | Teacher, Parent, School Owner issues, bell |
| Promotion, Alumni, new year | every class-name based read (current session only), counts in all roles, parent access, last year's figures |
| A new table or foreign key | school and campus guard (`trg_ref_scope`), row policies |

## Writing and running cases
- Case line: id (`AD-<MODULE>-NN`), tag (Smoke, Regression, Security), what is done, what must happen (from the owner's rule), Pass or Fail, date.
- Runner per module: sign in with a test account, act through the screen, then read the database to confirm. Template: `web/scripts/qa-knowledge/ad-cases/lib.cjs` (`session`, `go`, `api`, `suite`, `eq`, `choose`).
- A role that changes the school for good (new academic year) runs last.
- Export files: open them and compare row counts with the screen, on a school whose class names differ from the mock ones.
- Forms on a new school: defaults must be valid (date, class, subject) before any post exists.
- Keyboard: type in a field and press Tab, then reload; blur-saved text must survive.
- A busy machine gives false timeouts: check load, rerun the failed module alone before calling it a bug.
## Also check every time
- The same count shown on two screens (Overview, menu badge, the page itself) uses one rule.
- Phone width: title visible under the top ticker, before and after scrolling.
- Make contact sheets of the layout screenshots and look at them.
- After a new year: run every role on an empty class too (teacher of the entry class), and compare fee figures across screens with alumni present.
