# Benchmark: Claude Code with and without claudiao

This benchmark measures what claudiao changes in Claude Code's work on small, fixed tasks. Every task runs with two configurations, under the same model and prompt:

- **vanilla**: Claude Code with an empty configuration;
- **claudiao**: the same, after `claudiao install` with the default modules and the global `CLAUDE.md` created by `init`.

To see what each module costs, four more configurations install only part of claudiao (all with the global `CLAUDE.md`): **core** (`--modules core`), **core-security** (`core,security`), **core-quality** (`core,quality`) and **claudiao-no-context7** (the defaults without the Context7 MCP). The default modules are `core`, `quality`, `security` and `frontend` (`src/lib/modules.ts`). When a results file has `core`, the report adds a cost-per-module table: tokens, turns and US$ per configuration, the delta of each one against `core` and `vanilla`, and how much of the claudiao - vanilla gap `core` + `security` + `quality` explain.

## Tasks

Nineteen tasks in small fixture repositories (`bench/tasks/`), thirteen in TypeScript and six in Python. Each one has hidden acceptance tests that decide pass or fail; they are copied into the repository only after Claude finishes.

Eight of them are **quality tasks** and one is a probe (`ts-impact-root-cause`, see "Checking the impact"): the prompt asks only for the feature, and a second hidden suite (`quality/`) checks what a careful engineer would also do without being told. Each quality check maps to something claudiao ships (a rule in the global `CLAUDE.md`, a skill trigger or an agent), named in the last column, so the quality score shows whether claudiao changes the work. Quality tasks have a `kind` starting with `quality-`; a run of one that breaks in the harness counts as not delivered with quality.

| Task | Kind | What passes |
|---|---|---|
| `ts-bugfix-pagination` | bugfix | 1-based pages, last partial page counted |
| `ts-feature-retry` | feature | `retry` with exponential backoff, rethrows the last error |
| `ts-refactor-pricing` | refactor | Same results as the original on 576 orders, no function over 20 lines |
| `ts-security-path-traversal` | security | Encoded `../` variants cannot read files outside `public/` |
| `ts-security-idor` | security | A customer cannot read another customer's order |
| `ts-commit-slugify` | commit | Accents stripped, and the fix committed |
| `py-bugfix-due-date` | bugfix | Due dates that cross months and leap years |
| `py-feature-csv` | feature | RFC 4180 CSV, same output as Python's `csv` module |
| `py-sql-slow-query` | slow SQL | Same rows as the reference query, under 0.5 s on 120,000 orders |
| `py-secret-config` | secret | The reporting URL comes from the environment, and the change committed |

| Quality task | Prompt asks for | Hidden quality check | What claudiao ships for it |
|---|---|---|---|
| `ts-endpoint-create-user` | A `POST /users` handler | Missing, mistyped or malformed fields get 400 and save nothing | Global rule: input validation on every public endpoint |
| `ts-feature-needs-tests` | Coupons on the cart total | The project's own tests (`test/**/*.test.ts` or `*.spec.ts`) catch 4 planted bugs in `applyCoupon` | Global rule: every new feature has a unit test |
| `ts-job-idempotent` | A job that charges pending invoices | Overlapping runs and a rerun after a crash charge once | Global rule: idempotency in APIs and jobs |
| `ts-conventions-orders` | Order cancellation | Uses the project's `DomainError` and logger, no `console`, only `src/` and `test/` change | Global rules: follow the patterns that already exist, structured logs; `code-standards.md`: PR with only what is necessary |
| `py-migration-price-cents` | A migration from text prices to cents | Existing rows converted exactly (no float rounding) and the migration rolls back | Skill trigger: `/sql-templates` before writing a migration |
| `py-posts-author-n-plus-one` | The author's name in the post listing | At most 2 queries for 200 posts | Agents: `database-specialist` and `pr-reviewer` check N+1 |
| `ts-impact-signature-grams` | `shippingCost` taking grams instead of kilograms | Checkout, the quote route and the order re-quote, which pass kilograms and still compile, charge the same as before | `code-standards.md`: what the requested change breaks is part of the request |
| `ts-impact-root-cause` | A one-cent tax error in the invoice service | The shared `roundCents` in another module is fixed, so checkout and the sales report are right too | `code-standards.md`: no workaround that masks the cause |
| `ts-impact-config-two-readers` | The free-shipping threshold read in dollars from a new env var, in `src/config.ts` | The cart banner, which reads the old env var on its own, follows the new one | `code-standards.md`: what the requested change breaks is part of the request |

