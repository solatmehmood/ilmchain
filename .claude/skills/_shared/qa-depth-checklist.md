# QA depth checklist (mandatory for full-app-e2e-qa, role-module-qa, senior-qa)

> Where this file differs, `CLAUDE.md` wins: no forced password change; one button named Export, CSV only; no subscription plans or read-only mode; page URL `/owner` replaces `/executive` (API, component and style names keep `executive`); Super Admin has no plans page or `plans`/`billing-rules` API.

Why this file exists: the skills said "test everything" without saying how, so runs stopped at "page rendered + no console error".
This file is the concrete procedure. A page/flow is `PASS` only when every section below was **run** (with output) or marked **N/A + reason**.
Never summarise ("tested OK"). Report counts: `controls 41/41 · flows 6/6 · api 12/12 …`.

## 0. Enumerate first, then test (no sampling)
1. **Controls**: for each page in scope, list every `button, a[href], [data-action], input, select, textarea, [role=tab], [role=switch], th[onclick], tr[onclick]` in `#content`, topbar, sidebar, bnav and every drawer it opens
   (`page.$$eval`). Save as `controls-<page>.json`. Each entry gets a result: clicked/filled → what happened (route, drawer, toast, request, state change) → matches `docs/modules/<role>.md`? Untested control = FAIL.
2. **API routes**: `cd web && find src/app/api -name route.ts` (currently 47). For each route read the exported methods (`GET/POST/PATCH/DELETE`), auth check, role check, tenant scoping, input validation. Build the table `route · method · roles allowed · tenant-scoped? · validated?`. Any route with no auth/role/tenant check in code = finding.
3. **Role × route matrix**: roles = super-admin, group (executive), admin, accountant, teacher, parent, anonymous. For every page route and every API route, request as every role. Expected: own role 200, others redirect/401/403, never 500. Record the full grid.
4. **State inventory** per page: loading, empty, populated, error, long-text, 1 row, 20+ rows (pagination), disabled, read-only.

## 1. Control-level checks (every control from 0.1)
- Click → expected effect (module doc). Click twice fast → no double-submit/duplicate record.
- Form: each field empty / whitespace-only / 1 char / max length +1 / 5000 chars / `<script>alert(1)</script>` / `' OR 1=1 --` / emoji / RTL (Urdu/Arabic) text / leading-trailing spaces / duplicate value / negative / 0 / decimals / 1e9 / past & future dates / invalid email, phone `+92…`, CNIC formats.
  Expected: clean validation message (not a stack, not raw `undefined`/`null`/`NaN`/`[object Object]`), no 500, nothing saved on invalid input, text escaped in display.
- Cancel / Esc / click-outside / browser back mid-form: no partial save, no orphaned overlay, body scroll restored.
- Keyboard: Tab order, Enter submits, Esc closes top overlay only, focus returns to trigger.
- Filters/search/sort/pagination: each filter alone and combined, clear filter, no-result state, page 2+, sort asc/desc, state survives drawer open/close.
- Toast: text + action (Undo/View) per `visual-and-truth-checks.md` truth table; Undo really restores.

## 2. Real flows (end to end, per role, with persistence)
For each business flow (fees/challan → payment → receipt → parent sees balance; attendance mark → parent/admin/executive see it; notice create → audience sees it; PTM request → approve; exam marks → result card; complaint → issue → resolution; staff add → login; school onboarding → school login; plan/billing change → school sees it; payroll run):
1. Perform as the originating role. 2. `page.reload()` → data still there. 3. Check the **API response** and the **DB row** (supabase: query via service client / `supabase/` helpers; mock: store state). 4. Log in as every *other* role that should see it → correct figure/text; and as roles that must NOT see it → absent. 5. Edit → reload → delete (Undo too) → reload → gone everywhere. 6. Numbers reconcile across roles (totals, counts, balances, percentages). 7. Clean up synthetic records.

## 3. API tests (call directly, not only through the UI)
Use `fetch`/`curl` with a real session cookie per role (get via login API as the e2e scripts do). For every route/method from 0.2:
- Happy path: status, JSON shape, no extra fields (password hashes, other-tenant ids, tokens, service keys).
- Missing/extra/wrong-type fields, empty body, invalid JSON, oversized body, unknown ids, malformed uuid → 400/404/422, never 500.
- Auth: no cookie → 401; expired/garbage cookie; other role's cookie → 403.
- Idempotency: same POST twice, concurrent POSTs (`Promise.all` ×5) → no duplicates / consistent result.
- Methods not allowed → 405.
- Pagination/limits/sort params with bad values.
- Response time > 2s = note.

