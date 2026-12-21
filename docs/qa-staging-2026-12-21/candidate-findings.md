# Candidate findings from reading the code (2026-12-21) — UNVERIFIED until reproduced on staging
Source: `references/business-rules.md` C1–C5. Each becomes FAIL / PASS / owner decision during phase 4b.
| id | Claim | Where | Severity if true |
|---|---|---|---|
| C1 | New-school trial is hard-coded to 15 days; Billing Rules `trialDays` (1–90) and banner text do not follow it | `api/super-admin/schools/route.ts` (`15 * 24 * 60 * 60 * 1000`), `LockoutGate.tsx` | major (setting does nothing) |
| C2 | Grace days, automatic lockout, parent view-only and the 4 billing templates are stored but nothing enforces or sends them; no scheduler exists (`vercel.json` has none) | `api/super-admin/billing-rules`, `SchoolsBillingView.tsx` | major/owner decision (billing automation absent; only Trial expiry is automatic) |
| C3 | `payment_receipt`, `meeting_link`, `absence_alert` events are allowed but never triggered | `api/notify/route.ts`, no caller | owner decision |
| C4 | Trial expires the day after `trial_ends_at`; check wording and PKT boundary | `middleware.ts`, `apiGuard.ts`, `AuthProvider.tsx` | minor |
| C5 | School lockout/deactivation may reach read APIs only after the `apiGuard` cache TTL | `lib/supabase/apiGuard.ts` | minor/major (measure seconds) |
