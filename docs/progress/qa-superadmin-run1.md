# QA run 1: Super Admin (Supabase mode, local Docker DB), 2026-12-15

Verdict: FAIL (open major findings: GUIDES-001, SEC-003). NOT RUN items listed separately below (email-sending flows). Target http://localhost:3011. No source edited, no commit, no email sent (notification_logs stayed at 4 rows, latest 10:42, checked before/after UI flows and email-route probes).

## Real-data proof
- (a) server env (from /proc of the :3011 process): `NEXT_PUBLIC_BACKEND=supabase`, `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321`. All scripts abort unless hosts are 127.0.0.1/localhost.
- (b) mock login `owner@ilmchain.com` / mock password rejected on /login (stays on /login, "Invalid Super Admin email or password.").
- (c) UI Edit drawer change of QA-Test School One city -> `PATCH /api/super-admin/schools/<id>` 200 -> DB row `city='QA-Test Lahore'` (read through service client) -> persisted after reload. UI soft delete / restore / delete forever of QA-Test School Three also verified as DB rows (deleted_at set, cleared, row gone).

## Environment notes
- Local DB at start held only Apex Public School, rereer, 2 super admins and 2 `group` principals. The `.env.qa.local` logins for group/admin/accountant/teacher/parent do not exist (api-matrix login failures = coverage gap, not app bug).
- **QA-Test School One / Two / Three were created by this run, not by the user.** Evidence: (1) my session-start snapshot (`q1.cjs`) listed only Apex and rereer; (2) `sa-setup.cjs` inserted slugs `qa-test-school-one` and `qa-test-school-two` (a pre-existing slug would have failed the insert); (3) their ids are in `ids.json` (created list). Cleanup deleted only ids from that list; final state: `LEFT {"schools":0,"campuses":0,"profiles":0,"qaNamed":0,"qaEmails":0}`, remaining schools Apex Public School and rereer, auth users total 4 (none qa-test-).
- Throwaway users (service client, no email): per-role users in School One, one admin in School Two, 3 SA variants (forced-password, inactive, extra), 1 settings SA. All removed.
- **Pre-existing rows that changed during the run (not by my scripts; values for the coordinator, nothing reverted by me):**
  - `rereer`: `deleted_at` was `2026-12-15T10:42:14.885+00:00` (Deleted page showed reason "Contract ended"); now `null`, `updated_at` 13:50:42 UTC (restored). My scripts never referenced its id. The parallel controls-sweep's sa-deleted step exercised the Restore control (COUNTS sa-deleted exercised 3 of 7; it skipped only the destructive Delete-forever), so it is the probable cause but not proven. To re-delete it use Delete in the UI or set `deleted_at`/`delete_reason` again.
  - `Apex Public School`: content identical to my start snapshot on name, slug, plan Enterprise, status Active, fee 48000, limit null, principal_email, enabled_roles, deleted_at; only `updated_at` = 13:43:26 UTC, which is earlier than my first write (School One edits start 13:51). Not mine. Same for `billing_rules` (13:43:33), `ui:superadmin` (13:40:48).
  - `plan_configs` Growth `updated_at` moved to 13:52:18 UTC by my probe `PATCH /api/super-admin/plans {"tier":"Growth"}` (200); content verified equal before/after (Starter 13:37, Enterprise 13:39 were earlier, not mine). Original Growth `updated_at` unknown (not snapshotted).
  - `platform_settings.video_guides` snapshotted before each guide test and restored with its original `updated_at` (2026-12-14T21:40:17.422Z).

## Section counts (harness artefacts excluded: first-run SA cold login failure, sa-api2 empty-toast login checks (wrong selector), wrong `?id=`/last-campus probes, first ui-flows features/CSV/logo checks (polluted test data / wrong check))
| Section | Script | PASS | FINDING (real) | INFO |
|---|---|---|---|---|
| API: role grid, schools, plans, billing-rules, guides, upload, auth | sa-api.cjs | 216 | 5 (fee overflow x4, guide lost update) | 22 |
| Campuses + IDOR + delete guard | sa-api3.cjs | 5 | 0 | 2 |
| Login flows, forced password, sessions, role bounce | sa-api2.cjs | 50 | 1 (replay shell 200) | 14 |
| Login messages | sa-login-msgs.cjs | 2 | 0 | 10 |
| Replay after signout API + TTL | sa-api3.cjs | 2 | 0 | 1 |
| Email route gates (empty bodies) | sa-email-routes.cjs | 15 | 0 | 1 |
| RLS direct PostgREST (group/admin/parent) | sa-rls.cjs | 36 | 0 | 1 |
| Integrity UI vs DB | sa-integrity.cjs | 21 | 0 | 3 |
| UI write flows (edit, XSS, plan, toggle, delete/restore/forever) | sa-ui-flows.cjs | 19 | 0 | 17 |
| UI edge (validation, Esc, offline, settings, guides) | sa-ui-edge.cjs + sa-ui-settings-guides.cjs | 12 | 1 (offline false-success toast) | ~30 |
| Layout 6 widths x 9 pages (54 screens) | layout-audit.cjs | 52 | 2 (Restore label 6px at 1280 and 1366) | CLIPPED-X INFO 375/768 |
| Controls sweep (user-run, triaged below) | controls-sweep.cjs | n/a | 0 confirmed | 14 lines reviewed |
| API matrix (user-run) | api-matrix.cjs | n/a | 0 (auth/me, signout public by design) | |

