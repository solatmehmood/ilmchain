### SUPERADMIN-SCHOOLS-001 · PATCH school monthly_fee_pkr above int4 returns 500 with raw Postgres error
- role: superadmin   - page: /super-admin/schools (API PATCH /api/super-admin/schools/[id])   - tags: api|validation
- severity: minor   - status: fixed, awaiting QA (2026-12-15)   - found: 2026-12-15   - verified: -
- preconditions: Supabase mode, QA-Test school.
- steps:
  1. As Super Admin PATCH `/api/super-admin/schools/<id>` body `{"monthly_fee_pkr":1e15}` (also 2147483648, 1e20).
- expected: 400 "monthly_fee_pkr too large" (upper bound).
- actual: 500 `value "1000000000000000" is out of range for type integer` (raw DB error leaked to client).
- evidence: /tmp/claude-1000/s/729105805039/scratchpad/sa/api-run.log
- automation: web/scripts/qa-knowledge/sa-api.cjs (section 3, "fee 1e15")

### SUPERADMIN-SCHOOLS-002 · PATCH accepts unvalidated `features` / `enabled_roles`
- role: superadmin   - page: API PATCH /api/super-admin/schools/[id]   - tags: api|validation
- severity: minor   - status: fixed, awaiting QA (2026-12-15)   - found: 2026-12-15   - verified: -
- steps: PATCH `{"features":{"campuses":"yes","x":{"a":1},"nonexistent_module":true}}`; PATCH `{"enabled_roles":{"group":false,"admin":false,"teacher":false,"accountant":false,"parent":false}}`.
- expected: only known module keys with boolean values; `group` and `admin` roles cannot be disabled (POST /schools forces them on).
- actual: 200; stored verbatim (features replaced, not merged; non-boolean values kept); all roles can be switched off (locks the school out).
- automation: sa-api.cjs section 3

### SUPERADMIN-SCHOOLS-003 · principal_email PATCH does not update the principal's profile/auth email
- role: superadmin   - page: /super-admin/schools edit drawer "Admin email"   - tags: flow|regression
- severity: minor   - status: fixed, awaiting QA (2026-12-15)   - found: 2026-12-15   - verified: -
- steps: PATCH `principal_email` for a school that has a `group` profile; read `profiles.email`.
- expected: login email and drawer value stay in sync (or the field is read-only with a note).
- actual: only `schools.principal_email` changes; the principal still logs in with the old email; billing-status emails go to the new address.
- automation: sa-api.cjs section 3

### SUPERADMIN-SCHOOLS-004 · Save shows "School Details Saved" before the write completes; offline gives success toast then raw "Failed To Fetch"
- role: superadmin   - page: /super-admin/schools edit drawer   - tags: ui|flow
- severity: minor   - status: fixed, awaiting QA (2026-12-15)   - found: 2026-12-15   - verified: -
- steps: open edit drawer, change city, set browser offline, click Save Changes.
- expected: no success toast until PATCH returns 2xx; readable error ("Could not save, check connection").
- actual: toast "School Details Saved … City" then two "Failed To Fetch" toasts; DB unchanged. Online, toast appears ~1-3 s before the DB row changes.
- automation: web/scripts/qa-knowledge/sa-ui-edge.cjs step "offline save"

### SUPERADMIN-SCHOOLS-005 · Taken slug leaves Save enabled
- role: superadmin   - page: edit drawer   - tags: ui|validation
- severity: cosmetic   - status: fixed, awaiting QA (2026-12-15)   - found: 2026-12-15   - verified: -
- steps: edit drawer, slug = `apex-public-school`.
- expected: hint "taken" and Save disabled.
- actual: hint "taken." shown, Save stays enabled (server answers 409).
- automation: sa-ui-edge.cjs "edit validation"

### SUPERADMIN-SCHOOLS-006 · Deleted Schools "Restore" label overflows 6px at 1280/1366
- role: superadmin   - page: /super-admin/deleted   - tags: responsive
- severity: cosmetic   - status: fixed, awaiting QA (2026-12-15)   - found: 2026-12-15   - verified: -
- actual: layout-audit CLIPPED-LABEL `button.btn.btn-sm "Restore" overflows by 6px`.
- automation: `ROLE=superadmin node web/scripts/qa-knowledge/layout-audit.cjs`

