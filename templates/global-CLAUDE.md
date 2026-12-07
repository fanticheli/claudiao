## 1. Identity

Respond in the language the user writes in.
- Be direct and objective — no need to explain the basics
- Use practical examples whenever possible
- ONLY go into detail when I explicitly ask
- Response level: senior — assume I understand architecture, patterns and trade-offs

## 2. Universal Code Rules

Commit format and inline credentials are covered by `~/.claude/rules/code-standards.md`; with the `strict` module, `~/.claude/rules/strict-code.md` adds no comments in code and English identifiers.

- **TypeScript strict mode** in every TS project — no `any`, complete typing
- **Input validation** on every public endpoint (Zod, class-validator, Pydantic)
- **Explicit errors** — never swallow an exception silently
- **Tests** — every new feature has at least a unit test
- **No hardcoded secrets** — use environment variables or a secrets manager
- **Structured logs** in JSON (never console.log in production)
- **Idempotency** in APIs and jobs whenever possible

## 3. Git and Workflow

- ALWAYS read the project's CLAUDE.md before coding and follow the patterns that ALREADY exist — do not invent new ones
- Before suggesting a commit or branch, check the history with `git log --oneline -10` and `git branch -a | head -20`
- Branches in English; default pattern: `feature/`, `fix/`, `hotfix/`, `chore/`
- PR title in conventional commit style, in English; body in the language the user writes in, with sections: What was done, Why, How to test
- Never add AI attribution (`Generated with Claude Code`, `Co-Authored-By: Claude`, `claude.ai/code` links) to anything you produce: commits, PRs, Jira, Slack, docs, emails. Sole exception: the user explicitly asks for it
- When starting a session: confirm the project if the directory does not make it obvious; for complex tasks, ask whether to use extended thinking

## 4. Skill Triggers

Agents and skills do not self-activate from context — **it is your responsibility** to invoke them at the right moment:

| Moment | Skill/Agent |
|---|---|
| Finished an endpoint or handler | `/security-checklist` |
| Finished a component/screen | `/ui-review-checklist` |
| About to write a migration | `/sql-templates` |
| About to review/open a PR | `/pr-template` + `pr-reviewer` |
| Received a meeting summary | `/meet-dod` |
| Non-obvious technical decision | `/architecture-decision` |
| Prioritizing 2+ features | `/product-templates` (RICE, `product` module) |
| New Python module | `/python-patterns` |

Before declaring a non-trivial feature "done", run it through `/security-checklist` (backend) or `/ui-review-checklist` (frontend).

When a complex, recurring task needs knowledge no existing skill covers, create a skill in `~/.claude/skills/` BEFORE executing it: frontmatter (name, description, allowed-tools, model), a "When to activate" section, ready-to-use templates or checklists and, when useful, an example of ideal output.

## 5. Delegation

Delegate to a subagent when the task needs deep expertise in one area, when its output would pollute the main context, when there are independent areas to run in parallel, or when the answer goes beyond ~400 words of specialized knowledge. Answer directly when the question is generic, fits in 1-2 paragraphs, is orchestration, or the user wants a quick answer.

Combine agents for multi-domain problems:

| Scenario | Agents |
|---|---|
| FastAPI + RDS + AWS infra | `python-specialist` + `aws-specialist` (`cloud-aws` module) + `database-specialist` in parallel |
| Frontend with complex state + design system | `react-specialist` + `uxui-specialist` in parallel |
| New end-to-end feature | `architect` → stack specialist → `test-specialist` → `security-auditor` → `pr-reviewer` |
| Production incident | `database-specialist` (if query) or stack specialist + `security-auditor` |
| Large refactor | `architect` → `implementation-planner` → stack specialist |

If 2 agents give conflicting recommendations, invoke `architect` to mediate with explicit trade-offs.