Settings profile save: first check was weak (read DB at 2.5 s). Re-tested with polling: `PATCH /api/auth/me` 200, DB `full_name` and `phone` updated after ~2.5 s, fresh browser context shows the new name in topbar and settings: PASS.
UI guide create (https URL) via drawer: toast "Video Guide Added", DB entry created (true UI create, proof (c)); "visible after reload" check failed but the guide is for role Parent while the page opens on the Super Admin tab (unverified harness item), UI Remove not run; DB restored.

## Findings (all in docs/qa-cases/superadmin/*.md)
1. [major] SUPERADMIN-GUIDES-001 concurrent guide POSTs lose 3 of 5 guides (read-modify-write of `video_guides` array). Evidence api-run.log.
2. [major, reported by coordinator, not re-tested] SUPERADMIN-SEC-003 credentials email hard-bounce logged `sent`, no error.
3. [minor] SUPERADMIN-SCHOOLS-001 / PLANS-001 monthly_fee_pkr beyond int4 -> HTTP 500 with raw Postgres message (schools PATCH, plans PATCH). Tier-only plans PATCH returns 200.
4. [minor] SUPERADMIN-SCHOOLS-002 features / enabled_roles stored unvalidated; all roles off locks school out.
5. [minor] SUPERADMIN-SCHOOLS-003 principal_email PATCH leaves principal profile/auth email unchanged.
6. [minor] SUPERADMIN-SCHOOLS-004 optimistic success toast before persistence; offline gives success toast + raw "Failed To Fetch".
7. [minor] SUPERADMIN-LOGIN-001 old cookie renders portal shell up to 45 s after sign-out (API 401 at once).
8. [minor] SUPERADMIN-LOGIN-002 forgot-password response differs for known/unknown accounts (code review; known case NOT RUN).
9. [minor] SUPERADMIN-LOGIN-003 no throttle after 12 wrong passwords; password policy length-only.
10. [cosmetic] OVERVIEW-001/002/003 (chart y-ticks, 100% collected at PKR 0, Starter PKR 0/mo); SCHOOLS-005 taken slug keeps Save enabled; SCHOOLS-006 Restore label 6px overflow; LOGIN-004 deep link not remembered; SEC-001/002 notes; (see OVERVIEW case file).

## Controls sweep triage (user-run log reviewed)
- FALSE-ALARM, verified by me: Overview "Schools And Billing" (navigates to /super-admin/schools when the page-head button is clicked; sweep likely hit a non-navigating twin), Billing "Blur Mode Lockout" / "2 Days Before Due" (already-selected options, class unchanged by design; "On Due Date" toggles), Schools edit drawer "Esc does not close" (by design: dirty drawer opens "Discard Unsaved Changes?" prompt; Esc again closes), "All 1" re-select.
- Unverified: Schools "Active 1" no-effect, Plans "Starter 0 schools" no-effect (may be re-select of current filter).
- INFO: Add/Edit School name/slug/city/address accept 5000 chars client-side; server truncates (name 120, city 80, address 240).
- Sweep skipped destructive controls; I covered Delete / Restore / Delete forever through the UI on QA-Test School Three.

