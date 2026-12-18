# Super Admin re-verify v2 (prod build :3013) 2026-12-18
Load average during run 11-24 (shared box), so timings are inflated. Page loads 2.0-4.2s (v1 0.8-1.7s at low load): SA-14 CANNOT JUDGE, no console/4xx/5xx regressions.
Walk: 9 pages x 1440+375: no NaN/undefined, no overflow, no broken imgs. Only console error: settings ERR_INVALID_URL (stored avatar, see SA-02). Overview 1440 "reqfail" = requests aborted by the post-login navigation (benign).
| ID | Status | Evidence |
|---|---|---|
| SA-01 | FIXED | Add School with .test email: 400, drawer stays open, form-error 'The email domain "ilmchain.test" cannot receive email. Check the address.', no success toast, no row (UI + DB + after reload). Double-click = 1 request. Success path with a real mail domain NOT run (per brief). |
| SA-02 | PARTIAL | UI falls back to initials (screenshot superadmin-v2/settings-1440.png), no overflowing alt text. Stored 500-char truncated avatar_url still in DB, so one console ERR_INVALID_URL per Settings load. Root cause (what truncates) unknown; clear the bad value. Upload size guard (>200KB) not exercised. |
| SA-03 | PARTIAL/KNOWN | Revenue now "Expected Monthly Subscription PKR 93,000 (2 Active/Grace, 2 trial PKR 78,000 not billed)" = DB (apex 48,000 + alnoor 45,000; trials rereer 28,000 + qa-perf 50,000). Still no invoices (KNOWN); copy says "Invoices are not issued yet". |
| SA-04 | FIXED | Export on Revenue: toast "Nothing To Export / Invoices are not issued yet." |
| SA-05 | FIXED (client) | Exact + case-insensitive + trailing-space duplicate name rejected: "Another school already uses this name." Caveats: NEW-A below. Edit duplicate Save stays disabled. |
| SA-06 | FIXED | Rename on Edit leaves slug unchanged (qa-test-v2), DB confirms. |
| SA-07 | FIXED | Growth->Starter 13/16 on (toast lists 3), Starter->Growth back to 16/16; fee 28000->15000->28000. |
| SA-08 | FIXED | Schools table shows contract fee (45,000 / 50,000 / 28,000 / 48,000); trials show "15-Day Trial"/Trial, not "Paid up". Total matches. |
| SA-09 | FIXED | Tagline 241 and 5000 chars: "Plan tagline can be at most 240 characters (now N)", no write. Price/cap messages OK. DB taglines unchanged (3 plans verified). |
| SA-10 | FIXED | Delete reason defaults to "No reason given", request body reason "". |
| SA-11 | CANNOT TEST | Forced-password principal flow: auth/password valid body forbidden. |
| SA-12 | KNOWN | CSV still .zip (schools 5 rows, deleted 0 rows downloaded OK). |
| SA-13 | FIXED | 375px Features: school list hidden (display none), only select shown. |
| SA-14 | CANNOT JUDGE | see load note. |
## Regression checks passed
Login wrong password message; status Locked/Grace/Active changes (confirm text, toast with Undo, DB, persisted on reload); soft delete (No cancels, Yes moves, tenant pill 5->4), restore, permanent delete; schools CSV export; settings name empty/spaces -> toast, phone abc -> message, no writes on invalid saves.
## NEW
- NEW-A (minor): duplicate-name check is client-only. Server route has no name check (grep route.ts: only slug 409), so API/direct calls can create duplicates. Also when Add drawer is opened by `?new=1` and submitted before the schools list loaded (heavy load), the check is skipped (reproduced once, passes after 4s).
- NEW-B (cosmetic): billing status change POSTs billing-status-email to @ilmchain.test addresses on prod build (expected, not delivered; noted only).
## Cleanup / data
Created QA-Test V2 School by service client (3 inserts: school, campus), deleted permanently (200, no orphan campuses). Seed schools unchanged: apex, rereer, qa-perf, qa-alnoor (plan/status/fee verified). Plan taglines, SA profile, billing rules untouched.
Scripts: /tmp/qa-launch/sa/v2/*.cjs. Shots: /tmp/qa-launch/shots/superadmin-v2/.
