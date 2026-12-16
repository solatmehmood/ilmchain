### SUPERADMIN-SETTINGS-LAYOUT · Account Settings header and cards share one 640px column
- role: superadmin   - page: /super-admin/settings   - tags: ui|layout
- severity: cosmetic   - status: fixed, awaiting QA (2026-12-15)   - found: 2026-12-15   - verified: -
- expected: both cards same left/right edge (284..924 at 1440); Back To Overview right edge = card right edge.

### SUPERADMIN-SETTINGS-FORCED-BACK · No Back/Cancel when password change is forced
- tags: flow   - status: fixed, awaiting QA (2026-12-15)
- steps: sign in as a forced user (throwaway). expected: Back To Overview and Cancel hidden; page head shows "Set a new password to continue."; profile card still saves.

### SUPERADMIN-SETTINGS-PROFILE-TOAST · Exactly one toast on profile save
- tags: ui|flow|regression   - status: fixed, awaiting QA (2026-12-15)
- expected: one "Profile updated." (detail "Your name, phone and picture are saved.") for every role; API failure shows exactly one error and no success. Also `PATCH /api/auth/me` rejects `javascript:`/`http:` avatars (400) and stores whole `data:image/(png|jpeg|webp)` URLs up to 200k chars.

### RUN2 2026-12-15 status update
- Cases above marked "fixed, awaiting QA" were re-run in run 2: status verified (evidence in docs/progress/qa-superadmin-run2.md). Exceptions: see F-numbers there.

### SUPERADMIN-SETTINGS-OTHER-ROLES-LAYOUT (F1) · same S2/S3 defects on the 5 school roles
- tags: ui|layout|flow   - severity: minor   - status: open   - found: 2026-12-15
- steps: forced user of admin/accountant/teacher/parent/executive -> /settings; expected: cards same width/edge, no Back To Overview when forced. actual: 480 vs 640 cards touching, Executive scattered (x=284/853/284), Back shown and dead when forced.

### SUPERADMIN-FORCED-NO-403 · Forced password page makes no failing requests (F5)
- role: superadmin   - page: /super-admin/settings?forcePasswordChange=1   - tags: ui, api
- severity: minor   - status: fixed, awaiting QA (2026-12-15 round 2)   - found: 2026-12-15   - verified: -
- steps: Sign in as a forced SA, watch network and console; click a sidebar link.
- expected: no 4xx responses, no console errors, bell empty, one toast "Set a new password to continue." per click.
- regression: after the password change the portal loads data (hard navigation).

## SA-SET-R4-01 Settings phone accepts non-phone text
- role: superadmin   - page: /super-admin/settings   - tags: ui, regression   - status: verified 2026-12-16 (run 5)
- rule: empty allowed; otherwise 7-20 characters of digits, spaces, +, -, brackets (at least one digit). Client inline error + no toast, `PATCH /api/auth/me` 400 for superadmin. Clearing the field persists as empty. `sa5-fixes.cjs` covers it.
- steps: Phone Number = `abc` / `<script>1</script>` -> Save Changes. expected: friendly inline error, nothing saved. actual: toast "Profile Updated", value saved and shown after reload. Owner to define the phone rule.
- automation: `web/scripts/qa-knowledge/sa4-save.cjs` (run via `QA_EXTRA_ONLY=sa4-save.cjs npm run qa:run -- --no-build`)

## SA-SET-R4-02 Settings header squeezed at 375
- tags: ui, layout, status: verified 2026-12-16 (run 5). Regression check: at 375 the header text column is 351px wide and Back To Overview sits on its own row. Found: breadcrumb wraps to 4 lines and description to a ~160px column beside "Back To Overview" (375 screenshot).
