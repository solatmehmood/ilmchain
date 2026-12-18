# teacher · Timetable and Syllabus (new 2026-12-18)
Automation: `schedule-ui-check.cjs`, `schedule-live-check.cjs`.

### TCH-SCHED-001 · My day lists only my periods, no double booking
- role: teacher  - page: /teacher/timetable  - tags: ui, regression
- severity: blocker  - status: verified  - found: 2026-12-18  - verified: 2026-12-18
- preconditions: sarah.ahmed@beacons.edu, mock mode (she teaches English in Prep-A and Class One-A)
- steps: 1. Open Timetable, day = Tuesday. 2. Read the periods.
- expected: only her English periods; no two rows with the same period; each row has Attendance and Diary links that open those pages.
- automation: TCH-SCHED-001

### TCH-SCHED-002 · Day picker covers Mon-Sat and empty days say so
- role: teacher  - page: /teacher/timetable  - tags: ui
- severity: minor  - status: verified  - found: 2026-12-18  - verified: 2026-12-18
- steps: 1. Choose Saturday.
- expected: "No periods assigned to you on this day." (seed has no Saturday).
- automation: TCH-SCHED-002

### TCH-SCHED-003 · My week highlights today and shows class + subject
- role: teacher  - page: /teacher/timetable  - tags: ui
- severity: minor  - status: verified  - found: 2026-12-18  - verified: 2026-12-18
- expected: "My week" grid shows class name and subject per cell; Tuesday column shaded.
- automation: TCH-SCHED-003

### TCH-SYLL-001 · Tick and untick own topics
- role: teacher  - page: /teacher/syllabus  - tags: flow
- severity: major  - status: verified  - found: 2026-12-18  - verified: 2026-12-18
- steps: 1. Pick Letter writing -> date drawer -> Save. 2. Untick it.
- expected: checked + date shown, % rises (e.g. 50 -> 67); untick toast "Marked as not covered." and % returns.
- automation: TCH-SYLL-001

### TCH-SYLL-002 · Author topics on own subjects
- role: teacher  - page: /teacher/syllabus  - tags: form
- severity: major  - status: verified  - found: 2026-12-18  - verified: 2026-12-18
- steps: 1. Add topic -> appears. 2. Delete it.
- expected: add/delete work; unit prefilled from the last topic.
- automation: TCH-SYLL-002

### TCH-SYLL-003 · Only own subjects are listed
- role: teacher  - page: /teacher/syllabus  - tags: security
- severity: major  - status: verified  - found: 2026-12-18  - verified: 2026-12-18
- expected: class picker lists only classes where she has a subject (Prep-A, Class One-A); other subjects (Maths/Science) never appear.
- automation: TCH-SYLL-003

### TCH-TEST-001 · Test form topic picker
- role: teacher  - page: /teacher/tests  - tags: form
- severity: major  - status: verified  - found: 2026-12-18  - verified: 2026-12-18
- steps: 1. Schedule Test / Exam, class Class One-A, subject English. 2. Click two topics, click one again. 3. Switch subject to one without syllabus.
- expected: chips fill/remove titles in the box (comma separated); picker hidden for subjects without a syllabus; typed free text kept.
- automation: TCH-TEST-001

### TCH-SCHED-004 · Live: teacher scope
- role: teacher  - page: API  - tags: api, security
- severity: blocker  - status: verified  - found: 2026-12-18  - verified: 2026-12-18
- expected: other teacher's subject: add topic/tick/untick -> 403; cannot edit periods or assign subjects; future date 400.
- automation: schedule-live-check.cjs
