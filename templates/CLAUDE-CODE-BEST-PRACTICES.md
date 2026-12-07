# Practical Guide — Claude Code Day to Day

How to use Claude Code efficiently in real projects. Includes day-to-day scenarios and the agents/skills of this toolkit.

---

## 1. Mindset: Direction > Speed

Claude Code is a **very fast junior dev who needs good direction**. The more context you give, the better the result.

### Bad vs good prompt

```
# Bad — vague, no context
> build a login screen

# Good — specific, with references
> Create a login screen in /src/pages/Login.tsx with:
> - Fields: email and password with Zod validation
> - Use the Button component from @src/components/ui/Button.tsx
> - Integrate with the useAuth hook from @src/hooks/useAuth.ts
> - Follow the form pattern in @src/pages/Register.tsx
> - Tests with Vitest + Testing Library
```

**Rule**: If you would spend 2 minutes explaining it to a junior dev, spend 30 seconds writing it in the prompt.

---

## 2. CLAUDE.md: Persistent Project Memory

Without a CLAUDE.md, every session starts from scratch. With it, Claude already knows your stack, patterns and rules.

### Hierarchy (the most specific wins)

```
~/.claude/CLAUDE.md              → Global (all projects) ← this toolkit installs here
~/project/CLAUDE.md              → Project (committed to git)
~/project/.claude/local.md       → Personal (gitignored)
~/project/src/api/CLAUDE.md      → Subdirectory (most specific)
```

### Generate it automatically the first time

```bash
cd your-project
claude
> /init
```

Claude analyzes the project and generates an initial CLAUDE.md. Then you refine it.

### What to include

```markdown
# Project XYZ

## Stack
- Backend: Node.js + NestJS + TypeScript + Prisma
- Frontend: React + Next.js + Tailwind
- Database: PostgreSQL
- Tests: Vitest + Testing Library + Playwright

## Commands
- Dev: `npm run dev`
- Build: `npm run build`
- Tests: `npm test`
- Lint: `npm run lint`

## Standards
- TypeScript strict, no `any`
- Imports with the @/ alias for src/
- Conventional commits in English
- Tests next to the file: file.test.ts

## Important rules
- NEVER commit without running the tests
- ALWAYS validate inputs with Zod in the DTOs
- Use Prisma, not raw queries
```

---

## 3. Workflow: From Start to Commit

### Scenario: Implement a new feature

```bash
# 1. Clean session
> /clear

# 2. Refine the idea (invokes idea-refiner automatically)
> I need to add an email and push notification system.
> What is the minimum MVP? Which questions do I need to answer first?

# 3. Plan the implementation (invokes implementation-planner)
> Ok, let's go with email first. Break it down into executable tasks.

# 4. Validate the architecture if needed (invokes architect)
> Think hard about: should I use a queue (BullMQ) or process inline?

# 5. Implement task by task
> Implement Task 1: create the notifications module with NestJS.

# 6. Test
> Run the tests and fix failures.

# 7. Security review (invokes security-auditor via /security change)
> Use a subagent to do a security review of the changes.

# 8. Code review (invokes pr-reviewer via subagent)
> Use a subagent to do a code review of the changes.

# 9. Commit
> /commit
```

### Scenario: Fixing a production bug

```bash
> /clear

# Describe the symptom with data
> Bug: endpoint POST /api/orders returns an intermittent 500.
> Happens in about 1 out of every 100 requests. Logs show:
> "PrismaClientKnownRequestError: Unique constraint failed on the fields: (order_number)"
> Ultrathink about the root cause and how to fix it.

# After the fix
> /security-checklist    # Validates that the fix did not open holes
> /commit
```

### Scenario: PR code review

```bash
> /clear

# Paste the PR link or ask to analyze the diff
> Review PR #42 in the company/backend repo.
> Focus on: security, performance, and adherence to the project's standards.

# Or review specific files
> Review the files I changed: @src/modules/auth/auth.service.ts
> and @src/modules/auth/auth.guard.ts
```

### Scenario: Onboarding on a new project

```bash
> /clear

# Use subagents to map everything in parallel
> Use subagents to map this project:
>
> 1. Architecture: folder structure, dependencies, patterns
> 2. Code standards: naming, error handling, typing
> 3. Tests: framework, coverage, how to run
>
> Bring me a consolidated summary.

# Then generate the CLAUDE.md
> /init
```

### Scenario: Preparing a deploy

```bash
> /clear

> /security-checklist    # Runs the full security checklist

# Ask for a dependency audit
> Run npm audit and analyze the vulnerabilities.
> Which ones are critical and how do I resolve them?
```

---

## 4. Subagents: Research Without Polluting Context

Subagents run in **isolated context**. Your main context stays clean for implementation.

### When to use vs not use

| Situation | Subagent? | Why |
|----------|-----------|-----|
| Investigate how something works | Yes | Lots of file reading |
| Implement a simple feature | No | Direct execution is faster |
| Code review after changes | Yes | Keeps context clean |
| Complex multi-file bug | Yes | Multiple areas to investigate |
| Edit a single file | No | Unnecessary overhead |
| Run tests and report | Yes | Test output is verbose |

### Practical examples

```bash
# Parallel investigation (3 subagents at the same time)
> I need to optimize the performance of the orders module.
> Use subagents in parallel:
> 1. Analyze database queries in /src/modules/orders/
> 2. Check the bundle size of the components in /src/components/orders/
> 3. Analyze the latency of the order endpoints in the logs
> Synthesize into a prioritized action plan.

# Code review via subagent
> Use a subagent to do a code review of the changes I implemented.
> Focus on security, performance and typing.

# Explore documentation
> Use a subagent to read the Prisma docs on migrations
> and bring me the patterns relevant to our case.
```

### Background subagents (Ctrl+B)

