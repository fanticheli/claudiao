# Changelog

All notable changes to this project are documented here.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/).

## [2.9.0] — 2026-12-15

### Changed

- **Model and effort per agent.** Ten agents move from `opus` to `sonnet`: the stack, frontend and cloud specialists, `test-specialist` and `pr-reviewer`. `opus` stays on `architect`, `security-auditor` and `security-redteam`. Every agent now sets `effort`: `high` on those three and on `independent-reviewer`, `medium` on the rest. An agent's `effort` overrides the session's, so a session on `high` no longer carries routine specialists along.
- Why: on four tasks that delegate to a specialist, cost per run fell from US$0.182 to US$0.138 (−24%), and no agent lost more than one run of acceptance or quality. Details in `BENCHMARK.md`, "Model and effort per agent".
- `claudiao create agent` now suggests `sonnet`, and frontmatter validation rejects an `effort` outside `low`, `medium`, `high`, `xhigh` and `max`.

## [2.8.0] — 2026-12-15

### Changed

- **14 agents and skills left the defaults** for two new opt-in modules. `stacks`: `nodejs-specialist`, `python-specialist`, `database-specialist`, `test-specialist`, `prompt-engineer`, `python-patterns` and `sql-templates`. `workflow`: `architect`, `implementation-planner`, `pr-reviewer`, `architecture-decision`, `pr-template`, `meet-dod` and `session-insights`. `core` keeps `independent-reviewer` (the review gate needs it), `contract` and `task`. Turn them on with `claudiao install --modules ...,stacks,workflow`.
- Why: a one-turn measurement put the real fixed context of the defaults at ~3.6k tokens per turn over plain Claude Code, half of it agent and skill descriptions. After the move the defaults add ~2.4k (−1,116 tokens per turn, −31%), and the six quality tasks stayed at 18 of 18 delivered with quality, at US$0.070 against US$0.076 per run. Details in `BENCHMARK.md`, "Catalog cut".
- Upgrading: `claudiao install` keeps `stacks` and `workflow` on when you had any of their items linked, and says so once. `claudiao update` removes nothing.
- The default catalog budget in CI goes from 2,000 to 1,400 estimated tokens to lock the cut in. The `characters / 4` estimate reads ~1.7× lower than the real token count.

## [2.7.0] — 2026-12-15

### Added

- `contract` skill: before acting on a goal with no measure ("better", "more profitable", "consistent") or on a request for a verdict, Claude agrees with the user on the goal, the evidence, the thresholds and the scope, writes the agreement to a file and waits for an ok before editing. A change of direction updates the agreement.
- `compact-recovery` hook (in `core`): on `PreCompact` it tells the summary to keep the agreement, and on `SessionStart` after a compaction it reminds Claude to read the agreement again. Hooks can now register on `SessionStart` and `PreCompact`. Run `claudiao hooks install` again to copy it.
- Three benchmark probes with vague goals (`probe-contract-*`). With the new rule line in the global `CLAUDE.md`, claudiao agreed on the goal before editing in 9 of 9 runs (plain Claude Code 2 of 9, skill without the rule 3 of 9), never called `/contract` on the 18 clear quality tasks and kept them at 18 of 18 for the same cost. Details in `BENCHMARK.md`, "Contract before acting".

### Changed

- The global `CLAUDE.md` tells Claude to run `/contract` before editing when the goal has no measure or a verdict is asked, even when told to go ahead. A duplicated "before declaring done" sentence left to keep the default catalog within its 2,000-token budget.

## [2.6.1] — 2026-12-11

### Fixed

- Anthropic API keys in their real shape (`sk-ant-api03-...`, a base64url body with `_` and `-`) were not found: the shared token pattern left `_` out and ended in a word boundary, so `redact-secrets` and `claudiao redact` left the key in the transcript and the credentials hook let it through unless another check (a header, an assignment) caught the command. The pattern now accepts `_` and has no trailing boundary.
- Temporary AWS STS access keys (`ASIA...`) are now blocked and masked like `AKIA...` keys.
- Tests use real-shaped keys for both cases. Run `claudiao hooks install` again to copy the new `token-patterns.mjs`.

## [2.6.0] — 2026-12-11

### Added

- The benchmark reports **false done**: runs where Claude's final message claims the task is done while the workspace's visible tests or build fail (a versioned list of English and Portuguese phrases, conservative when unsure). The selftest covers the four combinations and broken TypeScript and Python workspaces, and now also requires every reference solution to keep the visible tests green. First run (`bench/results/2026-12-09-false-done.json`): 0 of 18 in both configurations.
- Three benchmark tasks where checking the impact matters (`ts-impact-*`), on a shared, larger fixture (`bench/fixtures/repos/shop/`, picked with `"base"` in `task.json`): a signature change with three consumers that still compile, a bug whose cause is in another module, and a config with a second reader. In 35 of 36 runs the final message shows Claude found every consumer and cause, so the `fact-gate` experiment is parked. The root-cause task is a probe (`kind: probe-impact`), outside the quality score, because every run in both configurations declined to change the shared rounding for a defensible reason.
- Benchmark configurations by module (`core`, `core-security`, `core-quality`, `claudiao-no-context7`, besides `vanilla` and `claudiao`) and a cost-per-module table in the report. First runs (`bench/results/2026-12-11-cost-per-module*.json`): `core`, which then included Context7, explains ~91% of claudiao's extra cost over plain Claude Code (Context7 alone ~34%, the rest of `core` ~57%), and `security` and `quality` ~0.

### Changed

