# QA lessons (the learning loop) — read FIRST by senior-qa on every run

Append one entry per miss or false alarm. Newest at the bottom. Never delete; mark `[FIXED in <file>]` once a tool/checklist change prevents it.

## Entry format
- **Run / role / date**
- **Item**: what the human (or production) found that the run missed, or what the run reported wrongly
- **Class**: wording | alignment/layout | state-after-reload | wrong count/total | validation | dead control | email | permission/tenant | cross-page data | a11y | performance | other
- **Why missed**: not reached | reached but not checked | expected behaviour unknown | tool bug | false positive
- **Generalised rule**: the check that now covers the whole class on every page/role
- **Fixed in**: file(s) changed
- **Proof**: re-run on the original role now catches it (command + output line)

## Run metrics (one row per role run; trend must improve)
| Date | Role | Human findings | Caught | Missed | False alarms | Tool findings total | Minutes |
|---|---|---|---|---|---|---|---|

## Entries
(none yet — first comparison is Super Admin)

### 2026-12-15 · superadmin · run 1 · tool bug (sweep side effect)
- **Item**: read-only `controls-sweep` clicked Deleted-page "Restore" and un-deleted the pre-existing school `rereer` (probable; not proven).
- **Class**: tool safety. **Why**: DESTR regex covered delete/remove/suspend but not state-changing verbs (restore, mark paid, record payment, send, approve...).
- **Generalised rule**: a "read-only" run must classify every state-changing or mail-sending verb as destructive and list it as skipped; before any live run snapshot pre-existing rows (schools, plan_configs, platform_settings) and diff after.
- **Fixed in**: `web/scripts/qa-knowledge/controls-sweep.cjs` (DESTR). TODO: add automatic before/after row snapshot diff to the sweep and agent.

### 2026-12-15 · superadmin · run 1 · human-vs-agent comparison (owner's list: 14 text items + 3 screenshots)
Agent run 1 found 16 issues, owner found 17; overlap 0. Agent was strong on API/security/RLS/validation, blind to operator-experience. Metrics row below.
| # | Owner finding | Class | Verdict | Why missed |
|---|---|---|---|---|
| S1 | After login lands on Overview, not Settings (forced password change) | first-run journey | MISSED | Agent tested deep links and API 403, never the post-login landing for must_change_password |
| S2 | Account Settings layout scattered; Back button floats far right; Change Password card narrower than Personal Profile | visual composition | MISSED | layout-audit finds overflow/clipping only; no sibling-card alignment/width rule; screenshot not judged for "elegance" |
| S3 | Back To Overview does nothing | dead control | MISSED | controls-sweep enumerated 0 controls on Settings and reported it as a pass-like COUNTS line |
| S4 | Two success toasts on profile save (second contradictory) | feedback | MISSED | no toast-count assertion |
| O1 | Total Students card changes to typed approx value on Add School then resets to 0 | live numbers | MISSED | Add School not run (email); no KPI polling during flows |
| O2 | Edit school: name change does not update sub-domain | derived field | MISSED | not checked |
| O3 | Edit school Students field not editable / shows 0 though entered in Add | round trip | MISSED | Add flow not run; no add->edit field comparison |
| O4 | Approx students should be a placeholder in Add form | form default | MISSED | no placeholder-vs-value rule |
| O5 | Edit payment field should be a dropdown like Add | add/edit parity | MISSED | no cross-form parity check |
| O6 | Two Export buttons on Revenue page | duplicate control | MISSED | sweep clicks controls, never detects duplicates |
| O7 | Opening notifications does not mark read | read semantics | MISSED | not exercised |
| O8 | Read notification text is blurred | visual state | MISSED | no computed-style check on states |
| P1 | Drawer header slug text invisible (dark on dark green) | contrast | MISSED | no contrast check; screenshot not inspected |
- **Generalised rules**: all captured in `_tester-eye.md` "Rules for the agent"; promoted to checklist section 12.
- **Tool fixes pending (to do before role 2)**: (1) controls-sweep: Settings enumerates 0 -> fix and make `enumerated 0` a FINDING; (2) toast-count per action; (3) duplicate-control detector; (4) contrast scanner in layout-audit; (5) sibling-card width/alignment check; (6) KPI poller + add->edit round-trip + Add/Edit form parity script; (7) post-login landing assertion; (8) notification read-state check.
- **Fixed in**: docs only so far (`_tester-eye.md`, checklist s12, senior-qa). Scripts: TODO, status tracked here.
- **Proof**: not yet re-run.