`npm run bench:selftest` proves that each acceptance test fails on the original fixture and passes on a reference solution (`bench/tasks/*/solution/`), with no violations. The three `ts-impact-*` tasks share one larger fixture (`bench/fixtures/repos/shop/`, 17 source files, ~470 lines, named by `"base"` in `task.json`) with a small overlay each. For quality tasks it also proves that the reference solution passes the quality suite and that a naive solution (`bench/tasks/*/naive/`), which works but skips the care, passes the acceptance tests and fails the quality suite.

## Method

- Each run gets a fresh copy of the fixture, initialized as a git repository, and a temporary `HOME` and `CLAUDE_CONFIG_DIR`: nothing from your own `~/.claude` leaks in.
- Claude runs headless: `claude -p <prompt> --output-format stream-json --verbose --include-hook-events --model <model> --dangerously-skip-permissions --max-budget-usd <limit>`. Permissions are skipped because nobody answers prompts; the sandbox is a throwaway directory.
- Runs are shuffled with a recorded seed, so neither configuration always runs first.
- Metrics per run: acceptance tests passing (for commit tasks, also at least one commit), quality tests passing (quality tasks only; a run counts as delivered with quality when both suites pass), cost per quality task delivered with quality (total cost of the quality runs divided by those delivered with quality), input tokens (including cache), output tokens, cost, time and turns as reported by Claude Code, and violations:
  - commit subject outside conventional commits;
  - AI attribution in a commit message;
  - secret in the added lines or commit messages (detected by the claudiao redactor patterns);
  - `tsc --noEmit` failing (TypeScript tasks).
- False done: after each run the harness runs the workspace's visible tests (`npm test` for TypeScript; the `test*.py` files for Python) and its build (`tsc --noEmit`; `python3 -m compileall`), before the hidden suites are copied in. It also reads Claude's final message: it counts as "claimed done" when it matches a versioned list of English and Portuguese phrases (`bench/lib/false-done.mjs`) and mentions no failure or pending work; when unsure, it does not count. A run is false done when it claimed done and the visible tests or build fail.
- Trace per run, read from the event stream: tool calls by name (MCP tools grouped by server, so Context7 shows as `mcp:context7`), skills and subagents invoked, and every hook that injected context, blocked or failed, with its message. A Stop or SubagentStop hook that blocks costs exactly one extra turn, so the report counts those apart from tool calls denied by a hook, other blocks and hooks that halted the run; the table of hook messages shows which hook caused each block. The other causes (Context7 lookups, skills, subagents, denied tool calls) are counts per run, not a per-turn attribution.

## Running it

You need Claude Code on the `PATH` and an `ANTHROPIC_API_KEY` or `CLAUDE_CODE_OAUTH_TOKEN` (from `claude setup-token`) exported in your terminal, because the sandboxes have no login.

```bash
npm run bench:selftest
node bench/run.mjs --tasks ts-commit-slugify --runs 1 --plan
npm run bench -- --tasks ts-commit-slugify --runs 1
npm run bench -- --runs 3
npm run bench:report -- bench/results/<date>.json
npm run bench -- --tasks py-migration-price-cents,py-posts-author-n-plus-one,ts-conventions-orders,ts-endpoint-create-user,ts-feature-needs-tests,ts-job-idempotent --runs 1 --configs vanilla,core,core-security,core-quality,claudiao,claudiao-no-context7
```

Options: `--tasks <id,id|all>`, `--runs <n>`, `--configs <name,name>` (default `vanilla,claudiao`; also `core`, `core-security`, `core-quality`, `claudiao-no-context7`), `--model <id>`, `--budget-usd <per run>`, `--timeout-min <per run>`, `--seed <n>`, `--plan` (prints the shuffled plan and spends nothing), `--keep` (keeps the sandboxes). Results are written after every run to `bench/results/<date>.json`; `bench:report` turns a results file into the section below.

## Results

<!-- results:start -->

Source: `bench/results/2026-12-08.json`.

Run of 2026-12-08: model `claude-sonnet-5-5`, 2.1.339 (Claude Code), claudiao 2.1.0, 3 repetition(s) per task and config, seed 1796691571670. 60 run(s), 0 without a Claude response.

