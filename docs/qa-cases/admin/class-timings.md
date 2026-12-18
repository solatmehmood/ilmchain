# admin · Class-wise timetable timings (new 2026-12-18)
Automation: `web/scripts/qa-knowledge/class-times-ui-check.cjs` (mock, :3010), `schedule-live-check.cjs` (Supabase, local DB, "class-wise timings" block), `web/scripts/sql/timetable_class_times_check.sql`, `web/src/lib/services/schedule.test.ts`.
Model: campus bell schedule + overrides per class and/or weekday. Precedence class+day > class > day > campus default. Clashes are judged by real overlapping times. Design: `docs/superpowers/specs/2026-12-18-class-timetable-times-design.md`.

### CLS-TIME-001 · Seeded class-wise grid
- role: admin - page: /admin/timetable - severity: major - status: verified 2026-12-18
- expected: Nursery-A shows 30-minute periods, "No period" for P6, Friday short day (periods 08:30-09:00 etc., break 09:30-09:50). 30 editable cells.
### CLS-TIME-002 · Day list
- expected: toggle "Day list": per-day card "08:00-08:30 Subject · teacher", "ends 11:40", Saturday "No lessons". Prep-A keeps campus times and P6.
### CLS-TIME-003 · Timings drawer prefilled
- expected: "Editing: Nursery-A · every day", P1 08:00-08:30, P6 flagged "No period"; switching day to Friday loads Friday times.
### CLS-TIME-004 · Set a class's times for one weekday
- expected: saved toast; only that day's cell shows the new time.
### CLS-TIME-005 · Overlap / end-before-start refused
- expected: inline error ("would overlap" / "end time must be after start time"), drawer stays open, nothing saved.
### CLS-TIME-006 · Clash judged by real time
- expected: same teacher in two classes at overlapping times refused; adjacent (touching) times allowed.
### CLS-TIME-007 · Copy times to other classes
- expected: ticked classes get the same times; others unchanged.
### CLS-TIME-008 · "No period" refused while a lesson is placed
- expected: "lesson is still placed" error.
### CLS-TIME-009 · Reset a class + day to campus schedule
- expected: toast, times back to defaults.
### CLS-TIME-013 · Reset that would create a teacher clash is refused
- expected: all classes + Friday reset refused ("teacher in two classes at once"), nothing changes.
### CLS-TIME-010 · Drawer fits 390px phone
- expected: no sideways page scroll.
### CLS-TIME-011 · Teacher sees real class times
- role: teacher - page: /teacher/timetable - expected: Friday "My day" rows use Friday times, ordered by start time.
### CLS-TIME-012 · Parent sees child's times
- role: parent - page: /parent/timetable - expected: grid and Day list use the child's own class times (Nursery-A ends 11:40).

### Live/SQL-only cases (no UI)
- API: same teacher + same period number + different real time allowed; overlapping override 409; refused save keeps old override (atomic); "no period" with lesson 409; clearing an override that would re-clash 409; 400 for bad id/day/end<start/copy without class; teacher and parent 403; parent snapshot only carries own-class timings; teacher snapshot carries timings.
- SQL: default-time edit causing overlap rejected; foreign-campus override refused; class delete cascades; RLS (teacher cannot write, parent reads own class only).