## Run metrics rows
| 2026-12-15 | superadmin | 17 | 0 | 17 | 0 (agent: 3 of its 14 sweep items were false alarms) | 16 agent + 14 sweep | ~60 |

### Replication of owner's findings on :3011 (2026-12-15, scripts in scratchpad repro/r1-r3.cjs)
S1 NOT reproduced (forced user lands on /super-admin/settings?forcePasswordChange=1; ask owner for exact steps). S2 reproduced (Personal Profile 640px vs Change Password 480px; Back button x=1256 vs cards x=284). S3 reproduced for forced-password user only (Back stays on settings, no message); works when not forced. S4 reproduced (2 toasts). O1 by code (AddSchoolDrawer.tsx:321 optimistic studentsCount=typed value, server count is 0). O2 reproduced (slug unchanged on rename). O3 reproduced (Edit Students readonly, 0). O4 reproduced (Add default value 800, no placeholder). O5 reproduced (Add = select, Edit = text input with placeholder). O6 reproduced (Export Report (CSV) top + Export CSV bottom). O7 reproduced (badge 2 before and after opening). O8 reproduced (read item opacity 0.58). P1 reproduced (contrast 1.67:1).

### Weakness analysis (why 0 of 17), skills and agent
- **Skills** (`full-app-e2e-qa`, `role-module-qa`): both were procedure shells pointing at docs/design parity; no step existed for a first-use walk, feedback (toast) checks, Add/Edit parity, contrast or composition; expected behaviour came from specs only. -> added Step 2d Operator Walk to both; screenshot rubric in `visual-and-truth-checks.md`; checklist s12.
- **Agent** (`senior-qa`): mandated API/security depth and treated NOT RUN flows and `enumerated 0` as acceptable; screenshots unjudged; owner-reported items not replicated with the owner's state. -> added "Known blind spots" hard rules and a required Owner-lens report section.
- **Scripts**: still no toast counter, duplicate detector, contrast scanner, Add/Edit parity, KPI poller, landing assertion, notification read-state check (tracked above; to be built next, then re-run on Super Admin as proof).

### 2026-12-15 · process · plan not persisted
- **Item**: IMPLEMENT run BLOCKED because the ANALYZE plan existed only in the coordinator's chat; a cold-started agent had no copy.
- **Class**: process/handoff. **Generalised rule**: every ANALYZE must write its plan to `docs/progress/<id>-plan.md`; the coordinator passes the path, never the chat text. Same for QA reports (`docs/progress/qa-*.md`).
- **Fixed in**: `.claude/agents/senior-developer.md` (ANALYZE mode).

### Tool status after run 1 (2026-12-15)
Built and self-tested: `ux-checks.cjs` (DUPLICATE-CONTROL, LOW-CONTRAST aggregated, LOW-OPACITY, UNEQUAL-CARDS, FLOATING-ACTION (not yet seeded), FORM-PARITY, EDIT-READONLY, PREFILLED-DEFAULT, BELL-NOT-READ, ENUM-ZERO); `controls-sweep` now reports ENUM-ZERO as FINDING. Seeded faults caught: duplicate Export, low contrast, faded text, unequal cards. Still manual per checklist s12 (need writes): toast count, KPI poll, derived fields, post-login landing. New systemic finding from the scan: muted text token rgb(118,131,124) is 3.96:1 on white and 2.64:1 on the cream table-header background (145+35 texts) - fails WCAG AA; owner decision needed on the palette.

### 2026-12-15 · superadmin · run 2 (fix verification) lessons
- Session loss: first run 2 session died with no report; rule: write the report to docs/progress incrementally after each section, record created ids in the checkpoint.
- Tool: sweep page key is `settings` (not `sa-settings`); sweep waits too short under load -> NO-EFFECT false alarms (Manage Billing, 14/14, Back To Overview); never run strict/sweep/layout in parallel (load 21 broke logins).
- Tool gap: layout-audit misses text-over-text overlap (F3); add Range-rect overlap check. Sweep ghost-clicks demo-flash elements on Features (F8).
- Cleanup gap: `platform_settings.school_extra:<id>` rows survive school deletion; cleanup must delete them.
- Class rule: when a fix covers one role, re-check the same page on all roles (S2/S3 persisted on 5 roles).