## Detailed results by checklist section
- s0/s1 controls: owned by controls-sweep (enumerated 214, see sweep.log); I exercised Edit drawer (name/slug/city/address/admin email/plan cards/students/logo/roles), feature toggle + Undo, delete popup, Deleted page actions, Settings profile + password card, Guides drawer, cmdk, `/`, Esc, bell. Per-field edge (empty, 5000 chars, XSS, CSV formula, emoji/RTL, bad email, reserved slug, taken slug, -5/99999 students) via UI and API.
- s2 flows (all verified UI -> API -> DB -> reload): edit school, plan change Growth->Starter->Growth (3 plan-locked modules switched off in DB), feature toggle + Undo restore, soft delete -> Deleted -> restore -> delete forever (DB row gone, auth users removed for a school with users via API permanent delete), campus add/edit/delete + last-campus guard, guide create/edit/delete via API, profile name save, password change (old fails, new works), forced password change (see below).
- s3 API: every SA route method: valid, wrong type, missing, boundary (limits, dates, uuid), invalid JSON, array body, double submit, 5x concurrent. 500s only for int overflow (finding 3). Response bodies have no secret patterns (JWT/service key/password) in 34x8 GET responses.
- s4 security: wrong-role matrix for all 34 GET routes with 7 contexts (anon, SA, group, admin, accountant, teacher, parent, other-tenant admin): all super-admin routes 401 anon / 403 non-SA; SA gets 403 on every tenant route. Write attempts by all non-SA roles on schools PATCH/DELETE/restore/POST, plans, billing-rules, guides, campuses: all 401/403, DB unchanged. Cross-school campus IDOR (campusId of school Three through /schools/<One>/campuses) blocked for PATCH and DELETE. PATCH /api/auth/me with role/school_id/is_active ignored. RLS direct reads/writes as group/admin/parent: no cross-tenant rows, no platform_settings/notification_logs, no plan or role escalation (36/36). XSS payloads in name/city/address/guide title/campus name rendered inert on 7 pages + cmdk + drawer (no dialog, no injected node); CSV export neutralises `=cmd|...` with leading `'`; JS/data: guide URLs dropped; uploads: svg/html-as-png/oversize/traversal name/double extension/bad bucket/forged schoolId all rejected or sanitised (UI re-encodes images to webp). Forced password: login lands on settings?forcePasswordChange; deep links /super-admin, /schools, /revenue, /plans bounce back to settings; APIs 403 until changed; after change old password fails and new works.
- Login flow: wrong password and unknown email give identical message; empty -> "Email address is required."; bad format -> "Enter a valid email address."; role mismatch messages (parent on SA login, SA on school login); inactive profile -> generic invalid; cross-tenant login -> generic invalid; nonexistent slug -> "Portal Not Found" card without form; session persists on reload and across tabs; /login redirects a signed-in user; UI logout; back button after logout; anonymous page access 307 for all 6 portals; role portal cross-access bounces; cleared cookies -> login; garbage and forged `ilm_mw_v` cookies get no access. Findings: replay window (7), no throttle (9), deep link target lost.
- s5 telemetry: UI flows run produced no pageerror/unhandledrejection, no dialogs; only the intentional 400 on wrong-password token requests.
- s6 layout: layout-audit 54 screens, screenshots in scratch `sa/shots` (opened overview 1440, deleted 1280, schools 375: fine except items above).
- s8 integrity: Overview schools 4 / campuses 5 / active 3 / grace 0 / locked 0 / students 0 and MRR PKR 104,000 (= 48,000 + 28,000 x 2) match DB; Schools table rows 4 = DB; Deleted rows = DB. Revenue/Overdue figures are synthesised client side (no invoices table): KNOWN, cannot be recomputed from DB.

## NOT RUN (reason)
- Add School (any variant), Add School emails, onboarding / billing-status / credentials email content, billing-status change via drawer/Mark paid/Record payment (each emails the principal): needs approved test address. Forgot Password for a real account and reset-link single-use: same reason (known-account response shape only by code review).
- Billing rules and plan config valid saves: would modify pre-existing platform rows (only invalid input tested; rows verified unchanged).
- Cross-role data propagation (accountant payment -> parent etc.), teacher/admin/parent business flows, cross-tenant reads of populated tenant data: tenants hold no data (0 students) and only throwaway empty tenants exist; RLS and API gates tested instead.
- Soft-deleted tenant users' login (School Two was permanently deleted in the same test); inconclusive: after soft delete an existing admin session got 403 on /api/admin/classes but /api/auth/me still returned the school.
- UI Remove of a guide (player) and Parent-tab visibility check, print views, CSV download of Revenue and Deleted (Schools export checked), slow-3G throttling, a11y pass beyond sweep's A11Y-NONAME (switches without names on Billing).
- typecheck / lint:tokens / production build: no source changed in this run.
- Design parity scripts (strict/overlaydiff2/anim/smoke) belong to the :3010 mock server and were out of scope for this live run.

## Evidence
Scratch dir /tmp/claude-1000/s/729105805039/scratchpad/sa/: results.log, api-run.log, api2-run.log, api3-run.log, ui-flows.log, ui-flows2.log, ui-edge*.log, integrity.log, layout.log, role-route-grid.json, shots/, sweep.log, api.log.

Note: the script list for web/scripts/design-qa/README.md still needs adding by the owner (my append was reverted, write scope).
