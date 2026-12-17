# Student promotion, pass-out and alumni: plan (2026-12-17)

Branch `feat/student-promotion`. State before this work (Tests And Exams UI changes, uncommitted) is saved as git ref `refs/snapshots/teacher-ui-tests-exams`.

## Owner decisions
- School Admin runs promotion per campus; the Principal (role `group`) approves.
- Class teacher recommends Promote or Repeat.
- Parents of passed-out students keep access.
- Alumni page in the sidebar.

## Defaults chosen (owner can change)
- Unpaid fees: warning in the review list, pass-out is not blocked.
- School with no active Principal: School Admin approves and starts the new year.
- New year is switched once for the whole school ("Start new year"), only when every campus with students has an approved plan. Students move, sections and fee structures are copied and the default session flips in one transaction.
- Mock mode: pages show a "needs the live database" message.

## Pieces
1. Migration `202612190001_student_promotion.sql`: `students.status`, plan/recommendation/history tables, SECURITY DEFINER functions.
2. Session-scope reads that match by `class_name` (tests, diary, online, marks, attendance, classes); parent reads scope by the child's `session_id`.
3. `/api/promotion`, `/api/alumni`.
4. Pages: `/admin/promotion`, `/admin/alumni`, `/executive/promotion`, `/executive/alumni`, `/teacher/promotion`.
5. Verify on a QA-Test fixture school on the local DB, then delete the fixture.

## Status 2026-12-17: built, verified locally, uncommitted

- Migration `202612190001` applied to the local database only. Before staging, check that
  `select school_id, count(*) from academic_sessions where is_default group by 1 having count(*) > 1;` returns no rows.
- Verified on throwaway QA-Test schools: 36 database rule checks (roles, campus and school isolation, frozen plans, atomic switch, no-Principal path); full UI flow teacher, admin x2, Principal, alumni; writes after the switch for diary, test, online class, attendance, marks, admission, fee edit; alumni-only parent fresh sign-in; accountant sees a pass-out's unpaid challan. Typecheck, lint:tokens, production build pass.
- Not run: qa-specs re-baseline (new sidebar items), smoke suites, full role QA.
- Open owner question: should parents and the School Admin be able to open last year's report cards (session picker)?

## Change 2026-12-17 (owner, during review)

- Principal removed from promotion entirely. School Admin confirms per campus, then starts the new year once all campuses are confirmed. Earlier Principal-approval notes in this file are superseded.
- Admin UI Step 1 (class list) is built and awaiting owner review. Step 2 (class screen with pass/fail from Final Term marks) starts only after that review.

## Step 2 built 2026-12-17

Class screen with Final %, teacher remarks, 40% auto decision and bulk actions. Verified in the browser (14/14 checks). Awaiting owner review.

## Immediate move to Alumni, 2026-12-17

Branch `feat/alumni-immediate-move`, migration `202612190002` (after `202612190001`). Verified in the browser (15/15 checks).