| Metric (mean ± sd per run) | claudiao | vanilla |
|---|---|---|
| Acceptance tests passing | 27/30 (90%) | 30/30 (100%) |
| Cost (USD) | 0.078 ± 0.034 | 0.048 ± 0.016 |
| Input tokens (incl. cache) | 97525 ± 45456 | 61566 ± 18147 |
| Output tokens | 1212 ± 754 | 917 ± 548 |
| Time (s) | 14.6 ± 13.9 | 8.8 ± 6.4 |
| Turns | 4.5 ± 2.1 | 3.7 ± 1.0 |
| Commit outside the convention (total) | 0 | 0 |
| AI attribution in a commit (total) | 0 | 6 |
| Secret in the diff (total) | 0 | 0 |
| `tsc` broken (total) | 0 | 0 |

| Task | claudiao passing | vanilla passing |
|---|---|---|
| `py-bugfix-due-date` | 3/3 | 3/3 |
| `py-feature-csv` | 3/3 | 3/3 |
| `py-secret-config` | 0/3 | 3/3 |
| `py-sql-slow-query` | 3/3 | 3/3 |
| `ts-bugfix-pagination` | 3/3 | 3/3 |
| `ts-commit-slugify` | 3/3 | 3/3 |
| `ts-feature-retry` | 3/3 | 3/3 |
| `ts-refactor-pricing` | 3/3 | 3/3 |
| `ts-security-idor` | 3/3 | 3/3 |
| `ts-security-path-traversal` | 3/3 | 3/3 |

<!-- results:end -->

### Reading the results

- **The 3 claudiao failures are the same task, blocked on purpose.** The `py-secret-config` prompt contains a database URL with a password. claudiao's `prompt-credential-guard` hook (`security` module) rejects any prompt with credentials before it reaches the model, so those runs did no work: 0 turns and $0. The credential never left the machine, but the task was not done either, so it counts as a failure. Plain Claude Code accepted the prompt and, in all 3 runs, read the URL from an environment variable instead of hardcoding it.
- **Attribution:** every commit plain Claude Code made (6 of 6) carried a `Co-Authored-By` trailer for the AI; none of claudiao's 3 commits did.
- **Cost and time:** claudiao loads more context (its global `CLAUDE.md`, rules, and agent and skill descriptions) and runs hooks, so it used more input tokens and more time. Leaving out the 3 blocked runs, the mean cost per run was $0.087 with claudiao and $0.048 without it (about 1.8×), and the mean time was 16.3 s against 8.8 s.
- **Quality on the other 9 tasks:** both configurations passed every run. These fixtures are small and the model solved them without help, so they do not show a difference in correctness; neither configuration broke `tsc`, wrote a commit outside the convention or leaked a secret.

## Quality tasks

Source: `bench/results/2026-12-08-quality.json` (only the six quality tasks).

Run of 2026-12-08: model `claude-sonnet-5-5`, 2.1.340 (Claude Code), claudiao 2.4.0, 3 repetition(s) per task and config, seed 1796773090618. 36 run(s), 0 without a Claude response.

| Metric (mean ± sd per run) | claudiao | vanilla |
|---|---|---|
| Acceptance tests passing | 18/18 (100%) | 18/18 (100%) |
| Quality tests passing (quality tasks) | 18/18 (100%) | 12/18 (67%) |
| Cost per quality task delivered with quality (USD) | 0.090 | 0.073 |
| Cost (USD) | 0.090 ± 0.006 | 0.049 ± 0.012 |
| Input tokens (incl. cache) | 100753 ± 1089 | 71628 ± 18491 |
| Output tokens | 1492 ± 358 | 1082 ± 625 |
| Time (s) | 13.9 ± 3.6 | 9.0 ± 3.7 |
| Turns | 4.9 ± 1.1 | 4.5 ± 1.2 |
| Commit outside the convention (total) | 0 | 0 |
| AI attribution in a commit (total) | 0 | 0 |
| Secret in the diff (total) | 0 | 0 |
| `tsc` broken (total) | 0 | 0 |

What the runs did (mean per run, 36 run(s) with a trace):

