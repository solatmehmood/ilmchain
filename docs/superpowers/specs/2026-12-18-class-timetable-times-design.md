# Class-wise timetable timings — short design

Date: 2026-12-18 · Branch `feat/class-timetable-times` · User ask: "timetable should be according to class — Monday, Prep, English at this time, Urdu at this time. Research Pakistani schools, then implement as it is." The user waived the question round ("implement"), so this is a short design, built directly.

## Research (Pakistan)
- School hours are set per **shift, season and weekday**, not one fixed bell. Punjab single-shift winter 2026-27 (16 Oct - 31 Mar): Mon-Thu 8:45-1:30, **Friday ends 12:30** ([ProPakistani](https://propakistani.pk/2026/10/14/punjab-announces-winter-school-timings/)); an August 2026 notice ran Friday 8:00-12:45 vs Mon-Thu to 12:30 ([ProPakistani](https://propakistani.pk/2026/08/21/punjab-announces-new-school-timings-from-august-24/amp/)). Double-shift schools run a morning and an afternoon shift with different Friday hours ([Tribune](https://tribune.com.pk/story/2539691/school-timings-revised-again)).
- Period length differs by province: KP moved from 45 to **50 minute** periods with a 7:30 start ([Tribune](https://tribune.com.pk/story/2600590/k-p-schools-to-observe-730am3pm-timings)); a typical private-school routine is ~40 minute periods after morning assembly ([GCCK example](https://gcck.edu.pk/typical-daily-routine/)).
- Federal schools stagger **break times by grade level** ([Tribune](https://tribune.com.pk/story/2587843/cold-weather-cuts-school-days-short)). Week and Friday patterns vary by province and change by notification.
- Not found publicly: national subject-wise period counts (they are school choices), so the app does not hard-code any.
Conclusion: one campus-wide bell is not enough. A class needs its own times, Friday needs to be shorter, and early classes need their own break.

## Goals
- Every class has its own readable day schedule: "Monday · Prep-A: 08:00-08:40 English, 08:40-09:20 Urdu, 09:20-09:40 Break…".
- Admin sets times per class, per weekday (e.g. Friday short day, Prep shorter periods, staggered breaks), and can mark a period as "no period" for a class/day.
- Teacher and parent see the class's real times. A teacher can never be double-booked, judged by **real overlapping times**, not by period number.

## Non-goals
Shifts as a separate entity, seasonal date ranges (admin edits times when the season changes), substitutions, rooms.

## Approaches
1. **Overrides on the existing bell schedule** (chosen): `timetable_period_times(period_id, class_id null, day null, start, end, skip)`. Resolution for a class+day, most specific first: class+day, class, day, campus default. Existing slots and periods keep working; nothing to migrate.
2. Separate period set per class: full flexibility but every class re-enters 7 periods and slots must move; heavy and error prone.
3. Times stored on each slot: no shared bell, easy to drift, hard to show a clean grid.

## Design
- DB (migration `202612240004`): the table above (+RLS like periods), `sg_effective_time(period, class, day)`, an assert function that rejects `period_overlap` (two periods of one class overlap on a day), `period_off` (a slot sits in a period switched off for that class/day) and `teacher_clash` (overlapping real times); the slot guard and teacher-reassign guard use real times; all schedule writes serialise per campus (advisory lock).
- API: `POST/DELETE /api/admin/timetable` gets `kind: "times"` (replace the overrides of one class/day scope in one call, optional "copy to classes"); `GET /api/schedule` returns `periodTimes`.
- Pure logic (`schedule.ts`): `effectiveTime`, `classDay`, overlap-based `findSlotError`, `findTimesError` (tested).
- UI: admin Timetable gets a **Week grid / Day list** toggle and a **Class timings** drawer (class, day, per-period start/end/"no period", copy to other classes); grid cells show their own time when it differs from the row's default; Teacher "My day" and Parent views show effective times and the Day list.
- Mock seed: Friday ends earlier for every class, Nursery-A has shorter periods and an earlier break.
