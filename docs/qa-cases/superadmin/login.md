### SUPERADMIN-LOGIN-001 · Replayed session cookie still renders the portal shell for up to 45 s after sign-out
- role: superadmin   - page: middleware.ts (cookie `ilm_mw_v`)   - tags: security
- severity: minor   - status: fixed, awaiting QA (2026-12-15)   - found: 2026-12-15   - verified: -
- steps: sign in, copy cookies, sign out via UI or POST /api/auth/signout, GET `/super-admin` with the old cookies.
- expected: 307 to /login.
- actual: 200 (shell) until the 45 s mw cache expires; API calls with the same cookie return 401 immediately; after 50 s the page redirects.
- automation: web/scripts/qa-knowledge/sa-api3.cjs (replay) and sa-api2.cjs

### SUPERADMIN-LOGIN-002 · Forgot Password response differs for known and unknown accounts
- role: all   - page: /api/auth/forgot-password   - tags: security
- severity: minor   - status: fixed, awaiting QA (2026-12-15)   - found: 2026-12-15 (code review + unknown-email call; a known account NOT sent: would email)   - verified: -
- expected: identical body `{ok:true,sent:true}`.
- actual: unknown email -> `{"ok":true,"sent":true}`; known email -> also `emailStatus:{...}`; failed send -> 502 (also leaks existence). `schoolName` in the body is caller-controlled and rendered into the email.
- fix hint: `src/app/api/auth/forgot-password/route.ts`.

### SUPERADMIN-LOGIN-003 · No lockout after repeated wrong passwords; password policy is length only
- severity: minor   - status: fixed, awaiting QA (2026-12-15)   - found: 2026-12-15
- actual: 12 wrong sign-ins on one account all answered 400 (no 429); change-password accepts `weak1234` (8 chars, no complexity). Needs GoTrue rate-limit/CAPTCHA config for production.
- automation: sa-api2.cjs "login/ratelimit", sa-api.cjs "auth/password"

### SUPERADMIN-LOGIN-004 · Deep link while logged out loses the target page
- severity: cosmetic   - status: fixed, awaiting QA (2026-12-15)   - found: 2026-12-15
- steps: logged out, open /super-admin/revenue. Expected: after login return to /super-admin/revenue. Actual: redirect to /login, then role home.

### SUPERADMIN-LOGIN-LANDING · Forced-password user lands on Settings with the right toast
- tags: flow   - status: fixed, awaiting QA (2026-12-15)
- expected: forced user -> `<home>/settings?forcePasswordChange=1`, toast "Set a new password to continue."; normal Super Admin still lands on Overview. All 6 roles share `authenticateWithSupabase`.

### SUPERADMIN-LOGIN-NEXT-SAFETY · `?next=` open-redirect guards
- tags: security   - status: fixed, awaiting QA (2026-12-15)
- expected: `//evil.com`, `https://evil.com`, `/\evil.com`, `/admin/...` (other portal) and `/super-admin/../admin` all land on the role home; `/super-admin/plans` lands there; forced users ignore `next`.

### RUN2 2026-12-15 status update
- Cases above marked "fixed, awaiting QA" were re-run in run 2: status verified (evidence in docs/progress/qa-superadmin-run2.md). Exceptions: see F-numbers there.

## SA-LOG-R4-01 Forced school admin / Executive makes data calls before the password change
- tags: api, regression, status: verified 2026-12-16 (run 5)
- steps (production build; dev hides it): sign in as a school admin (and an Executive Principal) with `must_change_password`; watch network + console on the change-password page, then hard reload.
- expected: 0 responses >= 400, 0 console errors; data loads normally after the password is changed. Regression: `QA_EXTRA_ONLY=sa5-fixes.cjs npm run qa:run` (prod build, DB snapshot/restore).
