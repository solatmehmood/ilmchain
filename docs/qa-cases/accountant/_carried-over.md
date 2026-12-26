# accountant: findings carried over from the Super Admin runs (NOT yet tested on this role)
Status: open. Owner decision 2026-12-15: record now, test and fix when we reach this role (one role at a time).

- F1 Settings page layout and forced Back To Overview (confirmed on a forced accountant).
- F5 forced-state sidebar links/console 403s.

Also check on this role (shared-file changes from the Super Admin fixes, 2026-12-15): bell closes -> items read (no toast, no dimming), profile save toast wording (`Profile updated.` + `Your name, phone and picture are saved.`), login landing per profile state (`must_change_password` -> settings?forcePasswordChange=1), password policy (8-128 chars, letter+digit), sign-out cookie removal, deep link `next` restore, avatar URL validation, and the muted-grey contrast token (palette change). Run `npm run qa:ux` for this role; the Super Admin run showed muted grey rgb(118,131,124) fails AA across ~260 texts (fixed in the palette in round 2; re-verify).
- (SA run 4, 2026-12-16) Shared shell: tablet 641-900px sidebar overlays content (same in locked design); forced-password users may make 403 data calls (see admin file). Regression PASS this run: login, landing, one page, no console errors (drawer Tab trap PASS on executive).
- 2026-12-16 (seen during Super Admin run 5): forced-password accountant gets 8 x GET /api/* 403 + console errors on the change-password page (prod build); same class as R4-01.
- 2026-12-17 fix round: F1 (card widths) and F5 (forced-state 403s) fixed; see `docs/progress/qa-accountant-run1.md` section 9. `qa:ux` contrast still not run.

AC-EXP-F1 (Regression, Not run): filter or search, then export CSV on Class Fees (class search; fee sheet status and search), Defaulters (age and search); rows match the screen.
