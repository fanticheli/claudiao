# claudião

[![npm version](https://img.shields.io/npm/v/claudiao.svg)](https://www.npmjs.com/package/claudiao)
[![CI](https://github.com/fanticheli/claudiao/actions/workflows/ci.yml/badge.svg)](https://github.com/fanticheli/claudiao/actions/workflows/ci.yml)
[![Node.js](https://img.shields.io/node/v/claudiao.svg)](https://nodejs.org)
[![License: MIT](https://img.shields.io/npm/l/claudiao.svg)](https://www.npmjs.com/package/claudiao)

A CLI to install, version and maintain the global configuration of [Claude Code](https://docs.anthropic.com/en/docs/claude-code): agents, skills, slash commands, hooks, rules, statusline and `CLAUDE.md`.

<!-- catalog:start -->
The package ships 20 agents, 14 skills, 5 slash commands and 21 hooks, organized into 15 modules you can turn on and off.
<!-- catalog:end -->

claudião is a setup tool. You run it once (and whenever you want to update), and Claude Code uses the configuration in every project. Nothing keeps running in the background.

## Contents

- [Overview](#overview)
- [Requirements](#requirements)
- [Installation](#installation)
- [Getting started](#getting-started)
- [Concepts](#concepts)
- [Modules](#modules)
- [Command reference](#command-reference)
- [Catalog](#catalog)
- [Configuration](#configuration)
- [How claudião changes `~/.claude`](#how-claudião-changes-claude)
- [Troubleshooting](#troubleshooting)
- [Telemetry](#telemetry)
- [Uninstalling](#uninstalling)
- [Development](#development)
- [License](#license)

## Overview

| Component | Count | Purpose |
|---|---|---|
| Agents | 20 | Specialized subagents that Claude Code calls based on the conversation |
| Skills | 12 | Knowledge and templates invoked as `/name` (checklists, ADR, SQL, PR) |
| Slash commands | 5 | Ready-made flows: Jira and Slack (`/bug`, `/bug-close`, `/eod`, `/plan`) and auditing (`/security`) |
| Hooks | 20 | Scripts Claude Code runs on session events: they remind, validate or block actions |
| Global rules | 1 | Code standards loaded in every session (`~/.claude/rules`) |
| Global `CLAUDE.md` | 1 | Behavior instructions for every project |
| Statusline | 1 | Footer bar with directory, branch, model, context usage and cost |
| Modules | 6 | Group the items above so you can install and turn them off by theme |

It works with any stack. The agents cover Node.js, Python, React, databases, AWS, Azure and GCP, plus review, testing, architecture and product.

Does it help? [BENCHMARK.md](https://github.com/fanticheli/claudiao/blob/main/BENCHMARK.md) runs ten fixed coding tasks with plain Claude Code and with claudiao (Sonnet 5.5, 3 runs each). On the first run both solved every task they were allowed to attempt; claudiao kept AI attribution out of every commit (plain Claude Code added it to 6 of 6) and blocked the one prompt that carried a password, at about 1.8× the cost per run.

## Requirements

- Node.js 18 or later
- [Claude Code](https://docs.anthropic.com/en/docs/claude-code) installed (`npm install -g @anthropic-ai/claude-code`)
- Linux, macOS or Windows. The hooks are plain Node.js (`.mjs`) and depend neither on a shell nor on Python.

Optional dependencies. The ones marked ✓ are checked by `claudiao doctor`:

| Tool | Used by | doctor |
|---|---|---|
| `eslint`, `tsc` (in the project) | `quality` module | ✓ |
| `gitleaks` | `security` module (without it, the hook only warns) | ✓ |
| `jq`, `bwrap`, `socat` | Claude Code sandbox | ✓ |
| `uvx` | `cloud-aws` module | |
| `vault` | `db-wrapper` module | |

## Installation

```bash
npm install -g claudiao
```

The change history is in [CHANGELOG.md](https://github.com/fanticheli/claudiao/blob/main/CHANGELOG.md). Coming from 1.x? Follow [Upgrading from 1.x](https://github.com/fanticheli/claudiao/blob/main/CHANGELOG.md#upgrading-from-1x): 2.0 changes the default modules and turns `~/.claude/CLAUDE.md` into your own file.

## Getting started

```bash
claudiao init           # installs the global CLAUDE.md, agents, skills and slash commands
claudiao install        # installs the active modules: hooks, module items, permission rules, MCPs and binaries
claudiao rules install  # installs the global rules in ~/.claude/rules
claudiao doctor         # checks that everything is in place
```

`init` creates `~/.claude/CLAUDE.md` as **your own file**: its first line imports the package template through a stable copy (`@~/.claude/claudiao/global-CLAUDE.md`, Claude Code's import syntax) and below it there is a `## Personal rules` section for you. If you already have a `CLAUDE.md` without the import, `init` asks before adding the import line at the top and changes nothing else. `init` also offers the statusline and disables Claude Code's automatic attribution in commits and PRs.

After that, open Claude Code in any project with `claude`. There is no activation step.

> The global template is opinionated (senior level, TypeScript strict, conventional commits) and is meant as a starting point. Claude answers in the language you write in. To customize it, write under `## Personal rules` in `~/.claude/CLAUDE.md`: the file is yours, updates never touch that section, and `claudiao update` refreshes the stable copy from the package. To replace the template itself, keep `global-CLAUDE.md` in an [external repository](#external-repository).
>
> Up to 1.x, `~/.claude/CLAUDE.md` was a link to the package template, so editing it changed the package. `claudiao update` and `claudiao init` convert that link into your own file and save the previous content as `CLAUDE.md.bak`; move any personal edit from the backup into `## Personal rules`.

## Concepts

### Agents

`.md` files in `~/.claude/agents/`. Claude Code reads each one's description and decides when to delegate. There is no command to activate them; to force an agent, name it in your request: *"use the architect to evaluate this decision"*.

```text
you: this query is slow, what can I do?
     → database-specialist
you: I need to ship this on AWS with Fargate
     → aws-specialist
```

### Skills

Directories with a `SKILL.md` in `~/.claude/skills/`. They are invoked with `/name` and accept context:

```text
/sql-templates
/meet-dod <meeting summary>
/python-patterns repository
```

### Slash commands

Standalone `.md` files in `~/.claude/commands/`. They differ from skills by being a single file with a closed flow. claudião manages both the same way.

### Hooks

Scripts Claude Code runs on session events (`PreToolUse`, `PostToolUse`, `UserPromptSubmit`, `Stop`, `SubagentStop`, `SessionEnd`). There are three behaviors:

- **Reminder:** injects context without interrupting (e.g. reminding `/security-checklist` when an endpoint is edited).
- **Block:** denies the action and explains why, so Claude redoes it (e.g. a commit outside the semantic format).
- **Automation:** runs a task (e.g. `eslint --fix` on the edited file, masking secrets at the end of the session).

### Global rules

Files in `~/.claude/rules/`, loaded in every session. Each rule belongs to a module: `claudiao install` writes it when the module is on and removes it when the module is turned off, unless you edited it (then it is kept and reported).

### Global `CLAUDE.md`

Instructions in `~/.claude/CLAUDE.md` applied to every project: response language and level, code rules (TypeScript strict, input validation, explicit errors, no secrets in code), git flow (branch names, PR format), skill triggers and when to delegate to agents. Commit format and the other enforced standards live in the `code-standards` rule, so they are not repeated here.

## Modules

Hooks, rules, permission rules, MCPs, agents, skills and commands are grouped into modules. The active modules are stored in `modules`, in `~/.claude/.claudiao.json`. A new install gets `core`, `quality`, `security` and `frontend`; installs coming from 1.x, and installs from before 2.8 that had items now in `stacks` or `workflow`, keep the modules whose items they were using.

| Module | Default | Contents |
|---|---|---|
| `core` | on | `code-standards` rule; `independent-reviewer` agent and the `contract` and `task` skills; commit hooks (`commit-message`, `no-attribution`), `review-gate`, `brevity`, `handoff`, `compact-recovery`, `worktree-cleanup` |
| `docs` | off | Context7 MCP with a pinned version, for up-to-date library docs. Off since the cost-per-module benchmark: its tool definitions and instructions added ~7.5k input tokens and ~US$0.011 per run with no Context7 call in the 60 runs that had it (108 runs in total). `context7` works as an alias. Turning it off does not unregister a server already added; `claude mcp remove context7 --scope user` does |
| `strict` | off | `no-comments` and `english-code` blocking hooks and the `strict-code` rule. Installs that saved modules with `core` before 2.0 get it added automatically |
| `quality` | on | `eslint --fix` on the edited file and `tsc --noEmit --incremental` at the end of the turn. Without eslint or tsc in the project, the hooks do nothing |
| `security` | on | `permissions.deny` rules for `.env*`, `*.pem`, `*.key`, `~/.ssh`, `~/.aws`, `env` and `printenv`; gitleaks before commit; credential guards in prompts and commands; secret redaction at session end; `security-auditor` agent, `/security` command and `security-checklist` skill |
| `redteam` | off | `security-redteam` agent for `/security attack` and `spar`, and the `redteam-guard` hook that confines offensive commands to allowlisted lab targets. Turning it on asks for confirmation, showing what gets installed and the current allowlist; without a terminal it needs `--yes`. Installs that had the red team before it left `security` keep it |
| `jira-slack` | off | `/bug`, `/bug-close`, `/eod`, `/plan` commands, the `jira-slack-flow-config` skill (with `fanti-flow-config` as a deprecated alias) and the `jira-slack-flow` rule |
| `db-wrapper` | off | `claudiao-db` binary, which opens Claude Code with a temporary database credential from Vault |
| `frontend` | on | `react-specialist` and `uxui-specialist` agents and the `ui-review-checklist` skill |
| `product` | off | `product-owner`, `project-manager`, `idea-refiner` and `dod-specialist` agents and the `pm-templates` and `product-templates` skills |
| `stacks` | off | `nodejs-specialist`, `python-specialist`, `database-specialist`, `test-specialist` and `prompt-engineer` agents and the `python-patterns` and `sql-templates` skills. Left the defaults in 2.8: a one-turn measurement put the default catalog at ~1.8k real tokens per turn, and these items had little or no use |
| `workflow` | off | `architect`, `implementation-planner` and `pr-reviewer` agents and the `architecture-decision`, `pr-template`, `meet-dod` and `session-insights` skills. Left the defaults in 2.8, like `stacks`; `independent-reviewer` stays in `core` for the review gate |
| `cloud-aws` | off | `aws-specialist` agent and the AWS documentation MCP with a pinned version (needs `uvx`). `aws-docs`, its name before 2.0, still works as an alias |
| `cloud-azure` | off | `azure-specialist` agent |
| `cloud-gcp` | off | `gcp-specialist` agent |

```bash
claudiao install --modules core,quality,security,jira-slack --dry-run   # shows the plan
claudiao install --modules core,quality,security,jira-slack             # applies and saves the choice
```

`install` is idempotent: running it twice produces no difference. It only changes what it owns (`claudiao-*` hooks, links to the package and the deny rules it added, recorded in `managed.deny`). Hooks from other sources, local files with the same name as a command and timeouts you adjusted by hand are kept. Turning a module off removes all of its items, except rules you edited.

### `security` module

The module combines deterministic controls (hooks and permission rules) with analysis done by Claude:

- the `security-checklist` skill holds the knowledge: OWASP Top 10:2025, ASVS 5.0 L2, OWASP Top 10 for LLM and LGPD (Brazil's General Data Protection Law), in three modes (architecture, implementation and audit);
- the `security-auditor` agent runs the analysis, read-only, with `file:line` evidence and a 0 to 10 maturity score;
- the `security-redteam` agent (opt-in `redteam` module) is its offensive counterpart: it attacks a running lab target you are authorized to test and proves which flaws are actually exploitable, scored on the same five domains;
- the `redteam-guard` hook keeps the attacks inside the lab: it denies any offensive command against a host outside the allowlist (loopback plus `redteam.targets` in `~/.claudiao/local.json`), and always denies denial-of-service tooling and mass targeting;
- the `/security` command orchestrates the flow.

| Usage | When to use |
|---|---|
| `/security audit` | Before a release or pentest. Runs 5 auditors in parallel (`access`, `input`, `platform`, `resilience`, `data-ai`), builds a maturity panel and a 3-wave plan. Uses about 5 times the tokens of a single analysis |
| `/security domain <name>` | Dig into a specific domain |
| `/security change [base]` | Review a sensitive change (auth, authorization, queries, upload, webhook, IaC, LLM) |
| `/security architecture <description>` | Write the security section of a new solution, with the top 5 threats (STRIDE) |
| `/security fix` | Fix the report: a reproducing test first, the minimal fix and a re-assessment |
| `/security attack [target]` | Red team an **authorized, running** lab target: the `security-redteam` agent proves which flaws are exploitable, each with the request and response |
| `/security spar [target]` | The red ↔ blue loop: blue audits the code, red attacks the live lab, and the diff shows what red exploited that blue missed and what blue flagged that red could not exploit |

The readiness score is the lowest maturity across domains. Reports are kept outside the repository, in `~/.claudiao/security/<repo>/`, because they describe vulnerabilities. The acceptance test is in `test/acceptance/security-module.md`, with one flaw planted per domain in `test/fixtures/security-vulnerable/`.

#### Exporting a report

`audit`, `attack` and `spar` leave a durable report in `~/.claudiao/security/<repo>/`, in two formats: a markdown report to read and attach to a pull request, and a **SARIF 2.1.0** file that plugs into CI and code-scanning dashboards (GitHub code scanning, Azure DevOps and other SAST tools ingest SARIF). The run writes a findings file and `claudiao security export --in <findings.json>` turns it into both, deterministically — so the machine format is always valid. You can also run the exporter by hand on any findings file that matches the contract documented in the `/security` command.

#### Red team: attack a lab you own

The offensive side only ever touches a target on the allowlist, so it cannot be pointed at
production or anyone else's host. Set it up once and run the loop:

1. Turn on the opt-in `redteam` module: `claudiao install --modules core,quality,security,frontend,redteam` (keep your other modules in the list). It shows the agent and hook it installs and the current allowlist, and asks before installing; without a terminal, add `--yes`.
2. Add the target to `~/.claudiao/local.json`: `"redteam": { "targets": ["127.0.0.1:3000"] }`. Loopback is always allowed; list any other lab host explicitly.
3. Boot the target you want to test. The bundled fixture works as a disposable lab — see `test/fixtures/security-vulnerable/README.md` for the one-liner.
4. Run `/security spar 127.0.0.1:3000`. Blue and red run against the same lab and the diff tells you which side to tune: a gap in the `security-checklist` skill, or a control that already holds.

`engine` under `redteam` selects the attack engine (`builtin` by default), the hook-in point for plugging an external offensive tool later. Never expose a lab target on a public interface, and never attack a host you do not own.

## Command reference

Every command that changes files accepts `--dry-run`. The global `-v, --verbose` option shows internal decisions.

### Setup and maintenance

| Command | Description |
|---|---|
| `claudiao init` | Interactive setup: global `CLAUDE.md`, agents, skills, slash commands, statusline (optional) and disabling attribution |
| `claudiao install [--modules <list>] [--yes]` | Installs the active modules idempotently; with `--modules`, changes the selection and saves it to `.claudiao.json`. Turning on `redteam` asks for confirmation; `--yes` confirms it without a terminal |
| `claudiao update [--force]` | Runs `git pull` on the external repository (if any), converts or refreshes the template import in `~/.claude/CLAUDE.md`, lists hook and rule copies that differ from the package and recreates the links. `--force` replaces the outdated copies (rules go to `.bak` first) and redoes every link, not only the new ones |
| `claudiao doctor` | Read-only diagnostics (see below) |
| `claudiao doctor --context [--json]` | Fixed context per session: tokens by group and the 10 most expensive items |
| `claudiao telemetry on\|off\|status\|show` | Anonymous usage stats, off by default. `show` prints the exact payload; see [Telemetry](#telemetry) |
| `claudiao redact [--dry-run] [--since <date>] [--project <path>] [-y]` | Replaces secrets found in past session transcripts (`~/.claude/projects`) with `[REDACTED]`, using the same patterns as the redaction hook. `--dry-run` shows how many secrets of each kind each file has, never the values. Asks before changing anything (`-y` skips the question) and skips transcripts changed in the last 5 minutes |

`doctor` checks the Claude Code installation, the `~/.claude` directory, whether the global `CLAUDE.md` imports the template and the import resolves, agent, skill and command links, the external repository configuration, the active modules, the optional dependencies, the difference between installed hooks and the package ones, orphan worktrees in `repoRoots`, the tokens the package adds per session (active modules vs. every module) and the estimated tokens of the `CLAUDE.md` files loaded from the current folder plus the agent, skill and command descriptions. For each problem, it suggests the command that fixes it.

`doctor --context` shows only the fixed context Claude Code loads in every session, without calling any API: `CLAUDE.md` files and rules, and the name and description of every installed agent, skill and slash command, each credited to claudião (a link into the package, the stable copy of the global `CLAUDE.md`, or a rule identical to the package's) or to you. It lists the 10 most expensive items, and `--json` prints the same report for scripts. MCP tool definitions (such as Context7) and text injected by hooks are not counted; the estimate is characters / 4.

### Agents, skills and commands

| Command | Description |
|---|---|
| `claudiao create agent [description]` | Wizard to create an agent (name, description, tools, model, principles, anti-patterns) |
| `claudiao create skill [description]` | Wizard to create a skill |
| `claudiao list agents\|skills\|commands` | Lists what is installed, with its origin: `core` (package), `external` (your repository) or `local` (created by hand) |
| `claudiao remove agent\|skill\|command <name>` | Removes the link and marks it as disabled, so `init` and `update` do not recreate it |
| `claudiao enable agent\|skill\|command <name>` | Re-enables a removed item |
| `claudiao enable list` | Lists the disabled items |

Items created by the wizard go to the external repository, if configured, or to `~/.claude`, and are available on the next Claude Code message.

### Hooks and rules

| Command | Description |
|---|---|
| `claudiao hooks install [--only <categories>]` | Installs hooks by category, with an interactive selection or from the `--only` list |
| `claudiao hooks list` | Lists the installed claudião hooks |
| `claudiao hooks uninstall [--only <categories>] [-y]` | Removes only the claudião hooks and keeps the others |
| `claudiao rules install [--force]` | Installs the global rules of the active modules; without `--force`, it does not overwrite a locally changed rule |
| `claudiao rules list` | Shows the installed rules and the ones that differ from the package |

For most cases, prefer `claudiao install` with modules. `hooks install` is for installing individual hooks, such as the reminders that belong to no module.

### Statusline

| Command | Description |
|---|---|
| `claudiao statusline install [--force]` | Installs the context bar; asks before replacing a statusline from another source |
| `claudiao statusline list` | Shows the active statusline and whether claudião owns it |
| `claudiao statusline uninstall [-y]` | Removes it only if claudião installed it |

```text
📁 my-project │ feature/login │ Opus │ ██░░░░░░░░ 17% │ $1.46
```

The context percentage changes color: green below 60%, yellow up to 85% and red above. The script lives in `~/.claude/statusline/context-bar.mjs` and can be edited.

### Attribution

| Command | Description |
|---|---|
| `claudiao attribution off` | Removes the `Generated with Claude Code` trailer from PRs and `Co-Authored-By` from commits |
| `claudiao attribution on` | Restores the Claude Code default |
| `claudiao attribution status` | Shows the current state |

It covers git and GitHub through `settings.json`. For Jira, Slack and other channels, the `no-attribution` hook and the global `CLAUDE.md` handle the rule.

## Catalog

### 20 agents

Agents outside `core` come with their module: `react-specialist` and `uxui-specialist` with `frontend`; `aws-specialist`, `azure-specialist` and `gcp-specialist` with `cloud-aws`, `cloud-azure` and `cloud-gcp`; `product-owner`, `project-manager`, `idea-refiner` and `dod-specialist` with `product`; `nodejs-specialist`, `python-specialist`, `database-specialist`, `test-specialist` and `prompt-engineer` with `stacks`; `architect`, `implementation-planner` and `pr-reviewer` with `workflow`; `security-auditor` with `security`; `security-redteam` with `redteam`.

**Model and effort.** `architect`, `security-auditor` and `security-redteam` run on `opus` with `effort: high`, and `independent-reviewer` on `sonnet` with `high`: there is something to verify. All other agents run on `sonnet` with `effort: medium`. An agent's `effort` overrides the session's, but not the `CLAUDE_CODE_EFFORT_LEVEL` variable. The measurement is in `BENCHMARK.md`, "Model and effort per agent".

| Area | Agent | Specialty |
|---|---|---|
| Development | `react-specialist` | Components, hooks, performance, Server Components, Next.js |
| | `nodejs-specialist` | APIs with NestJS and Express, queues, authentication, Prisma |
| | `python-specialist` | FastAPI, ETL, data pipelines, pandas, ML |
| | `database-specialist` | Queries, indexes, migrations, modeling, performance |
| | `uxui-specialist` | Design system, accessibility, CSS and Tailwind, responsiveness |
| Cloud | `aws-specialist` | AWS architecture, Terraform, ECS/Fargate, costs |
| | `azure-specialist` | App Service, AKS, Functions, Bicep |
| | `gcp-specialist` | Cloud Run, GKE, BigQuery, Terraform |
| Quality | `pr-reviewer` | Code review with severity (blocker, important, suggestion) |
| | `independent-reviewer` | Skeptical, read-only reviewer required by the `review-gate` hook before a PR is opened |
| | `test-specialist` | Test strategy, TDD, coverage, mocks |
| | `security-auditor` | Security audit by domain or by diff (`security` module) |
| | `security-redteam` | Offensive counterpart: attacks an allowlisted lab target and proves what is exploitable (`redteam` module) |
| Planning | `architect` | Trade-offs, ADRs, diagrams, system design |
| | `implementation-planner` | Breaking features into tasks, dependencies and risks |
| | `idea-refiner` | Idea refinement, MVP, technical feasibility |
| Product and management | `project-manager` | Sprints, estimates, risks, roadmap |
| | `product-owner` | Prioritization, user stories, product metrics |
| | `prompt-engineer` | Creating and optimizing LLM prompts |
| | `dod-specialist` | Measurable, progressive Definition of Done |

### 14 skills

| Skill | Purpose |
|---|---|
| `/architecture-decision` | ADR with context, options, trade-offs and decision (`workflow` module) |
| `/contract` | Claude opens it on its own before a verdict or an unmeasured goal (rule in the global `CLAUDE.md`): goal, questions, evidence with thresholds, out of scope and done criteria, kept in a file and agreed before acting |
| `/jira-slack-flow-config` | Templates and patterns of the Jira and Slack flow (`jira-slack` module). The card label comes from `jiraSlack.jira.label` in `~/.claudiao/local.json` (default `auto-fanti-flow`) |
| `/fanti-flow-config` | Deprecated alias that points to `/jira-slack-flow-config` (`jira-slack` module) |
| `/meet-dod` | Turns a meeting summary into a Definition of Done (`workflow` module) |
| `/pm-templates` | User story, sprint planning, retrospective |
| `/pr-template` | Standardized PR with a review checklist and labels (`workflow` module) |
| `/product-templates` | PRD, RICE, product brief, go-to-market |
| `/python-patterns` | Boilerplates: Repository Pattern, Settings, FastAPI, pytest fixtures (`stacks` module) |
| `/security-checklist` | Applied security in three modes (`security` module) |
| `/session-insights` | Analyzes the session history, finds Claude's recurring mistakes and proposes countermeasures (`workflow` module) |
| `/sql-templates` | Performance diagnosis, zero-downtime migrations, indexes (PostgreSQL) (`stacks` module) |
| `/task` | Defines goal, files, reference pattern, done criteria and out of scope before editing |
| `/ui-review-checklist` | 30+ interface review items: hierarchy, accessibility, responsiveness |

### 5 slash commands

| Command | Module | Purpose |
|---|---|---|
| `/bug` | `jira-slack` | Creates the bug card in Jira, with preview and approval, and optionally announces it in Slack |
| `/bug-close` | `jira-slack` | Reads the fix commits, comments cause and solution on the card and moves it to done |
| `/eod` | `jira-slack` | End-of-day summary: updates the day's cards and posts the status to Slack |
| `/plan` | `jira-slack` | Breaks a feature into an epic and stories with acceptance criteria and dependencies |
| `/security` | `security` | Orchestrates audits, change reviews, architecture and security fixes |

Nothing is published to Jira or Slack without a preview and explicit approval.

### 21 hooks

| Hook | Module | Event | Type | Behavior |
|---|---|---|---|---|
| `no-comments` | `strict` | `PreToolUse` | block | Denies an edit that adds a comment to source code. Existing comments and non-code files (`.md`, `.json`, `.yaml`) are not affected |
| `english-code` | `strict` | `PreToolUse` | block | Denies a new code file whose name or identifiers are in Portuguese |
| `commit-message` | `core` | `PreToolUse` | block | Denies a commit outside `type(scope): description`, in Portuguese or with AI attribution |
| `no-attribution` | `core` | `PreToolUse` | block | Denies AI trailers in commits, PRs, issues, cards or messages, including text coming from a file (`--body-file`, `-F`) or behind wrappers (`bash -c`, `xargs`, `timeout`) |
| `review-gate` | `core` | `PreToolUse`, `SubagentStop`, `UserPromptSubmit` | block | Denies opening a PR (`gh pr create` and equivalents) when the diff against the base branch exceeds 60 lines without an `independent-reviewer` review. See details below |
| `brevity` | `core` | `UserPromptSubmit` | reminder | Asks for answers with the conclusion first, one question at a time and no unexplained jargon |
| `handoff` | `core` | `Stop` | reminder | In long sessions (transcript above 300 KB), asks for a handoff note and suggests `/clear` |
| `compact-recovery` | `core` | `PreCompact`, `SessionStart` (`compact`) | reminder | Before a compaction, asks the summary to keep the task contract path, open questions and the latest change of direction; right after, has Claude re-read the contract before the next action |
| `worktree-cleanup` | `core` | `PostToolUse`, `SessionEnd` | automation | Records the session's `git worktree add` calls and removes the clean, pushed ones at the end |
| `eslint-fix` | `quality` | `PostToolUse` | automation | Runs `eslint --fix` on the edited TS/JS file and returns what is left to Claude |
| `typecheck` | `quality` | `Stop` | automation | Runs `tsc --noEmit --incremental` at the end of the turn if a TS file changed |
| `security` | `security` | `PreToolUse` | reminder | Reminds `/security-checklist` when editing controllers, routes, handlers, `/api/` and `/auth/` |
| `credentials` | `security` | `PreToolUse`, `UserPromptSubmit` | block | Denies inline credentials in commands (`PGPASSWORD=`, `--password`, `Authorization` header, `user:password@host`); if the secret comes in the prompt, tells Claude not to reuse it |
| `prompt-credential-guard` | `security` | `UserPromptSubmit` | block | Blocks a prompt with a connection string containing user and password |
| `gitleaks` | `security` | `PreToolUse` | block | Runs gitleaks on staged files before `git commit`; without gitleaks installed, it only warns |
| `redact-secrets` | `security` | `SessionEnd` | automation | Masks secrets written to transcripts and history |
| `redteam-guard` | `redteam` | `PreToolUse` | block | Denies offensive commands (sqlmap, nikto, nmap, attack payloads) against any host outside the red team allowlist, plus denial-of-service tooling and mass targeting |
| `ui` | standalone | `PreToolUse` | reminder | Reminds `/ui-review-checklist` when editing components (`.tsx`, `.jsx`, `.vue`, `.svelte`) |
| `migration` | standalone | `PreToolUse` | reminder | Reminds the zero-downtime patterns of `/sql-templates` when editing migrations |
| `commit` | standalone | `PreToolUse` | reminder | Reminds the conventional commits format. Not needed if `commit-message` is active |
| `pr` | standalone | `Stop` | reminder | At the end of a session with edits, reminds `/pr-template` and `/security-checklist` |

Standalone hooks belong to no module and are installed with `claudiao hooks install --only <name>`.

#### Review gate

The `review-gate` makes sure large PRs go through an independent review before they are opened:

- the comparison base is the merge-base with the main branch (`main`, `master`, `develop` or `trunk`), not the start of the session, so everything that goes into the PR counts;
- after a review, only what changed since it counts. Small fixes go straight through; large fixes require an incremental review, not a review of the whole PR;
- the reviewer runs on Sonnet, and the gate asks for Opus when the diff exceeds 400 lines;
- the user releases the gate by ending their message with `skip review` (`sem review` is also accepted).

### 3 global rules

| Rule | Module | Contents |
|---|---|---|
| `code-standards.md` | `core` | Semantic commits in English without attribution, credential handling and PRs with only what was asked. It is the contract that the `core` blocking hooks enforce |
| `strict-code.md` | `strict` | No comments in code and new files in English, enforced by the `no-comments` and `english-code` hooks |
| `jira-slack-flow.md` | `jira-slack` | When to use `/bug`, `/bug-close`, `/eod` and `/plan`, how the Jira project is chosen and the preview + approval rule. Only loaded when the module is on |

### Guides

- [Cloud CLI integration](https://github.com/fanticheli/claudiao/blob/main/templates/CLOUD-CLI-GUIDE.md): authentication (SSO, OAuth), recommended permissions, diagnosis scenarios with AWS, GCP and Azure, MCPs and a security checklist.
- [Claude Code best practices](https://github.com/fanticheli/claudiao/blob/main/templates/CLAUDE-CODE-BEST-PRACTICES.md): feature, bug, code review, onboarding and deploy flows; combining agents, skills and hooks; reasoning levels; when to use subagents.

### Typical workflow

```text
1. /architecture-decision   records the technical decision
2. talk to Claude            architect and implementation-planner break it into tasks
3. implementation            stack agents help with the code; hooks apply the standards
4. /security-checklist       security review before shipping
5. /pr-template              formatted PR; the review-gate requires a review if the diff is large
```

## Configuration

### `~/.claude/.claudiao.json`

claudião state and preferences, maintained by the commands:

| Field | Description |
|---|---|
| `repoPath` | Path to an external repository with your agents, skills and commands |
| `modules` | Active modules (written by `install --modules`) |
| `disabled` | Items disabled by `remove`, respected by `init` and `update` and re-enabled by `enable` |
| `managed.deny` | Permission rules added by the `security` module |

### `~/.claudiao/local.json`

Values specific to your machine or company, which are never part of the package: `repoRoots` (where `doctor` looks for orphan worktrees), the Jira and Slack configuration (site, projects, transitions, channels, approvers) and the database configuration (Vault address, roles, hosts). The template is in [`templates/local.example.json`](https://github.com/fanticheli/claudiao/blob/main/templates/local.example.json).

### External repository

To share agents, skills and commands across a team, keep a Git repository with the same structure as `templates/` and point `repoPath` to it:

```json
{
  "repoPath": "/path/to/the/repository"
}
```

```text
repository/
├── agents/
│   └── my-agent.md
├── skills/
│   └── my-skill/
│       └── SKILL.md
└── commands/
    └── my-command.md
```

A `global-CLAUDE.md` at the root of the repository replaces the package template. `~/.claude/CLAUDE.md` imports a copy of it (`~/.claude/claudiao/global-CLAUDE.md`), so run `claudiao update` after changing it.

Items in the external repository take priority over the package ones when the names match. `claudiao update` runs `git pull` and recreates the links.

## How claudião changes `~/.claude`

```text
~/.claude/
├── CLAUDE.md                  your file, imports the global template
├── .claudiao.json             claudião state
├── settings.json              hooks, permissions and statusline (merged, never overwritten)
├── agents/*.md                links to the package or the external repository
├── skills/<name>/             links to the package or the external repository
├── commands/*.md              links to the package or the external repository
├── hooks/claudiao-*.mjs       copies
├── rules/*.md                 copies
└── statusline/context-bar.mjs copy
```

- **`CLAUDE.md` is your file.** It imports `~/.claude/claudiao/global-CLAUDE.md`, a copy of the package template that `init` and `update` refresh. The copy lives outside the Node prefix, so the import keeps working when you switch Node versions, and your `## Personal rules` survive updates.
- **Agents, skills and commands are symbolic links.** Editing the template takes effect immediately, without reinstalling.
- **Hooks, rules and the statusline are copies.** Claude Code runs these files, and you may want to diverge from the package version. After updating claudião, `claudiao update` lists the copies that differ from the package and `claudiao update --force` replaces them (rules are saved to `.bak` first); `claudiao install` writes the ones that are missing.
- **`settings.json` is changed with an atomic merge.** Hooks, permissions and settings from other sources are kept.
- **Files you created** in `~/.claude/agents/` or `~/.claude/skills/` show up as `local` and are only touched if the name matches a template (`init` keeps a backup before creating the link) or if you run `claudiao remove`.

## Troubleshooting

Start with the diagnostics:

```bash
claudiao doctor
```

If a command does not do what you expect and shows no error (for example, `update` linking nothing new), run it in verbose mode. Logs go to stderr with the `[debug]` prefix:

```bash
claudiao --verbose update
CLAUDIAO_DEBUG=1 claudiao list agents
```

`CLAUDIAO_DEBUG=1` has the same effect as `--verbose` and takes precedence over it, which is useful in CI.

| Symptom | Likely cause | Fix |
|---|---|---|
| An agent or skill does not show up in Claude Code | Broken link or disabled item | `claudiao doctor`, then `claudiao enable list` |
| A hook behaves like an old version | Hooks are copies | `claudiao install` |
| A local rule or hook was not updated | Copies are not replaced on their own | `claudiao update` lists them; `claudiao update --force` replaces them (rules go to `.bak` first) |
| After switching Node versions (nvm, volta, fnm) or the npm prefix, Claude Code ignores the global template | An import still points at the old package path | `claudiao update` (points the import at `~/.claude/claudiao/global-CLAUDE.md`) |
| The statusline was not installed | There was already a statusline from another source | `claudiao statusline install --force` |

## Telemetry

Off by default. `claudiao init` asks once (default **No**); after that, `claudiao telemetry on|off` changes it. When on, each CLI command sends one small anonymous event: a random install id, claudião version, command name (no arguments), ok/error, active modules, Node major, OS platform and the day. No paths, arguments, prompts, hostnames or git data, and hooks never send anything. `DO_NOT_TRACK=1`, `CLAUDIAO_TELEMETRY=0` and `CI` always turn it off. The totals are public. Full list of fields, retention and server: [TELEMETRY.md](https://github.com/fanticheli/claudiao/blob/main/TELEMETRY.md).

## Uninstalling

There is no general `uninstall` command yet. Remove the components in this order:

```bash
claudiao hooks uninstall -y
claudiao statusline uninstall -y
rm -rf ~/.claude/agents ~/.claude/skills ~/.claude/commands
rm -f ~/.claude/CLAUDE.md ~/.claude/.claudiao.json
npm uninstall -g claudiao
```

Before deleting the directories, check that you have no agents, skills or commands of your own (origin `local` in `claudiao list`).

## Development

```bash
npm install
npm run dev -- <command>   # runs straight from TypeScript
npm run build              # compiles to dist/
npm run typecheck
npm test                   # vitest (src), node:test (hooks) and unittest (session-insights skill)
```

CI runs `npm test` on Node 18, 20 and 22. The benchmark lives in `bench/` and is not part of the published package; see [BENCHMARK.md](https://github.com/fanticheli/claudiao/blob/main/BENCHMARK.md). Conventions and architecture decisions are in [CLAUDE.md](https://github.com/fanticheli/claudiao/blob/main/CLAUDE.md).

## License

[MIT](https://github.com/fanticheli/claudiao/blob/main/LICENSE)
