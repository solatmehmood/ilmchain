# QA run 5: Super Admin, verify of fix round 4 (R4-01..R4-09), 2026-12-16 12:38-12:55 PKT

Verdict: FAIL / COMPLETENESS-FAIL, PARTIAL coverage. All 9 round-4 items PASS as specified; 2 open findings, both cosmetic and MISSED-EARLIER (below). 0 RIPPLE. Scope was a short targeted verify; the full suite and `qa:gate` were not run.

## Method
- `QA_EXTRA_ONLY=sa6-verify.cjs npm run qa:run` with a fresh production build of the current source, private server :3013. pass=132, findings=3 (the 3 are the single finding below at three widths). Log: `docs/progress/qa/auto-extra-sa6-verify.log`.
- `QA_EXTRA_ONLY=sa6-pill.cjs npm run qa:run -- --no-build` for the finding's width range. Log: `docs/progress/qa/auto-extra-sa6-pill.log`.
- Both runs: DB restored, `VERIFY ok: 47 tables identical to snapshot`.

## Per item
| Item | Verdict | Evidence |
|---|---|---|
| R4-01 | PASS | Forced school admin and forced Executive: sign-in and hard reload, 0 responses >= 400, 0 console errors. Data and ui-state load 200 after the change-password card is submitted (POST intercepted, flag cleared server-side), without a manual reload, and again on a non-forced load. |
| R4-02 | PASS | UI: http, HTTP, ftp, javascript:, scheme-less rejected inline with no request; https saved. API: POST https 201, PATCH http and HTTP 400, PATCH https 200. |
| R4-03 | PASS | 5 bad values: inline error, no toast, DB unchanged. API 400 on 4 bad values, 401 anonymous. Valid, 20 digits and empty persist after reload, one toast each. Other five roles: PATCH `ext. 204` still 200 (rule is Super Admin only). |
| R4-04 | PASS | 360: text column 336/336px; 375: 351/351px; 640: 616/616px. 641, 768, 1440 no overflow. |
| R4-05 | PASS | All six roles at 641/768/900: closed off-screen, Menu opens 0..248 with scrim, Esc / scrim click / nav click close, no horizontal overflow. 1440: sidebar 0..248, padding 248px. 375: off-screen, bottom nav present. Screenshots of each role at 768 (home closed, menu open, one inner page), 1440 and 375 reviewed. |
| R4-06 | PASS as specified (901-1100) | 21px at 901, 1024, 1100. Same defect remains at 1101-1280, see finding. |
| R4-07 | PASS | Anonymous: 401 for non-JSON, empty, wrong types, short, oversize. Signed in: 400 for invalid bodies, all six roles. |
| R4-08 | PASS | Overview and Revenue: 2+2 at 375, 640, 641, 768, 900, 901, 1024, 1100, 1180; 4 across at 1181, 1280, 1440, 1920. |
| R4-09 | PASS | Opens empty with `e.g. 5`; empty, 0, 31, 2.5, -3 rejected with the right message and no POST; 3 passes and sends `campusCount: 3` (POST intercepted, nothing created). |

## Findings for the owner
1. **[cosmetic, MISSED-EARLIER, same class as R4-06] "15-Day Trial" pill still wraps to two lines on 1101-1280px laptops.**
   - Page: `/super-admin/schools`, any school in Trial.
   - Steps: open at 1280 (or 1200, 1101) wide.
   - Expected: pill on one line, as at 1024 and 1366+.
   - Actual: pill 56x47px at 1280, 50x47px at 1101 and 1200. 1366 and wider: 106x24.
   - Not caused by the fix: the R4-06 rule applies only at 901-1100.
   - Proposed fix owner: developer; extend the nowrap rule for the Schools status badge in `web/src/styles/design-fixes.css` and re-check that the row actions still fit at 1280.
   - Evidence: `docs/progress/qa/auto-extra-sa6-pill.log`. Case `SA-SCH-R5-01`.