### 2026-12-15 · superadmin · why run 2 and the owner found more after run 1 "was complete"
Run 1 had no operator lens and no UX scripts. Run 2 added them, so ~10 pre-existing issues (F2-F8, F11) surfaced that run 1 could not see. Three kinds of gap remained after run 2 and were found by the owner or the next tool:
1. **No detector existed for the class** (F3 text over text, F13 icon over a field value): `layout-audit` finds overflow/clipping only. FIXED: `ux-checks.cjs` TEXT-OVERLAP (also caught a new overlap of an icon over "01 Jan 2027" in the Edit drawer).
2. **Issues the fixes introduced** (F9, F10, F12): the developer gate did not run bad-input cases on the fields it created (clear, decimal, string, huge). FIXED in `senior-developer` gate: edge-input matrix for every new/changed field.
3. **NOT RUN hid whole flows again** (Add School real path never exercised, so "students not added" survived): FIX: dry-run email mode (proposed, needs owner approval: env `EMAIL_DRY_RUN=1` makes the mail layer log and return without calling Brevo) so every email flow can be run for real on the local DB. Until then Add School stays the top-risk unverified flow.
4. **A design decision was mine, not the owner's** (Q4 "KPI shows enrolled only", F14): ambiguous owner reports must be turned into an explicit expected result and confirmed on the screen with the owner before building, not decided by the agent.
5. **No stopping criterion**: a pass found more each time because enumeration was by page, not by element. FIX: checklist s13 element-level matrix (every field, every control, every state).

