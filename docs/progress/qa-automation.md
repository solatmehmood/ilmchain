# QA automation pipeline — progress (started 2026-12-15)

Goal: local app bug-free before production; agents (developer, QA, deployer) run a feature pipeline and a bug pipeline; QA writes reusable cases.

## Phase A (foundation) — status 2026-12-15
Done:
- `.claude/skills/_shared/qa-depth-checklist.md` (mandatory depth procedure), wired into both QA skills (Step 2c) and `senior-qa`.
- `web/scripts/qa-knowledge/_guard.cjs` (refuses production / remote / unapproved Supabase), `controls-sweep.cjs`, `api-matrix.cjs`, `dependency-map.cjs` -> `docs/DEPENDENCY_MAP.md`.
- `docs/qa-cases/` (README, template, per-role folders). QA agent appends cases for every bug found.
- Agents: `senior-qa` (ANALYZE / TRIAGE / TEST-VERIFY, Write/Edit limited to test docs + scripts), `senior-developer` (ANALYZE / IMPLEMENT / FIX), `senior-deployer` (staging only).
Verified: `controls-sweep` runs on accountant `ac-challans` and `ac-defaulters` in mock mode and passes the seeded-fault self-test (dead button -> NO-EFFECT, covered button -> CLICK-BLOCKED; a bug in the menu-effect check that hid every NO-EFFECT was found and fixed this way). Known coverage holes: controls only reachable after a tab/filter click are sometimes "state not reachable" (listed under SKIPPED, ~20 on challans); `api-matrix` runs in mock mode (access-control results are INFO there).
Not verified yet: `api-matrix` in Supabase mode (needs the local Docker DB: `npm run db:start`, `npm run dev:local`), `controls-sweep` on the other 5 roles, `SUBMIT=1` / `DESTRUCTIVE=1` modes.

## Next
1. Phase B: user does ~30 min manual testing of ONE role and writes the bug list (answer key); run `/full-app-e2e-qa` on that role; patch checklist/scripts for every miss.
2. Phase C: sweep all roles; triage with the user; fix via bug pipeline.
3. Phase D: coordinator skills `/feature-pipeline` and `/bug-pipeline` (not built yet).
4. Vercel CLI is not installed: `senior-deployer` reports BLOCKED until `npm i -g vercel`.
