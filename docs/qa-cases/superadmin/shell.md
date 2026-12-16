### SUPERADMIN-SHELL-BELL-READ · Notifications are marked read when the bell panel closes (all roles)
- role: all   - page: topbar bell   - tags: ui|flow|shared
- severity: minor   - status: fixed, awaiting QA (2026-12-15)   - found: 2026-12-15   - verified: -
- steps: badge N, open bell, close; badge gone, no toast. Super Admin read ids persist across reload (localStorage `ilm:sa-bell-read:<userId>`).
- expected: all 6 roles; approved deviation (design marks read only on click / Mark All Read). Mock-server check 2026-12-15: all 6 roles pass.

### SUPERADMIN-SHELL-BELL-LEGIBLE · Read notifications stay legible
- tags: ui|a11y   - status: fixed, awaiting QA (2026-12-15)
- expected: computed opacity of a read `.notif` is 1; title weight 500, colour `--text-2` (design-fixes.css).

### RUN2 2026-12-15 status update
- Cases above marked "fixed, awaiting QA" were re-run in run 2: status verified (evidence in docs/progress/qa-superadmin-run2.md). Exceptions: see F-numbers there.

### SUPERADMIN-BELL-NO-DEMO · Bell has no hard-coded items (F4); Feature Toggles never shows demo schools (F8)
- role: superadmin   - page: all SA pages, /super-admin/features   - tags: ui
- severity: minor   - status: fixed, awaiting QA (2026-12-15 round 2)   - found: 2026-12-15   - verified: -
- steps: Open the bell with no billing events; load Features and observe the first 300 ms.
- expected: "No notifications"; no Beaconwood/Northfield text ever; "Loading schools..." until data.
- regression: renewal/grace/lock items still appear for schools in those states.

### SUPERADMIN-SHELL-FORCED-403 · Forced-password session makes no failing API call
- tags: security, console, regression   - severity: minor   - status: fixed, awaiting QA (2026-12-16 round 3)   - found: 2026-12-16
- steps: log in as a user with must_change_password (SA, or admin of a school); watch the network on the landing page.
- expected: 0 responses >= 400 and 0 console errors. actual: 1x `GET /api/super-admin/guides` 403 + console error right after login (SA and school admin). Cause: `shellStore.tsx` guard reads `?forcePasswordChange=1` from the URL, which is not yet set when the effect fires right after sign-in; it should use the session's must-change flag.
- automation: `sa3-forced.cjs`

### SUPERADMIN-FEATURES-OFF-CONTRAST · OFF feature cards meet 4.5:1
- tags: contrast   - severity: minor   - status: fixed, awaiting QA (2026-12-16 round 3)   - found: 2026-12-16
- actual: muted rgb(94,107,100) on cream rgb(250,248,243) = 3.36:1 for 4 texts on the OFF cards ("OFF", descriptions). automation: `qa:ux` ROLE=superadmin with a school that has a module off.

### SUPERADMIN-FEATURES-1024-CRAMPED · Feature cards at 1024 keep a readable description column
- tags: layout   - severity: minor   - status: fixed, awaiting QA (2026-12-16 round 3)   - found: 2026-12-16 (origin NEW; layout-audit lacked a 1024 width)
- actual: 2-column grid, description squeezed to ~40 px words per line, "ON" label touching the text in 5 cards. automation: `sa3-vis.cjs`

## ROUND 3 (2026-12-16) new open cases
### SA-SHELL-R3-16 · Add School drawer focus containment
- status: fixed, awaiting QA (2026-12-16 round 3) · tags: regression, a11y · Steps: open Add School, press Tab 45 times. Expected: focus stays inside the drawer. Actual: leaves the drawer 28 times (1440 and 375). Script: `web/scripts/qa-knowledge/sa3-kbd.cjs`.
### SA-SHELL-R3-17 · School rows not keyboard reachable
- status: fixed, awaiting QA (2026-12-16 round 3) · tags: a11y · Schools rows open the drawer on Enter/click but tabIndex is -1; Tab never reaches a row.

## ROUND 3 FIX (developer, 2026-12-16): how to re-verify
- R3-09: forced SA and forced school admin login: `sa3-forced.cjs` shows 0 responses >= 400 and 0 console errors (guard reads `session.mustChangePassword`).
- R3-10: Features OFF tiles keep full opacity (muted text 5.2:1 on the cream tile); `qa:ux` 0 LOW-CONTRAST.
- R3-11: Features at 1024 one tile per row (no text overlap, description width >= 200px); `layout-audit` now includes 1024.
- R3-16: Add School / Edit / Add Guide / Add Exception drawers: Tab and Shift+Tab 70 presses stay inside `aside.drawer.open`.
- R3-07: Esc on dirty Add Exception and Add Video Guide -> "Discard unsaved changes?".

## SA-SHELL-R4-01 Tablet 641-900px sidebar covers content (also in locked design)
- tags: ui, layout, status: verified 2026-12-16 (run 5) (owner approved, deviation from locked design, all roles). Regression check at 641/768/900, every role: sidebar off-screen and main padding 0; Menu opens a 248px overlay with scrim; Esc, scrim click and nav click close it; 640 and 901 unchanged. Regression: `QA_EXTRA_ONLY=sa5-fixes.cjs npm run qa:run` (prod build, DB snapshot/restore). Found: Fresh context at 768/820/900: `#sidebar` 300px wide at left 0 as an icon rail over the page without `side-open`. Locked design behaves the same. Fix would live in design-fixes.css.
## SA-SHELL-R4-02 Schools 1024 trial pill wraps; Overview 1024 stat card orphan
- tags: ui, layout, status: verified 2026-12-16 (run 5). Regression check: "15-Day Trial" badge height 21px (one line) at 901/1024/1100; Overview and Revenue stat cards 2x2 at 641-1180 and 4 across from 1181. Pill part verified for 901-1100 only; 1101-1280 open as SA-SCH-R5-01.
