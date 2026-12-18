# Super Admin QA report (market launch) 2026-12-18
Env: prod build :3013 for walk/validation; private dev server :3014 (same local DB, stopped) for Add School because prod build ignores dry-run (see SA-01).
## Coverage
Pages 9/9 at 1440+375 (telemetry, overflow, screenshots in /tmp/qa-launch/shots/superadmin). Login + wrong password OK. Flows: Add School x7 (Growth/Starter/Enterprise multi 3, dup slug, reserved slug, bad email, XSS name, 5000 chars), edit+plan change Starter/Enterprise/Growth, status Locked/Grace/Active (+DB + dry-run notification_logs), feature toggles+reload+undo, disable-all cancel, soft delete/restore/permanent delete, principal login isolation + lock/delete/restore enforcement, plans/settings/billing/guides/exception bad-input, exports x3, unauth API sweep (all super-admin routes 401), principal on SA APIs 403.
## Findings
| ID | Sev | Page | Finding |
|---|---|---|---|
| SA-01 | major (env/launch) | Add School | Production build: `.test` recipient fails MX -> 400 "email domain cannot receive email" AFTER success toast "Created" shown; drawer closed, row flashes then vanishes. Success toast must follow server result. Dry-run ignored in prod by design, so QA cannot create schools on a prod build without real mail. |
| SA-02 | major | Settings | Owner's profile picture stored as truncated 500-char data URL -> broken image (ERR_INVALID_URL console error), alt text overflows avatar. Need fallback on image error + find what truncates to 500 (not found in api/auth/me). Evidence settings-1440.png |
| SA-03 | major | Revenue/Overview | No invoices table: Revenue page always "No invoices yet", Collected 0, export does nothing. Active schools show "Paid up" with no invoice. KNOWN gap; operator cannot see income at launch. |
| SA-04 | major | Revenue | "Export Report (CSV)" with no data: no download, no toast (dead button). |
| SA-05 | minor | Add vs Edit | Add accepts duplicate school name; Edit then blocks Save ("Another school already uses this name") for either school, so plan changes are impossible until rename. Add must reject like Edit. |
| SA-06 | minor | Edit | Renaming school silently re-slugs portal URL (slug follows name); principal login URL changes. Warning hint exists; consider locking slug after creation. |
| SA-07 | minor | Edit/Plan | Downgrade to Starter switches 3 modules off; upgrade back to Growth does not re-enable them (13/16 stayed). Confirm intended. |
| SA-08 | minor | Schools table | Row price shows plan list price (28,000) but contract fee is 45,000 (qa-alnoor) / 50,000 (qa-perf); Overview breakdown uses real fee (45,000). Inconsistent. Trial schools show "Paid up". |
| SA-09 | minor | Plans | 5000-char tagline: no message, saved silently (truncated by maxlength); no toast seen. Plan "Growth 8 schools" counts trials. |
| SA-10 | minor | Delete popup | Optional Reason is pre-selected "Contract ended" and sent silently. |
| SA-11 | minor | Principal first login | 403 on /api/academic-session x8 during forced password change (KNOWN class). |
| SA-12 | cosmetic | Exports | CSVs download as .zip (KNOWN policy); Excel users need to unzip. |
| SA-13 | cosmetic | Features 375 | School select AND school list both rendered (duplicate control, long scroll). Toast/title-case mangles XSS names ("Onerror") display only. |
| SA-14 | info | Perf | Pages 0.8-1.7s on prod at 5000-student tenant; dev server login hit 25s under machine load 16 (other agents). |
Passed: XSS in school/guide/city rendered inert everywhere (pages, cmdk, csv, toasts); CSV formula guard; lock/force-signout/delete block principal immediately, restore re-opens; principal sees only own school; password never stored in notification_logs (redacted); validation messages on plans/billing/guides/settings/exception.
## Numbers reconciled
Overview MRR (billing schools only) at start 93,000 = DB (apex 48,000 + alnoor 45,000) PASS; trials excluded (171,000 with trials per docs). After test creations 212,000 = DB sum Active, Growth 3 schools 101,000 PASS. Total students 5,835 = 693+5000+122 approx+20 PASS. Registered 4, campuses 6 PASS. Revenue/collected 0 (no invoices) = DB (no invoices table).
## Side effects I caused and fixed
Mid-test my validation run saved to real data: SA profile name/phone (restored to Solat Mehmood / 03126805092) and Starter plan tagline (overwritten with a script string; original unknown, restored to supabase/seed.sql text "Single-campus schools getting started with core academics & fees." - owner please verify). Billing rules NOT changed.
## Cleanup
All 7 QA schools + 7 principal users deleted permanently. Left: apex, rereer, qa-perf, qa-alnoor (untouched; alnoor billing/features unchanged). Dev :3014 stopped, tsconfig.json reverted.
## Not run
Principal post-password-change landing (auth/password forbidden); email delivery; Brevo bounce/resend; avatar upload; guide video upload; billing-rules valid save (global setting); plan-feature toggles apply (known not applied).
