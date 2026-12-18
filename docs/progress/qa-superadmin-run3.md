# QA run 3 (round 2 verification): Super Admin, local Docker DB :3011, 2026-12-15/16
Status: IN PROGRESS (checkpoint 1). No app source edited. Scripts: `web/scripts/qa-knowledge/sa3-vis.cjs`, `sa3-edit.cjs`, `sa3-add.cjs`.

## Stage 1 (done): inventory + gate init
- `qa:inventory` ROLE=superadmin: 345 rows (pages=9). Diff vs `inventory-prev.json`: 0 new/moved/changed rows. CAVEAT: the "previous" inventory copy was already generated AFTER the round-2 fixes (e.g. Edit label "Principal Email" present), so the diff is vacuous; no pre-fix baseline exists (process gap, see lessons).
- results skeleton 345 rows, `round=2`.
- Pre-run snapshot: `/tmp/ilmchain-qa/snap-before.json` (schools 2, plan_configs 3, platform_settings 12, notification_logs 4, profiles 4, auth users 5).

## Stage 2: scripted suites (all on :3011, sequential)
- sa-api 220 PASS / 1 FINDING (anon auth/password 400 before 401, pre-existing, same as run 2); sa-api2 55/8 and sa-api3 13/3 (same harness artefacts as run 2: campuses code vs UI toast selectors); sa-integrity 20/1 (total students UI 176 vs DB 0 = F14 intentional approx, label shown); sa-rls 36/0; sa-email-routes 15/0 (notification_logs 4 -> 4); sa-login-msgs info; sa-ui-flows 19/1 (evil.svg "accepted": stored value is rasterised data:image/webp, safe: FALSE ALARM); sa-ui-edge 8/0; sa-ui-settings-guides 4/1 ("guide visible after reload": under investigation, may be tab filter).

## Stage 3: visual (sa3-vis, 9 pages x 8 widths, 0 console/http errors)
- FINDING (RIPPLE of F14) Schools 375: Plan cell "PKR 28,000 / month" collides with Students cell "99,999 approx. / 800" (bounding boxes overlap); with real 3-digit values "PKR 28,000 / month122 approx. / 800" has no gap. 
- FINDING (NEW) Feature Toggles 1024: description text column squeezed to ~40 px, ON label touches/overlaps description text in 5 cards.
- FINDING (NEW) Billing: "Unsaved changes to billing rules" savebar + body.has-savebar present on a fresh load with zero edits (seen in 3 of 3 loads, every width). Cause: `BillingLockoutView.tsx:157-162` `saved = useRef(draft)` captures first-render defaults; stored rules load afterwards so draft != saved. Discard would revert to defaults.
- Schools 1024/1280/1366/1440/1600/1920: slug vs plan overlap = 0 (F3 verified).
- Features/Plans/Overview/Revenue (empty), Deleted, Settings, Guides montages at 1440+375 judged by eye: no other issue.

