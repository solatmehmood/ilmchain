# Super Admin dev handoff, round 2 (2026-12-15) - status: fixed, awaiting QA (nothing verified by QA)
Plan: `docs/progress/superadmin-fix-plan-round2.md`. Local only, no commits, no migrations, no new dependencies, no UPDATE=1.

## Per item: FILES / GATE EVIDENCE (developer self-test; scripts were in the session scratchpad, not in the repo, except `scripts/qa-knowledge/email-dryrun-check.cjs`)
- F2 contrast: `styles/ilmchain-palette.css` (`--muted`/`--ic-muted` #76837C -> #5E6B64, `--gold`/`--ic-brass-d` #9C7A2C -> #85661F). `ROLE=superadmin npm run qa:ux` on :3011: 0 LOW-CONTRAST (was 8). Impact: every role gets darker muted text (not re-checked per role beyond shared layout).
- F3: `styles/design-fixes.css` (slug wraps in `.sa-schools td.sc-school .dom-sub`). Own text-range bounding-box check (clipping aware, per cell, per row) at 1024/1280/1366/1440/1600/1920: 0 overlaps, 0 page overflow.
- F4/F5: `components/design/DesignShell.tsx` (hard-coded items removed; `forced` -> empty bell + `onNav` toast "Set a new password to continue."), `lib/services/superAdminStore.tsx` (skip data load when forced), `lib/services/shellStore.tsx` (skip guides load when forced, ALL roles). Throwaway forced SA on a private server: 0 responses >= 400, 0 console errors (was 1x 403 `/api/super-admin/guides` after the store fix, 12 before per QA), sidebar click -> exactly 1 toast, URL stays on settings. The bell menu DOM itself was NOT inspected by script (items forced `[]`; empty node is the existing config).
- F6: `RevenueGrowthView.tsx`. Live: text has "No invoices yet", no Peak High/Flat/High:/Low:, no chart svg.
- F7: `AddSchoolDrawer.tsx` (`BLANK_ADD`, `requestClose`, discard `DesignModal`), `components/design/kit.tsx` `DesignDrawer` (focus returns to opener; ALL roles). Live: pristine Esc closes; focus = "Add School" button; dirty Esc shows "Discard unsaved changes?"; Esc on the confirm keeps the Add drawer open. Row-click openers (a `tr`) have no focusable opener: focus stays on body there.
- F8: `superAdminStore.tsx` (`schoolsLoaded`, `schools` empty until first load for SA in Supabase mode), `FeatureTogglesView.tsx` ("Loading schools..."). MutationObserver from document start: 0 sightings of Beaconwood/Northfield.
- F9: `superAdminStore.tsx` `editSchool` restores `prevSchool` after a failed write. Live offline: exactly 1 toast "Could not reach the server. Nothing was saved."; reopen shows the original value.
- F10/F11/F12: `SchoolsBillingView.tsx`, `superAdminApi.ts` (`"expectedStudents" in patch` -> null), `api/super-admin/schools/[id]/route.ts` (null clears, only numbers, friendly message, `{ok, school}` for extra-only), `api/super-admin/schools/route.ts` (message). Live: 12.5 and 1000001 show inline messages; clear -> `school_extra.expectedStudents` removed, list shows 0 after reload; API `"5"` 400, `12.5` 400, `7` 200 with `school`, `null` 200; Edit label "Principal Email*".
- F13: `design-fixes.css`. Edit payment select: padding-left 38, icon right edge 1176 < text start 1186. 375px NOT measured.
- F14: new `components/super-admin/studentCount.ts` (`enrolledOf`, `studentsShown`), used by `SchoolsBillingView.tsx` (table, drawer, CSV) and `SuperAdminOverview.tsx` (KPI + subtitle). Revenue/Plans/Features/Billing views did not use students counts (grep), so nothing changed there. Live real Add via UI on :3011: school row, 1 profile (group, must_change_password), auth user, `school_extra.expectedStudents` 500, 1 `notification_logs` row `queued` "dry-run: not sent", list "500 approx. / 800", KPI +500 with the approx. subtitle, Edit shows 500, no API errors; everything created deleted; snapshot (schools, plan_configs, platform_settings, notification_logs) identical before/after.
- F15: `lib/supabase/emailDryRun.ts` (new), `lib/services/notificationService.ts`, `lib/supabase/emailDomain.ts`, `scripts/qa-knowledge/email-dryrun-check.cjs`. `node scripts/qa-knowledge/email-dryrun-check.cjs`: ALL PASS (9 lines: .test 0 fetches, normal recipient 1 provider call (stubbed fetch), EMAIL_DRY_RUN=1 0 fetches, production and VERCEL_ENV=production ignore both, MX skip only outside production). Docs: `docs/modules/super-admin.md`, `AGENTS.md`, `.claude/skills/_shared/qa-depth-checklist.md`.
- SEC-003 completion (no migration): new `app/api/webhooks/brevo/route.ts`, new `app/api/super-admin/schools/[id]/credentials/route.ts`, `schools/route.ts` GET adds `credentials_bounce`, `lib/types/domain.ts` `credentialsBounce`, `superAdminApi.ts` `apiResendCredentials`, `superAdminStore.tsx` `resendCredentials`, `SchoolsBillingView.tsx` banner. Live (private server, no provider keys): webhook no secret 401, wrong secret 401, `delivered` ignored (updated 0), Resend while not bounced 409, `hard_bounce` with `?token=` -> updated 1, row `failed` "Bounced: mailbox does not exist", drawer banner count 1, Resend click -> toast, banner gone. UI Add with dead domain inline 400 message: NOT re-run this round.

## Global gates
`npm run typecheck` clean; `npm run lint:tokens` OK; see bottom for layout-audit and production build lines.

## DEFECTS FOUND AND FIXED BY ME
Slug fix first used ellipsis (range rects still overlapped in ux-checks) -> switched to wrapping; `shellStore` guides fetch still 403 while forced; Resend toast said "sent" for a queued status; `next dev` rewrote `tsconfig.json` with a `.next-r2` include (removed).

## INTENTIONAL DIFFS
F14 reverses round-1 Q4 (display only, owner decision); approx figure labelled "approx."; bell has no payment/reminder items (data-driven); focus-return and shellStore guard apply to all roles (shared files).

## NOT RUN / KNOWN
- ux-checks `superadmin` still reports 1 TEXT-OVERLAP: Edit drawer "icon" (footer Cancel button icon) over the "A new price applies from the next invoice on 01 Jan 2027." hint that is scrolled underneath the sticky footer. Range rects ignore the scroll clip; visually nothing overlaps (screenshot). Checker false positive, app unchanged.
- Resend/Add happy paths were only run with dry-run or unconfigured providers (no real mail anywhere). Live Brevo webhook delivery not run (needs owner to configure Brevo + `BREVO_WEBHOOK_SECRET`).
- strict/overlaydiff2/anim/smoke parity scripts (mock :3010), sweep, sa-api* scripts, other roles' layout audits: NOT re-run this round.
- Other roles after the palette/focus/shellStore changes: not individually re-checked.

## QUESTIONS
None blocking. Owner action: Brevo webhook URL `/api/webhooks/brevo?token=<secret>` (or Bearer header) + env `BREVO_WEBHOOK_SECRET`.

## QA must re-test
Schools at 6 widths (slug wrap, "approx." cell, no overlap); Add School (Esc pristine/dirty, real Add with a `@ilmchain.test` principal, KPI/list/Edit show the typed number, delete after); Edit (clear/decimal/1000001, offline revert, Payment icon at 1440 and 375, label); Overview KPI subtitle; Revenue empty; Feature Toggles load; forced SA user (network, bell, nav toast); bounce webhook + banner + Resend (dry-run recipient only); `node scripts/qa-knowledge/email-dryrun-check.cjs`; ux-checks contrast; other roles' drawer focus, muted-text contrast and forced settings page.

## Final gate lines
`ROLE=superadmin npm run qa:layout` (:3011): `SUMMARY screens=54 findings=0 widths=375,768,1280,1366,1440,1920` (INFO scroll tables only). `NEXT_DIST_DIR=.next-build NODE_ENV=production npx next build`: `Errors: 0, Warnings: 1` (output compressed by the shell wrapper; `.next-build` deleted). typecheck clean after final edits. `tsconfig.json` was already modified before this round; Next's dev/build runs append `.next-*` include entries, I removed the ones I caused.