### SUPERADMIN-SCHOOLS-ADD-KPI · Total Students never flashes after Add School
- role: superadmin   - page: /super-admin/schools   - tags: ui|flow|regression
- severity: minor   - status: fixed, awaiting QA (2026-12-15)   - found: 2026-12-15   - verified: -
- steps: Supabase mode, add a school with approx. students 500 (use an owner-approved test address), poll the Overview/Schools KPI "Total Students" every 200 ms for 5 s.
- expected: value never changes (enrolled count only; typed figure is an estimate).
- automation: manual (Add emails the principal).

### SUPERADMIN-SCHOOLS-EDIT-SLUG · Edit: slug follows the name until edited, warning, Save persists
- tags: ui|flow   - status: fixed, awaiting QA (2026-12-15)
- steps: Edit drawer, change name; slug follows; edit slug by hand then name again (slug stays); hint "Portal address changes to ilmchain.com/<new>. Existing users must use the new link."; Save; `/<new>/login` works, old slug shows Portal Not Found.
- automation: /tmp scratch ui.cjs (dev run 2026-12-15 PASS for field/hint/DB); login on new slug not run.

### SUPERADMIN-SCHOOLS-ADD-EDIT-ROUNDTRIP · Approx. students Add -> Edit -> reload
- tags: flow|persistence   - status: fixed, awaiting QA (2026-12-15)
- steps: Add with 500; Edit shows 500 plus read-only "Enrolled: N"; change to 600; reload shows 600. PATCH `expected_students` must be an integer 0..1,000,000 (400 otherwise). KPI Total Students always uses the enrolled count.

### SUPERADMIN-SCHOOLS-ADD-PLACEHOLDER · Add School approx. students empty with placeholder "e.g. 800"
- tags: ui   - status: fixed, awaiting QA (2026-12-15)
- expected: empty by default, optional; submit without it works; plan change clamps only a typed number. Approved deviation from the locked design.

### SUPERADMIN-SCHOOLS-ADD-EDIT-PARITY · Edit payment method is a select like Add
- tags: ui   - status: fixed, awaiting QA (2026-12-15)
- expected: select Card / Bank transfer / Invoice (manual); an existing other value is kept as an extra option; empty shows "Not set".

### SUPERADMIN-SCHOOLS-DRAWER-CONTRAST · Drawer header slug legible
- tags: ui|a11y   - status: fixed, awaiting QA (2026-12-15)
- expected: `.d-head p .mono` inherits the header colour (contrast >= 4.5).

### SUPERADMIN-SCHOOLS-PRINCIPAL-EMAIL · Edit school owner email confirm + sync
- tags: flow|security   - status: fixed, awaiting QA (2026-12-15)
- expected: confirmation drawer before save; PATCH updates `schools.principal_email`, the group profile email and the auth user email; no email is sent; dead/null-MX domain 400.

### RUN2 2026-12-15 status update
- Cases above marked "fixed, awaiting QA" were re-run in run 2: status verified (evidence in docs/progress/qa-superadmin-run2.md). Exceptions: see F-numbers there.

### SUPERADMIN-SCHOOLS-OVERLAP (F3) · slug text overlaps plan price at 1024-1440
- tags: ui|layout   - severity: major cosmetic   - status: open   - found: 2026-12-15
- steps: 1440 /super-admin/schools with slug >= 19 chars; expected: no text over text; actual: "ilmchain.com/apex-public-schoolPKR 48,000". Detect with Range-rect overlap per row (layout-audit lacks it).
### SUPERADMIN-SCHOOLS-STUDENTS-CLEAR (F10) · clearing Edit approx students reports saved but keeps old value
- tags: form|regression   - severity: minor   - status: open

### SUPERADMIN-SCHOOLS-SLUG-OVERLAP · Slug never overlaps the Plan price (F3)
- role: superadmin   - page: /super-admin/schools   - tags: ui, layout
- severity: major cosmetic   - status: fixed, awaiting QA (2026-12-15 round 2)   - found: 2026-12-15   - verified: -
- steps: Schools at 1024, 1280, 1366, 1440, 1600, 1920 with a long slug (apex-public-school); compare text bounding boxes.
- expected: no text-over-text; slug wraps inside the school cell.
- regression: row actions still on screen; layout-audit 0 findings.

