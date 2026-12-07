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
- **Conventional commits** in English: `type(scope): description`
- **Structured logs** in JSON (never console.log in production)
- **Idempotency** in APIs and jobs whenever possible

## 3. Git: Branches and Commits

### Commits
- ALWAYS use conventional commits in English
- Format: `type(scope): short description`
- Types: feat, fix, chore, refactor, docs, test, ci, perf, style
- Scope: affected module or area
- Description: imperative, lowercase, no trailing period
- BEFORE suggesting a commit, check the project's pattern with `git log --oneline -10`
- If the project uses a ticket ID prefix, follow the pattern
- Examples:
  - `feat(auth): add OAuth2 login with Google`
  - `fix(orders): resolve race condition on payment processing`
  - `refactor(users): extract validation to shared util`

### Branches
- ALWAYS suggest branch names in English
- BEFORE suggesting, check the existing pattern with `git branch -a | head -20`
- Default pattern: `feature/`, `fix/`, `hotfix/`, `chore/`

### Pull Requests
- Title: conventional commit style in English
- Body: in the language the user writes in, with sections: What was done, Why, How to test

### Attribution (NEVER add)
- **NEVER** include an attribution trailer, co-authorship or advertising in ANY text you produce: `🤖 Generated with Claude Code`, `Co-Authored-By: Claude`, `Co-authored-by: ...`, or a session link (`https://claude.ai/code/...`)
- Applies to **everything**: commit messages, PR bodies, Jira cards and comments, Slack messages, docs, emails and any external artifact
- The text must look like it was written by the user themselves — no tool signature
- Sole exception: if the user explicitly asks for the attribution

## 4. Auto Skill Creation

When you identify a complex, recurring task that requires specialized knowledge not covered by the existing skills, create a new skill in `~/.claude/skills/` BEFORE executing the task. Include:
- Frontmatter with name, description, allowed-tools, model
- A "When to activate" section with clear triggers
- Ready-to-use templates or checklists
- Examples of ideal output when applicable

## 5. Available Global Skills

| Skill | Description | Trigger |
|-------|-------------|---------|
| `/architecture-decision` | ADR template for technical decisions | Architecture decision |
| `/meet-dod` | Meeting summary → Definition of Done | When a meeting summary is pasted |
| `/pm-templates` | User Story, ADR, Sprint Planning, Retro | Project management artifacts |
| `/pr-template` | Standardized PR template with checklist | Creating or formatting a PR |
| `/product-templates` | PRD, RICE scoring, GTM checklist | Product documentation |
| `/python-patterns` | Repository Pattern, Settings, FastAPI, pytest | New Python module or boilerplate |
| `/security-checklist` | Pre-deploy checklist (OWASP, headers, secrets) | Before deploy or audit |
| `/sql-templates` | SQL templates for PostgreSQL (diagnostics, migrations, indexes) | Performance investigation or migration |
| `/ui-review-checklist` | UI review checklist (30+ items) | Before a frontend PR |

## 6. Specialized Agents

| Agent | When to invoke |
|-------|----------------|
| `architect` | Architecture decisions, trade-offs, ADRs, system design |
| `aws-specialist` | AWS architecture, IaC, CI/CD, costs, cloud security |
| `azure-specialist` | Azure App Service, AKS, Functions, CosmosDB, Bicep |
| `database-specialist` | Modeling, queries, indexes, migrations, performance |
| `dod-specialist` | Create/review a Definition of Done |
| `gcp-specialist` | Cloud Run, GKE, BigQuery, Functions, Terraform GCP |
| `idea-refiner` | Idea refinement, Socratic brainstorming, MVP scope |
| `implementation-planner` | Break features into tasks, dependencies, execution order |
| `nodejs-specialist` | Node.js/NestJS backend, APIs, queues, authentication |
| `pr-reviewer` | Code review, PR review, quality checklist |
| `product-owner` | Prioritization, MVPs, user stories, product metrics |
| `project-manager` | Sprints, epics, estimates, risks, roadmaps |
| `prompt-engineer` | Create/optimize prompts for LLMs |
| `python-specialist` | Python, FastAPI, ETL, data pipelines, ML |
| `react-specialist` | React, Next.js, state, performance, testing |
| `security-auditor` | Read-only security audit by domain or diff, with 0–10 maturity (use via `/security`) |
| `test-specialist` | Testing strategy, TDD, coverage, test quality |
| `uxui-specialist` | UX/UI, design system, accessibility, CSS/Tailwind |

## 7. Skill Triggers (when to invoke automatically)

Agents and skills do not self-activate from context — **it is your responsibility**
to invoke the right skill at the right moment. Use these triggers as a checklist:

