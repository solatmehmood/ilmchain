# cross-role · Syllabus flow across roles (new 2026-12-18)

### XR-SCHED-001 · Admin adds a topic, teacher ticks it, parent and principal see it
- role: admin -> teacher -> parent -> group  - page: syllabus  - tags: flow
- severity: major  - status: verified  - found: 2026-12-18  - verified: 2026-12-18
- preconditions: one browser profile, mock mode (state in localStorage)
- steps: 1. Admin: Class One-A English, add "QA cross topic". 2. Sign out; teacher: tick it. 3. Parent (Ayaan): open Syllabus. 4. Admin: percent.
- expected: topic appears for teacher; after tick the parent sees it checked with a date; admin % reflects it.
- automation: XR-SCHED-001

### XR-SCHED-002 · Teacher change of assignment reflects in timetable
- role: admin -> teacher  - page: timetable  - tags: flow
- severity: major  - status: verified  - found: 2026-12-18  - verified: 2026-12-18
- steps: 1. Admin: reassign a subject to another teacher in Setup -> if it clashes, blocked. 2. Otherwise teacher's My day updates.
- expected: clash blocked with the clash message; no partial change.
- automation: XR-SCHED-002
