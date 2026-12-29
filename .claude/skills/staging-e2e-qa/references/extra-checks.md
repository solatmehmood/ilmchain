# Extra checks (added after the skill's own gap analysis, 2026-12-21)

> Where this file differs, `CLAUDE.md` wins: no subscription plans or size limits, grace or read-only mode (rules 15, 16); no forced password change; no SMS; one Export button, CSV only; school/person columns left-aligned (rule 6).

Every line below is a ledger row (`chk:extra-checks:*`). Resolve each as PASS with evidence, FAIL with severity, NA with reason, or NOTRUN with reason.

## X1. Credentials, sessions and identity
- Demo/mock credentials are REJECTED on staging and must not exist in the production DB: `owner@ilmchain.com`/`Ilmchain@2026`, every `@beacons.edu` demo user (`Beacons@2026`), `principal@beacons.edu`, `it@northfield.edu.pk`, `ops@cedarhill.ae`, `imran.malik@family.pk`. The mock data and demo passwords ship in the client bundle: confirm the bundle string search finds them only in unreachable mock code and that login with them fails in Supabase mode.
- Leftover credential files, notes or logs in the repo/working tree/`/tmp` (temporary passwords printed by `create-superadmin.mjs` are shown once; none stored). Super Admin bootstrap password rotated after first use.
- Session lifecycle: access-token expiry + refresh works without a visible logout; idle for hours then act; session from tab A after logout in tab B (all tabs signed out or next call 401 with one message); two devices at once; password change/reset while logged in elsewhere; user deactivated while logged in (next request refused); role changed while logged in.
- Shared-device leakage: log in as user A, log out, log in as user B in the same browser profile: no A data in UI, `localStorage`/`sessionStorage`/IndexedDB cleared (`ilmchain_auth_session_v1`, persisted UI state), no A data in back/forward cache (press Back after logout shows login, not A's page).
- `?next=` and other redirect params cannot go off-site; `?forcePasswordChange=1`, `?open=<id>`, `?tab=` tampering gives no extra access; direct URL guess of every page for every role (Role × page grid from the ledger).
- Account enumeration: login, forgot-password, onboarding resend respond identically for unknown and known e-mails (text and timing within noise).
- E-mail change flow (if any) requires confirmation; duplicate e-mail across schools handled (one auth user per e-mail: how are two schools' staff with the same e-mail treated?).

## X2. E-mail and WhatsApp content (no delivery test; the owner checks the inbox)
- For every `event_type` in `notification_logs` (onboarding, credentials resend, billing status, password reset, fee reminder, complaint reply, notice, PTM, attendance if any): render the template and read subject + body: links point at the **staging/production domain, never localhost**, school name/branding correct, credentials in the mail actually log in, no "SMS", no `undefined`/placeholders, Urdu/long names fit, unsubscribe/reply-to sane, From = verified domain.
- One send per action (no duplicates on double-click or retry), correct recipient, failure path: provider error logs `failed` and the UI says so (known gap: Brevo accepts then bounces → `notification_logs` says `sent`). Count sends; stay ≤ 25.
- WhatsApp: `wa.me` links built from phone numbers normalised to +92 without `0`/spaces/dashes; config page validation; nothing auto-sent without confirmation.
- Brevo webhook (`api/webhooks/brevo`): single and batched (array) payloads, bounce/complaint handling, signature/secret.

## X3. AI assistant (`api/mushir`, assistant name per school)
Answers only from the caller's tenant/role scope (try asking for another school's names, other classes' marks, other children, staff salaries as a parent/teacher); prompt-injection text inside stored data (student name, complaint) cannot change behaviour or exfiltrate; no secrets/system prompt leakage; rate/cost limit per user; missing `GEMINI_API_KEY` degrades with a clear message (feature hidden or disabled, not a 500); logs contain no PII beyond need. If the assistant is out of scope for launch, confirm it is disabled in plan features and unreachable by URL/API.

## X4. Client environment matrix
Chromium desktop (primary), Firefox and WebKit via Playwright if installed (else NOTRUN with reason), iPhone 13/14 and Pixel emulation, tablet 768/1024 portrait+landscape, browser zoom 125 % and 150 %, `prefers-reduced-motion`, forced-colors/dark mode (no unreadable text), OS font scaling. **Timezones**: run key date screens with browser `timezoneId` = `UTC`, `America/New_York`, `Asia/Karachi` and around midnight with Playwright `page.clock`; displayed dates/"today"/overdue must not shift (server logic uses PKT; client rendering must agree). Print CSS for challan/receipt/result card/report card; PDF with Urdu text; copy-paste of exported CSV in Excel (UTF-8 BOM, commas in names).

## X5. Plan × feature × role matrix
For each plan in `plan_configs`: school with that plan sees exactly its features; toggle each feature off then on (route + API + sidebar + bell + quick-search + dashboard cards); each `enabled_roles` combination (owner/accountant/parent off); trial / active / locked / suspended / deleted billing states × every role; plan downgrade with existing data above the new `student_limit`; plan "included features" switches (known: saved but not applied — confirm current behaviour and that the UI does not promise otherwise).

## X6. Failure injection (UI must never show fake success)
Playwright `route.abort()`/`fulfill({status:500|503|401|403|429})` on the Supabase host and on each `/api/*` write: error toast with a human message, form stays open with data, no optimistic row left behind after re-sync, no double toast, retry works once the route is restored; slow response (10 s) with double-click; offline then online; token expired mid-save; response with partial JSON.

## X7. Load and concurrency (reads at scale, writes tagged)
Realistic burst: 30 parent sessions + 10 teachers marking attendance + 3 accountants recording payments + 3 admins browsing, 5 minutes, using real logins; record p50/p95/errors per route; no 5xx, no timeouts, no duplicate receipts, DB connection count within pooler limits, Vercel function duration within plan. Ask the owner before > 50 concurrent sessions (hosted plan quotas). Check Supabase plan limits against client size: DB size, rows, auth e-mails/hour, storage, egress, connections; Vercel plan limits (duration, bandwidth, build minutes).

## X8. Supply chain and code hygiene
`npm audit --omit=dev` (report high/critical with reachability), outdated Next.js/React security patches, secret scan of working tree and git history (keys, `.env`, JWTs, `sb_secret_`, `service_role`), `git ls-files | grep -i env`, source maps not public in production, no `console.log` of tokens/PII in server routes, dev/test-only routes (`/design-system`, `/api/ui-state` abuse) reviewed for production exposure, `.env.example` has no real values, license check not required.

## X9. Deployment and operations
- Rollback rehearsal: identify previous good deployment, `vercel rollback`/promote steps written; DB migrations additive so code rollback is safe (state any that are not).
- Env diff staging vs production by NAME only (every key present in both; values differ for URL/keys); `vercel.json` headers/redirects/regions; build from clean checkout of the commit reproduces (no reliance on uncommitted files); deployment protection ON for staging, OFF for production custom domain.
- Branded 404, 500, `global-error`, `not-found`; `<title>` per route; `html lang`; favicon; `robots.txt` noindex on staging, index rules decided for production; sitemap; HTTPS only; HSTS; custom domain DNS, SPF/DKIM/DMARC for the sender domain (owner).
- Supabase: PITR/backups enabled and a restore rehearsal documented; Auth settings (password policy, rate limits, redirect URLs, e-mail confirmation setting, session lifetime); DB region = function region; extensions; no leftover test users.
- First-day runbook: who monitors, where logs are (Vercel + Supabase + Brevo), how to disable a school (Locked), how to reset a user's password, how to restore a deleted school, support contact shown in app.

## X10. Data lifecycle and privacy
Student leave/transfer/delete (soft vs hard; challans/attendance history kept), alumni retention, parent access to passed-out child, school delete → Deleted list → restore → purge (what is really deleted: auth users, storage files, `platform_settings` extras), export completeness and scoping (CSV contains only the caller's tenant/campus), data in logs/backups, student photos private bucket with expiring signed URLs, personal data minimisation in URLs and toasts, children's data access by parents only for own family.

## X11. Content and polish sweep
No lorem ipsum, TODO, `undefined`, `NaN`, `[object Object]`, raw ids (UUIDs shown instead of short refs), English/Urdu mix errors, wrong casing, `&` vs "And" rules, pluralisation (1 student/1 students), empty-state wording, dates/currency formats (PKR with separators, `fdate`), tab titles, tooltips, placeholder vs prefilled, units, truncation of long names with tooltip, consistent terms ("School Owner", "Tests And Exams", "Running costs").

## X12. Change-based regression
`git log <last-tested-commit>..HEAD --stat` and `node scripts/qa-knowledge/dependency-map.cjs --query <file>` for each changed file; every role/page the map lists gets an extra pass even if its ledger row is PASS from an earlier build. Record the tested commit hash in the report header and in `docs/progress/`.

## X13. Skill self-audit before the verdict
1. `node scripts/staging-qa/ledger.cjs init` again (new routes/tables/policies appear as OPEN).
2. Compare counts: pages (`find src/app -name page.tsx`), API methods, `information_schema` tables, `pg_policies`, functions, triggers, buckets, migrations files vs ledger rows: any difference = fix the ledger generator.
3. Pick 10 random PASS rows and re-run their evidence command (the evidence file names it); a stale or irreproducible PASS is reset to OPEN.
4. Ask: which role, page, API, table, flow, width, state, input class, time boundary, failure mode and tenant have I NOT touched? Add rows and run them.
5. `ledger.cjs gate` must return GO or GO WITH CONDITIONS; paste its output in the report.
