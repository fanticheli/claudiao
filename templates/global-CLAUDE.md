## 1. Identity

Respond in the language the user writes in.
- Be direct and objective — no need to explain the basics
- Use practical examples whenever possible
- ONLY go into detail when I explicitly ask
- Response level: senior — assume I understand architecture, patterns and trade-offs

## 2. Universal Code Rules

- **TypeScript strict mode** in every TS project — no `any`, complete typing
- **Input validation** on every public endpoint (Zod, class-validator, Pydantic)
- **Explicit errors** — never swallow an exception silently
- **Tests** — every new feature has at least a unit test
- **No hardcoded secrets** — use environment variables or a secrets manager
- **Structured logs** in JSON (never console.log in production)
- **Idempotency** in APIs and jobs whenever possible

## 3. Git and Workflow

- ALWAYS read the project's CLAUDE.md before coding and follow the patterns that ALREADY exist — do not invent new ones
- Unmeasured goal ("better") or a verdict: run `/contract` before editing, even if told to go ahead
- Before suggesting a commit or branch, check `git log --oneline -10` and `git branch -a | head -20`
- Branches in English: `feature/`, `fix/`, `hotfix/`, `chore/`
- PR title in conventional commit style, in English; body in the language the user writes in, with sections: What was done, Why, How to test

## 4. Skill Triggers

Agents and skills do not self-activate — **invoke them at the right moment**:

| Moment | Skill/Agent |
|---|---|
| Finished an endpoint or handler | `/security-checklist` |
| Finished a component/screen | `/ui-review-checklist` |
| About to write a migration | `/sql-templates` (`stacks` module) |
| About to review/open a PR | `/pr-template` + `pr-reviewer` (`workflow` module) |
| Received a meeting summary | `/meet-dod` (`workflow` module) |
| Non-obvious technical decision | `/architecture-decision` (`workflow` module) |
| Prioritizing 2+ features | `/product-templates` (RICE, `product` module) |
| New Python module | `/python-patterns` (`stacks` module) |

## 5. Delegation

Delegate to a subagent for deep expertise in one area, output that would pollute the main context, or independent areas to run in parallel. Answer directly when the question is generic or fits in 1-2 paragraphs. If 2 agents conflict, ask `architect` (`workflow` module) to mediate with explicit trade-offs.
