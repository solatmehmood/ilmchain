# Docs index — start here

| Read | When |
|---|---|
| `../CLAUDE.md` | binding rules + module status (always) |
| `ARCHITECTURE.md` | how the whole app works: stack, repo map, auth/tenancy/billing, stores, shared shell/kit/CSS/theme, form-error rules, Supabase, API guard |
| `WORKFLOW.md` | how work is done: agents/pipeline, handoff files, port procedure, user decisions, pitfalls, status board |
| `QA_PLAYBOOK.md` | how to verify: logins, scripts, DATA vs GAP rules, flakes, design bugs, regression map |
| `DEPLOYMENT.md` | deploying `web/` to Vercel: root dir, env vars, branches, troubleshooting |
| `KNOWN_ISSUES.md` | open items, traps, stale docs — check before debugging |
| `OPEN_ITEMS_LOG.md` | pending migrations and dated run notes — read before any deploy |
| `modules/<role>.md` | per-role knowledge: every page's buttons → behaviour → file/store function, toasts, intentional diffs, troubleshooting. Roles: super-admin, school-owner, school-admin, accountant, teacher, parent |
| `progress/<role>.md` | per-role handoff log (plan, decisions, status log newest first, next action) |
| `progress/backend.md` | Supabase wiring plan: phases, per-role API/store map, seed-users script |
| `../web/scripts/design-qa/README.md` | exact QA commands per role |
| `../ILMCHAIN_BIBLE.md` | original product/security spec (SkolGrid = Ilmchain) |
| `../MEMORY.md` | older running log |

Debugging rule: read the role's `modules/<role>.md` first, then `KNOWN_ISSUES.md`.
Keeping docs current is part of "done": update the role doc, progress file, `CLAUDE.md`, `MEMORY.md` and the Claude memory notes on every finished module/task.

- `QA_REGRESSION_GUIDE.md`: read before any QA: steps, what connects to what, where each role’s buttons, cases and runners are.
