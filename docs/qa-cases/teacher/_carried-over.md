# teacher: findings carried over from the Super Admin runs (NOT yet tested on this role)
Status: open. Owner decision 2026-12-15: record now, test and fix when we reach this role (one role at a time).

- F1 Settings page layout and forced Back To Overview.
- F5 forced-state sidebar links/console 403s.
- Live walk not completed in Super Admin run 2: do the full live teacher walk.

Also check on this role (shared-file changes from the Super Admin fixes, 2026-12-15): bell closes -> items read (no toast, no dimming), profile save toast wording (`Profile updated.` + `Your name, phone and picture are saved.`), login landing per profile state (`must_change_password` -> settings?forcePasswordChange=1), password policy (8-128 chars, letter+digit), sign-out cookie removal, deep link `next` restore, avatar URL validation, and the muted-grey contrast token (palette change). Run `npm run qa:ux` for this role; the Super Admin run showed muted grey rgb(118,131,124) fails AA across ~260 texts (fixed in the palette in round 2; re-verify).
- (SA run 4, 2026-12-16) Shared shell: tablet 641-900px sidebar overlays content (same in locked design); forced-password users may make 403 data calls (see admin file). Regression PASS this run: login, landing, one page, no console errors (drawer Tab trap PASS on executive).
- [FIXED 2026-12-17] 2026-12-16 (seen during Super Admin run 5): Teacher Overview "Today's Attendance" card shows the literal text "undefined · no homeroom duty" for a teacher with no classes assigned (web/src/components/teacher/TeacherOverview.tsx:121, `focus[0]` empty). Test on the Teacher turn.
- 2026-12-16 (seen during Super Admin run 5): forced-password teacher gets 10-11 x GET /api/* 403 + console errors on the change-password page (prod build); same class as R4-01.

## Status after Teacher run 1 (2026-12-17, `docs/progress/qa-teacher-run1.md`)
- F1: still open (m11, Back To Overview shown while the password change is forced).
- F5 and the forced-password 403s: still open (m11, 27 requests with 403 on the dev server).
- Live teacher walk: done (12 routes).
- "undefined" on the Today's Attendance card: fix holds for a teacher with no class.
- Shared-file checks: sign-out cookie removal and forced landing PASS. Bell read state, password policy, deep link `next`, avatar URL validation and `qa:ux` contrast: NOT RUN.

## Status after the run 1 fixes (2026-12-18)
- F1 and F5: fixed (no Back To Overview while forced; 0 responses with 403 on the forced page).

- TC-CLS-01 | Regression | Class teacher of a class with no students opens Tests And Exams and Overview | Class named, its tests listed | Pass 2026-12-27

## Status after run 2 (2026-12-28)
- Bell read state, deep link `next`, avatar URL validation and Teacher text contrast: run as TC-NTF-21, TC-AUT-20, TC-SET-22, TC-A11Y-20 (`test-cases.md`).

