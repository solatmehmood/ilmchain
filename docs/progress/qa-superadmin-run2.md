# QA run 2: Super Admin fix verification (Supabase mode, local Docker DB :3011), 2026-12-15

Status: CHECKPOINT 1 written after the first session was killed (results below were observed live before the kill; scripts and screenshots were lost with the scratch dir, so evidence is by recorded output lines, not files). Verdict so far: FAIL (open findings below). No source edited, no commit. notification_logs stayed at 4 rows throughout (no mail sent).

Throwaway data policy: records are prefixed `QA-Test` / `qa-test-`. First session created: schools QA-Test School One/Three (sa-setup), QA-Test R2 School (id 95317888-...), SA users qa-test-sa-r2 / r2f / r2g, school users qa-test-r2f-* / r2n-*; the coordinator deleted all of them (3 schools, 22 users). Nothing of mine should remain; verify with `qa-test` greps.

Real-data proof: server env supabase + 127.0.0.1:54321 (all scripts abort on non-local hosts); mock-only login rejected on /login; UI Edit save produced PATCH 200 and DB row change (name/slug/expected_students read back through the service client).

## Per-item verdicts (original plan items)
| Item | Verdict | Evidence |
|---|---|---|
| S1 landing (forced) | VERIFIED SA + 5 roles | forced SA /login -> /super-admin/settings?forcePasswordChange=1 with no Overview flash; forced group/admin/accountant/teacher/parent each land on `<home>/settings?forcePasswordChange=1`; deep link to home bounces back. Normal SA lands on Overview. After password change forced SA lands on /super-admin, flag false, old password 400, new works |
| S2 settings layout (SA) | VERIFIED SA | cards x=284 w=640 both, Back right edge 924 = card right edge, forced and normal |
| S3 Back/Cancel (SA) | VERIFIED SA | forced: no Back/Cancel, info line "Set a new password to continue."; normal: both navigate to /super-admin (takes ~2.5 s in dev mode; short harness waits report "no effect") |
| S4 one toast | VERIFIED SA | success: exactly 1 toast "Profile Updated Your name, phone and picture are saved."; API 500: exactly 1 error toast, no success; empty name: "Enter Your Full Name" |
| O1 KPI flash | VERIFIED (mocked success) | Add School POST fulfilled by route mock (real create would email, MX blocks .test): Total Students stayed 0 for 9 s with expectedStudents 500 typed; Registered Schools/campus counts moved only because the fake school was never in the DB. Real success path NOT RUN |
| O2 slug follows name | VERIFIED | Edit: rename -> slug follows, hint "Portal address changes to ilmchain.com/<new>", manual slug stops following, taken slug "already taken" + Save aria-disabled, reserved "admin" message; Save persists, /new-slug/login works, old slug "Portal Not Found" |
| O3 Edit students | VERIFIED with caveat | editable, "Enrolled: 0" hint, 500 -> DB extra expectedStudents 500 -> reload shows 500 -> 600 saved. Caveats: see findings F10 (clear field) |
| O4 placeholder | VERIFIED | Add students value "" placeholder "e.g. 800" |
| O5 payment select | VERIFIED | Edit select (Not set/Card/Bank transfer/Invoice (manual)), persists |
| O6 one Export | VERIFIED | Revenue controls: single "Export Report (CSV)" |
| O7 read on close | VERIFIED SA live + 6 roles mock | badge 2 -> open -> close -> 0, no toast, localStorage `ilm:sa-bell-read:<id>` survives reload; mock :3010 all 6 roles pass. Other 5 roles are not persisted across reload (by plan). Live non-SA bell had 0 items in empty tenants |
| O8 legible read | VERIFIED | read notif opacity 1, title weight 500 |
| P1 drawer slug | VERIFIED | view drawer header slug colour rgba(233,248,242,.78) on rgb(15,61,46) = 11.1:1 at 1440 and 375 |
| GUIDES-001 | VERIFIED | sa-api: 5 concurrent creates all persisted, pre-existing intact, setting restored |
| SEC-002 avatar | VERIFIED | javascript:/http:/svg/html/vbscript/empty -> 400; https, png data, null -> 200 |
| SEC-003 | PARTIAL (as developer stated) | MX check: .test, example.com, nonexistent .org -> 400 on PATCH. Bounce webhook NOT built (owner Q8). UI Add with dead domain NOT re-run after kill |
| SCHOOLS-001/PLANS-001 | VERIFIED | fee 1e15/2147483648/1e20/100000001 -> 400 "monthly_fee_pkr is too large."; limits >1,000,000 -> 400; 100,000,000 ok; plans bounds 400; tier-only plans PATCH leaves plan_configs untouched (diff vs snapshot 0) |
| SCHOOLS-002 | VERIFIED | unknown key/non-boolean/array/null/unknown role -> 400; features merged; admin+teacher forced true; group/accountant/parent may be false |
| SCHOOLS-003 | VERIFIED | UI confirm drawer "Change Principal Email?"; school + profile + auth email all changed; no email logged (4 -> 4); principal logged in with new address |
| SCHOOLS-004 | VERIFIED with residual | offline: exactly 1 toast "Could not reach the server. Nothing was saved."; slow PATCH 3 s: toast only after; 500: 1 error toast, reopen shows DB value. Residual F9 |
| LOGIN-001 | VERIFIED | sign-out removes ilm_mw_v; replayed old cookies on document navigation -> 307 /login?next=..; back button -> login; API 401 for replay (auth/me answers 200 with user null by design) |
| LOGIN-002 | VERIFIED unknown account only | unknown email -> 200 {"ok":true,"sent":true}; 3/15min then 429. Known account NOT RUN (would email) |
| LOGIN-003 | VERIFIED | server policy 8-128 + letter + digit (400 text); client messages; no lockout still at GoTrue level (owner dashboard item) |
| LOGIN-004 | VERIFIED | deep link -> /login?next=; lands on remembered page; open-redirect negatives (//evil.com, https://evil.com, /\evil.com, %2F%2F, javascript:, /executive, ../, CRLF) all stay on /super-admin; forced user ignores next |
| SCHOOLS-005 | VERIFIED | taken slug -> Save aria-disabled |
| SCHOOLS-006 | VERIFIED | layout-audit superadmin 54 screens, 0 findings (INFO: scroll tables at 375/768) |
| OVERVIEW-001/002/003 | VERIFIED | "No invoices yet." instead of chart, no "100%" at PKR 0, Starter PKR 15,000/mo from plans. Chart with real invoices NOT RUN (no invoices table). Same class remains on Revenue: F6 |
| EMPTY-WRITE | VERIFIED | empty/whitespace reason: inline "Enter the reason for this exception.", 0 PATCH; valid save 1 toast, persisted (school_extra.graceOverride); unchanged edit closes with no PATCH. Days is a select 3..30 (integer guard moot) |
| A11Y switch names | VERIFIED | role=switch/checkbox inventory on billing, features, plans, schools, overview, edit drawer: 0 unnamed |
| Settings enumerated | VERIFIED | sweep `PAGES=settings`: enumerated 21, exercised 20 (note: the page key is `settings`, `sa-settings` still gives ENUM-ZERO, harness naming) |

## Counts
- sa-api 220 PASS / 1 FINDING (pre-existing anon 400 before 401); sa-api2 55/8; sa-api3 13/3 (all 11 FINDING lines are harness artefacts: old script selectors read empty toasts, campus counts changed by earlier steps; sa-api3 confirms last-campus guard 400); sa-integrity 24/0; sa-rls 36/0; sa-email-routes 15/0 (notification_logs 4 -> 4); sa-login-msgs 2/0.
- ux-checks superadmin: 8 findings (all LOW-CONTRAST), 2 VERIFY (PREFILLED-DEFAULT "number of campuses" shows 5 when multi-campus is chosen).
- controls-sweep superadmin: overview 12/12, revenue 4/5, schools 20/26, plans 57/59, features 8/49 (41 skipped: demo-flash ghosts, F8), billing 30/33, deleted 2/2, settings 20/21; guides run killed by timeout (guides covered manually: tabs, Add Video Guide drawer open only). NO-EFFECT lines (Manage Billing, 14/14 chip, Back To Overview, Edit drawer Save/Esc) re-tested by hand: all work; sweep waits too short under load.
- layout-audit superadmin: 54 screens, 0 findings; my own text-range overlap check found F3.
- typecheck exit 0; lint:tokens OK. Production build NOT RUN this round (dev servers in use).
- Parity scripts (strict/overlaydiff2/anim/smoke on :3010): killed because the machine was overloaded (load 21); NOT RUN this round, developer evidence not independently reproduced.
- Pre-existing rows: snapshot before/after, 0 diffs on schools/plan_configs/platform_settings/profiles/notification_logs (auth last-sign-in of boogyman.work@gmail.com changed at 16:30 UTC: owner activity, not mine).

## FINDINGS FOR OWNER (new/remaining)
F1 [minor, pre-existing, same class as S2/S3, NOT in fix scope] Executive/Admin/Accountant/Teacher/Parent `/settings`: Change Password card is 480 px and Personal Profile 640 px, cards touch with no gap, Executive shows cards at x=284/853/284 (scattered), "Back To Overview" button floats top right and is shown when forced but does nothing (middleware bounces back). Steps: forced user of any school role -> settings -> click Back. Fix owner: developer (shared `ChangePasswordCard`/account views; same wrapper as SA).
F2 [minor, systemic, pre-existing] Muted grey rgb(118,131,124) fails WCAG AA: 3.96:1 on white (173 texts, 9 pages: overview, revenue, schools, plans, features...), 2.64:1 on cream table-header rgb(250,248,243) (43 texts, 5 pages), 3.91:1 on drawer bg (3), 3.82:1 on rgb(252,251,248) (27 incl. Add School drawer hints), 3.63:1 on rgb(247,245,239) (5), 3.47:1 on rgb(243,240,232) (8, tab labels/badges), 3.5:1 on green tint (2); brass-on-amber avatar initials 3.6:1 (5). About 260 texts. One palette decision (`--text-3`/muted in `ilmchain-palette.css`).
F3 [major cosmetic, pre-existing, new detection] Schools table: slug text overlaps the Plan column price at 1024, 1280, 1366, 1440 (slugs of about 19+ chars e.g. apex-public-school, qa-test-school-one: "ilmchain.com/apex-public-schoolPKR 48,000"). Not seen at 1600/1920. layout-audit does not detect text-over-text. The fix diff contains no table rule, so not a regression.
F4 [minor, pre-existing] Bell shows hard-coded notifications "Subscription Payment Received PKR 48,000 collected" and "2-Day Auto Reminder Sent" while Revenue says PKR 0 / No invoices yet (`DesignShell.tsx:143-157`). Contradicts live data; emails are claimed sent but were not.
F5 [minor, pre-existing] Forced-password state: sidebar links and bell stay active but clicking a nav item silently does nothing (no toast); bell shows demo notification count; 12 console 403 errors from data APIs on the forced settings page (all roles).
F6 [cosmetic, new class] Revenue page at zero data still draws fake y-axis ticks 3k/5k/8k/10k, "High: Jul 2026 PKR 0 / Low: Jul 2026 PKR 0", a "Peak High" pill on Jul and 5 "Flat" pills (OVERVIEW-001 fix covered Overview only).
F7 [minor] Add School drawer: Esc with typed data closes silently (no "Discard changes?" as the Edit drawer has). Also focus returns to BODY after any drawer closes (not to the trigger).
F8 [minor] Feature Toggles page flashes demo schools ("Beaconwood Academy", "Northfield Grammar School") for about 100-300 ms during load in Supabase mode; makes sweep skip 41 controls. Demo-data leak class.
F9 [minor residual of SCHOOLS-004] After an OFFLINE failed save, closing and reopening Edit shows the unsaved value (QA-Test Offline City) while DB holds the old one until reload (online 500 case reverts correctly).
F10 [minor] Edit Students (approx.): clearing the field and saving shows "School Details Saved ... Students (approx.)" but the stored value is unchanged (empty is not sent, cannot be cleared); 12.5 silently rounds to 13; server error toast text leaks the field name "Expected_students Must Be A Whole Number From 0 To 1,000,000".
F11 [cosmetic] Add vs Edit label parity: "Principal Email" (Add) vs "Admin Email" (Edit); Add uses plan select, Edit plan cards (likely design).
F12 [minor] `PATCH schools/{id}` accepts `expected_students: "5"` (string coerced, 200, body `{"ok":true,"saved":true}` unlike the school shape).
KNOWN: revenue/overdue figures synthesised client-side; Deleted-tenant sessions still read /api/auth/me.

## Owner-lens
Landing: PASS (SA + 5 roles). Composition: FINDING F1 (other roles), F3. Dead controls: PASS for SA after manual retest (sweep NO-EFFECT = timing); FINDING F1/F5 (forced Back/nav). Toast count: PASS (profile, edit, exception, offline, 500). Live KPI: PASS (mocked success; real Add NOT RUN). Add->Edit round trip: PASS with F10. Derived fields: PASS. Add/Edit parity: PASS (select, placeholder) with F11. Duplicates: PASS (one Export). Read state: PASS (F4 content truth). Contrast: FINDING F2 (P1 itself fixed).

## Owner's 17 items (`web/issues/super admin/suoer_admin`) status
S1 FIXED, S2 FIXED (SA only; F1 other roles), S3 FIXED (SA only), S4 FIXED (SA; Executive still 2 toasts, owner Q), O1 FIXED (mock-verified), O2 FIXED, O3 FIXED, O4 FIXED, O5 FIXED, O6 FIXED, O7 FIXED, O8 FIXED, P1 FIXED (11.1:1). The three screenshots map to S2, O8, P1. Items counted 17 by the earlier lesson file; all 13 distinct reproductions are fixed.

## NOT RUN
Add School real success (MX rejects .test, real address would email), Add dead-domain UI re-run, forgot-password known account, billing-status/credentials emails, Brevo bounce (Q8), strict/overlaydiff2/anim/smoke on mock, production build, controls-sweep guides page, other-role live bell with data (tenants empty), email-check (no mail sent).

## Open owner questions
Q8 migration option for bounce status (a: add `bounced` to CHECK, b: mark `failed` with "Bounced:" text); Executive double toast (own "Account settings saved." + provider toast); production Supabase dashboard (password min 8 + letters/digits, sign-in rate limit, optional captcha; reset-password page bypasses server policy); apply S2/S3 fix to the other 5 roles (F1); palette decision for F2.

Verdict: FAIL (open findings F1-F3 etc.; none blocks the SA fixes themselves) / PARTIAL for NOT RUN sections.

## Cleanup (end of resumed session)
Fresh check: schools = Apex (updated_at 13:43:26) and rereer (13:50:42) unchanged, deleted_at null; auth users 4, none `qa-test`; notification_logs 4. Two orphan `platform_settings` keys left by my QA schools (`school_extra:3b48ce62-...` School One, `school_extra:95317888-...` R2 School) were deleted by me; Apex/rereer `school_extra` rows untouched. Ids of everything I created are in the table at the top; nothing remains.
