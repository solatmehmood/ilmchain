# Super Admin dev handoff, round 4 (2026-12-16)

Plan: `superadmin-fix-plan-round4.md`. All 9 items implemented. Awaiting QA. No commits, no deploys, no migrations, no deps. The four not-approved items were not touched.

## Files per item (paths from `web/`)
| Item | Files | Change | Before | After |
|---|---|---|---|---|
| R4-01 | `src/lib/services/adminStore.tsx`, `src/components/admin/adminUi.tsx`, `src/lib/services/executiveStore.tsx` | skip data sync and ui-state load while a password change is forced | QA run 4: 13 GET 403 + 13 console errors (school admin, prod) | prod build: school admin and Executive, sign-in and hard reload, 0 responses >= 400, 0 console errors; data loads (200) once the flag is cleared |
| R4-02 | `src/components/super-admin/SuperAdminGuidesView.tsx`, `src/app/api/super-admin/guides/route.ts` | input check `https://` only | http saved | POST http and HTTP 400, PATCH http 400, https 201, drawer shows inline error |
| R4-03 | `src/lib/utils/phone.ts` (new), `src/components/super-admin/SuperAdminAccountView.tsx`, `src/app/api/auth/me/route.ts`, `src/components/auth/AuthProvider.tsx` | rule + inline error + 400; Super Admin can clear the number (old `||` fallback re-sent the stored one) | `abc` saved with success toast | `abc`, `<script>x</script>`, `123456`, `-------`, `12.345.678`: inline error, no toast, DB unchanged; API 400; `+92 (300) 123-4567`, `1234567`, empty persist after reload |
| R4-04 | `src/styles/design-fixes.css` | header wraps at <=640 | 375: text column 187px, header 170px tall | 375: text column 351px, Back button on its own row |
| R4-05 | `src/styles/design-fixes.css` | 641-900 sidebar closed overlay drawer | 641/768/820/900: sidebar 0..300 on screen, main padding 68px | off-screen, padding 0; Menu opens 0..248 + scrim; Esc, scrim click, nav click close it; all 6 roles at 641/768/900; 640 and 901 unchanged |
| R4-06 | `src/styles/design-fixes.css` | badge nowrap at 901-1100 | badge height 34px at 901/1024/1100 | 21px |
| R4-07 | `src/app/api/auth/password/route.ts` | auth check moved above body parse | anonymous bad body 400 | anonymous bad/empty/valid body 401; signed-in bad body 400 |
| R4-08 | `src/styles/design-fixes.css` | SA four-card rows 2x2 at 641-1180 | 3+1 at 641, 768, 1024, 1100 (Overview) and 1024 (Revenue, same class) | 2x2; 4 across at 1181/1280/1366/1440/1920; 375/640 unchanged |
| R4-09 | `src/components/super-admin/AddSchoolDrawer.tsx` | empty + placeholder `e.g. 5`, own message for empty | opened with 5 | empty, 0, 31, 2.5, -3 rejected with message, no POST |

## Gate evidence
- `npm run typecheck` clean; `npm run lint:tokens` OK.
- Production build: passed inside `npm run qa:run` (`next build`, `.next-qa`).
- `QA_EXTRA_ONLY=sa5-fixes.cjs npm run qa:run -- --no-build`: `SUMMARY sa5-fixes: pass=68 findings=0` on the private prod server, DB restored (includes no horizontal overflow on the home page of all six roles at 641/768/900). (A first run had 18 failures from a wrong assertion in the new script, 300px instead of 248px; assertion fixed, no app change.)
- `ROLE=superadmin npm run qa:run -- --no-build` (qa:auto): inventory 346 rows, ux 0 findings, layout 63 screens / 7 widths / 0 findings, fuzz 64 cases / 0 findings, DB restored.
- Inventory diff vs `qa/inventory-superadmin-baseline-r4.json` (taken before edits): 1 changed row, `settings/field/phone-number` maxlength 40 to 20 (intended).
- Class sweep: body-before-auth in `app/api/**` leaves only `auth/forgot-password` and `webhooks/brevo`, both public by design. Orphan stat card: Overview and Revenue, both fixed by one rule.
- Read-only local DB check: 0 stored `http://` guide links of 26; 0 of 4 stored profile phones fail the new rule.

## Ripple surface
- R4-05 is shared CSS: every role's shell at 641-900px (content gains the 68px rail width; grids there get wider). Deliberate deviation from the locked design; design-diff and layout baselines at 768 will differ. Not re-baselined.
- `AuthProvider.updateProfileSelf`: shared by all settings views and ProfileDrawer; the clear-phone branch is gated to role `superadmin`.
- `PATCH /api/auth/me`: shared; the 400 is gated to `superadmin` profiles.
- `POST /api/auth/password`: shared by all roles; only the order of checks changed.
- R4-08 selector is scoped to pages whose sidebar has the `/super-admin` nav link.

## NOT RUN / notes
- No email flows.
- Same unguarded pattern as R4-01 in `accountantStore.tsx:553`, `teacherStore.tsx:284`, `parentStore.tsx:315` (no `mustChangePassword` check before `syncFromDb`): likely the same 403s for forced accountants, teachers and parents. Outside the approved scope, not fixed, not reproduced; owner decision.
- `qa:layout` for the other five roles: tried on :3011, NOT RUN (`roles.cjs` appLogin times out waiting for `input[type=email]`; no usable login for them on the local Supabase DB). Their inner pages at 641-900 are for QA to look at.
- `CLAUDE.md` "allowed differences" list not edited (needs owner/coordinator): R4-05 should be recorded there.

## QA retest
1. Forced school admin and forced Executive on a production build, console + network.
2. Guides add/edit with http and https.
3. Settings phone matrix incl. clear + reload; a non-SA profile save.
4. Change password for one role end to end; anonymous POST.
5. 641/768/900 sidebar in all six roles, plus page layouts at 768 in the other five roles.
6. Overview and Revenue at 641-1180 and 1181+; Schools status pill 901-1100; Settings header at 375.
7. Add School multi-campus empty and valid.

New regression script: `web/scripts/qa-knowledge/sa5-fixes.cjs` (run only under `qa:run`).
