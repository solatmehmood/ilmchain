# parent · Timetable and Syllabus (new 2026-12-18)

### PAR-SCHED-001 · Week grid follows the selected child
- role: parent  - page: /parent/timetable  - tags: ui, regression
- severity: major  - status: verified  - found: 2026-12-18  - verified: 2026-12-18
- preconditions: imran.malik@family.pk (Ayaan Class One-A, Zoya Nursery-A)
- steps: 1. Open Timetable. 2. Select Zoya.
- expected: heading shows the child and class; grid content differs between children; today's column shaded.
- automation: schedule-ui-check PAR-SCHED-001

### PAR-SYLL-001 · Syllabus is read-only
- role: parent  - page: /parent/syllabus  - tags: security
- severity: blocker  - status: verified  - found: 2026-12-18  - verified: 2026-12-18
- expected: all checkboxes disabled; no Add topic / edit / delete buttons; covered topics show a date.
- automation: PAR-SYLL-001

### PAR-SYLL-002 · "In upcoming test" badge
- role: parent  - page: /parent/syllabus  - tags: ui
- severity: minor  - status: open  - found: 2026-12-18  - verified: -
- preconditions: a test of the child's class lists an uncovered topic title in its topics
- expected: that topic shows the badge; covered topics do not.
- automation: manual

### PAR-SCHED-002 · Live: family isolation
- role: parent  - page: API  - tags: api, security
- severity: blocker  - status: verified  - found: 2026-12-18  - verified: 2026-12-18
- expected: snapshot contains only classes of the parent's children; every write 403.
- automation: schedule-live-check.cjs
