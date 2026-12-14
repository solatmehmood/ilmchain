# Skills Index

Update this file whenever a skill is added, renamed or removed.

## Invocable skills (`.claude/skills/<name>/SKILL.md`)

| Skill | Purpose |
|---|---|
| `role-module-qa` | Reads CLAUDE.md + docs, proposes roles/modules, asks which to test, then deep E2E + side-effect regression on the chosen scope |
| `full-app-e2e-qa` | Whole-app E2E + regression sweep: all roles, tenant/campus isolation, reload persistence, telemetry, layout |

## Shared knowledge (loaded by both QA skills)

| File | Purpose |
|---|---|
| `.claude/skills/_shared/app-knowledge.md` | Condensed app map: roles, logins, routes, API, access matrix, UI, persistence, known non-bugs, regression map. Keep current when app changes |

| `docs/qa-specs/<role>/*.json` + `web/scripts/qa-knowledge/snapshot.cjs` | Per-page UI baselines (every button/link/input: label, class, icon, attrs, computed style) and the diff tool. Re-baseline with `UPDATE=1` only after approved UI changes |
| `.claude/skills/_shared/visual-and-truth-checks.md` | Mandatory visual, success-message, new-tenant and after-fix checks used by both QA skills |
| `web/scripts/qa-knowledge/layout-audit.cjs` | Finds clipped tables/labels, zigzag columns, icon/text overlap, crowded chart labels at six widths |

## Reference skill docs (`skills/*.md`, read manually)

| File | Purpose |
|---|---|
| `skills/design-auditor.md` | Senior UI/UX design audit workflow |
| `skills/domain-workflows.md` | Domain workflows blueprint |
| `skills/frontend-developer.md` | Frontend engineering and coding standards |
| `skills/qa-and-regression.md` | QA and regression standards, mandatory test scenarios |
| `skills/qa-module.md` | Module-level QA audit workflow |
| `skills/ui-design-standards.md` | UI design standards, core aesthetic |

## Agents (`.claude/agents/`)

| Agent | Purpose |
|---|---|
| `senior-developer` | Ports locked designs into `web/`, fixes QA GAPs |
| `senior-qa` | Verifies ports against locked design, read-only |