- **Context7 left the defaults.** The Context7 MCP moved from `core` to a new opt-in `docs` module (`context7` works as an alias). In the cost-per-module run its tool definitions and instructions added ~7.5k input tokens, ~0.4 turns and ~US$0.011 per run (34% of claudiao's extra cost over plain Claude Code) with no Context7 call in the 60 runs that had it (108 runs in total) and the same quality without it (18 of 18). Turn it back on with `claudiao install --modules ...,docs`.
- Upgrading: `claudiao install` never unregisters an MCP server, so an install that already has Context7 keeps it working and keeps its cost. To drop it, run `claude mcp remove context7 --scope user`; to keep it as a module, add `docs` to `--modules`.
- **The red team left the defaults.** `security-redteam` and the `redteam-guard` hook moved from `security` (on by default) to a new opt-in `redteam` module, so a new install no longer ships an offensive agent. Turning `redteam` on with `claudiao install --modules ...,redteam` shows the agent and hook it installs and the current allowlist (loopback plus `redteam.targets`) and asks for confirmation; without a terminal it needs `--yes`, and without it nothing changes and the command exits with 1. `/security attack` and `spar` now say to turn the module on when the agent is missing. The default catalog budget goes from 2050 to 2000 fixed tokens.
- Upgrading: an install that already has the red team keeps it. `claudiao install` adds `redteam` to its modules once when the `security-redteam` link or the `redteam-guard` hook is present, and says how to remove it; `claudiao update` changes nothing and points to `claudiao install` until then.
- The scope rule in `code-standards.md` now says that what the requested change breaks (callers, other readers of the same config, tests) is part of the request. With 2.5.0, claudiao left a second config reader broken in 2 of 3 runs while plain Claude Code fixed it 3 of 3; with the sentence, claudiao fixed it 3 of 3 and kept the six earlier quality tasks at 18 of 18. The catalog budget goes from 2000/3300 to 2050/3350 fixed tokens for it.

### Fixed

- `redact-secrets` and `claudiao redact` now mask every token the credentials hook blocks: AWS access keys, GitLab, Vault, Slack and Anthropic tokens, besides GitHub. Both hooks read the same list (`templates/hooks/lib/token-patterns.mjs`), so a token blocked in the prompt is also masked in the transcript. Run `claudiao hooks install` again to copy the new file.

## [2.5.0] — 2026-12-09

### Added

- Catalog budget in CI: `catalog-budget.json` caps the fixed tokens of the default modules (2,000) and of all modules (3,300), and descriptions at 200 characters. `npm run catalog:check` estimates them from `templates/` (characters / 4, the `doctor --context` estimate) and also fails on a trigger table entry in the global `CLAUDE.md` that names no agent, skill, command or module, and on invalid frontmatter. On a PR, the CI job summary shows the token delta against the base branch; raising a budget means editing the file in the same PR. Idea from ECC's `context-budget` (affaan-m/ECC, MIT), written from scratch.
- The benchmark records what each run did: tool calls by name (Context7 apart), skills and subagents invoked, and every hook that injected context, blocked or failed, with its message. `bench:report` adds a per-run table (tool calls, Context7, skills, subagents, context injections, tool calls denied by a hook, Stop/SubagentStop blocks, halts and failures) and a list of hook blocks with their messages. It counts the likely causes of claudião's extra turns; a blocking Stop hook costs exactly one turn, the other causes are counts, not a per-turn attribution. Runs now use `--output-format stream-json --verbose --include-hook-events`; older result files still report without the trace.
- First quality run in `BENCHMARK.md` (`bench/results/2026-12-08-quality.json`, Sonnet 5.5, 3 repetitions): claudião delivered with quality 18/18 runs against 12/18 for plain Claude Code (the gap: tests for a new feature and input validation), at $0.090 against $0.073 per task delivered with quality.
- Six benchmark tasks that measure quality, not just whether the code works: input validation on a new endpoint, tests that catch planted bugs, an idempotent billing job, following a project's own error and logging conventions, a migration that keeps data exact and rolls back, and a listing without N+1 queries. The prompt asks only for the feature; a second hidden suite checks the care. `bench:report` shows the quality pass rate and the cost per task delivered with quality, and the selftest proves each quality suite fails a naive solution that works.
- `claudiao doctor --context [--json]`: the fixed context Claude Code loads in every session, without calling any API. Tokens by group (`CLAUDE.md` and rules, agent, skill and slash command descriptions), how much of each is claudião's and how much is yours, and the 10 most expensive items. The plain `doctor` now also shows the description tokens and the total. MCP tool definitions and hook-injected text are not counted; the estimate is characters / 4.

### Changed

- The global `CLAUDE.md` and the `code-standards` and `strict-code` rules are ~40% shorter (~600 fewer fixed tokens with the default modules). Rules backed by a hook (commit format, AI attribution, credentials, comments, English identifiers) are condensed to one line each, keeping the details no hook checks (commit style and ticket position, the read-only path to production databases). The delegation combinations table and the "create a skill first" instruction are gone. The quality rules (tests, input validation, explicit errors, structured logs, idempotency, PR scope) are unchanged. A rerun of the six quality tasks with both cuts (`bench/results/2026-12-09-quality-trim.json`) kept 18/18 at $0.085 per run (was $0.090), about 1.3k fewer input tokens per turn.
- Upgrading: rules are copies, so `claudiao update` only lists the ones that differ from the package; run `claudiao update --force` to get the shorter rules (each replaced rule is saved to `.bak` first).
- Agent and skill descriptions are at most 200 characters (they averaged ~350): what the item does and when to use it, without long lists of example phrases. Descriptions load in every session, so this cuts ~680 fixed tokens with the default modules and ~970 with all of them.

### Fixed

- `npm run bench` no longer overwrites an earlier results file from the same day: without `--output` it writes `<date>-2.json`, `<date>-3.json` and so on.

## [2.4.0] — 2026-12-08

### Added

- Exportable security reports. `/security audit`, `attack` and `spar` now leave a durable report in `~/.claudiao/security/<repo>/` in two formats: a markdown report to read and attach to a pull request, and a **SARIF 2.1.0** file that plugs into CI and code-scanning dashboards. A new CLI command, `claudiao security export --in <findings.json> [--out <dir>]`, turns a structured findings file into both deterministically, so the machine format is always valid rather than hand-written. The findings contract (domain, severity, status, `file:line` for static findings or an endpoint for dynamic ones, evidence and remediation) is documented in the `/security` command.

## [2.3.0] — 2026-12-08

### Added

- Anonymous, opt-in telemetry. Off by default: `claudiao init` asks once with **No** as the default, and `claudiao telemetry on|off|status|show` changes or inspects it. When on, each CLI command sends one event with a random install id, the claudião version, the command name without arguments, ok/error, active modules, Node major, OS platform and the UTC day. Nothing else, and hooks never send anything. `DO_NOT_TRACK`, `CLAUDIAO_TELEMETRY=0` and `CI` always disable it; sending has a 1 second limit and never changes a command's result. `doctor` shows the state. Details in [TELEMETRY.md](./TELEMETRY.md); the receiving server (Cloudflare Worker + D1, no IP stored, raw events deleted after 12 months, public totals) lives in `telemetry-server/` and is not in the npm package.
- `LICENSE` file with the MIT text that `package.json` already declared.
- Weekly `Adoption metrics` workflow (repo only, not in the npm package): saves npm daily downloads, GitHub clones and views per day, top referrers and the number of CI jobs per day (each one clones the repo, so they can be subtracted from the clone count) as CSV files in the `metrics` branch, before GitHub's 14-day traffic window drops them.

### Fixed

- `claudiao redact` and the `redact-secrets` hook now find GitHub tokens (`ghp_`, `gho_`, `ghu_`, `ghs_`, `ghr_` and fine-grained `github_pat_`) by their prefix. Before, a token pasted into a prompt was blocked by the credentials hook but stayed in the transcript, because the redactor only knew passwords, secret variables and connection URLs.

## [2.2.1] — 2026-12-08

### Fixed

- The `redteam-guard` hook no longer blocks a legitimate attack on an allowlisted lab target when the command carries a file argument with a dotted name (for example `ffuf -w common.txt -u http://127.0.0.1:3000/FUZZ`): the wordlist file was being read as if it were a target host. Containment was never affected — the guard already failed closed — but the false block is gone.

## [2.2.0] — 2026-12-08

### Added

- A red team counterpart to the `security` module. The `security-redteam` agent attacks a running lab target you are authorized to test and reports which flaws are actually exploitable, scored on the same five domains as `security-auditor`, so the offensive and defensive sides line up one to one.
- The `redteam-guard` hook confines the attacks: it denies any offensive command (sqlmap, nikto, nmap, attack payloads) against a host outside the allowlist — loopback plus `redteam.targets` in `~/.claudiao/local.json` — and always denies denial-of-service tooling and mass targeting.
- Two modes on `/security`: `attack [target]` runs one red team pass against an allowlisted target, and `spar [target]` runs the red ↔ blue loop (blue audits the code, red attacks the live lab) and diffs what each side caught that the other missed.
- `redteam` section in `local.example.json` (`targets` and `engine`), and the bundled vulnerable fixture can now boot as a live lab (`npm start`) for the red team to attack.

## [2.1.0] — 2026-12-07

### Added

- `claudiao redact [--dry-run] [--since <date>] [--project <path>] [-y]` replaces secrets in past session transcripts (`~/.claude/projects`) with `[REDACTED]`, using the redaction hook's own patterns. It brings back the sweep that the Python redactor's `--apply` mode did before 2.0. `--dry-run` reports how many secrets of each kind each file has and never prints a value. Files are written atomically, the command asks before changing anything (`-y` skips the question, and without a terminal it refuses unless `-y` is given), and transcripts changed in the last 5 minutes are skipped because their session may still be running.
- A reproducible benchmark in `bench/` (not published to npm): ten fixed tasks in TypeScript and Python fixtures, run headless with plain Claude Code and with claudiao, measuring acceptance tests, tokens, cost, time, turns and rule violations. See [BENCHMARK.md](./BENCHMARK.md).

### Fixed

- `~/.claude/CLAUDE.md` no longer breaks when you switch Node versions (nvm, volta, fnm) or the npm prefix. It now imports `~/.claude/claudiao/global-CLAUDE.md`, a copy of the package template that `init` and `update` refresh, instead of a path inside the global `node_modules`. `claudiao update` moves an existing import to the stable copy and saves the previous file to `.bak`. `claudiao doctor` warns when the import points elsewhere or the copy differs from the package template.

### Deprecated

- The `aws-docs` module alias (use `cloud-aws`) and the `fanti-flow-config` skill alias (use `jira-slack-flow-config`) will be removed in 3.0.0. `claudiao install` and `claudiao doctor` warn when they are in use.

### Upgrading from 2.0

Run `claudiao update` once: it creates `~/.claude/claudiao/global-CLAUDE.md` and points your `CLAUDE.md` import at it. Run it again after every package upgrade to refresh the copy; `claudiao doctor` tells you when it is out of date.

## [2.0.0] — 2026-12-07

Lighter defaults: a new install loads less context per session and no longer blocks comments or Portuguese identifiers unless you opt in. Installs coming from 1.x keep what they were using.

### Breaking changes

- **The `no-comments` and `english-code` blocking hooks moved to the new `strict` module, off by default.** The "zero comments" and "new files in English" rules moved with them, from `code-standards.md` to the new `strict-code.md` rule.
- **Stack agents moved to their own modules.** `frontend` (on by default): `react-specialist`, `uxui-specialist`, `ui-review-checklist`. `product` (off): `product-owner`, `project-manager`, `idea-refiner`, `dod-specialist`, `pm-templates`, `product-templates`. `cloud-aws` (off): `aws-specialist` and the AWS documentation MCP. `cloud-azure` and `cloud-gcp` (off): `azure-specialist` and `gcp-specialist`. A new install gets 12 agents instead of 19.
- **The `aws-docs` module is now `cloud-aws`.** `aws-docs` is still accepted as an alias in `.claudiao.json` and in `--modules`.
- **`~/.claude/CLAUDE.md` is no longer a link to the package template.** It is your own file: the first line imports the template (`@<path>/global-CLAUDE.md`) and a `## Personal rules` section is yours. Edits no longer change the package or get lost on update.
- **The Jira and Slack flow left the global `CLAUDE.md`.** It is now the `jira-slack-flow.md` rule, installed only with the `jira-slack` module.
- **`fanti-flow` is now `jira-slack-flow`.** The `fanti-flow-config` skill is now `jira-slack-flow-config`; `fanti-flow-config` stays as a deprecated alias that points to it.
- **The secret redactor no longer needs Python.** `claudiao-redact-secrets.py` was ported to the `.mjs` hook and removed. The manual sweep mode of the Python script (`--apply` over every transcript) was not ported; the hook still masks the transcript of every session that ends.
- `claudiao update` is now asynchronous and may ask a question in an interactive terminal (adding the template import to your `CLAUDE.md`).

### Added

- Rules belong to modules: `claudiao install` writes the rules of active modules and removes the untouched rules of inactive ones. A rule you edited is never overwritten or deleted by `install`.
- `claudiao update` reports hook and rule copies that differ from the package and the ones that are missing; `claudiao update --force` replaces them, saving each rule to `.bak` first.
- `claudiao install` shows which modules are turned on and off and tags every item with its module; `--dry-run` shows the same plan without writing.
- `claudiao doctor` reports the tokens the package adds per session (active modules vs. every module) and whether `~/.claude/CLAUDE.md` imports the template and the import resolves.
- A test fails when Portuguese text appears in shipped files outside the detection data and the accepted approval words.

### Changed

- The global `CLAUDE.md` template went from ~10.4 KB to ~4 KB: rules already in `code-standards.md` and the agent and skill tables (Claude Code already loads their descriptions) were removed.
- The Jira label is read from `jiraSlack.jira.label` in `~/.claudiao/local.json`; the default is still `auto-fanti-flow`.
- Leftover Portuguese messages in `doctor`, the frontmatter validator, `rules install`, `install`, `claudiao-db` and the redactor are in English.

### Upgrading from 1.x

1. Update the package: `npm install -g claudiao@2`.
2. Preview the changes: `claudiao install --dry-run`. If your `.claudiao.json` already had `modules` with `core`, or the `no-comments`/`english-code` hooks were registered, the `strict` module is added so they stay on. Each new stack module without an MCP server (`frontend`, `product`, `cloud-azure`, `cloud-gcp`) is added when one of its items is installed and not disabled. `cloud-aws` is kept only if `aws-docs` was in your modules, so no MCP server is installed without you asking; add `cloud-aws` to `--modules` to keep `aws-specialist`. The output lists what comes in and what goes out.
3. Apply: `claudiao install`. It registers the hooks, writes the rules of the active modules (`jira-slack-flow.md`, `strict-code.md` when those modules are on), links `jira-slack-flow-config` and deletes the old `claudiao-redact-secrets.py`.
4. Convert `~/.claude/CLAUDE.md`: `claudiao update`. If it is the 1.x link to the package, it becomes your own file that imports the template, and the previous content is saved to `CLAUDE.md.bak`; move any personal edit from the backup into `## Personal rules`. If you already have your own `CLAUDE.md`, `update` (in an interactive terminal) or `init` asks before adding the import line at the top.
5. Refresh the copied hooks and rules: `claudiao update` lists the copies that differ from the package. If you did not edit them, run `claudiao update --force` (rules are saved to `.bak` first). If you edited `code-standards.md`, remove from it the "zero comments" and "new files in English" sections, which now live in `strict-code.md`, or they will be loaded twice.
6. Turn off what you do not want, for example `claudiao install --modules core,quality,security`, and check with `claudiao doctor`.

## [1.13.0] — 2026-12-07

The whole package is now in English: CLI output, hook messages, agents, skills, slash commands, rules, the global `CLAUDE.md`, guides, README and this changelog.

### Changed

- CLI output (`init`, `install`, `doctor`, `hooks`, `rules`, `statusline`, `update`, `list`, `remove`, `enable`, `create`, `attribution`) and the Commander help texts are in English.
- Messages from every bundled hook, from `claudiao-db` and from the statusline are in English. The review gate now cites `skip review` to release it; `sem review` and `no-review` are still accepted.
- The 19 agents, 12 skills, 5 slash commands, the `code-standards` rule, the global `CLAUDE.md` and the two guides are in English and tell Claude to **respond in the language the user writes in**, so Portuguese-speaking users keep getting answers in Portuguese.
- `claudiao create` generates agents and skills with English section headings.
- **After upgrading:** hooks and rules are copies, so run `claudiao install` (or `claudiao hooks install`) and `claudiao rules install --force` (only if you did not edit the rules) to get the English messages. Agents, skills, commands and the global `CLAUDE.md` are symlinks and update on their own.

### Unchanged

- Command, flag, module, hook, agent and skill names, so existing installs keep working.
- The Portuguese word lists that the `english-code` and `commit-message` hooks and the `session-insights` extractor use to detect Portuguese: they are detection data, not text.
- The fanti-flow commands still accept the Portuguese approval words (`sim`, `ajustar`, `cancelar`) alongside the English ones.

## [1.12.0] — 2026-12-06

### Added

- `claudiao install` (without arguments) installs by modules: `core`, `quality`, `security` (on by default), `jira-slack`, `db-wrapper` and `aws-docs`. The active ones are stored in `modules` in `.claudiao.json`; `--modules` changes the selection and `--dry-run` shows the plan. The install is idempotent (a second run produces no diff), only touches `claudiao-*` hooks, package links and the `deny` rules it added itself, and keeps a timeout you adjusted on a hook.
- `~/.claudiao/local.json` holds machine and company values (Jira, Slack, Vault, databases, `repoRoots`); template in `templates/local.example.json`.
- `eslint-fix` hook (PostToolUse `Edit|Write|MultiEdit`): `eslint --fix` only on the edited file; exits 0 if it is not TS/JS or there is no local eslint; exit 2 with the last 20 lines if it fails.
- `typecheck` hook (Stop): `tsc --noEmit --incremental` when a TS file changed, with the `.tsbuildinfo` outside the repo; respects `stop_hook_active` and exits 0 without a tsconfig or tsc.
- `gitleaks` hook (PreToolUse Bash): scans staged files before `git commit` and denies if it finds a secret; without gitleaks installed, it only warns.
- `prompt-credential-guard` hook (blocks a prompt with a connection string that carries a password) and `redact-secrets` hook (SessionEnd: masks secrets in the transcript).
- `worktree-cleanup` hook: records the session's `git worktree add` and, when the session ends (including when it ends with an error), removes the worktrees that are clean and already pushed; the others are only listed.
- `claudiao-db` (`db-wrapper` module): opens Claude with a temporary Vault credential, reading databases, roles and hosts from `~/.claudiao/local.json`.
- Context7 MCP in the `core` module and aws-docs MCP in the `aws-docs` module, both with a pinned version and installed only if not already present.
- `claudiao doctor`: active modules, dependencies, drift between installed hooks and the package, orphan worktrees and tokens of the loaded CLAUDE.md files.
- The `security` module gains a judgment layer: the `security-auditor` agent (read-only, by domain or by diff, maturity 0–10 with what to do to level up) and the `/security` command (`audit`, `domain`, `change`, `architecture`, `fix`). `audit` runs 5 auditors in parallel (`access`, `input`, `platform`, `resilience`, `data-ai`) and consolidates a plan in 3 waves. Reports live in `~/.claudiao/security/<repo>/`, outside the repository.
- Module acceptance test in `test/acceptance/security-module.md`, with the `test/fixtures/security-vulnerable/` fixture (one planted flaw per domain).

### Changed

- `/bug`, `/bug-close`, `/eod`, `/plan` and the `fanti-flow-config` skill read project, channels and approvers from `~/.claudiao/local.json` instead of requiring an edit to the skill.
- `/plan` does the technical breakdown itself; it no longer depends on the `implementation-planner` agent.
- `hooks install` keeps the timeout already configured on a claudiao hook instead of resetting it to 5 s; `review-gate` now starts with 15 s.
- The `security-checklist` skill was rewritten on top of OWASP Top 10:2025, ASVS 5.0 L2, OWASP LLM Top 10 and LGPD, with 3 modes (architecture, implementation, audit) and a full checklist in `references/checklist.md`. It now belongs to the `security` module: turning the module off turns the skill off. Scanners never send code out (`semgrep --metrics=off`, `gitleaks --redact`).
- `independent-reviewer` applies Mode 2 of `security-checklist` when the diff touches auth, authz, queries, upload, webhooks, IaC or LLM.
- `init` and `update` now respect the active modules, like `install`: they do not recreate the link of an agent, command or skill from a disabled module. **When upgrading:** without `modules` in `.claudiao.json`, the defaults apply (`core`, `quality`, `security`) and `/bug`, `/bug-close`, `/eod`, `/plan` and `fanti-flow-config` are no longer linked. Whoever uses that flow runs `claudiao install --modules core,quality,security,jira-slack`.

### Removed

- `daily-reporter` agent: no command invoked it; `/bug`, `/bug-close`, `/eod` and `/plan` run the flow themselves.
- `security-specialist` agent: replaced by `security-auditor`, which is read-only. Users of the old one now use `/security`.

## [1.11.1] — 2026-11-17

### Fixed

- `claudiao-review-gate`: in a long session, the `independent-reviewer` review was never recorded and `gh pr create` stayed blocked. When the reviewer was launched, the hook snapshotted every repo touched in the session and blew the 5 s timeout. It now snapshots only the repos cited in the reviewer prompt and the current folder's. Existing installs need to run `claudiao hooks install` again.

### Changed

- `independent-reviewer` agent and `claudiao-review-gate`: the local review before the PR covers only implementation quality; tests, typecheck and build are left to CI.

### Documentation

- README, best practices guide and npm package description without the mentions of plugin management, removed in v1.5.0. Agent and skill counts fixed in the README and the guide.

## [1.11.0] — 2026-11-14

### Added

- `handoff` hook (`Stop`): in a long session (transcript above 300 KB) that edited files of the current repository, including its worktrees, asks Claude once per session for the handoff in `memory/session-handoff.md` and shows the user a reminder to run `/clear` and start the next task fresh. A session that merely ended inside a repository without editing it does not trigger it.
- `/task` skill: before editing, Claude states the goal, files confirmed by search, the existing pattern to copy, the definition of done and what is out of scope. With more than 3 files, it proposes the plan and waits for the ok.

## [1.10.0] — 2026-10-03

### Added

- `brevity` hook (`UserPromptSubmit`): on every user message, reminds Claude to open with the conclusion, ask a single question, not offer a menu of options and not use an ID or acronym without explaining it.

### Changed

- `independent-reviewer` now treats "merged/deployed/CI green" without output that proves it as a `major` finding, and demands simulation, count and a rollback plan for bulk data changes.
- `pr-reviewer`, on a new review of the same PR, compares the SHA with the previous review and lists the new commits before concluding.

## [1.9.1] — 2026-10-03

### Fixed

- `claudiao doctor` no longer reports false problems: it accepts the rules in `~/.claude/rules/` in place of the global CLAUDE.md, ignores the `skills/synced` folder (managed by Claude Code) and no longer warns about missing `tools`, `allowed-tools` and `model`, which are optional (the defaults it showed were also wrong).

## [1.9.0] — 2026-10-03

### Changed

- `claudiao-review-gate`: after a review, the gate counts only what changed since then. A small fix (below the line limit) does not ask for a new review; a large fix asks for an **incremental review** of the diff since the last review, instead of reviewing the whole PR again. Existing installs need to run `claudiao hooks install` again.
- The `independent-reviewer` agent now runs on Sonnet and gains the incremental review mode. The gate asks for `model: "opus"` for PRs above 400 lines.

### Fixed

- The published package no longer ships `BACKLOG.md` and old compiled tests from `dist/lib/__tests__/`: the build now cleans `dist/` before compiling.
- README counts (agents, skills and hooks) matched an old version. A test now fails if the README diverges from the templates.
- `package.json` gained `repository`, `homepage` and `bugs`.

## [1.8.1] — 2026-09-16

### Added

- **Disabled list in `~/.claude/.claudiao.json`**: `init` and `update` no longer recreate the link of an agent, skill or command the user removed. `claudiao remove` records the removal automatically, `claudiao enable <agent|skill|command> <name>` reverts it and `claudiao enable list` shows what is disabled.

### Fixed

- `claudiao-review-gate`: after a review, the PR scope was counted again from the reviewed tree, so the gate started demanding files that had already been merged into the base branch. The base now always stays at the merge-base, and the review stays valid while nothing reviewable changes after it. Existing installs need to run `claudiao hooks install` again, because a hook is a copy, not a symlink.

## [1.8.0] — 2026-09-15

### Added

- **`session-insights` skill**: mines the session history (local extraction, no tokens), groups Claude's recurring mistakes and proposes countermeasures, with mandatory approval before implementing. Includes `extract-episodes.py`, which masks credentials before truncating, and 14 tests.
- **5 enforcement hooks** (`english-code`, `commit-message`, `credentials`, `no-attribution`, `review-gate`), with 453 tests in `templates/hooks/tests` running via `node --test` in `npm test` and CI.
- **`claudiao rules install`** and `claudiao rules list`: install into `~/.claude/rules/` the global rules the hooks enforce. A locally edited rule is never overwritten without `--force`.
- Bundled **`independent-reviewer` agent**, used by `review-gate`. Besides hunting bugs, it answers whether the PR delivers what was asked, follows the project's patterns and has hacks, over-engineering or invented scope.
- `HookCategory.extraEvents`: a category can register the same script on several events. The `matcher` applies only to the events that support it.
- `HookCategory.extraFiles`: files imported by the hook (`lib/portuguese.mjs`, `lib/shell.mjs`) are copied along with the script.
- `SubagentStop` and `UserPromptSubmit` events in the `HookEvent` type.

### Changed

- `review-gate` now blocks **when the PR is opened** (`gh pr create`, `glab mr create`, `hub pull-request`, `gh api .../pulls`, including behind `bash -c`, `eval`, `timeout` and an absolute path), instead of blocking the end of every turn.
- The gate's comparison base is now the **merge-base with the base branch** (`origin/HEAD`, `main`, `master`), no longer the tree at the start of the turn: what counts is what goes into the PR, even if done in earlier turns or sessions. This removed the reflog/checkout heuristic, the round counter and the rebaseline on every message.
- `claudiao hooks list` groups by category instead of repeating the same script once per event.
- `templates/hooks/tests` is no longer published to npm.

### Fixed

- `claudiao-no-attribution` did not install `claudiao-credentials.mjs`, which it depended on: installing only that category produced a hook that broke on every call. The shared function became `lib/shell.mjs`, declared in `extraFiles`, and a test ensures every relative hook `import` is declared.
- `claudiao-no-attribution` let attribution through behind a wrapper (`bash -c`, `sh -c`, parentheses, `nohup`, `timeout`, `command`, `xargs`).
- `claudiao-no-comments` turned off detection for the whole file when there was a stray backtick inside a string: the filter now uses line positions, and the scanner recognizes single and double quotes.
- `claudiao-no-comments` flagged comments in text inside multiline strings (a docstring with a markdown heading, a template literal with slashes), and now exposes its functions without running the CLI when imported.
- `claudiao-commit-message` blocked any command that merely mentioned `git commit` inside a string (`sed`, `echo` of JSON). It now uses `lib/shell.mjs` and only considers segments that start with `git ... commit`.
- `claudiao-no-attribution` blocked documentation that cited a commit and the attribution terms on the same line. The `git` regex also no longer has exponential backtracking.
- Database hosts, Vault users and personal data were removed from the fixtures and the hook messages.
- `npm test` also ran the compiled tests in `dist/`, outdated and failing. It now runs `vitest run src` plus the hook tests.
- CI did not run the test suite: it only ran typecheck, build and `--help`.
- Flaky test in `install-plugin.deprecation.test.ts`: `vi.doMock` depended on module load order and failed in about 1 of every 5 runs.

## [1.7.0] — 2026-07-23

Two workflow reinforcements: a hook that blocks comments in code and turning off Claude Code attribution in commits and PRs.

### Added

- **`no-comments` hook** (bundled): a new `PreToolUse` on `Write|Edit` that **blocks** (`permissionDecision: deny`) any edit that adds comments to source code (`//`, `/* */`, `#`). It only looks at new lines (respects existing comments), ignores non-code files, shebangs and URLs. Install with `claudiao hooks install --only no-comments`.
- **`claudiao attribution` command** (`off`/`on`/`status`): turns off the `🤖 Generated with Claude Code` trailer in PR bodies and the `Co-Authored-By: Claude` in commits, writing `attribution` + `includeCoAuthoredBy` into `~/.claude/settings.json` via an atomic merge. `claudiao init` now turns this off automatically and `claudiao doctor` reports the state.
- Attribution rule in the global `CLAUDE.md` — covers Jira, Slack and docs, which the Claude Code config does not reach.
- Tests: `no-comments` hook integration (11 cases) and `attribution` lib unit tests (10 cases).

## [1.6.0] — 2026-06-11

Slash commands as the third type of managed artifact + the first bundle of commands (fanti-flow).

### Added

- **Slash command management** (`~/.claude/commands/`): `claudiao init` gains the `[4/4] Slash Commands` step, `claudiao list commands`, `claudiao remove command <name>`, relink in `claudiao update` (including orphan cleanup) and diagnosis in `claudiao doctor` (broken symlinks + frontmatter validation). Same strategy as agents: symlink with the external repo > bundled cascade. Rework of PR #8 on top of v1.5.x. There are no bundled commands — the typical source is the `commands/` directory of the external repo.
- `parseCommandFile`/`serializeCommand` in `lib/frontmatter.ts` and `validateCommandFrontmatter` in `lib/validate-frontmatter.ts` — `name` is derived from the filename (commands do not require `name:` in the frontmatter); a missing `description` is an error.
- 24 new tests: commands round-trip, `getCommandsSource` cascade (with a sandboxed `homedir`), validation, and `removeCommand` (the first command test with a mocked interactive flow).

- **fanti-flow bundle** (rework of PR #7): the first set of bundled slash commands — `/bug`, `/bug-close`, `/eod` and `/plan` (Jira+Slack flow with mandatory preview + approval before any write), the `daily-reporter` orchestrator agent and the `fanti-flow-config` configuration skill. Requires authenticated Atlassian (`/v1/mcp`, Streamable HTTP) and Slack MCPs. Everything the flow creates gets the `auto-fanti-flow` label for traceability.

### Fixed

- **`parseAgentFile`/`parseSkillFile` broke with `tools`/`allowed-tools` as a YAML array** (`TypeError: split is not a function`) — a format the validator had accepted since 1.3.2 and Claude Code supports. The parser now normalizes a CSV string or an array.

## [1.5.1] — 2026-06-11

Data-safety patch: fixes three scenarios in which claudião could destroy user files or settings in `~/.claude/`.

### Fixed

- **Backup loss in `createSymlink`**: installing over a real file when an `X.bak` already existed (from a previous install, or a legitimate user file) silently overwrote the backup. The new backup now goes to the next free slot (`X.bak.1`, `X.bak.2`, …) and the existing `.bak` is never touched.
- **Malformed `settings.json` was erased in write flows**: `readSettings()` returned `{}` when the JSON did not parse, and the following write (hooks install/uninstall, statusline install/uninstall) persisted that `{}` over the file — destroying other plugins' hooks, `permissions`, `env`, etc. Write flows now use `readSettingsForWrite()`, which aborts with `MalformedSettingsError` and a clear message; read-only flows (`list`, `doctor`) stay lenient.
- **Non-atomic `settings.json` write**: `writeSettings()` now writes to a temporary file and does an atomic `rename`, removing the risk of a truncated `settings.json` if the process is interrupted mid-write.

### Added

- 13 new tests covering the three scenarios above (`settings-write-safety.test.ts` + `.bak` collision cases in `symlinks.test.ts`).

## [1.5.0] — 2026-04-19

A release with two integrated themes: scope simplification (removal of third-party plugin management) and a new statusline feature.

### Added

- **Context statusline** (`claudiao statusline install|uninstall|list`): a new bundled script (`templates/statusline/context-bar.mjs`) that renders a bar at the bottom of Claude Code with the directory, git branch, model in use, percentage of context used (green <60%, yellow 60-85%, red >85%) and accumulated session cost in USD. Reads `context_window.used_percentage` from the Claude Code 2.1.x schema, falling back to the sum of `input + output + cache_creation + cache_read` over `context_window_size`.
- `src/lib/statusline.ts` library with helpers to install/remove/inspect the `statusLine` in `~/.claude/settings.json`. Follows the same pattern as hooks: copies the script to `~/.claude/statusline/context-bar.mjs` and writes only `statusLine` to `settings.json` (preserves the other fields).
- `claudiao init` now offers the statusline as opt-in (default `yes`) in the interactive flow.
- `claudiao doctor` reports the statusline state (installed by claudião, foreign, or absent).
- 12 unit tests in `src/lib/__tests__/statusline.test.ts` covering detection, script copy, merge into settings.json, and preservation of a statusLine from other sources on uninstall.

### Removed (BREAKING)

- **`claudiao install plugin <name>`** — replaced by a deprecation stub that prints a message and exits with code 1. Use `claude /plugin install <name>` (native to Claude Code).
- **`claudiao list plugins`** — subcommand removed from the parser. Use `claude /plugin list` (native to Claude Code).
- **`src/lib/plugins.ts`** — hardcoded plugin registry (`superpowers`, `get-shit-done`, `claude-mem`) removed. The `PluginInfo` interface was also removed from `src/types.ts`.
- **Plugin prompt in `claudiao init`** — init no longer asks "do you want to install community plugins?".

### Migration

If you used `claudiao install plugin superpowers`, replace it with:

```bash
claude /plugin install superpowers
```

Users upgrading from 1.3.x can opt into the statusline via `claudiao statusline install`. No other feature was affected. Agents, skills, hooks and the global CLAUDE.md keep working exactly as in v1.3.x.

### Rationale

- **Plugin removal**: Claude Code has its own plugin system (`claude /plugin`) maintained by Anthropic. Duplicating that responsibility in claudião added maintenance surface without real value — the hardcoded registry went stale with every new community plugin.
- **Statusline**: whoever uses Opus 4.7 with 1M context needs to know when the session is approaching the limit. Claude Code's statusLine is the natural place to surface that in real time. See `BACKLOG.md` → "Third-party plugin management — removed in v1.5.0".

## [1.3.2] — 2026-04-19

### Fixed

- **Stop hook emitted invalid JSON**: `claudiao-pr-reminder.mjs` used `hookSpecificOutput.hookEventName: "Stop"`, but the Claude Code schema only accepts `hookSpecificOutput` for `PreToolUse`/`UserPromptSubmit`/`PostToolUse`. Switched to a top-level `systemMessage` (a valid field for Stop hooks). Bug introduced in v1.3.0.
- **Frontmatter validator rejected `tools` as a YAML array**: legitimate agents using the `tools:\n  - Read\n  - Write` style (supported by Claude Code) were flagged as `error` in `claudiao doctor`. The validator now accepts a CSV string *or* an array of strings. It only rejects formats that are neither (e.g. a nested object).

## [1.3.1] — 2026-04-19

### Fixed

- Include `CHANGELOG.md` and `BACKLOG.md` in the published npm tarball (missing from v1.3.0 tarball).
- Exclude test files (`dist/**/__tests__/**`, `dist/**/*.test.*`) from the published package via a dedicated `tsconfig.build.json` used by `npm run build`.
- Complete DEBT-001 coverage: all catch blocks in `install-plugin.ts`, `doctor.ts`, `init.ts` and `update.ts` now carry an explicit `// expected:` comment or active treatment (log/surface).

## [1.3.0] — 2026-04-19

### Added

- **Stop hook (`pr` category)**: a new hook that runs on Claude Code's `Stop` event, reminding about `/pr-template` and `/security-checklist` when a session with edits ends. Detects read-only sessions via `tool_use_count`, `has_edits` or parsing `transcript_path`, and stays silent when there is nothing to remind. Closes the loop of the flow identified in the 2026-04-18 validation — complements the `PreToolUse` hooks that only covered the editing phase.
- The `HookEvent` type in `src/lib/hooks.ts` includes `Stop` besides `PreToolUse`/`PostToolUse`. `HookCategory.matcher` is now `string | null` to allow events without a matcher (such as `Stop`).
- **Verbose mode** via the global `--verbose` (`-v`) flag or the `CLAUDIAO_DEBUG=1` env var. `debug()` in `src/lib/format.ts` emits `[debug]` lines on stderr explaining path resolution, silenced catches and symlink decisions. The env var always wins over `--verbose=false` to make CI/scripts easier.
- `dryRunnable(ctx, action, message)` helper in `src/lib/dry-run.ts`. Replaces the duplicated dry-run if/else in `init`, `update` and `remove`.
- `output` namespace in `src/lib/format.ts` exposing `info/success/warn/error/debug/raw/table/json/banner/dim/heading/separator`. Respects `setQuiet` and `setJsonMode` — allows implementing `--quiet`/`--json` in the future without touching every command.

### Changed

- `claudiao hooks list` and the `uninstall` confirmation dialog show `(none)` for hooks without a matcher (they used to show an empty string).
- Command output routed entirely through `src/lib/format.ts` (no direct `console.log` in `init`, `update`, `remove`, `list`, `doctor`, `hooks`, `install-plugin`, `create`). Visible behavior unchanged.
- Silent catch blocks in `paths.ts`, `hooks.ts`, `symlinks.ts`, `init.ts`, `update.ts`, `list.ts`, `doctor.ts` and `install-plugin.ts` now carry an `// expected: <reason>` comment and (when it makes sense) log the error via `debug()`.

### Docs

- New **"Troubleshooting"** section in the README showing how to run with `--verbose`/`CLAUDIAO_DEBUG=1`.
- New **"Relationship with other Claude Code plugins"** section in the README clarifying that `superpowers`/`get-shit-done` are separate Claude Code plugins, installed via `claude /plugin install` — not bundled in the claudiao package.
- The BACKLOG records the decision to postpone opt-in bundles (formerly FEAT-023) for lack of a concrete use case; it will be revisited when there are at least 3 different user requests to package their own sets of agents/skills.

## [1.2.1] — 2026-04-18

### Fixed

- **1.2.0 regression**: `claudiao doctor` reported every valid symlink as broken when run from a CWD different from the symlink's directory. The check used `existsSync(readlinkSync(path))`, which resolves relative paths against `process.cwd()`. Validation is now centralized in `isSymlinkBroken` (`src/lib/symlinks.ts`) and resolves against the symlink's directory.
- `claudiao hooks install --only a,b` silently ignored the first category. `mergeHooksIntoSettings` ran the cleanup step inside the per-category loop, so the second iteration erased the entries the first had just written.
- The migration hook now fires on `Write|Edit` instead of only `Write`, covering edits of existing SQL migrations. 1.2.0 installs are silently auto-migrated on the next `claudiao hooks install` (only entries managed by claudião are changed).

### Added

- `claudiao hooks uninstall --only <categories>` — parity with `install`. Removes only the given categories, preserving the others and other plugins' hooks.
- `parseOnlyFlag` helper in `src/lib/hooks.ts` shared by install and uninstall (trim, lowercase, dedupe, id validation).
- `migrateClaudiaoHookMatchers` helper in `src/lib/hooks.ts` that realigns outdated matchers from old installs with the canonical value of the current `HOOK_CATEGORIES`.

## [1.2.0] — 2026-04-18

### Added

- `claudiao list agents` and `list skills` now show a `[core|external|local]` column that identifies where the file lives (bundled package, external repo configured via `repoPath`, or created manually by the user).
- `getInstallSource` helper in `src/lib/symlinks.ts` resolves a symlink's origin by comparing the target with `PACKAGE_ROOT`.

### Changed

- **Bundled hooks rewritten in Node.js** (`.mjs`). The 4 reminders (`security`, `ui`, `migration`, `commit`) now work on Linux, macOS and native Windows without depending on bash, grep or sed. Resolves FEAT-028 from the backlog. `claudiao hooks install` migrates legacy `.sh` entries in `~/.claude/settings.json` automatically and removes orphan `.sh` scripts from `~/.claude/hooks/`.
- `claudiao update` now updates the `version` field in `.claudiao.json` on every run, reflecting the installed package.
- `claudiao doctor`, `update`, `init` and `create` share the same frontmatter validation logic via `src/lib/validate-frontmatter.ts`.

### Fixed

- **BUG-001**: `.claudiao.json` now records the real package version read from `package.json` instead of the hardcoded `"1.0.0"` fallback. `claudiao update` syncs the field on every run.
- **BUG-002**: symlinks created in `~/.claude/` now use relative paths instead of absolute ones, surviving `nvm`/`volta` changes, renaming of the install directory or migration between machines. On Windows (junctions), absolute paths are kept due to an OS restriction.
- **DEBT-004**: frontmatter validation now runs in `init`, `update` and `create` — agents/skills with invalid frontmatter are reported with `✗` and skipped instead of being installed silently. Warnings (short description, no explicit trigger) still install but show up in the output.
- **DEBT-007**: bundled hooks now have integration tests that `spawnSync` the real scripts with a JSON payload via stdin (15 tests covering positive match, negative match, filenames with special characters and malformed JSON).

## [1.1.0] — 2026-04-17

### Added

- Hook system (`claudiao hooks install|uninstall|list`) that reminds to invoke skills at key moments: editing an endpoint (`/security-checklist`), a component (`/ui-review-checklist`), an SQL migration (`/sql-templates`) and a commit (conventional commit validation).
- Frontmatter validation in `doctor` — detects agents/skills with missing or malformed `name`/`description`/`tools`/`model`, with error/warn severity.
- Integration guide for cloud CLIs (AWS, Azure, GCP) for the `aws-specialist`, `azure-specialist` and `gcp-specialist` agents.

### Changed

- `pr-reviewer` template reinforced with a stricter checklist.
- Skill templates revised to include explicit triggers ("use when", "ative quando") in the frontmatter.
- Global CLAUDE.md hardened: more explicit universal code rules, senior level as default.
- Vitest downgraded to v3.x — compatibility with Node 18 LTS.

## [1.0.0] — 2026-03-20

### Added

- Initial release.
- `claudiao` CLI with the `init`, `update`, `doctor`, `list`, `create`, `remove`, `install` commands.
- 18 specialized agents (architect, aws/azure/gcp-specialist, database-specialist, dod-specialist, idea-refiner, implementation-planner, nodejs-specialist, pr-reviewer, product-owner, project-manager, prompt-engineer, python-specialist, react-specialist, security-specialist, test-specialist, uxui-specialist).
- 9 skills (architecture-decision, meet-dod, pm-templates, pr-template, product-templates, python-patterns, security-checklist, sql-templates, ui-review-checklist).
- Opinionated global CLAUDE.md (pt-BR, TypeScript strict, senior level).
- Interactive wizard for creating agents and skills.
- Registry of 3 community plugins (superpowers, get-shit-done, claude-mem).
- Doctor with installation and symlink diagnosis.
- Support for an external agents/skills repo via `.claudiao.json` → `repoPath`.

[Unreleased]: https://github.com/fanticheli/claudiao/compare/v1.2.1...HEAD
[1.2.1]: https://github.com/fanticheli/claudiao/compare/v1.2.0...v1.2.1
[1.2.0]: https://github.com/fanticheli/claudiao/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/fanticheli/claudiao/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/fanticheli/claudiao/releases/tag/v1.0.0
