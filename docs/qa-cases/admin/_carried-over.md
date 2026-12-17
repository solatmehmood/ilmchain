# admin: findings carried over from the Super Admin runs (NOT yet tested on this role)
Status: open. Owner decision 2026-12-15: record now, test and fix when we reach this role (one role at a time).

- F1 Settings page layout and forced Back To Overview (see executive file).
- F5 forced-state sidebar links/console 403s (see executive file).

Also check on this role (shared-file changes from the Super Admin fixes, 2026-12-15): bell closes -> items read (no toast, no dimming), profile save toast wording (`Profile updated.` + `Your name, phone and picture are saved.`), login landing per profile state (`must_change_password` -> settings?forcePasswordChange=1), password policy (8-128 chars, letter+digit), sign-out cookie removal, deep link `next` restore, avatar URL validation, and the muted-grey contrast token (palette change). Run `npm run qa:ux` for this role; the Super Admin run showed muted grey rgb(118,131,124) fails AA across ~260 texts (fixed in the palette in round 2; re-verify).
- (SA run 4, 2026-12-16) Forced school admin (must_change_password) on a production build: 13 x GET /api/* 403 (ui-state, admin/discount-rules, expenses-assets, classes, students, tests, ptms, branding, subjects, executive/issues+staff, teacher/online-classes, accountant/challans) + 13 console errors before the change-password card. Store loads need a forced guard (like shellStore guides). Test with `sa3-forced.cjs` under qa:run.
- Tablet 641-900px: shared shell sidebar overlays content (same in locked design).
- 2026-12-16 (seen during Super Admin run 5, prod build): School Admin > Settings > Save Changes shows two success toasts ("Account Settings Saved" + "Profile Updated"). Clearing the phone and saving shows both toasts ("Your name, phone and picture are saved.") but the old number stays in the field and the DB (`AuthProvider.updateProfileSelf` keeps the stored phone for non-superadmin). Toast text predates round 4. Check the same on executive, accountant, teacher, parent.
- 2026-12-16 (seen while verifying the expense wording change, mock mode, `GROUPS=expenses` run of `smoke.cjs` which ran all groups): 85/96. All expense steps pass. Failing, not yet investigated or compared with an older commit: shell bell Mark All Read, setup Delete staff confirm, students class segments, students gender select + search, online filters + Reset, tests filters, test-reports class select, ptm search + class filter, reports Export All (CSV) toast, complaints selects + search, profile Account Settings. Several look like stale `select` selectors (pages now use `SearchSelect`).

## Status after School Admin run 1 (2026-12-16)
- Two toasts on profile save: not reproduced.
- Clearing phone keeps old number: not reproduced.
- 13 x 403 on forced sign-in: not reproduced.
- Bell unread after reload: still open (m7).
- Deep-link `next` restore: passes.
- New findings: `docs/progress/qa-admin-run1.md`.
- Run 1 blockers and majors fixed locally 2026-12-16. Regression: `web/scripts/qa-knowledge/ad-fixes.cjs` (90 checks). Re-check them on staging after the migration `202612170001` is applied.
- The 10 failing mock-mode `smoke.cjs` steps fail identically on an untouched build of `68aeb2a`.