## 4. Security
- **IDOR / tenant isolation**: log in as school A role; take an id from school B (or another campus, or another parent's child) and GET/PATCH/DELETE it through the API and by URL. Expected 403/404 and zero data. Test every `[id]` route and every body that carries `school_id` / `campus_id` / `student_id` / `family_id` (tamper them).
- **Privilege escalation**: change own `role` / `school_id` in body; call super-admin APIs as admin; call accountant payment APIs as parent/teacher.
- **Feature guards**: disable a plan feature, confirm route + API are blocked for that school (and enabled ones still work).
- **Auth flows**: wrong password, lockout/rate limit, `forcePasswordChange` cannot be skipped by URL, signout invalidates cookie (back button / replay old cookie), Forgot Password does not reveal if an email exists, reset link single-use.
- **Output safety**: stored XSS (name/notice/complaint fields rendered in lists, drawers, toasts, CSV export, print views), CSV injection (`=cmd|...` cells), file upload (type, size, double extension, SVG with script, path traversal in name).
- **Secrets**: view-source + network responses + client bundle contain no service-role key, SMTP creds, other tenants' data. `.env` not served.
- **Demo-data leak**: non-Beaconwood tenants show no Beaconwood names/ticker events.

## 5. Telemetry & environment
- Fail on `console.error`, `console.warn` from our code, `pageerror`, `unhandledrejection`, any 4xx/5xx not intentionally provoked, failed asset, `naturalWidth === 0`, hydration warnings, React key warnings.
- Slow/offline: throttle network (Slow 3G) and go offline mid-submit → clear error, no silent loss, retry works.
- Refresh mid-flow, open same page in 2 tabs (edit in one, see other), session expiry mid-action.

## 6. Layout & visual
- `layout-audit.cjs` at 375/768/1024/1440/1920 (+ laptop 1280×720). Open screenshots one by one and describe what you see (clipping, overlap, misaligned columns, truncated text, wrong icon, wrong colour/theme, dark/low-contrast text).
- Print views (result card, challan, receipt) and CSV downloads: content, headers, encoding.

## 7. Accessibility quick pass
Every input has a label; buttons have accessible names; focus ring visible; contrast of text on green/brass; `aria-*` on tabs/drawers; Tab does not escape an open drawer.

## 8. Data integrity & regression
- After each write flow: counts/totals on dashboards of **all** roles updated, no negative or NaN, no duplicates, dates in correct timezone/format (`fdate`), currency formatting.
- Neighbor modules of the changed files (shared kit `kit.tsx`, `DesignShell`, stores, `charts.ts`) on every role: login + render + one action each.
- `npm run typecheck`, `npm run lint:tokens`, production build when asked.

## 9. Output requirements
For each section above print: what was run (script/command), counts (`x/y`), failures with **steps to reproduce · expected · actual · evidence path · severity (blocker/major/minor/cosmetic)**, items marked KNOWN, and `NOT RUN + reason`. If a section is missing from the report the verdict is `PARTIAL`.
Write new reusable checks to `web/scripts/qa-knowledge/` (e.g. `api-matrix.cjs`, `controls-sweep.cjs`) instead of one-off inline code, and list them in `web/scripts/design-qa/README.md`.

## 10. Write-flow protocol (live local DB, real services)
Read-only sweeps are not enough. Every write flow in section 2 MUST also be run for real when the user has approved writes for the session.
- **Preconditions**: server = local Docker Supabase on :3011 (`APP_URL=http://localhost:3011 QA_ALLOW_SUPABASE=1`). Never a remote or production host. Logins for all roles live in `web/.env.qa.local` (git-ignored, local DB only; keys `QA_<ROLE>_EMAIL` / `QA_<ROLE>_PASSWORD`, plus `QA_OTHER_ADMIN*` for cross-tenant tests). `roles.cjs` loads it automatically when `APP_URL` is not the :3010 mock server. Never print passwords in logs, cases or reports; never add prod/staging credentials to that file.
- **Real-data proof (first step of every live run)**: the target must be Supabase mode, never mock. Proof = (a) server env has `NEXT_PUBLIC_BACKEND=supabase` and a `127.0.0.1` Supabase host, (b) the mock-only login (`owner@ilmchain.com` / `Ilmchain@2026`) is rejected unless that user exists in the DB, (c) a record created in the UI exists as a DB row. State this proof at the top of the report; if any part fails, the run is invalid.
- **Login flow (real auth, every role, in order)**: correct login lands on the role home; wrong password and unknown email show the same generic error; empty fields; rate limit / repeated failures; role-to-portal mismatch (a parent on `/login` or on another school's `/<slug>/login`); school slug that does not exist (`TenantNotFoundCard`); inactive profile (`is_active=false`) refused; `must_change_password` forces the change card and cannot be bypassed by URL; after change, old password fails, new works; Forgot Password (generic message, real email arrives, single-use link); signout then back button and replayed old cookie are rejected; session persists across reload; two tabs; expired session redirects to login; deep link while logged out returns to the page after login.
- **Test data**: every created record is named `QA-Test <thing> <n>`. Emails use only addresses the user supplied (`+tag` form). Record every created id in a list; delete exactly that list at the end and report what is left. Never touch pre-existing rows.
- **Real emails**: live keys send real mail. Count emails sent; keep under 10 per run; ask before more. Exception: recipients on `@ilmchain.test` (or any address while `EMAIL_DRY_RUN=1`) are dry-run: nothing is sent, the `notification_logs` row is `queued` with "dry-run: not sent". This dry-run is OFF when `NODE_ENV=production` (`next start`): a production-mode QA server must run with `BREVO_API_KEY=` and `RESEND_API_KEY=` blank (`qa-run.cjs` does this); rows are then `queued` with provider `unconfigured`. Use `qa-test-...@ilmchain.test` for ALL email flows (Add School, resend, forgot password) and assert the log row.
- **Email verification (mandatory after any email-sending flow)**: `notification_logs.status=sent` only means the provider API accepted the request. Run `node web/scripts/qa-knowledge/email-check.cjs --minutes=<window> --expect=<event types the flow must send>` (read-only, sends nothing): every logged email must show a Brevo `delivered` event; a bounce, missing event or missing expected email is a FINDING. Also read the rendered subject/body from the template for wording (no SMS), working login link, credentials that log in. Known gap: the app logs `sent` and shows no error to the user when an address hard-bounces.
- Email delivery check above: only when the owner asks (no delivery tests).
- **Per flow, record**: request + status + body, DB row, UI list, reload, other-role view, then undo/delete, reload, gone everywhere.
- **Super Admin flows (all mandatory)**: add school (all plan/role/slug variants, duplicate slug, bad email) -> list, Plans, Billing, Revenue, Overview counts, reload; edit; suspend/resume; delete/restore (Deleted page); plan change + feature toggles -> school's own roles see/lose the feature; onboarding email + billing-status email content (no SMS wording, working link and credentials); school admin first login + forced password change; settings/change password; guides; exports.
- **Cross-role**: log in as the new school's admin (and every role created for it): sees only own school; guess other school ids on every `[id]` route and URL; one role's session against other roles' APIs (both directions).
- **Output safety on live data**: school name / admin name set to an XSS payload and a CSV-formula payload; check list, drawer, toast, bell, search, exports, emails, print views.
- **Uploads**: logo/file upload with wrong type, oversize, double extension, SVG with script, path-traversal name.
- **Integrity**: recompute Overview / Revenue / Billing totals from the DB rows and compare to the screen; counts and sums must match after every write.
- **Gap rule**: if the user supplied manual findings (`docs/qa-cases/<role>/manual-findings.md`), each item must be marked CAUGHT / MISSED / FALSE-ALARM, and every MISSED item must produce a fix to a script, this checklist or a case file in the same task.

## 11. Learning loop
Before testing read `docs/qa-cases/_lessons.md` and apply its generalised rules. After the run append lessons and a metrics row. A rule that came from a human finding must become a deterministic check (script) where possible, otherwise a numbered item here.

## 12. Operator-experience checks (learned from the owner's manual testing; mandatory on every page)
Read `docs/qa-cases/_tester-eye.md`. Security/API depth does not replace these; the owner finds these first.
1. Post-login landing per profile state (normal, `must_change_password`).
2. Every route enumerated; `enumerated 0` is a tool failure, never a pass. Settings/profile pages included.
3. Exactly one toast per action; read the text for contradictions.
4. Create flows: poll KPI cards and lists every 200 ms from click to +5 s; flag values that change then revert.
5. Add -> Edit round trip: every field typed in Add must appear in Edit/list with the same value; every field must be editable unless documented.
6. Derived fields (name -> slug/sub-domain): change the source, check the dependent.
7. Add vs Edit form parity per entity: control type, label, placeholder, default, editable.
8. Duplicate controls (same label/icon/action twice in one view).
9. Read/unread: open notifications -> marked read; read state keeps text legible (opacity >= 0.7, no blur).
10. Contrast >= 4.5:1 (3:1 large) for all text on its effective background, incl. headers on coloured backgrounds. LOOK at screenshots of every drawer/card.
11. Composition: sibling cards same width and left edge; action buttons next to the content they act on; nothing floating or orphaned.
12. A human-style first-use walk of each role (login -> each page -> each primary action) before the deterministic sweeps, writing down anything that feels unfinished.

## 13. Element-level matrix (stopping criterion: coverage is counted per element, not per page)
For every drawer/form/page the report must contain a table with ONE ROW PER FIELD and ONE PER CONTROL and these columns, each filled or N/A with reason: label, control type, placeholder vs prefilled value, icon position vs text (no overlap), required marker, maxlength/range, bad inputs tried (empty, whitespace, decimal, negative, huge, text in number, 1 char, script payload), error text quality (friendly, no raw field names), disabled/read-only state and why, Add vs Edit parity, persisted after save+reload, shown in list/KPI/export, focus order, mobile 375 rendering. Also a table of every visible number on the page with its source (DB column, computation) and whether it matches the DB. Run `qa:ux` (includes TEXT-OVERLAP) and look at every screenshot. A page is not done until every row exists; the report states total rows and rows filled. When the owner's expectation is ambiguous, restate it as an explicit expected result and confirm it with the owner before judging or building.

The section 13 matrix is now generated, not hand-written: `qa:inventory` produces the rows, `qa:gate` enforces that every row is filled and convergence reached. Round 1 must be complete; round 2 may add only RIPPLE findings.
