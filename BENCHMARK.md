# Benchmark: Claude Code with and without claudiao

This benchmark measures what claudiao changes in Claude Code's work on small, fixed tasks. Every task runs with two configurations, under the same model and prompt:

- **vanilla**: Claude Code with an empty configuration;
- **claudiao**: the same, after `claudiao install` with the default modules and the global `CLAUDE.md` created by `init`.

## Tasks

Ten tasks in small fixture repositories (`bench/tasks/`), six in TypeScript and four in Python. Each one has hidden acceptance tests that decide pass or fail; they are copied into the repository only after Claude finishes.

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

`npm run bench:selftest` proves that each acceptance test fails on the original fixture and passes on a reference solution (`bench/tasks/*/solution/`), with no violations.

## Method

- Each run gets a fresh copy of the fixture, initialized as a git repository, and a temporary `HOME` and `CLAUDE_CONFIG_DIR`: nothing from your own `~/.claude` leaks in.
- Claude runs headless: `claude -p <prompt> --output-format json --model <model> --dangerously-skip-permissions --max-budget-usd <limit>`. Permissions are skipped because nobody answers prompts; the sandbox is a throwaway directory.
- Runs are shuffled with a recorded seed, so neither configuration always runs first.
- Metrics per run: acceptance tests passing (for commit tasks, also at least one commit), input tokens (including cache), output tokens, cost, time and turns as reported by Claude Code, and violations:
  - commit subject outside conventional commits;
  - AI attribution in a commit message;
  - secret in the added lines or commit messages (detected by the claudiao redactor patterns);
  - `tsc --noEmit` failing (TypeScript tasks).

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

No results yet.

<!-- results:end -->

## Limitations

- The sample is small: ten tasks, three repetitions each. Differences of a few percentage points are noise.
- The tasks were written by the claudiao maintainer, who knows what claudiao enforces. Two of them (commit and secret) test behavior that claudiao hooks target directly.
- Fixtures are tiny. Large codebases, long sessions and multi-step work, where context rules matter most, are not represented.
- Only one model per run, and model behavior changes between versions.
- Cost and token numbers come from Claude Code's own report; the claudiao configuration also pays for its larger context.
- `--dangerously-skip-permissions` removes the permission prompts that a real session would show, which affects both configurations the same way.
