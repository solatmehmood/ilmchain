# Ilmchain: instructions for ANY coding agent or LLM (tool-neutral)

This file is the entry point for every tool (Claude Code, Antigravity, Command Code, Cursor, Codex, CI). All real knowledge lives in plain markdown and Node scripts in this repo. Tool-specific files (`.claude/skills`, `.claude/agents`) are thin wrappers over the same content: if your tool cannot load them, open the file and follow it as written (ignore the frontmatter).

## Read first (in order)
1. `CLAUDE.md` (project rules, binding for all tools; the name is historical)
2. `docs/README.md` (index), `docs/ARCHITECTURE.md`, `docs/KNOWN_ISSUES.md`
3. `docs/modules/<role>.md` for the role you touch
4. QA work: `.claude/skills/_shared/qa-depth-checklist.md`, `docs/qa-cases/_lessons.md`, `docs/qa-cases/_tester-eye.md`

## Roles (use one at a time; the full prompt is the linked file)
| Role | File to follow | Rule |
|---|---|---|
| Developer | `.claude/agents/senior-developer.md` | Analyse and ask questions first; implement only the approved plan; never commit or deploy |
| QA | `.claude/agents/senior-qa.md` | Never edit app source; ask when unsure; write reusable cases to `docs/qa-cases/` |
| Deployer | `.claude/agents/senior-deployer.md` | Staging only; production only with explicit owner approval |

Pipelines. **Feature**: developer analyses -> owner approves plan -> developer implements and runs its self-QA gate (security, data integrity, operator experience, self-test; fixes defects itself, never defers them to QA) -> hands off directly to QA -> QA verifies independently -> if issues: QA reports to the OWNER first, owner confirms which to fix -> developer fixes -> QA re-verifies (max 3 rounds) -> PASS -> owner GO/NO-GO -> deployer to staging. **Bug**: QA reproduces with the owner's exact steps, finds root cause and impact (`docs/DEPENDENCY_MAP.md`), writes a failing case -> owner confirms -> developer fixes with the same gate -> QA verifies plus regression on impacted modules. Without Claude Code subagents, one model plays each role in turn using the same files and the same stops.

**Safe run:** `npm run qa:run` snapshots the local DB, runs everything on a private production server (:3013), restores and verifies the DB afterwards (`qa:db`). Needs owner approval for the writes in the permission system.

**Speed:** `npm run qa:auto` = parallel scripted pass (inventory, ux, layout, fuzz of every field with bad values); developer runs it before handoff, QA runs it first. Machine-findable defects never reach the owner.

**One-run completeness:** QA's first report must hold ALL findings (`qa:inventory` + `qa:gate` enforce it: no PASS while any row is unfilled or convergence is missing). Developer fixes by class and diffs the inventory. Round 2 finds only RIPPLE; anything else is MISSED-EARLIER = process failure to root-cause.

**Convergence rule:** QA reports one complete list per role: inventory by script first, every lens, then repeat independent passes until two consecutive passes find nothing new; after any fix round re-run the full suite and diff against the previous run.

**Scope rule:** one role at a time. Other roles get only a shared-file regression check; their findings are recorded in `docs/qa-cases/<role>/_carried-over.md` and handled on that role's turn.

## Hard safety rules (apply to every tool)
- Local DB only for QA: app on `http://localhost:3011` (`npm run db:start`, `npm run dev:local`). Never run QA against production/staging hosts. `web/scripts/qa-knowledge/_guard.cjs` enforces this.
- Real email keys are live: never trigger email flows without an owner-approved test address; verify delivery with `npm run qa:email`.
- Dry-run recipients: any address on the reserved `.test` TLD (use `qa-test-...@ilmchain.test`) or any address while `EMAIL_DRY_RUN=1` is NOT sent (status `queued`, provider `dry-run`, the `notification_logs` row is still written; ignored in production). QA runs every email flow with `@ilmchain.test` addresses. Proof: `node web/scripts/qa-knowledge/email-dryrun-check.cjs`.
- Never reseed or change existing data; test data is named `QA-Test ...` and deleted afterwards; snapshot pre-existing rows before and diff after live runs.
- Logins for QA are in `web/.env.qa.local` (git-ignored). Never print or commit credentials or API keys.
- Deploys: local -> staging -> production, each step confirmed by the owner. Do not commit or push unless asked.

## Commands (from `web/`; scripts are plain Node, usable by any tool or CI)
| Command | Purpose |
|---|---|
| `npm run db:start` / `npm run dev:local` | Local Supabase + app on :3011 |
| `APP_URL=http://localhost:3011 QA_ALLOW_SUPABASE=1 ROLE=<role> npm run qa:sweep` | Every control, drawer, form per page (read-only; destructive verbs skipped unless `DESTRUCTIVE=1`) |
| `APP_URL=... QA_ALLOW_SUPABASE=1 npm run qa:api` | API route x role matrix |
| `APP_URL=... QA_ALLOW_SUPABASE=1 ROLE=<role> npm run qa:ux` | Operator-experience scan: duplicates, contrast, opacity, card alignment, Add/Edit parity, bell read state |
| `npm run qa:email -- --minutes=60 --expect=credentials` | Email delivery via provider events (read-only) |
| `ROLE=<role> npm run qa:layout` | Layout at 6 widths |
| `npm run qa:map -- --query <file>` | Impact of changing a file |
| `npm run typecheck`, `npm run lint:tokens`, `NODE_ENV=production npx next build` | Build gates |

## Output contract (so any reviewer can verify your work)
Every QA report lists, per section: what was tried, counts, evidence (command + output line), findings (page, steps, expected, actual, severity), and sections NOT RUN with the reason. No "looks fine" without evidence. A missing section makes the verdict PARTIAL. Update `docs/qa-cases/_lessons.md` at the end of every run.