### SUPERADMIN-ADD-ESC-DISCARD · Add School asks before discarding typed data (F7)
- role: superadmin   - page: /super-admin/schools   - tags: ui, drawer
- severity: minor   - status: fixed, awaiting QA (2026-12-15 round 2)   - found: 2026-12-15   - verified: -
- steps: Open Add School, press Esc untouched; open again, type a name, press Esc; press Esc on the confirm.
- expected: untouched closes silently; dirty shows "Discard unsaved changes?"; Esc on the confirm keeps editing; after any drawer closes focus is on the opener button.
- regression: Edit drawer discard unchanged; other roles drawers still close.

### SUPERADMIN-EDIT-STUDENTS-APPROX · Students (approx.) clear, decimal, range, string (F10, F12, F14)
- role: superadmin   - page: /super-admin/schools   - tags: ui, api
- severity: minor   - status: fixed, awaiting QA (2026-12-15 round 2)   - found: 2026-12-15   - verified: -
- steps: Edit: clear the field and save; type 12.5; type 1000001; PATCH expected_students "5"; Add with 500 then reload.
- expected: clear removes the value (list shows 0, no "approx."); 12.5 and 1000001 show inline "Students (approx.) must be a whole number..."; string -> 400; Add 500 shows "500 approx." in the table and in the Overview Total students (subtitle mentions approx.); Edit shows 500 and "Enrolled: 0".
- regression: enrolled > 0 shows enrolled without "approx.".

### SUPERADMIN-EDIT-ICON-SELECT · Payment select icon does not cover the value (F13) and label parity (F11)
- role: superadmin   - page: /super-admin/schools   - tags: ui
- severity: cosmetic   - status: fixed, awaiting QA (2026-12-15 round 2)   - found: 2026-12-15   - verified: -
- steps: Edit drawer: Payment method; compare Add and Edit labels.
- expected: icon right edge < text start (also 375px); both say "School Owner Email".
- regression: ux-checks TEXT-OVERLAP.

### SUPERADMIN-EDIT-OFFLINE-REVERT · Failed save reverts the local value (F9)
- role: superadmin   - page: /super-admin/schools   - tags: integrity
- severity: minor   - status: fixed, awaiting QA (2026-12-15 round 2)   - found: 2026-12-15   - verified: -
- steps: Edit city, go offline, Save; go online; reopen Edit.
- expected: exactly one error toast; the drawer shows the persisted value.
- regression: online 500 case still reverts.

### SUPERADMIN-ADD-REAL-DRYRUN · Real Add School success path with a .test principal (F15)
- role: superadmin   - page: /super-admin/schools   - tags: e2e, email
- severity: major   - status: fixed, awaiting QA (2026-12-15 round 2)   - found: 2026-12-15   - verified: -
- steps: Add School with principal qa-test-x@ilmchain.test and students 500 on :3011; read DB rows; delete everything after.
- expected: school + profile + auth user + school_extra expectedStudents 500 + notification_logs row queued "dry-run: not sent"; no mail sent.
- regression: real addresses still go to the provider (email-dryrun-check.cjs).

### SUPERADMIN-CREDENTIALS-BOUNCE · Brevo bounce marks the credentials email and offers Resend (SEC-003)
- role: superadmin   - page: /super-admin/schools   - tags: e2e, security
- severity: major   - status: fixed, awaiting QA (2026-12-15 round 2)   - found: 2026-12-15   - verified: -
- steps: Set a QA school credentials log to sent; POST /api/webhooks/brevo without/with wrong secret, delivered, then hard_bounce; open the school drawer; Resend (dry-run recipient only).
- expected: 401 without secret; delivered ignored; bounce -> row failed "Bounced: <reason>"; drawer shows the red banner; Resend only while bounced (409 otherwise), banner clears after.
- regression: never run against real addresses.

### SUPERADMIN-SCHOOLS-EDIT-STUDENTS-CAP · Edit "Students (approx.)" follows the same plan cap as Add
- tags: parity, validation   - severity: minor   - status: fixed, awaiting QA (2026-12-16 round 3)   - found: 2026-12-16 (origin RIPPLE of the O3/F10 fix)
- steps: Edit a Growth school (plan cap 800), set Students (approx.) 99999 and 1000000, Save.
- expected: same behaviour as Add (hint "Max 800 students allowed on Growth plan", value clamped/rejected).
- actual: accepted and stored (list shows "99,999 approx. / 800" with a full over-limit bar); no hint; server only caps `student_limit`, not `expected_students`.
- automation: `sa3-edit.cjs ONLY=edit`

