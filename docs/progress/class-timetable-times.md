# Class-wise timetable timings — handoff (2026-12-18)
Branch `feat/class-timetable-times` (from `main`). Spec + research with sources: `docs/superpowers/specs/2026-12-18-class-timetable-times-design.md`. QA cases: `docs/qa-cases/admin/class-timings.md`.

## What
Period times can differ per class and per weekday (shorter Friday, shorter periods for young classes, staggered breaks, "no period" for a class/day). Model: overrides on the campus bell schedule, precedence class+day > class > day > campus default.

## Where
- DB `supabase/migrations/202612240004_timetable_class_times.sql` (LOCAL DB only, **pending staging/prod**): table `timetable_period_times`, `sg_effective_time`, `sg_assert_schedule_ok`, replaced slot/subject-teacher triggers (real-time overlap + campus advisory lock), deferrable constraint trigger on overrides, default-time trigger, RLS (parent reads campus-wide rows + own class rows), RPC `sg_save_period_times` (atomic, copy to classes).
- Logic `web/src/lib/services/schedule.ts` (`effectiveTime`, `classDay`, `findSlotError`, `findTimesError`), tested in `schedule.test.ts`.
- API `POST /api/admin/timetable {kind:"times", classId|null, day|null, rows, copyToClassIds}`; snapshot has `periodTimes`.
- Store `scheduleStore.tsx` (`timeOf`, `savePeriodTimes`; localStorage key bumped to `ilmchain_schedule_v2`), seed `scheduleSeed.ts` (`SEED_PERIOD_TIMES`).
- UI: admin "Class timings" drawer + Week grid / Day list toggle (`TimetableView.tsx`, `schedule/ClassDayList.tsx`), `TimetableGrid` `timeOf` prop, teacher "My day/week" and parent timetable use class times.

## Behaviour worth knowing
- Resets or edits that would create a clash are refused (e.g. resetting every class's Friday while Nursery-A keeps a short Friday: teacher clash). Fix the other class first.
- Teaching-cell denominator on the admin grid skips "no period" cells.

## Verified
`node --test` 26 pass; `timetable_class_times_check.sql`, `syllabus_timetable_check.sql`, `payment_proof_check.sql` OK; `class-times-ui-check` 13/13; `schedule-ui-check` 25/25; `schedule-live-check` all passed (local DB).

## Not done / open
- Apply migration 004 (and 001-003) to staging/prod: needs user go-ahead.
- Run `schedule_race_check.sh` against the new triggers if desired.
- Mock login flake (see KNOWN_ISSUES) still unresolved; UI checks retry login once.
