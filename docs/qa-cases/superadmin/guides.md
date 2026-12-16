### SUPERADMIN-GUIDES-001 · Concurrent guide writes lose data (lost update)
- role: superadmin   - page: /super-admin/guides (API /api/super-admin/guides)   - tags: api|flow
- severity: major   - status: fixed, awaiting QA (2026-12-15)   - found: 2026-12-15   - verified: -
- preconditions: snapshot `platform_settings` key `video_guides` first (the test restores it).
- steps: send 5 parallel POST `{guide:{id,role:"parent",title:"QA-Test guide n",summary,duration:"1:00"}}`.
- expected: all 5 guides stored.
- actual: all return 201 but 3 of 5 are missing afterwards (route reads the whole JSON array, appends, writes it back; no lock/merge). Two SA tabs or a double submit can silently delete existing guides.
- fix hint: `src/app/api/super-admin/guides/route.ts` readGuides/writeGuides; use a table row per guide or an atomic jsonb update.
- automation: sa-api.cjs section 7 "guides/concurrency"

### SUPERADMIN-GUIDES-CONCURRENT · 5 parallel guide POSTs all persist
- tags: api|concurrency   - status: fixed, awaiting QA (2026-12-15)
- expected: optimistic concurrency on `platform_settings.updated_at` (retry up to 5x, 409 after); 5 parallel POST -> 5 present; 5 parallel DELETE -> all gone; missing id 404. Dev run PASS (restore the original row afterwards).

### RUN2 2026-12-15 status update
- Cases above marked "fixed, awaiting QA" were re-run in run 2: status verified (evidence in docs/progress/qa-superadmin-run2.md). Exceptions: see F-numbers there.

### SUPERADMIN-GUIDES-DURATION · Duration 0:00 is rejected
- tags: validation   - severity: cosmetic   - status: fixed, awaiting QA (2026-12-16 round 3)   - found: 2026-12-16
- actual: Add Video Guide accepts "0:00" (guide created); "abc" and "99:99" are rejected with a friendly message. automation: `sa3-edit.cjs ONLY=guide` (leaves a QA-Test guide: restore `video_guides` from the snapshot).

## ROUND 3 FIX (developer, 2026-12-16): how to re-verify
- Duration 0:00 / 00:00 rejected (client message + `guideInputError` 400); title 160, summary 500, URL 500, steps 20 x 240 limits with the same messages; Esc on a dirty Add Video Guide asks to discard (`useDiscardGuard`); Tab stays in the drawer. Regression: add a valid guide, edit it, delete it (QA, disposable DB).

## SA-GUIDE-R4-01 URL message says https only but http accepted
- tags: ui, regression, status: verified 2026-12-16 (run 5). Regression check: http and HTTP links rejected in the drawer and by POST/PATCH (400), https saved. Regression: `QA_EXTRA_ONLY=sa5-fixes.cjs npm run qa:run` (prod build, DB snapshot/restore). Found in run 4: `http://insecure.test/v` saved; ftp:// rejected with "must start with https://". Doc says "https only". Owner: accept http or reject it.
- automation: sa3-edit.cjs guide section.