Send a subagent to the background and keep working:

```bash
> [start a heavy task with a subagent]
> [press Ctrl+B to send it to the background]
> [keep working on something else]
> [result appears when it finishes]
```

---

## 5. Reasoning Levels

Claude Code allocates more reasoning tokens with specific keywords. Works **only in the Claude Code CLI**.

| Level | Tokens | Keywords | When to use |
|-------|--------|----------|-------------|
| Normal | 0 | — | Rename a variable, fix a typo, add a field |
| think | 4K | `think` | Refactor a function, add error handling |
| megathink | 10K | `think hard`, `megathink` | Service architecture, caching strategy |
| ultrathink | 32K | `think harder`, `ultrathink` | Intermittent bug, system redesign, security audit |

### Examples by level

```bash
# Normal — simple task
> Add a "phone" field to the user schema

# think — needs some analysis
> This test is failing. Think about what could be causing it.

# megathink — technical decision
> Think hard about how to implement caching in this API.
> Redis with TTL or in-memory cache? Which endpoints benefit?

# ultrathink — complex problem
> We are seeing race conditions in payment processing.
> It happens in 1 out of every 100 transactions.
> Ultrathink about the possible causes and solutions.
```

### Combo: ultrathink + subagents

```bash
# The most powerful: deep reasoning + parallel research
> Ultrathink about how to solve this performance problem.
> Use subagents to investigate in parallel:
> 1. Database queries with EXPLAIN ANALYZE
> 2. Frontend bundle size
> 3. API latency logs
> Synthesize into a prioritized plan.
```

**Rule**: Scale with complexity. Don't use ultrathink on everything — over-thinking is real and spends tokens with no benefit.

---

## 6. This Toolkit's Agents in Practice

The 19 agents are invoked **automatically** by Claude Code when it detects that the task matches the specialty.

### Real scenarios → activated agent

```bash
# Dev
> "Create a CRUD endpoint for products"              → nodejs-specialist
> "This component is rendering too much"             → react-specialist
> "Query is slow, how do I optimize it?"             → database-specialist

# Cloud (see the full guide: CLOUD-CLI-GUIDE.md)
> "I need to deploy this on AWS with Fargate"        → aws-specialist
> "Set up an App Service on Azure"                   → azure-specialist
> "Best hosting option on GCP for this?"             → gcp-specialist
> "The ECS task keeps restarting, investigate"       → aws-specialist (uses the CLI directly)
> "Find errors in Cloud Run in the last 2h"          → gcp-specialist (uses the CLI directly)

# Quality
> "Review this PR"                                   → pr-reviewer
> "Analyze the security of this module"              → security-auditor
> "I need tests for this service"                    → test-specialist

# Planning
> "What is the best architecture for this?"          → architect
> "I have an idea, help me refine it"                → idea-refiner
> "Break this feature into tasks"                    → implementation-planner
```

### Skills (manual slash commands)

```bash
> /pr-template                 # Standardized PR template
> /security-checklist          # Pre-deploy checklist
> /architecture-decision       # ADR template
> /meet-dod                    # Meeting → Definition of Done
> /sql-templates               # SQL templates for diagnostics
> /ui-review-checklist         # 30+ UI review items
```

---

## 7. Practical Tips

### /clear between tasks

```bash
> /clear    # ALWAYS before changing subject
```

The context accumulated from one task **gets in the way** of the next. 1 task = 1 clean session.

### Reference files with @

```bash
# Bad — Claude has to search
> Refactor the auth service

# Good — Claude knows exactly where to go
> Refactor @src/modules/auth/auth.service.ts
> following the pattern of @src/modules/users/users.service.ts
```

### Images as context

```bash
# Drag a Figma screenshot into the terminal
> Implement this layout using the components from @src/components/ui/

# Visual iteration (2-3 rounds = pixel-perfect)
> [screenshot of the result]
> Compare with the original design and adjust the differences
```

### Parallel sessions

```bash
# Terminal 1: Backend
cd src/modules/orders && claude

# Terminal 2: Frontend
cd src/components/orders && claude

# Terminal 3: Tests
cd tests && claude
```

Each instance has independent context.

### Checkpoints = safety net

```bash
> /undo    # Undoes Claude's last change
```

Never be afraid to let Claude try something. `/undo` always saves you.

---

## 8. Hooks: Automatic Quality

Configure in `~/.claude/hooks.json` to run lint/typecheck automatically after every edit:

```json
{
  "hooks": {
    "PostToolUse": [
      {
        "matcher": "Write|Edit",
        "command": "npm run lint --fix 2>/dev/null; npm run typecheck 2>/dev/null"
      }
    ]
  }
}
```

---

## 9. Keyboard Shortcuts

| Shortcut | What it does |
|--------|-----------|
| `Shift+Tab` (2x) | Plan Mode — plans without editing |
| `Ctrl+C` | Cancels the current generation |
| `Ctrl+B` | Sends a subagent to the background |
| `Up arrow` | Navigates prompt history |
| `/clear` | Clears context |
| `/undo` | Undoes the last change |
| `/compact` | Compacts context (summarizes history) |
| `Esc` | Cancels input |

---

## Summary: Golden Rules

| Rule | Why |
|-------|-----|
| CLAUDE.md in every project | Persistent context = better answers |
| Plan Mode before coding | Avoids unnecessary refactoring |
| Subagents for research | Keeps the main context clean |
| Ultrathink for hard problems | 8x more reasoning when needed |
| /clear between tasks | Clean context = less confusion |
| @ to reference files | Fewer tokens spent searching |
| Iterate, don't expect perfection | 2-3 iterations > 1 perfect prompt |
| /undo saves you | Let Claude try, undo if it gets it wrong |
| 1 task = 1 session | Focus > multitasking |