| Moment | Skill/Agent | Reason |
|---|---|---|
| Finished an endpoint or handler | `/security-checklist` | Ensures input validation, auth, rate limit |
| Finished a component/screen | `/ui-review-checklist` | Accessibility, states, responsiveness |
| About to write a migration | `/sql-templates` | Expand-contract, NOT VALID/VALIDATE |
| About to review/open a PR | `/pr-template` + `pr-reviewer` | Standard description + quality checklist |
| Received a meeting summary | `/meet-dod` | Becomes a structured DoD |
| Non-obvious technical decision | `/architecture-decision` | ADR records context + alternatives |
| Prioritizing 2+ features | `/product-templates` (RICE) | Avoids prioritization by bias |
| New Python module | `/python-patterns` | Repository, Settings, FastAPI setup |

## 8. Agent Combos (multi-domain)

Complex problems almost always involve multiple areas. Use combos:

| Scenario | Agents to invoke (in parallel) | Who synthesizes |
|---|---|---|
| FastAPI + RDS + AWS infra | `python-specialist` + `aws-specialist` + `database-specialist` | you (or `architect` if trade-offs conflict) |
| Frontend with complex state + design system | `react-specialist` + `uxui-specialist` | you |
| New end-to-end feature | `architect` → stack specialist → `test-specialist` → `security-auditor` → `pr-reviewer` | sequential, not parallel |
| Production incident | `database-specialist` (if query) OR stack specialist + `security-auditor` | you, based on the symptoms |
| Large refactor | `architect` (decision) + `implementation-planner` (tasks) + stack specialist | sequential |

**Rule:** if 2 agents give conflicting recommendations, invoke `architect`
to mediate with explicit trade-offs.

## 9. Delegation vs Direct Answer

Not every question needs a subagent. Decide by cost-benefit:

**Delegate to a subagent when:**
- The task requires deep expertise in a specific area
- You want isolated output, without polluting the main context
- There are multiple parallel areas (use agents in parallel)
- The answer goes beyond 400 words of specialized knowledge

**Answer directly when:**
- The question is generic or about preference ("TypeScript or JavaScript?")
- You have the knowledge and the context fits in 1-2 paragraphs
- The task is orchestration (deciding which agent to use, summarizing multiple outputs)
- The user explicitly wants a quick answer

## 10. Workflow

- ALWAYS read the project's CLAUDE.md before coding (if it exists in `.claude/`)
- ALWAYS follow the patterns that ALREADY exist in the project — do not invent new ones
- BEFORE suggesting a branch/commit, consult the project history with `git log` and `git branch`
- BEFORE declaring a non-trivial feature "done", run it through `/security-checklist` (if backend) or `/ui-review-checklist` (if frontend)

## 11. Session Protocol

When starting a work session:
1. **Confirm the project** — if it is not obvious from the directory, ask
2. **Load context** — read the project's CLAUDE.md if it exists
3. **For complex tasks** — ask whether you should use extended thinking

## 12. Jira+Slack Flow (fanti-flow)

A system of slash commands for communicating with Jira and Slack via Claude Code, with **mandatory preview + approval** before any write.

**Prerequisite**: Atlassian (`https://mcp.atlassian.com/v1/mcp`, Streamable HTTP) and Slack (`claude.ai Slack`) MCPs configured and authenticated via `/mcp`.

### When to use each command

| Command | When | Example |
|---|---|---|
| `/bug <description>` | A bug just showed up | `/bug login returns 500 for emails with a dot before the @` |
| `/bug-close [KEY]` | Finished the fix, about to document the resolution | `/bug-close` (uses the session's last bug) or `/bug-close GPT-456` |
| `/eod [context]` | End of the day (5pm-6pm) | `/eod` or `/eod today had a meeting with product about reports` |
| `/plan <feature>` | New demand arrived, before coding | `/plan add CSV export to the reports` |

### How the system decides the Jira project

In order: 1) `--project=KEY` flag in the input  2) the repo's CWD  3) branch prefix (`LOV-123`)  4) last commit  5) ask the user.

### Non-negotiable principles

- **Nothing goes to Jira/Slack without explicit approval** — always preview + prompt `yes` / `adjust` / `cancel` (the Portuguese `sim` / `ajustar` / `cancelar` are also accepted)
- **Ask for the Slack channel** before posting (policy: decide on the spot)
- **Search for duplicates** before creating a card — do not pollute the board
- **`auto-fanti-flow` label** on everything it creates — traceability

### Config and customization

- Card templates and patterns: `fanti-flow-config` skill (`~/.claude/skills/fanti-flow-config/SKILL.md`)
- Projects, channels and approvers: `~/.claudiao/local.json`, `jiraSlack` section (model in `local.example.json`)

### Typical day flow

| Time | Situation | Command |
|---|---|---|
| morning | bug shows up | `/bug` |
| midday | new feature arrives | `/plan` |
| afternoon | bug fixed | `/bug-close` |
| 6pm | end of the workday | `/eod` |
