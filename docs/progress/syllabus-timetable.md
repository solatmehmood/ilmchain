# Syllabus + timetable — handoff (2026-12-18)

Branch `feat/syllabus-timetable`. Spec `docs/superpowers/specs/2026-12-18-syllabus-timetable-design.md`, plan `docs/superpowers/plans/2026-12-18-syllabus-timetable.md`.

## What exists
- **DB** `supabase/migrations/202612240001_syllabus_timetable.sql`: `class_subjects`, `timetable_periods`, `timetable_slots`, `syllabus_topics`, `topic_progress`; RLS; trigger `enforce_timetable_slot` (errors `teacher_clash`, `break_period`, `class_mismatch`) and `enforce_class_subject_teacher`; backfills `syllabus`/`timetable` feature flags on existing schools and sets the column default. Additive. **Apply before the code on staging/prod.**
- **Logic** `web/src/lib/services/schedule.ts` (pure: `findSlotError`, `completionPct`, `rollup`, `teacherDay`) + `schedule.test.ts` (`node --test`, 9 tests).
- **Store** one shared `ScheduleProvider` (`lib/services/scheduleStore.tsx`) mounted in admin/teacher/parent/executive layouts. Mock mode: seed in `scheduleSeed.ts`, persisted in localStorage `ilmchain_schedule_v2 (v2 since class timings)`. Supabase mode: `GET /api/schedule` (RLS-scoped per role) + write routes.
- **API** `GET /api/schedule`; `POST|DELETE /api/admin/class-subjects`, `/api/admin/timetable` (`kind` period|slot), `/api/admin/syllabus` (admin + teacher), `/api/teacher/syllabus-progress` (teacher + admin). Helper `lib/supabase/scheduleServer.ts` maps DB trigger errors to 409.
- **Pages** admin `/admin/timetable`, `/admin/syllabus`, subjects card in School Setup (`ClassSubjectsCard`); teacher `/teacher/timetable` (my day + my week), `/teacher/syllabus`; parent `/parent/timetable`, `/parent/syllabus` (read-only, per child); executive: "Syllabus progress" card on the overview. Test forms (teacher + admin) get a topic picker (`components/schedule/TopicPicker.tsx`) that fills the existing free-text topics box.
- **Shared UI** `components/design/TimetableGrid.tsx`, `components/schedule/SyllabusPanel.tsx`.
- **Feature keys** `syllabus`, `timetable` (SA feature toggles, plans, nav, route guards).

## Verification run (2026-12-18)
`npm run verify` clean; `node --test src/lib/services/schedule.test.ts` 9/9; `supabase db` check `web/scripts/sql/syllabus_timetable_check.sql` OK; live API+RLS check `web/scripts/qa-knowledge/schedule-live-check.cjs` against the local Docker DB (23/23 PASS, cleans up after itself; run with `APP_URL=http://localhost:3011 QA_ALLOW_SUPABASE=1`, needs `npm run dev:local`); `layout-audit.cjs` on all six new pages at 375/1280/1920: 0 findings (INFO: sideways table scroll on phones, intended); browser walk of admin, teacher, parent, principal in mock mode.

## Open / not done
- Migration `202612240001` not applied to staging/prod.
- Not run: `qa:api` matrix in Supabase mode, controls sweep and smoke scripts for the new pages, QA baselines for the new pages (no locked design exists, so no design diff).
- TeacherOverview has no "today's periods" card (the My day page covers it).
- Syllabus terms are fixed "Term 1/2/3" (default Term 2). Working days Mon–Sat. No substitutions, rooms or date-sheets (spec non-goals).
- Plan "included features" switches are still saved but not applied (existing issue); the two new keys follow the same behaviour.
- Next requested feature, separate branch: parent payment-screenshot upload on a challan; accountant verifies by hand (see memory `fee-payment-manual`).

## Test cases and run results (2026-12-18)
Cases: `docs/qa-cases/{admin,teacher,parent,group,cross-role}/` (`timetable-syllabus.md`, `syllabus-rollup.md`, `schedule-flow.md`). Two stay manual: ADM-SCHED-009 (feature switch), PAR-SYLL-002 (upcoming-test badge).

| Layer | Command | Result |
|---|---|---|
| Pure logic | `node --test web/src/lib/services/schedule.test.ts` | 15/15 |
| DB rules + RLS | `docker exec -i supabase_db_ilmchain psql -U postgres -v ON_ERROR_STOP=1 < web/scripts/sql/syllabus_timetable_check.sql` | OK |
| DB race | `bash web/scripts/sql/schedule_race_check.sh` | PASS |
| API + RLS (local DB, :3011) | `APP_URL=http://localhost:3011 QA_ALLOW_SUPABASE=1 node web/scripts/qa-knowledge/schedule-live-check.cjs` | all passed (25 original + 6 edge/concurrency checks) |
| UI, mock (:3010) | `APP_URL=http://127.0.0.1:3010 node web/scripts/qa-knowledge/schedule-ui-check.cjs` | 25/25 (3 clean reruns; one earlier one-off failure did not repeat) |

Bugs the tests found and fixed:
1. **Deleting a class failed** once it had subjects/slots/topics (`on delete restrict`). Now `on delete cascade`; the API still refuses to delete a subject or period that is in use (409), so a cascade never happens by accident from the UI. Covered by SQL check (i)/(j).
2. **Double-booking race**: two overlapping transactions both passed the teacher-clash trigger and both committed. Trigger now takes `pg_advisory_xact_lock` per teacher. Covered by `schedule_race_check.sh`.
Migration `202612240001` was edited in place; it is still local-only, so no staging/prod DB has the older version.
