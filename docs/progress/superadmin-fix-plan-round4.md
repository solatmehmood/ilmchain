# Super Admin fix plan, round 4 (owner: "fix these issues", 2026-12-16, after being shown R4-01..R4-09)
Evidence: `docs/progress/qa-superadmin-run4.md`. Exactly these 9, nothing else. Standing rules as `superadmin-fix-plan-round3.md` (local only, no email flows, no migrations, no deps, no commits, no UPDATE=1, never change local DB data except under `npm run qa:run` snapshot/restore).

- R4-01 Forced-password school admin: 13 GET /api/* 403 + console errors before the change-password card (prod build). Owner explicitly included it, so touch the admin/executive data stores: same forced guard as `shellStore.tsx`. Nothing else in those roles. Verify on a production build; dev hid it.
- R4-02 Add Video Guide: https only, client and server.
- R4-03 Settings phone: empty allowed; otherwise digits, spaces, +, -, brackets, 7-20 characters. Inline error client, 400 server, no success toast.
- R4-04 Settings at 375: breadcrumb and description not squeezed (`design-fixes.css`).
- R4-05 641-900px: sidebar must not sit over content; behave as an overlay drawer like mobile (owner shown this as an issue; deliberate deviation from locked design, `design-fixes.css`/shell, list impact on all roles).
- R4-06 Schools at 1024: "15-Day Trial" pill on one line.
- R4-07 POST /api/auth/password: 401 for anonymous before any body validation.
- R4-08 Overview at 1024: no orphan 4th stat card (2x2 or 4 across).
- R4-09 Add School "Number of campuses": empty with placeholder instead of prefilled 5; validation must handle empty.

NOT approved in this round (separate open owner questions, do not touch): unstored campus email/phone/short code, Add API text slicing, empty-campus delete cascade copy, Add/Edit students minimum.

## Status log
- 2026-12-16 dev: all 9 implemented; baseline inventory saved as `docs/progress/qa/inventory-superadmin-baseline-r4.json`. Evidence and gate results: `docs/progress/superadmin-dev-handoff-4.md`. Awaiting QA.