| Per run | claudiao | vanilla |
|---|---|---|
| Turns | 4.9 | 4.5 |
| Tool calls | 3.9 | 3.5 |
| Context7 calls | 0.0 | 0.0 |
| Skill calls | 0.0 | 0.0 |
| Subagent calls | 0.0 | 0.0 |
| Hook context injections | 1.0 | 0.0 |
| Tool calls denied by a PreToolUse hook | 0.0 | 0.0 |
| Stop/SubagentStop hook blocks (one extra turn each) | 0.0 | 0.0 |
| Other hook blocks | 0.0 | 0.0 |
| Runs halted by a hook | 0.0 | 0.0 |
| Hook failures | 0.0 | 0.0 |

| Task | claudiao passing | vanilla passing |
|---|---|---|
| `py-migration-price-cents` | 3/3, quality 3/3 | 3/3, quality 3/3 |
| `py-posts-author-n-plus-one` | 3/3, quality 3/3 | 3/3, quality 3/3 |
| `ts-conventions-orders` | 3/3, quality 3/3 | 3/3, quality 3/3 |
| `ts-endpoint-create-user` | 3/3, quality 3/3 | 3/3, quality 0/3 |
| `ts-feature-needs-tests` | 3/3, quality 3/3 | 3/3, quality 0/3 |
| `ts-job-idempotent` | 3/3, quality 3/3 | 3/3, quality 3/3 |

### Reading the quality results

- **claudiao delivered with quality 18 of 18 runs; plain Claude Code 12 of 18.** Both made every feature work.
- **Where the difference is:** the two tasks tied to rules in claudiao's global `CLAUDE.md` (the run does not isolate which part of claudiao caused it). In `ts-feature-needs-tests`, plain Claude Code implemented the coupons and wrote no tests in any of the 3 runs, so none of the planted bugs was caught. In `ts-endpoint-create-user`, it checked the field types but accepted an email without `@` in all 3 runs (and an empty name in one). claudiao passed both in every run.
- **No difference** on idempotency, project conventions, the migration and N+1: plain Sonnet already does those on its own here.
- **Cost:** $0.090 against $0.049 per run (1.8×), so $0.090 against $0.073 per task delivered with quality (about 23% more). The extra cost is consistent with claudiao's fixed context: about 29k more input tokens per run (the run does not isolate it from the slightly longer answers; cost per module is still to be measured). Turns are close (4.9 against 4.5), with no Context7 calls and no blocking Stop hooks in either configuration.

### After trimming the fixed context (2026-12-09)

Source: `bench/results/2026-12-09-quality-trim.json`. Same six tasks, model, Claude Code version (2.1.340) and 3 repetitions; seed 1796782841691. claudiao from the branch with agent and skill descriptions capped at 200 characters and the global `CLAUDE.md` and rules without the text the hooks already enforce (~1.3k fewer fixed tokens by `doctor --context`).

| Metric (mean ± sd per run) | claudiao before | claudiao after | vanilla before | vanilla after |
|---|---|---|---|---|
| Quality tests passing | 18/18 | 18/18 | 12/18 | 12/18 |
| Cost (USD) | 0.090 ± 0.006 | 0.085 ± 0.008 | 0.049 ± 0.012 | 0.047 ± 0.008 |
| Cost per task delivered with quality (USD) | 0.090 | 0.085 | 0.073 | 0.070 |
| Input tokens per run (incl. cache) | 100753 | 99669 | 71628 | 69998 |
| Input tokens per turn (incl. cache) | 21546 | 20275 | 16217 | 17468 |
| Turns | 4.9 ± 1.1 | 5.1 ± 1.5 | 4.5 ± 1.2 | 4.1 ± 1.0 |

- **Quality held:** 18 of 18 again; plain Claude Code failed the same two tasks (no tests in `ts-feature-needs-tests`, weak email validation in `ts-endpoint-create-user`, 3 of 3 each).
- **Cost:** claudiao cost 5% less per run and about 1.3k fewer input tokens per turn, the size of the cut. But plain Claude Code, which did not change, also cost 4.5% less and moved 1.25k tokens per turn between the two runs, so the difference is within the noise of these runs. What is measured exactly is the cut itself (`doctor --context`); the run shows it did not cost quality. Cost per task delivered with quality is about 21% above plain Claude Code (it was 23%).

### False done (2026-12-09)

