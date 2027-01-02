# Open items run (user: "do all of B and C, E then deploy to staging", 2027-01-02)
Scope: B 5 support history, 6 bounced status, 7 slow fees, 8 Start New Year copy, 9 parent payment proof; C 10-16 tests; E 22 stolen token, 23 inline scripts. Deploy STAGING only (migrations first), never production.
Done before: commit a34a929 on `fix/security-login` (DB gate, CSP v1, school box on /login). Not merged.
Order: gate hole check, then B (branch each from latest work), then E, then C, then deploy.
## Status
- 5 support history: done (commit), check on staging. 6 bounce: already handled (error_message 'Bounced:'), only webhook setup missing (owner). Gate embed hole fixed 7f81851.
- 7 slow fees: PARTLY (client index only; all vouchers still loaded, needed for totals). Figures to compare on staging.
- 8 Start New Year copy: done, counts match locally (rolled back). Migration 202612510001. Staging: apply.
- 9 parent proof: done, local e2e 8/8. Migration 202612520001 before code. Next: E (nonce CSP, cookies), then C, deploy.
- 23 inline scripts: done (nonce, force-dynamic, print handlers from opener). 22 stolen token: NOT done: HttpOnly needs server-side sign-in, and then Supabase's per-address sign-in limit sees one Vercel address for all schools (lockout risk). Next: C tests (10-16), then deploy.
- C so far: 13 billing job PASS (due/locked e-mails off by default; prod cron present), 12 activity/installments/print PASS (1Link passed 2027-01-01), 11 campus/replace admin PASS. Onboarding mail already uses layout (prod not updated). Next 10 video, 14 contrast, 15 not-run, 16 walks, deploy.
- 10 video, 14 contrast, 15 (partly), 16 page/tab walk: done locally (release-walk, due-checks ALL PASS). Next: push, merge dev, staging migrations, staging deploy.
- DEPLOYED to staging 2027-01-02 (dev 938ed2a). Staging: preflight OK, sign-in + token gate 5 roles, support login 17/17, proof APIs OK. NOT deployed to production.
- 22 done: HttpOnly sign-in cookies, local httponly.cjs ALL PASS (correction of the earlier 'not done').
- Staging redeployed with HttpOnly: preflight OK, gate 10/10, support login 17/17, proof upload/reject 4/4 (crescent-model, tagged QA-STG).
