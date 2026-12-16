# Super Admin fix plan, round 3 (last allowed round). Owner: skip all email flows, owner tests email manually (2026-12-16)
Source: `docs/progress/qa-superadmin-run3.md` (findings R3-01..R3-18, evidence, causes, file:line), `docs/progress/qa/results-superadmin.json`, `docs/qa-cases/superadmin/*.md` (open cases), `docs/qa-cases/_lessons.md`. SCOPE: Super Admin only (shared-file changes must stay minimal, list impact). Standing rules as rounds 1-2 (`superadmin-fix-plan.md`, `-round2.md`): local :3011 only, no real email and NO email flow work or testing (owner tests email manually), no migrations, no new deps, no commits, never touch Apex/rereer/plan_configs/platform_settings rows (snapshot before/after), no UPDATE=1.

## In scope (fix BY CLASS, grep the whole role for the same pattern; report instance counts)
- R3-01 Billing "Unsaved changes" savebar on fresh load (BillingLockoutView.tsx:157-162 `saved = useRef(draft)`): not dirty until a real edit; also check every other SA page savebar for the same.
- R3-02 Billing rules dropped by API cleanRules (billing-rules/route.ts): persist Sender Email, Reply-To, 4 Auto-Send triggers, automatic-lockout and parent view-only switches (existing column/JSON storage only, NO migration; if impossible return QUESTIONS), validate sender/reply-to as email format on client and server. (Do not send or trigger any email.)
- R3-03 class "success feedback for a value not saved as typed": Billing grace (0, negative, 999, empty, 12.5), Plans student limit/price (0, -1, 1e15, 1000001, 12.5, empty), Edit name/city/address length. Rule: invalid input is rejected with ONE friendly inline/toast message and no "saved" toast; valid input saved exactly as typed; never silently clamp/truncate; set maxlength matching server limits; no raw field names (Student_limit) in any message. Apply the same rule to every numeric/text field in SA (sweep Exceptions, Guides, Plans, Billing, Settings, Edit, Add).
- R3-04 Overview plan breakdown counts Trial schools while Total excludes them: make rows and total use the same definition (label the definition).
- R3-05 Edit "Students (approx.)" plan cap enforced like Add (client message + server cap on expected_students).
- R3-06 Edit Save disabled without reason: show why (inline message / helper) and add maxlength on name/city/address/reason/guide fields.
- R3-07 Esc on dirty Add Exception and Add Video Guide: same confirm-discard as Add School/Edit (fix in the shared drawer helper so every SA drawer behaves the same).
- R3-08 Add Video Guide rejects duration 0:00.
- R3-09 forced SA and forced school admin: no GET /api/super-admin/guides 403 / console error after login (shellStore guard must read the real session forcePasswordChange flag, not the URL query).
- R3-10 Features OFF cards muted text rgb(94,107,100) on rgb(250,248,243) 3.36:1: fix to >= 4.5:1 (palette token or scoped rule); rerun qa:ux contrast.
- R3-11 Feature Toggles cramped at 1024 (ON text overlaps/touches in 5 cards) and R3-12 Schools at 375 "PKR 28,000 / month" touching "122 approx. / 800" (overlap at 99,999): fix layout in design-fixes.css; verify at 375/768/1024/1280/1366/1440/1920 with bounding boxes. Add 1024 to layout-audit widths if missing.
- R3-13 deleting a non-last campus: OWNER DEFAULT (recommended option): the confirm dialog shows counts of students/staff on that campus; BLOCK the delete while the campus holds any students (message tells the operator what to do); when only staff, confirm warns they will be unlinked. Also never leave a school admin with a NULL campus (re-point to a remaining campus or block).
- R3-14 correct docs/modules/super-admin.md to what is really implemented (billing fields, F5 guard).
- R3-16 Add School drawer keeps Tab focus inside the open drawer (all SA drawers via the shared drawer: focus trap); R3-17 school rows (and other clickable rows) keyboard reachable: role=button tabIndex=0 + Enter/Space (owner default yes).
- Process items: R3-15 save a PRE-ROUND baseline inventory BEFORE you edit (`npm run qa:inventory` ROLE=superadmin -> copy to docs/progress/qa/inventory-superadmin-baseline-r3.json) and diff after.

## Out of scope this round (owner decision)
Email flows and anything that sends or queues mail (real Add School run, Resend, dead-domain, webhook), including R3-18 (webhook batch payload). Do not break them.

## Required gate evidence
Run the edge-input matrix for EVERY SA form field after the fixes (clear, whitespace, decimal, negative, zero, huge, 1-char, over-max, text in number, API string-for-number) and show persisted value vs typed for each; `qa:ux` 0 findings (the Edit footer overlap is a known false positive: fix the detector to ignore content scrolled under a sticky footer); `qa:layout` + bounding-box overlap at 7 widths; keyboard Tab walk on every SA drawer and the Schools table; typecheck; lint:tokens; production build (NEXT_DIST_DIR=.next-build then delete); inventory diff vs baseline with every changed row intended; ripple list per fix. Save handoff to `docs/progress/superadmin-dev-handoff-3.md`.

## Status log (round 3 developer)
- 2026-12-16 baseline inventory saved: `docs/progress/qa/inventory-superadmin-baseline-r3.json` (345 rows). DB snapshot before: scratchpad `snap-before.json` (schools 2, plan_configs 3, platform_settings 12, notification_logs 4, profiles 4).
- Group A (kit): `useDiscardGuard` + drawer focus trap in `design/kit.tsx` (R3-07, R3-16). DONE (code), test pending.
- Group B (Billing): form derived from store, savebar baseline fix, rules persisted (sender, reply-to, triggers, autoLock, parentViewOnly, due template), inline validation, API cleanRules rejects instead of clamp (R3-01/02/03). DONE (code), test pending.
- Group C (Plans): string state, inline errors, API strict (R3-03). DONE (code).
- Group D (Guides): duration 0:00, lengths, discard guard, API guideInputError (R3-03/07/08). DONE (code).
- Group E (Schools): editProblem live reason, student cap client+server, maxLength, row keyboard, campus delete usage check + server block/re-point (R3-03/05/06/13/17). DONE (code).
- Group F (Overview R3-04), G (session mustChangePassword R3-09), H (CSS R3-10/11/12). DONE (code).
- Next: run self-test matrix, qa:ux/layout/inventory, build, docs, handoff.
- 2026-12-16 self-test, gates and docs done; handoff `docs/progress/superadmin-dev-handoff-3.md`. NOT RUN: `qa-fuzz.cjs` (auto-mode classifier denied it: it writes the protected platform_settings/plan_configs rows), valid Billing/Plans/Guide saves against the real rows. Status: fixed, awaiting QA.
