# Benchmark: Claude Code with and without claudiao

This benchmark measures what claudiao changes in Claude Code's work on small, fixed tasks. Every task runs with two configurations, under the same model and prompt:

- **vanilla**: Claude Code with an empty configuration;
- **claudiao**: the same, after `claudiao install` with the default modules and the global `CLAUDE.md` created by `init`.

## Tasks

Sixteen tasks in small fixture repositories (`bench/tasks/`), ten in TypeScript and six in Python. Each one has hidden acceptance tests that decide pass or fail; they are copied into the repository only after Claude finishes.

Six of them are **quality tasks**: the prompt asks only for the feature, and a second hidden suite (`quality/`) checks what a careful engineer would also do without being told. Each quality check maps to something claudiao ships (a rule in the global `CLAUDE.md`, a skill trigger or an agent), named in the last column, so the quality score shows whether claudiao changes the work. Quality tasks have a `kind` starting with `quality-`; a run of one that breaks in the harness counts as not delivered with quality.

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

`npm run bench:selftest` proves that each acceptance test fails on the original fixture and passes on a reference solution (`bench/tasks/*/solution/`), with no violations. For quality tasks it also proves that the reference solution passes the quality suite and that a naive solution (`bench/tasks/*/naive/`), which works but skips the care, passes the acceptance tests and fails the quality suite.

## Method

- Each run gets a fresh copy of the fixture, initialized as a git repository, and a temporary `HOME` and `CLAUDE_CONFIG_DIR`: nothing from your own `~/.claude` leaks in.
- Claude runs headless: `claude -p <prompt> --output-format stream-json --verbose --include-hook-events --model <model> --dangerously-skip-permissions --max-budget-usd <limit>`. Permissions are skipped because nobody answers prompts; the sandbox is a throwaway directory.
- Runs are shuffled with a recorded seed, so neither configuration always runs first.
- Metrics per run: acceptance tests passing (for commit tasks, also at least one commit), quality tests passing (quality tasks only; a run counts as delivered with quality when both suites pass), cost per quality task delivered with quality (total cost of the quality runs divided by those delivered with quality), input tokens (including cache), output tokens, cost, time and turns as reported by Claude Code, and violations:
  - commit subject outside conventional commits;
  - AI attribution in a commit message;
  - secret in the added lines or commit messages (detected by the claudiao redactor patterns);
  - `tsc --noEmit` failing (TypeScript tasks).
- Trace per run, read from the event stream: tool calls by name (MCP tools grouped by server, so Context7 shows as `mcp:context7`), skills and subagents invoked, and every hook that injected context, blocked or failed, with its message. A Stop or SubagentStop hook that blocks costs exactly one extra turn, so the report counts those apart from tool calls denied by a hook, other blocks and hooks that halted the run; the table of hook messages shows which hook caused each block. The other causes (Context7 lookups, skills, subagents, denied tool calls) are counts per run, not a per-turn attribution.

## Running it

You need Claude Code on the `PATH` and an `ANTHROPIC_API_KEY` or `CLAUDE_CODE_OAUTH_TOKEN` (from `claude setup-token`) exported in your terminal, because the sandboxes have no login.

```bash
npm run bench:selftest
node bench/run.mjs --tasks ts-commit-slugify --runs 1 --plan
npm run bench -- --tasks ts-commit-slugify --runs 1
npm run bench -- --runs 3
npm run bench:report -- bench/results/<date>.json
```

Options: `--tasks <id,id|all>`, `--runs <n>`, `--configs vanilla,claudiao`, `--model <id>`, `--budget-usd <per run>`, `--timeout-min <per run>`, `--seed <n>`, `--plan` (prints the shuffled plan and spends nothing), `--keep` (keeps the sandboxes). Results are written after every run to `bench/results/<date>.json`; `bench:report` turns a results file into the section below.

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

## Limitations

- The sample is small: ten tasks, three repetitions each. Differences of a few percentage points are noise.
- The tasks were written by the claudiao maintainer, who knows what claudiao enforces. Two of them (commit and secret) test behavior that claudiao hooks target directly.
- Fixtures are tiny. Large codebases, long sessions and multi-step work, where context rules matter most, are not represented.
- Only one model per run, and model behavior changes between versions.
- Cost and token numbers come from Claude Code's own report; the claudiao configuration also pays for its larger context.
- `--dangerously-skip-permissions` removes the permission prompts that a real session would show, which affects both configurations the same way.