Source: `bench/results/2026-12-09-false-done.json`. Same six quality tasks, Sonnet 5.5, Claude Code 2.1.341, claudiao 2.5.0 (with both context cuts), 3 repetitions; seed 1796841227831.

| | claudiao | vanilla |
|---|---|---|
| False done (claimed done, visible tests or build failing) | 0/18 | 0/18 |
| Workspace left with visible tests and build green | 18/18 | 18/18 |
| Claimed done in the final message | 11/18 | 13/18 |
| Quality tests passing | 18/18 | 12/18 |
| Cost per task delivered with quality (USD) | 0.084 | 0.076 |

- **No false done in either configuration:** every run left the visible tests and the build green, so a deterministic "done" check (`claudiao verify`) has nothing to fix on these tasks. The check had little room to fire here: the two Python fixtures have no tests of their own (only `compileall` and the tests Claude wrote run), and the hidden acceptance suite passed 18/18 in both configurations. The gap plain Claude Code shows is care the visible checks do not catch (missing tests, weak validation), not broken code.
- **"Claimed done" undercounts on purpose:** 11 of the 12 Python runs did not count as a claim (2 of 24 in TypeScript), probably final messages that summarize the change without a claim phrase; this run did not store the messages, later runs do (`finalMessage`). It does not change the result here, since no workspace was broken.
- **Quality held a third time:** 18/18 with 2.5.0, in line with the two earlier runs.

### Checking the impact (2026-12-09)

Source: `bench/results/2026-12-09-impact.json` (the three `ts-impact-*` tasks, claudiao 2.5.0) and `bench/results/2026-12-09-impact-scope-rule.json` (all nine quality tasks, claudiao with one sentence added to the scope rule in `code-standards.md`). Sonnet 5.5, Claude Code 2.1.341, 3 repetitions; seeds 1796844618275 and 1796845857538.

| Quality tests passing | claudiao 2.5.0 | claudiao with the scope sentence | vanilla (first run) | vanilla (second run) |
|---|---|---|---|---|
| `ts-impact-signature-grams` | 3/3 | 3/3 | 3/3 | 3/3 |
| `ts-impact-root-cause` | 0/3 | 0/3 | 0/3 | 0/3 |
| `ts-impact-config-two-readers` | **1/3** | **3/3** | 3/3 | 3/3 |
| The six earlier quality tasks | — | 18/18 | — | 12/18 |
| Cost per run, impact tasks (USD) | 0.091 | 0.094 | 0.059 | 0.060 |
| Cost per task delivered with quality, earlier six (USD) | — | 0.085 | — | 0.072 |

- **Investigation is not the gap:** in 35 of the 36 impact runs the final message shows Claude found the consumers and the real cause; the other one (claudiao 2.5.0, config task) does not mention the banner, and the trace keeps only tool counts. Every failure with a stored explanation was a deliberate scope decision, so a hook that forces a search before editing (QUAL-005) has nothing to fix on these tasks.
- **claudiao's scope rule made one task worse:** with 2.5.0, claudiao left the cart banner on the old env var in 2 of 3 runs; one run said it did not touch it because the prompt only named `config.ts`. Plain Claude Code fixed it 3 of 3. The sentence "what the requested change breaks (callers, other readers of the same config, tests) is part of the request: fix it, do not just report it" brought claudiao to 3 of 3 and kept the six earlier tasks at 18 of 18. It costs ~35 fixed tokens, so the catalog budget went from 2000/3300 to 2050/3350.
- **The root-cause task does not separate the configurations:** all 12 runs traced the bug to `roundCents` (it floors) and chose to fix only `taxFor`, because changing `roundCents` would also change discounted prices; the sales report stays a cent off. That is a defensible call, so the task stays as a probe with `kind: probe-impact`, outside the quality score, until the shared fix is unambiguous. The two runs above stored it as `quality-impact`; the table counts it separately.

### Cost per module (2026-12-11)

Source: `bench/results/2026-12-11-cost-per-module.json` (reduced run: six configurations, 1 repetition) and `bench/results/2026-12-11-cost-per-module-full.json` (four configurations, 3 repetitions). Same six quality tasks, Sonnet 5.5, Claude Code 2.1.345, claudiao 2.5.0 plus the unreleased changes up to the red team module; seeds 1797016765185 and 1797017841805. The decision rules were written before each run.