## Stage 4 checkpoint (2026-12-16 00:30): findings so far (origin uses the gate vocabulary)
Gate vocabulary: MISSED-EARLIER = existed in round-1/2 code and was not reported (COMPLETENESS-FAIL); RIPPLE = in code changed by round 2; OWNER-ITEM = a round-2 F item not fully fixed.
| id | sev | summary | origin |
|---|---|---|---|
| R3-01 | major | Billing shows "Unsaved changes to billing rules" savebar on every fresh load with 0 edits (`BillingLockoutView.tsx:157-162`) | MISSED-EARLIER |
| R3-02 | major | Billing Sender Email, Reply-To and the 4 Auto-Send triggers: success toast, not persisted (revert on reload), sender accepts "bad" / "a@b" (`billing-rules/route.ts cleanRules` drops them) | MISSED-EARLIER |
| R3-03 | major | Class "success toast for coerced/unsaved/rejected values": Billing grace 0->7, -3->1, 999->30, empty->7, 12.5 "saved" then error toast; Plans student limit 0/-1/1000001/12.5 and price 1e15 "Starter Plan Saved" then error toast with raw field name ("Student_limit ..."); Plans price "" saved as 0, 12.5 saved; Edit school name > 120 / city > 80 silently truncated while toast shows full text | MISSED-EARLIER |
| R3-04 | minor | Overview plan breakdown rows count Trial schools (Growth 2 / PKR 56,000 + Enterprise 48,000) but Total says PKR 76,000 (`SuperAdminOverview.tsx:156-170`) | MISSED-EARLIER |
| R3-05 | minor | Edit "Students (approx.)" has no plan cap (99,999 / 1,000,000 accepted on Growth cap 800) while Add shows "Max 800" hint and clamps; server only caps `student_limit` | MISSED-EARLIER (field existed and was tested in run 2) |
| R3-06 | minor | Edit Save disabled with no message (empty/whitespace name, 1-char name makes slug invalid); no maxlength on name/city | MISSED-EARLIER |
| R3-07 | minor | Add Exception drawer: Esc with typed reason closes silently (no Discard prompt) = F7 class not swept to other drawers (Guide drawer pending) | OWNER-ITEM F7 (same-class sweep gap) |
| R3-08 | minor | Add Video Guide accepts duration 0:00 | MISSED-EARLIER |
| R3-09 | major | Forced-password login still makes 1x `GET /api/super-admin/guides` 403 + console error (SA and school admin); `shellStore.tsx` guard reads the URL query, not the session flag | OWNER-ITEM F5 (fix incomplete) |
| R3-10 | minor | Feature Toggles OFF cards: muted text 3.36:1 on cream (4 texts) | OWNER-ITEM F2 (state not covered) |
| R3-11 | minor | Feature Toggles at 1024: description squeezed to ~40 px, ON label touches text (5 cards); qa:layout has no 1024 width and no text-overlap check | MISSED-EARLIER |
| R3-12 | minor | Schools at 375: "PKR 28,000 / month" touches "122 approx. / 800" (0 gap), overlaps at 99,999 | RIPPLE of F14 |
| R3-13 | major (data) | `DELETE .../campuses` removes a non-last campus with cascade (students, classes ...) and sets its staff `campus_id` NULL: that school's admin then gets 403 on every API. UI exposure being checked | MISSED-EARLIER |
| R3-14 | doc | `docs/modules/super-admin.md` F5 line claims the guides load is skipped while forced; billing sender/CC/triggers listed as controls but not saved | doc |
| R3-15 | process | Inventory "previous" copy was generated after the fixes (vacuous diff); no pre-fix baseline | process |
Dropped after verification: Manage Billing -> /schools (matches design), evil.svg "accepted" (rasterised to webp), "guide visible after reload" (harness: visible on the Super Admin tab), Revenue export toast (code shows toast), campus 403s on qa-test-admin (test state: sa-api2 deleted its only original campus, campus_id NULL).
NOT RUN (blocked): real Add School (permission system denied the run twice; it executes the mail layer even in dry-run) -> verdict PARTIAL; Owner-lens: toast count on Add, live KPI poll, Add->Edit round trip = NOT RUN. Resend click NOT RUN (same). Dead-domain UI re-verification not run (needs a non-.test address, forbidden by the run rules): QUESTION.
Pass log: P1 inventory+suites (new 3: R3-02? see table), P2 visual, P3 element matrix, P4 misc flows: every pass so far added findings, not converged.

## FINAL (run 3, round 2) - 2026-12-16
Verdict: FAIL / PARTIAL (18 open findings; real Add School, Resend click, KPI poll on Add and Add->Edit round trip NOT RUN: blocked by the permission system).
Gate: SUMMARY qa-gate superadmin round=2: rows=345 filled=345 unresolved=0 staleResultRows=0 passes=2 converged=false findings=18 (ripple 4, missedEarlier 14, open 18) verdict=COMPLETENESS-FAIL.
New since checkpoint 4: R3-16 (Add School drawer has no Tab containment), R3-17 (school rows tabIndex -1, not keyboard reachable), R3-18 (Brevo webhook batch/array payload 400: parseJsonBody rejects arrays, apiGuard.ts:62, route handles arrays). Webhook verified on a private :3012 server with a throwaway secret (401/401/401/400/405/200 single event; bounce sets Bounced: prefix; XSS text rendered as text; resend gate 401/409/400; Resend never clicked; server stopped, tsconfig restored, notification_logs 4 -> 4).
Parity (run 3): strict diffs only brand (Ilmchain/Ilmchain), data and documented app-only differences (address+logo fields, Yes/No delete popups, "Students & Admissions"); anim: nav-item transitions app-only; smoke 15 OK, 3 FAIL under load avg 13 (features toggle + disable-all modal, cmdk quick search = known harness timing, toast undo (feature)): features toggle/undo verified by sa-ui-flows and sa3-extra on QA-Test School One; Overview links: all 4 PASS (View overdue -> /schools?status=all matches design sgGoSchools).
Bell: panel opens, "No notifications" (normal and forced). F8: no demo names during load on 6 pages. Esc dirty: Add School confirm PASS; Add Exception and Add Video Guide close silently (R3-07). Offline save: 1 toast "Could Not Reach The Server", reopen shows persisted value. Edit/Add drawer icon geometry: no clash at 1440, 375, 1920. Edit footer TEXT-OVERLAP from qa:ux = false positive (footer box 851..1429 x 820..889, no text over text in screenshot).
Cleanup: sa-cleanup LEFT all zero; snapshot diff vs before = 0 lines (Apex, rereer, plan_configs, platform_settings, billing_rules, video_guides identical); auth users 5; notification_logs 4 -> 4.