### SUPERADMIN-SCHOOLS-EDIT-DISABLED-SAVE · A disabled Save must say why
- tags: state, feedback   - severity: minor   - status: fixed, awaiting QA (2026-12-16 round 3)   - found: 2026-12-16
- steps: Edit school, clear Name (or type 1 character, which makes the derived slug invalid).
- expected: inline reason next to the field. actual: Save is disabled (aria-disabled) with no message. Also no maxlength on name/city (121/81+ chars accepted, server truncates to 120/80 silently).
- automation: `sa3-edit.cjs ONLY=edit`

### SUPERADMIN-SCHOOLS-MOBILE-STUDENTS-CELL · Plan and Students cells do not touch at 375
- tags: layout, regression   - severity: minor   - status: fixed, awaiting QA (2026-12-16 round 3)   - found: 2026-12-16 (origin RIPPLE of F14 "approx." label)
- steps: Schools at 375x812 with a school whose Students show "122 approx. / 800".
- expected: gap between "PKR 28,000 / month" and the students figure. actual: no gap at 3 digits ("month122 approx."), text overlap at 5 digits.
- automation: `sa3-vis.cjs` (text-range overlap)

## ROUND 3 (2026-12-16) new open cases
### SA-SCH-R3-18 · Brevo webhook batch payload
- status: open · tags: regression, api · `POST /api/webhooks/brevo` with a JSON array returns 400 "Invalid JSON payload." although the handler loops arrays; cause `lib/supabase/apiGuard.ts:62` parseJsonBody null for arrays. Single object works (200 updated 1). Script: `sa3-webhook.cjs` (needs private server with BREVO_WEBHOOK_SECRET).

## ROUND 3 FIX (developer, 2026-12-16): how to re-verify
- Edit students cap (R3-05): Growth school, 801 / 99999 -> footer "Students (801) cannot exceed the 800 student limit set for the Growth plan."; API `expected_students` 801 -> 400, string -> 400; hint "Max 800 students allowed on Growth plan." shown. Add no longer clamps silently (700 stays 700 on plan switch; over cap reported on Create).
- Disabled Save reason (R3-06): empty/whitespace name, 1-char name, empty city, bad email, bad students -> footer note names the reason; maxlength name 120, city 80, address 240, email 254, subdomain 48; API over-limit -> 400 (no truncation).
- Campus delete (R3-13): campus with students -> dialog shows counts, confirm disabled, API 409; staff only -> warning (admins move, others unlinked), admin re-pointed server side, never NULL; last campus still protected.
- Mobile cells (R3-12): 375px Plan badge above the price, Students cell wraps; bounding boxes do not overlap at 99,999 approx.
- Rows keyboard (R3-17): Tab reaches a row (`aria-label="Open <school>"`), Enter/Space open the drawer, Esc returns focus to the row.

## SA-SCH-R4-09 Add School "Number of campuses" opens prefilled 5
- tags: ui, validation, status: verified 2026-12-16 (run 5)
- steps: Add School > Multi-Campus Network. expected: field empty, placeholder `e.g. 5`; submit empty = "Enter the number of campuses, from 1 to 30."; 0, 31, 2.5, -3 = whole-number message; no POST. Regression: `QA_EXTRA_ONLY=sa5-fixes.cjs npm run qa:run` (prod build, DB snapshot/restore).

## SA-SCH-R5-01 "15-Day Trial" status pill wraps to two lines at 1101-1280
- tags: layout, regression   - severity: cosmetic   - status: verified 2026-12-16 (card layout up to 1300, nowrap 1301-1340; no pill wrap or table overflow 1101-1920)   - found: 2026-12-16 (run 5, MISSED-EARLIER: same class as R4-06)
- steps: Schools And Billing with a Trial school at 1101, 1200, 1280. expected: pill on one line, as at 1024 and 1366+. actual: pill 50-56 x 47px (two lines); R4-06 rule covers 901-1100 only; 1366+ is 106 x 24.
- automation: `QA_EXTRA_ONLY=sa6-pill.cjs npm run qa:run -- --no-build`
