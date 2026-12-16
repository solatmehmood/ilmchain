
## QA status 2026-12-16 (run 5)
Round 4 verified: R4-01..R4-09 PASS as specified. Open: 2 cosmetic (SA-SCH-R5-01 Trial pill wraps at 1101-1280; SA-OV-R5-01 MRR value wraps at 360/375). Report: `docs/progress/qa-superadmin-run5.md`. Next: owner decides on the pill and on the forced-password 403s in accountant/teacher/parent.

## Status 2026-12-16 (closed locally)
Both run-5 cosmetics and the owner's campus/length/students decisions are fixed and verified. Committed `9db932a` on `prod`, deployed to staging. Next: owner tests local and staging (incl. email flows manually); production only after owner says staging is fully tested. Next role reads `docs/KNOWN_ISSUES.md` and `docs/qa-cases/<role>/_carried-over.md` first.