2. **[cosmetic, MISSED-EARLIER] Overview "Monthly Revenue (MRR)" value breaks over two lines on phones.**
   - Page: `/super-admin` at 360 and 375.
   - Expected: `PKR 48,000` on one line, like the other three cards.
   - Actual: "PKR" then "48,000" on the next line; value height 78px at line-height 39px (other three: 39px).
   - Not caused by the fix: R4-08 applies only at 641-1180.
   - Proposed fix owner: developer (`web/src/styles/design-fixes.css`, smaller stat value at <=640). Case `SA-OV-R5-01`. Evidence: `docs/progress/qa/auto-extra-sa6-profile.log`.

## Extra ripple checks
- Non-SA profile save through the UI (school admin): valid number persists after reload. Cleared number comes back as the old one (the intended keep-stored branch), but two success toasts appear, one saying "Your name, phone and picture are saved.". Toast wording predates round 4 (present in run 2 and run 3 evidence), so not RIPPLE. Carried over to `docs/qa-cases/admin/_carried-over.md`.
- R4-05 with the sidebar collapsed at 1440 first, then resized to 768: closed off-screen, Menu opens 0..248 with labels, no rail remnant (screenshot reviewed).

## Screenshot verdicts
- 768, six roles, home closed / menu open / one inner page: content full width, drawer and scrim correct. PASS. (Teacher home shows the "undefined" text noted below.)
- 1440, six roles: sidebar and content unbroken. PASS.
- 375, six roles: bottom nav present, no sidebar. PASS except MRR value wrap on SA (finding 2).
- Guide http error, Settings phone error, Settings 375 header, Add School empty field, Overview 1024 2x2, Schools 1024, admin forced card: PASS.
- Schools 1280: trial pill wraps (finding 1).

## Developer's claim about the other three stores: holds
- Code: `accountantStore.tsx:553`, `teacherStore.tsx:284`, `parentStore.tsx:315` call `syncFromDb` on role only, with no `mustChangePassword` / `forcePasswordChange` check (compare `adminStore.tsx:374`, `executiveStore.tsx:476`). `accountantStore.tsx:490` `usePersistedState` also passes the user id unguarded.
- Reproduced on the production build, forced users: accountant 8 x 403 + 8 console errors, teacher 10 (11 on reload) x 403 + as many console errors, parent 5 x 403 + 5 console errors.
- A fix limited to those three lines would probably not reach zero: the 403 list also contains `/api/ui-state` (accountant, teacher), `/api/admin/ptms` (teacher, parent; three times for parent). The developer should verify against the request list, not the line numbers.
- Out of Super Admin scope; recorded in each role's `docs/qa-cases/<role>/_carried-over.md`. Owner decision whether to fix now.

## Also noticed (other role, carried over, not tested)
- Teacher Overview shows the literal text "undefined · no homeroom duty" for a teacher with no classes (`TeacherOverview.tsx:121`).

## NOT RUN
- Successful real password change (standing rule: no valid bodies to `auth/password`). Client transition tested with the POST intercepted; server diff for R4-07 is the check order only.
- Real Add School creation and every email flow. POST intercepted.
- Video file upload for guides (`storage/upload`).
- Other five roles beyond home page + one inner page at 768; their data was nearly empty (0 students), so wide tables with real rows at 641-900 were not seen.
- Full suite, `qa:gate`, inventory diff, design-diff scripts, typecheck, lint:tokens: outside this short verify (production build passed inside `qa:run`).

## Owner-lens
Landing (forced and non-forced): PASS for admin and Executive. Composition: PASS except finding 1. Dead controls: PASS for the Menu control only. Toast count: PASS for Settings save (1). Add/Edit round trip: PASS for guide API add then edit. Derived fields, live KPI, Add/Edit parity, duplicates, read state, contrast: NOT RUN (not in the 9 items or their ripple).

## Files
- Scripts added: `web/scripts/qa-knowledge/sa6-profile.cjs`, `web/scripts/qa-knowledge/sa6-verify.cjs`, `web/scripts/qa-knowledge/sa6-pill.cjs`
- Screenshots (session scratch, not durable): `/tmp/claude-1000/s/729105805039/scratchpad/r5/`