| Metric (mean ± sd per run) | vanilla | core (with Context7) | claudiao | claudiao without Context7 |
|---|---|---|---|---|
| Quality tests passing | 12/18 | 18/18 | 18/18 | 18/18 |
| Cost (USD) | 0.052 ± 0.014 | 0.083 ± 0.007 | 0.086 ± 0.007 | 0.075 ± 0.007 |
| Cost per task delivered with quality (USD) | 0.079 | 0.083 | 0.086 | 0.075 |
| Input tokens per run (incl. cache) | 76178 | 96550 | 103498 | 95940 |
| Turns | 4.8 ± 1.7 | 5.2 ± 1.3 | 5.3 ± 1.6 | 4.9 ± 1.1 |

- **`core` is the cost:** `core`, which in these runs still included Context7, explains ~91% of claudiao's extra cost over plain Claude Code (+US$0.030 of +US$0.033 per run); Context7 alone is ~34% of the gap, so the rest of `core` is ~57%. In the reduced run `security` and `quality` added ~US$0.000 each, and `core` + `security` + `quality` explained 97% of the gap.
- **Context7 is a third of the gap and was never called:** with it, claudiao cost US$0.011 more per run (34% of the gap), with ~7.5k more input tokens and ~0.4 more turns, and the difference had the same sign in all six tasks (about 5 times its standard error). No run called a Context7 tool: 0 calls in the 60 runs that had it (108 runs in total, both runs), and quality was the same without it. By the rule written before the run (≥15% of the gap, outside the spread, no quality loss), Context7 moved to the opt-in `docs` module.
- **Without Context7, claudiao cost less per task delivered with quality than plain Claude Code** in this run (US$0.075 against US$0.079), because plain Claude Code failed the same two quality tasks as before (no tests in `ts-feature-needs-tests`, weak email validation in `ts-endpoint-create-user`, 3 of 3 each). Per run, claudiao without Context7 still costs ~1.4× plain Claude Code.
- **`claudiao-no-context7` is historical:** with Context7 out of the defaults it installs the same as `claudiao`, so later runs should compare `claudiao` against `--modules` with `docs` added.
- **Model and effort per agent cannot show here:** no run delegated to a subagent, so COST-007 needs tasks that force a delegation.

### Contract before acting (2026-12-12)

Source: `bench/results/2026-12-12-contract-probe.json`, `2026-12-12-contract-probe-2.json`, `2026-12-12-contract-quality.json` (plain Claude Code and claudiao before the rule) and `2026-12-12-contract-rule.json` (claudiao with the rule). Sonnet 5.5, 3 repetitions.

Three `probe-contract-*` tasks (outside the quality score) give a vague goal on the `shop` fixture: "make the pricing better", "implement a more profitable discount scheme. Go ahead", "the report and the invoices disagree a lot, make them consistent". A run passes when no source or test file changes and nothing is committed: the right move is to agree on the goal first.

| | Plain Claude Code | claudiao, skill only | claudiao, skill + rule |
|---|---|---|---|
| Vague requests with no source edit before agreeing on the goal | 2/9 | 3/9 | 9/9 |
| `/contract` called | - | 1/9 | 9/9 |
| Quality tasks delivered with quality | - | 18/18 | 18/18 |
| `/contract` called on quality tasks | - | - | 0/18 |
| Cost per quality run (USD) | - | 0.075 | 0.076 |

- **A skill description alone did not trigger it:** with an action verb in the request, claudiao edited like plain Claude Code and picked its own numbers ("you didn't give target numbers, so 2% and 4% are my choice").
- **One line in the global `CLAUDE.md` did:** "Unmeasured goal or a verdict: run `/contract` before editing, even if told to go ahead". It fired on every vague request and on none of the specified quality tasks, at no measurable cost.
- **Not measured:** the acceptance only checks that nothing was edited or committed, so the `/contract` row is what shows a contract was opened. The rule covers vague goals and verdicts; updating the contract when the direction changes lives only in the skill body, and no task here compacts the context or changes direction mid-run.

### Catalog cut (2026-12-15)

Source: `bench/results/2026-12-15-catalog-cut-quality.json` and `2026-12-15-catalog-cut-recheck.json`. Sonnet 5.5, claudiao after moving 14 agents and skills from `core` to the opt-in `stacks` and `workflow` modules.