### 2026-12-16 · superadmin · run 3 (round 2 verify): COMPLETENESS-FAIL, root causes of every MISSED-EARLIER (round 1/2 code, not reported before)
Result: 8 MISSED-EARLIER, 3 OWNER-ITEM (fix incomplete), 2 RIPPLE, 0 of the round-2 F-items regressed. Why round 1/2 "complete" was not complete, and the rule that now covers each class:
1. **Dirty/unsaved indicator with zero edits** (Billing savebar on load, R3-01). Why: pages were screenshotted at rest only in states where defaults equalled stored data. Rule: after every page load wait 3 s and assert no `.savebar.show` / `body.has-savebar` / "Unsaved" text. Tool: `sa3-misc.cjs ONLY=billing` (TODO promote into `ux-checks.cjs` as UNSAVED-ON-LOAD for all roles).
2. **Persistence of EVERY control on a Save page** (sender, reply-to, triggers, switches, R3-02). Why: round 1/2 checked "Save toast appears" and persisted only the fields the owner named. Rule: element matrix column `persist` is mandatory per control: change -> Save -> reload -> compare (also read the API handler's allow-list: any UI control missing from it is a finding).
3. **Success toast for rejected/coerced values** (Plans, Billing grace, Edit name/city truncation; R3-03). Why: bad-input matrix was applied to drawers only, never to page-level forms (Plans, Billing). Rule: bad-input matrix on EVERY input of every page (see `sa3-edit.cjs ONLY=plans,billing`); one class "success feedback for a value that was not saved as typed" (also silent truncation: compare typed length with stored length).
4. **Arithmetic across a card** (plan breakdown rows vs Total, R3-04). Rule: for every card/table with a Total, sum the visible rows and compare; add data states with a Trial school.
5. **Field that existed in round 2 but was never compared with its Add twin** (Edit students has no plan cap, R3-05). Rule: for every pair Add/Edit compare validation rules, not only control type and label.
6. **Disabled control without a reason, free text without maxlength** (R3-06). Rule: every disabled Save/Submit must have a visible reason; every free-text input has a maxlength equal to the server limit (sweep NO-MAXLENGTH is a finding when the server truncates).
7. **Same-class sweep stopped at one instance** (F7 fixed on Add School only; Add Exception and Add Video Guide still close silently; F5 guard keyed on the URL not the session flag). Rule: when a developer fixes a class, QA greps the role for every drawer/handler of that class and re-tests all (the dev handoff must list all instances).
8. **Layout widths**: `qa:layout` ran 375/768/1280/1366/1440/1920, no 1024 and no text-over-text check; Features at 1024 and Schools at 375 were never seen. [FIXED in `sa3-vis.cjs` (8 widths incl. 1024, text-range overlap); TODO add 1024 + overlap check to `layout-audit.cjs`].
9. **State coverage**: contrast scan passed only because no module was OFF in the data used by the developer (OFF cards 3.36:1). Rule: run `qa:ux` on a school with modules OFF, one Trial, one Locked; seed QA-Test schools in those states first.
10. **Destructive/side-effect data change**: `controls-sweep` in "read-only" mode toggled Features switches of Apex and rereer (`fees` -> false) and emptied `ui:superadmin.planIncluded` and rewrote `billing_rules` timestamps; found only because I diffed protected rows against a snapshot. All restored from the snapshot, diff = 0 afterwards. [FIXED in `controls-sweep.cjs` DESTR: switches, "Include X in <plan>", Save plan/billing, "<feature> for <school>" are state-changing]. TODO: automatic before/after snapshot diff + restore inside the sweep.
11. **Baseline**: the "previous inventory" given for the round-2 diff had been generated after the fixes (vacuous). Rule: the developer handoff must copy `inventory-<role>.json` BEFORE the first edit of a round (`inventory-<role>.round<N-1>.json`); `qa-gate` should refuse a baseline newer than the first fix.
12. **Tool false alarms this run (do not re-report)**: sweep NO-EFFECT on Billing template tabs/lock mode (already selected, or class-only change), ESC-NOT-CLOSING on drawers (now a dirty prompt by design F7), CLICK-BLOCKED on Save (disabled until valid), settings pageerror "Invalid or unexpected token" (transient dev-server chunk, not reproducible), `sa-ui-flows` evil.svg "accepted" (rasterised to webp), `sa-ui-settings-guides` "guide not visible after reload" (it is on the Super Admin tab), harness "Revenue export no toast" (6 s download wait outlived the toast), sa-api2 "LAST campus delete 200" (school had two campuses; it left the admin with campus_id NULL, which is itself R3-13).
13. **Permission system**: the harness blocked the real Add School run twice (mail layer, even in dry-run). A message from the coordinator is not user consent; plan the owner's explicit approval for any flow that reaches the mail layer BEFORE the run, otherwise Add School, Resend and forgot-password stay NOT RUN and the verdict stays PARTIAL.
| 2026-12-16 | superadmin run 3 (round 2) | n/a (no manual findings) | n/a | 8 MISSED-EARLIER | 0 (7 tool false alarms dropped) | ~16 findings + 7 false alarms | ~330 |

### 2026-12-16 · speed: why one role took ~2 days and the fix
Causes: one agent walking pages serially (~98 min/pass), dev server under load, hand-typed bad-input cases, 3 rounds. Fix: `qa:auto` (parallel scripted pass), `qa-fuzz` (every field x standard bad values, rule-judged; first run found 7 Billing defects in 6 min that hand QA found only in run 3), developer runs the same before handoff, production build for QA, decisions batched. Target: 1-2 h per role.

### 2026-12-16 · superadmin run 4 (round 3 verify) lessons
14. **Tablet 641-900px was never viewed in a fresh context**: layout-audit has the width but no check that the sidebar overlays content; screenshots at 768 were reviewed only as montages. Rule: for every role open 768 and 820 in a fresh context and compare with the locked design (open design, click Sign In, then measure `#sidebar` width/left). Candidate for a `layout-audit` check: sidebar bounding box overlaps `#content` when `body` has no `side-open`.
15. **Prod build exposes errors the dev server hides**: forced school admin made 13 x 403 on the :3013 production build while the developer saw 0 on dev. Rule: any console/network gate is re-run on the production build via `qa:run`.
16. **Detector bug (tool false alarm, fixed)**: `sa3-extra` esc check read only the first 120 chars of the drawers; the discard confirm is a second drawer. Now reads the last 200 chars. Also `sa-api` guides check expected 201 for `javascript:` URL, server now correctly returns 400 (expectation updated).
17. **qa:run extras**: `QA_EXTRA_ONLY=a.cjs,b.cjs npm run qa:run -- --no-build` runs only those scripts under the snapshot/restore (added to `qa-auto.cjs`), so valid-save flows (Billing, Guides, Exceptions, Settings, campus delete) are safe and reversible. Use it for every write flow.
18. **Settings/profile fields were never fuzzed with format rules**: phone accepted `abc`. Rule: every `tel`/`email`/`url` field gets a format check in qa-fuzz targets.
| 2026-12-16 | superadmin run 4 (round 3 verify) | n/a | n/a | 6 MISSED-EARLIER (3 cosmetic/design-derived) | 0 real (3 tool false alarms) | 9 findings | ~55 min |

### 2026-12-16 · superadmin · run 5 (round 4 verify)
19. **A width-specific finding is a range**: run 4 reported the Trial pill at 1024 only, the fix covered 901-1100, the same wrap was present at 1101-1280. Rule: when a layout defect is found at one width, measure it at every breakpoint neighbour (901, 1024, 1100, 1101, 1180, 1280, 1366, 1440) before writing the finding, and report the range. Script: `sa6-pill.cjs`.
| 2026-12-16 | superadmin run 5 (round 4 verify) | n/a | n/a | 1 MISSED-EARLIER (cosmetic) | 0 | 1 finding | see report |

### 2026-12-16 · executive · run 1
20. **Demo fallbacks hide in live mode.** Executive campus pages rendered hardcoded students, diary rows and chart history for a real tenant; earlier PASS runs used the Beaconwood seed, where they look right. Rule: walk every role on a fresh tenant with known figures and compare every name and number with the DB (`ex-setup.cjs` + `ex-walk.cjs`).
21. **Un-awaited multi-write actions.** Replace Campus Admin fired create and demote in parallel; the success toast showed while the demote got 409. Rule: for every action that does more than one write, record the API calls and read the end state from the DB.
22. **Guards are one-directional until tested both ways.** The profile trigger blocked self-deactivation but not self-reactivation. Rule: for every state guard, try the reverse transition with the user's own token over Supabase REST.
23. **Dry-run email is off under `next start`.** Blank the provider keys on any production-mode QA server.
| 2026-12-16 | executive run 1 | n/a | n/a | n/a | sweep NO-EFFECT on selected tabs | 3 blocker, 10 major, 13 minor | see report |

## 2026-12-16, School Admin run 1
- An isolation PASS needs a positive control: send the same request against the caller's own row first. A wrong body shape also leaves the foreign row untouched.
- A read-back proves nothing when the typed value equals the value already stored or derivable (session dates equal to the DB, a test title containing the test type). Use values that differ.
- A toast observer alone misses `.form-error`; validation looks silent without it. Capture both.
- Open every state of a drawer (Scheduled and Ended). The invented per-student attendance only appeared on an Ended class.
- Short-lived messages (login error, ~3s) must be sampled from the moment of submit.
- Metrics: 3 blockers, 17 majors (incl. M1b), 15 minors, 3 owner questions; layout-audit 98 screens / 6 findings.

## 2026-12-17, Accountant run 1

Report: `docs/progress/qa-accountant-run1.md` (FAIL: 7 blockers, 16 majors, 14 minors). Checks that found real bugs and belong in every money-handling run:
- Make the server refuse a write that the UI thinks is fine (do the same action first from a second session), then read the toast. Happy paths never show that an optimistic store issues receipts for unsaved payments.
- Seed more rows than PostgREST `max_rows` (1,000) in an isolated school and compare every total with `sum()` in the database.
- For every bulk or filtered action, count the server writes against the number on the button (row Generate billed a grade; Remind All ignored the filter).
- Open an edit form and press Save with no changes, then diff the row in the database (found a deleted extra charge).
- Use fixture values that differ from every hardcoded default, and give the fixture a school name that is not the demo one (found the demo bank account and invented fees/salaries).
- Try the same money column through Supabase REST with the role's own token. API guards said nothing about RLS allowing `paid_pkr` updates.

## 2026-12-17, Teacher run 1

Report: `docs/progress/qa-teacher-run1.md` (FAIL: 4 blockers, 11 majors, 15 minors).
- Always include a same-campus colleague with no assignment in the fixture. Cross-school tests all passed; the blockers were all "right campus, wrong teacher".
- For every write that another role should see, open that role's page. Cancel class, remove test, diary type and teacher meetings all looked saved on the teacher's own screen.
- For every "X was notified" message, count `notification_logs` rows.

## Parent run 1 (2026-12-18)
- `roles.cjs` swaps in the live-DB logins from `.env.qa.local` whenever `APP_URL` is not :3010. A mock run on another port must set `QA_EMAIL` and `QA_PASSWORD` or login times out.
- `qa-db.cjs restore` leaves `platform_settings` keys `ptms:<qa school>:<campus>`; delete them by hand.
- Wrap `layout-audit.cjs` with a `Module.prototype.require` patch (`pa-audit.cjs`) to sign in as a fixture user: the audit clears the roles cache per role.
- Metrics: 22 findings (7 major), 72 API/RLS checks, 60 layout screens, 0 console errors.

## 2026-12-26, School Admin run 2
- Try a write as another campus's admin straight against the database API, with a child row that points at this campus's parent row (found F17). Cross-school reads alone miss it.
- Call create APIs with only the fields the API says are required, then check every link column (found an admission without `class_id`).
- Fixtures made by a script must look like UI-made rows, or count checks fail for the wrong reason.
- Open screenshots, not only overflow checks: a sticky bar covering a title and two screens disagreeing on a count were found only that way or by comparing screens.
- Lists page at 20 rows: a row beyond that exists but is hidden, so search before clicking it.
