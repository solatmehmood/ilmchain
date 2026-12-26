# executive: findings carried over from the Super Admin runs (NOT yet tested on this role)
Status: open. Owner decision 2026-12-15: record now, test and fix when we reach this role (one role at a time).

- F1 Settings page: Change Password card 480px vs Personal Profile 640px, cards touch, layout scattered (x=284/853/284), Back To Overview floats top right and does nothing when a password change is forced. Same defects the owner reported for Super Admin (S2/S3); Super Admin fix = `.sg-account-col` wrapper in design-fixes.css + hide Back/Cancel when forced.
- Profile save shows two toasts: `updateProfileSelf` toast + ExecutiveAccountView's own `Account settings saved.` (ExecutiveAccountView.tsx ~95-96). Check the locked design before removing.
- F5 while forced: sidebar links silently do nothing; bell shows demo counts; forced settings page logs ~12 console 403s from data APIs (shared behaviour; Super Admin fixed in round 2, verify here).

Also check on this role (shared-file changes from the Super Admin fixes, 2026-12-15): bell closes -> items read (no toast, no dimming), profile save toast wording (`Profile updated.` + `Your name, phone and picture are saved.`), login landing per profile state (`must_change_password` -> settings?forcePasswordChange=1), password policy (8-128 chars, letter+digit), sign-out cookie removal, deep link `next` restore, avatar URL validation, and the muted-grey contrast token (palette change). Run `npm run qa:ux` for this role; the Super Admin run showed muted grey rgb(118,131,124) fails AA across ~260 texts (fixed in the palette in round 2; re-verify).
- (SA run 4, 2026-12-16) Shared shell: tablet 641-900px sidebar overlays content (same in locked design); forced-password users may make 403 data calls (see admin file). Regression PASS this run: login, landing, one page, no console errors (drawer Tab trap PASS on executive).
- 2026-12-16: `smoke-group.cjs` steps "shell: bell notif Read lowers badge" and "shell: bell Mark All Read + toast" time out in mock mode, on unmodified commit `75d2725` as well as after the Executive declutter. Check on the Executive turn (bell items are marked read when the panel closes since the Super Admin fixes).

## Result of Executive run 1 (2026-12-16, `docs/progress/qa-executive-run1.md`)
- F1 Settings layout: FAIL (Change Password 480px vs 551px). Back To Overview when not forced: PASS; when forced: NOT RUN.
- Two toasts on profile save: FAIL. Clearing the phone: FAIL.
- F5 forced landing, URL bypass, failed requests: PASS. Dead sidebar links while forced: NOT RUN.
- Bell read on close: PASS in session, FAIL across reload. Mark All Read: NOT RUN.
- Password policy: PASS. Sign-out: PASS. Muted-grey contrast: PASS (no finding).
- Deep link `next` restore, avatar URL validation: NOT RUN.

## After fixes (2026-12-16)
F1 settings width, two toasts, clearing phone, bell across reload, Mark All Read, deep-link `next`: PASS (`ex-fixes.cjs`, `ex-more.cjs`). Avatar URL validation: PASS 2026-12-26 (SO-SEC-AVATAR). Dead sidebar links while forced: obsolete (no forced password change since 2026-12-25).
