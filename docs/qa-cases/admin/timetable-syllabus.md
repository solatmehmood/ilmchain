# admin · Timetable, Syllabus, Subjects (new 2026-12-18)
Automation: `web/scripts/qa-knowledge/schedule-ui-check.cjs` (mock, :3010) and `schedule-live-check.cjs` (Supabase, local DB). Case IDs match the script's check names.

### ADM-SCHED-001 · Timetable grid loads with seeded periods
- role: admin  - page: /admin/timetable  - tags: ui
- severity: major  - status: verified  - found: 2026-12-18  - verified: 2026-12-18
- preconditions: admin.c1@beacons.edu, mock mode
- steps: 1. Open Timetable.
- expected: weekly grid Mon-Sat, 6 teaching rows + 1 Break row, subject and teacher in filled cells, "N of 30 teaching cells filled" (Nursery-A has no P6; denominator skips "no period" cells), no console error.
- automation: schedule-ui-check ADM-SCHED-001

### ADM-SCHED-002 · Fill an empty cell
- role: admin  - page: /admin/timetable  - tags: flow, form
- severity: major  - status: verified  - found: 2026-12-18  - verified: 2026-12-18
- preconditions: Nursery-A selected; Saturday column empty
- steps: 1. Click Saturday P1 "+ Add". 2. Pick a subject. 3. Save.
- expected: drawer closes, toast "Timetable updated.", cell shows the subject and teacher, filled-count goes up by 1.
- automation: ADM-SCHED-002

### ADM-SCHED-003 · Teacher clash is blocked
- role: admin  - page: /admin/timetable  - tags: validation, regression
- severity: blocker  - status: verified  - found: 2026-12-18  - verified: 2026-12-18
- preconditions: ADM-SCHED-002 done (Nursery-A Sat P1 = Mathematics, Mr. Zeeshan Haider)
- steps: 1. Select Prep-A. 2. Saturday P1 -> Mathematics (same teacher). 3. Save.
- expected: red error "That teacher already has a class in this period.", drawer stays open, Prep-A cell stays empty.
- automation: ADM-SCHED-003

### ADM-SCHED-004 · Clear a cell
- role: admin  - page: /admin/timetable  - tags: flow
- severity: major  - status: verified  - found: 2026-12-18  - verified: 2026-12-18
- steps: 1. Open a filled cell. 2. "Clear cell".
- expected: cell shows "+ Add" again, toast "Cell cleared."
- automation: ADM-SCHED-004

### ADM-SCHED-005 · Break rows have no editable cells
- role: admin  - page: /admin/timetable  - tags: validation
- severity: major  - status: verified  - found: 2026-12-18  - verified: 2026-12-18
- steps: 1. Look at the Break row.
- expected: one merged "Break" cell, no cell buttons in that row.
- automation: ADM-SCHED-005

### ADM-SCHED-006 · Class without subjects shows guidance
- role: admin  - page: /admin/timetable  - tags: ui, empty-state
- severity: minor  - status: verified  - found: 2026-12-18  - verified: 2026-12-18
- steps: 1. Select a class with no subjects (Class Two-B).
- expected: "No subjects assigned to this class" message pointing to School Setup, no grid.
- automation: ADM-SCHED-006

### ADM-SCHED-007 · Periods editor validates and protects used periods
- role: admin  - page: /admin/timetable  - tags: form, validation
- severity: major  - status: verified  - found: 2026-12-18  - verified: 2026-12-18
- steps: 1. Periods -> add period with end before start -> error. 2. Add valid period -> appears. 3. Delete a period that has classes in it -> blocked. 4. Delete the new unused period -> removed.
- expected: error "End time must be after start time."; blocked delete shows "still has classes in it"; unused period deleted.
- automation: ADM-SCHED-007

### ADM-SCHED-008 · Subjects card: add, reassign, validate, protect
- role: admin  - page: /admin/setup  - tags: form, validation
- severity: major  - status: verified  - found: 2026-12-18  - verified: 2026-12-18
- steps: 1. Add subject with blank name -> error. 2. Add "QA Art" with a teacher -> row appears. 3. Remove "QA Art" -> gone. 4. Remove "English" (has slots) -> blocked.
- expected: "Enter a subject name."; row add/remove; blocked removal message "still has timetable slots or syllabus topics".
- automation: ADM-SCHED-008

### ADM-SYLL-001 · Syllabus tree and percentages
- role: admin  - page: /admin/syllabus  - tags: ui
- severity: major  - status: verified  - found: 2026-12-18  - verified: 2026-12-18
- steps: 1. Open Syllabus (Nursery-A, Term 2).
- expected: one card per subject with a progress bar, units and topics, covered topics struck through with date; stat cards show campus and class %.
- automation: ADM-SYLL-001

### ADM-SYLL-002 · Add / edit / delete a topic
- role: admin  - page: /admin/syllabus  - tags: form, validation
- severity: major  - status: verified  - found: 2026-12-18  - verified: 2026-12-18
- steps: 1. Add topic with empty title -> error. 2. Add "QA topic" -> appears, % drops. 3. Edit it -> new title. 4. Delete -> confirm popup -> removed.
- expected: as listed; toasts "Topic added." / "Topic updated." / "Topic deleted."
- automation: ADM-SYLL-002

### ADM-SYLL-003 · Empty subject shows no percentage
- role: admin  - page: /admin/syllabus  - tags: edge
- severity: minor  - status: verified  - found: 2026-12-18  - verified: 2026-12-18
- steps: 1. Select Prep-A, add a subject with no topics (via Setup) and open Syllabus.
- expected: "No topics yet", progress 0 bar, no "NaN%".
- automation: ADM-SYLL-003

### ADM-SYLL-004 · Tick uses a date drawer and cannot be future-dated
- role: admin  - page: /admin/syllabus  - tags: form, validation
- severity: major  - status: verified  - found: 2026-12-18  - verified: 2026-12-18
- steps: 1. Tick an unticked topic. 2. Inspect the date field.
- expected: drawer "Mark as covered" with today (2026-12-08) and `max` = today; saving ticks and raises %.
- automation: ADM-SYLL-004

### ADM-SCHED-009 · Feature switch hides the pages
- role: admin  - page: /admin/timetable, /admin/syllabus  - tags: security
- severity: major  - status: open  - found: 2026-12-18  - verified: -
- steps: 1. Super Admin switches Timetable off for the school. 2. Admin opens the deep link.
- expected: nav item hidden; deep link shows the feature-off guard, not the page.
- automation: manual

### ADM-SCHED-010 · Live: clash, break, mismatch, delete-protection, RLS
- role: admin  - page: API  - tags: api, security
- severity: blocker  - status: verified  - found: 2026-12-18  - verified: 2026-12-18
- steps: run schedule-live-check.cjs against the local DB.
- expected: all PASS (25 checks).
- automation: schedule-live-check.cjs