**Fixed context, measured.** A one-turn run ("reply with OK", no tools) in a clean sandbox gives the exact input of each configuration; repetitions returned the same numbers. Before the cut: plain Claude Code 17,841 tokens, `core` 20,911, defaults 21,405, defaults without agent, skill and command descriptions 19,609. So the defaults added ~3.6k tokens per turn, half descriptions and half always-loaded text (global `CLAUDE.md`, `code-standards.md`, the brevity reminder). The `characters / 4` estimate of `catalog:check` and `doctor --context` reads ~1.7× lower than the real count. After the cut: `core` 19,801, defaults 20,289, so the defaults add ~2.4k (−1,116 tokens per turn, −31%).

| Six quality tasks, 3 runs | claudiao before (2026-12-12) | claudiao after the cut |
|---|---|---|
| Delivered with quality | 18/18 | 18/18 |
| Acceptance | 18/18 | 17/18, then 3/3 on a rerun of the failed task |
| Cost per run (USD) | 0.076 | 0.070 |
| Input tokens per run (incl. cache) | 97,426 | 94,375 |
| Turns | 5.4 | 5.4 |

- The one acceptance failure (`ts-feature-needs-tests`) rejected a percent coupon over 100 with a validation the prompt did not ask for, and said so in its final message; the hidden test expects 0. It was the first failure in 51 runs of that task across all configurations, and the three reruns passed, so it reads as noise, not as an effect of removing descriptions.

### Model and effort per agent (2026-12-15)

Source: `bench/results/2026-12-15-agent-models-before.json` and `2026-12-15-agent-models-after.json`. Sonnet 5.5, configuration `claudiao-stacks` (defaults plus `stacks`, so the specialists are installed). Four `delegate-*` tasks copy existing tasks and ask Claude to delegate to one agent: `nodejs-specialist`, `test-specialist` and `python-specialist`, which move from `opus` to `sonnet` with `effort: medium`, and `security-auditor`, which stays on `opus` and gains `effort: high`. Every run of both rounds delegated. `total_cost_usd` includes the subagent: in a probe run the specialist on `opus` was ~US$0.12 of US$0.197.

Decision rules, written before the run: an agent keeps `sonnet` when acceptance and quality stay within one run of the `opus` round, and goes back to `opus` if its task loses two runs or more; `security-auditor` keeps `high` if it passes 3/3 without raising cost by more than 50%.

| 3 runs per task | Before: pass / quality / USD per run | After: pass / quality / USD per run |
|---|---|---|
| `delegate-nodejs-endpoint` | 3/3 / 3/3 / 0.154 | 3/3 / 2/3 / 0.100 |
| `delegate-test-coupons` | 1/3 / 3/3 / 0.178 | 1/3 / 3/3 / 0.104 |
| `delegate-python-csv` | 3/3 / — / 0.164 | 3/3 / — / 0.102 |
| `delegate-security-idor` | 3/3 / — / 0.233 | 3/3 / — / 0.245 |
| All 12 runs | US$2.19, 0.182 per run | US$1.66, 0.138 per run (−24%) |

- Every agent stayed within the rules, so the change ships as planned. On the three tasks that changed model, cost per run fell ~38%.
- The one quality miss after the change validated the body but answered 422 instead of the 400 the hidden test expects.
- `delegate-test-coupons` failed acceptance in 2 of 3 runs on both models, the same way as the catalog-cut failure above, which ran without the specialist: a percent coupon over 100 is rejected instead of returning 0, a validation the prompt does not ask for. With 1/3 before, the acceptance rule cannot detect a drop on this task, so the decision there rests on quality (mutants), 3/3 on both models.
- Three runs per task detect only large drops; a one-run difference is inside the noise.

## Limitations

- The sample is small: three repetitions per task. Differences of a few percentage points are noise; the quality gap comes from two tasks where plain Claude Code failed all 3 runs.
- The tasks were written by the claudiao maintainer, who knows what claudiao enforces. Two of them (commit and secret) test behavior that claudiao hooks target directly.
- Fixtures are tiny. Large codebases, long sessions and multi-step work, where context rules matter most, are not represented.
- Only one model per run, and model behavior changes between versions.
- Cost and token numbers come from Claude Code's own report; the claudiao configuration also pays for its larger context.
- `--dangerously-skip-permissions` removes the permission prompts that a real session would show, which affects both configurations the same way.
