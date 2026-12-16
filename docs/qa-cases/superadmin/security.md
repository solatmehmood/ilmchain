### SUPERADMIN-SEC-001 · Super Admin onboarding-email route sends arbitrary content to an arbitrary address
- severity: cosmetic   - status: open   - found: 2026-12-15
- `/api/super-admin/onboarding-email` takes recipient, login URL, temporary password and school name from the body. SA only (403 for the other 5 roles and 401 anonymous, verified with empty bodies). Trusted role, note for threat model.

### SUPERADMIN-SEC-002 · /api/auth/me PATCH stores `avatarUrl` of any scheme
- severity: cosmetic   - status: fixed, awaiting QA (2026-12-15)   - found: 2026-12-15
- `{"avatarUrl":"javascript:alert(1)"}` stored as-is (500 chars). Rendering as <img src> does not execute, but validate http(s)/data:image.

### SUPERADMIN-SEC-003 · Add School credentials email hard-bounced, app logged `sent` (reported by coordinator, NOT re-tested)
- severity: major   - status: open   - found: 2026-12-15
- expected: user sees delivery failure or a "check address" note; actual: notification_logs.status=sent, no error shown (provider accepted request only).

> 2026-12-15 SEC-003 status: PARTIAL. Server-side MX check on the principal email is implemented (Add and Edit, 400 "The email domain ... cannot receive email."). The Brevo webhook + `bounced` status is NOT built: `notification_logs.status` has a CHECK (`queued|sent|failed`), so `bounced` needs a migration (owner decision pending). Case stays open for the bounce part.

### RUN2 2026-12-15 status update
- Cases above marked "fixed, awaiting QA" were re-run in run 2: status verified (evidence in docs/progress/qa-superadmin-run2.md). Exceptions: see F-numbers there.

## SA-SEC-R4-01 Anonymous POST /api/auth/password validates body before auth
- tags: api, status: verified 2026-12-16 (run 5). Regression check: anonymous POST with bad, empty or valid body = 401; signed-in bad body = 400. Regression: `QA_EXTRA_ONLY=sa5-fixes.cjs npm run qa:run` (prod build, DB snapshot/restore). Found in run 2: Expected 401 first; actual 400. `auth/password/route.ts:18-25`. automation: sa-api.cjs "auth/password anon 401".
