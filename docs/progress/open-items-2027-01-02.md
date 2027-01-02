# Open items run (user: "do all of B and C, E then deploy to staging", 2027-01-02)
Scope: B 5 support history, 6 bounced status, 7 slow fees, 8 Start New Year copy, 9 parent payment proof; C 10-16 tests; E 22 stolen token, 23 inline scripts. Deploy STAGING only (migrations first), never production.
Done before: commit a34a929 on `fix/security-login` (DB gate, CSP v1, school box on /login). Not merged.
Order: gate hole check, then B (branch each from latest work), then E, then C, then deploy.
## Status
- 5 support history: done (commit), check on staging. 6 bounce: already handled (error_message 'Bounced:'), only webhook setup missing (owner). Gate embed hole fixed 7f81851.
- 7 slow fees: PARTLY (client index only; all vouchers still loaded, needed for totals). Figures to compare on staging.
- 8 Start New Year copy: done, counts match locally (rolled back). Migration 202612510001. Staging: apply.
