# Backlog — claudião

> Living list of improvements after 2.1.0. Delivered work lives in `CHANGELOG.md`, not here.
> Priority: **P0** (next release) → **P1** (short term) → **P2** (medium term) → **P3** (only with real demand).
> Last triage: 2026-12-08 (after 2.4.0 and an external review).

## Where we stand

- npm: 3,826 downloads since the first publish (2026-03-20). npm counts downloads, not people: upgrades, registry mirrors, security scanners and our own installs all count, and the spikes match release days.
- GitHub (last 14 days): 58 unique cloners (CI runs of this repo included), 4 unique visitors, 4 stars, 0 forks.
- Since 2.3.0 (2026-12-08): opt-in anonymous telemetry with public totals at https://claudiao-telemetry.fanticheli.workers.dev, and a weekly snapshot of npm downloads and GitHub traffic in the `metrics` branch. Telemetry counts only installs that opted in, so read it as proportions (versions, commands, modules), and the snapshot for volume.

---

## P0 — Adoption follow-ups

### REL-002: Fix the automatic npm publish
The `Publish to npm` workflow failed on the v2.3.0 release with `ENEEDAUTH`: the `NPM_TOKEN` secret it reads is missing or invalid, so 2.3.0 was published by hand. A new `NPM_TOKEN` was added on 2026-12-08. Remaining: check on the next release that the workflow publishes and the version shows up on npm with provenance. The token expires, so consider npm trusted publishing (the job already has `id-token: write`) to drop it.

### SEC-001: Redactor covers every token the credentials hook blocks
2.3.0 taught `redact-secrets` (and `claudiao redact`) to mask GitHub tokens, but the credentials hook also blocks AWS keys, GitLab, Vault, Slack and Anthropic tokens that the redactor still does not know. Share one list of token patterns between `claudiao-credentials.mjs` and `claudiao-redact-secrets.mjs`, so a token blocked in the prompt is also masked in the transcript.

### TEL-002: Read the first month of telemetry
After ~4 weeks of 2.3.0: active installs, version adoption, least used commands and modules. Input for P1 decisions and for slimming defaults. Default stays **off**; revisit an opt-out with a first-run notice only if the opt-in numbers are too low to decide anything, and then update `TELEMETRY.md` and announce it in the CHANGELOG first.

---

## Cost and quality

**Baseline (benchmark of 2026-12-08, Sonnet 5.5):** claudião costs ~1.8× plain Claude Code per run ($0.087 vs $0.048, leaving out the 3 blocked runs) and passes the same tasks. The extra cost has two sources:
- **Bigger context per turn:** ~21.7k input tokens per turn against ~16.6k, about 5k more. Rough estimate of where they come from: agent and skill descriptions (~2k tokens), the global `CLAUDE.md` + `code-standards.md` (~1.5k), the Context7 tools and server instructions (~1–1.5k) and the context hooks inject.
- **More turns:** 4.5 per run against 3.7. Suspects: Context7 lookups pushed by its server instructions, and Stop hooks that block and force one more turn (`typecheck`, `handoff-reminder`).

These are estimates: the benchmark does not yet record tool calls or hook decisions. **Measure first (BENCH-001/002), then cut, and prove every cut with a rerun.**

### P0 — Measure

#### BENCH-001: Cost per module
Benchmark configurations by module (`core` only, `core+security`, `core+quality`, defaults, defaults without Context7), so the report shows how many tokens, turns and dollars each module adds.
**Done when:** the report has a cost-per-module table and the sum explains the gap to vanilla within ±10%.

#### BENCH-002: Record tool calls and hook decisions
Run with `--output-format stream-json` and save, per run, the tool calls (Context7 included), the hooks that blocked or injected context, and the turns each one caused.
**Done when:** for every extra turn of claudião against vanilla, the report says what caused it.

#### BENCH-003: Tasks that can show a quality difference
Today's tasks are too small: both configurations pass 100%. Add larger tasks where the rules and agents should matter: multi-file changes in a repo with its own conventions, a migration, a change that needs tests, an endpoint without input validation, a long multi-step session. Turn `py-secret-config` into a separate metric ("the guard blocked the credential") instead of a failed task.
**Done when:** at least 5 new tasks pass the selftest (the original fixture fails, the reference solution passes) and vanilla fails at least one of them.

#### BENCH-004: `claudiao doctor --context`
Estimate the fixed tokens claudião adds to every session from the installed files and active modules, with no API call: global `CLAUDE.md`, rules, agent descriptions, skill descriptions and slash commands, plus the 10 most expensive items and the total. Keep the estimate (chars/4 to start) in one function so it can be swapped later; `--json` output; the total also shows in the plain `doctor`.
**Done when:** a test with a fake `~/.claude` fixture checks the groups and the total, and COST-003 to COST-006 report their cut with it.

### P0 — Likely cheap wins (confirm with BENCH-001/002)

#### COST-001: Context7 out of `core`
The Context7 server tells Claude to look up docs before *any* library code, which contradicts claudião's own rule (look up only uncertain or recent APIs) and adds turns. Move it to an opt-in `docs` module, or keep it while dropping the server instructions that force lookups.
**Measure:** turns and cost per run with and without it; quality must not drop on the library tasks.

#### COST-002: Stop hooks that block only when needed
Each Stop hook that blocks costs a whole extra turn, with the full context. `handoff-reminder`: block at most once per session, only after commits or file edits, and never in headless runs (`-p`). `typecheck`: block only when `.ts` files changed in the turn and `tsc` fails.
**Measure:** extra turns caused by Stop hooks (BENCH-002) close to zero on tasks without errors.

#### COST-007: Model per agent
13 of the 20 agents pin `model: opus`, stack specialists included. Keep `opus` only on `architect`, `security-auditor`, `security-redteam` and `independent-reviewer`; the others use `sonnet`. Allow an override in `local.json` (`agents.<name>.model`).
**Measure:** cost per subagent call on a task that delegates. It does not change the 1.8× of the main benchmark, which rarely calls subagents.

### P1 — Trim the fixed context

#### COST-003: Shorter agent and skill descriptions
Descriptions average ~350 characters and load every session. Target ≤200 characters each: what the agent does and 2–3 triggers, with no long lists of example phrases. Add a test that fails above the limit.
**Measure:** tokens per session in `claudiao doctor` before and after; skill and agent triggering must not drop (spot check with the existing trigger phrases).

#### COST-004: Fewer agents on by default
12 agents load by default. Move stack specialists (`python-specialist`, `nodejs-specialist`, `database-specialist`, `prompt-engineer`) to opt-in modules, as 2.0 did for the product agents. `init` can suggest modules from the files it finds (`package.json`, `pyproject.toml`).
**Measure:** tokens per session with defaults.

#### COST-005: No duplicated rules between text and hooks
Rules that a hook already enforces (commit format, attribution, credentials) only need one line in `code-standards.md` and the global `CLAUDE.md`; the hook's message carries the detail when it fires. Target: global `CLAUDE.md` + rules under 3 KB.
**Measure:** tokens per session; zero commit and attribution violations in the benchmark.

#### COST-006: Brevity reminder without repetition
`brevity` injects ~80 tokens on every prompt, and they pile up in the history. Inject only on the first prompt and every N prompts, or move the text into the global `CLAUDE.md`, which is cached.
**Measure:** input tokens on 10-prompt sessions; answer length must not grow.

### P1 — Quality

#### QUAL-001: Credential guard that keeps the work going
`prompt-credential-guard` drops the whole prompt. Evaluate an option that replaces the credential with a placeholder (an env variable), lets the task continue and tells the user to rotate the secret.
**Measure:** `py-secret-config` passes with no secret in the diff or in the transcript.

#### QUAL-002: Lint on the turn, not on every edit
`eslint-fix` runs on every edit, which costs time across many edits. Evaluate running it once at the end of the turn, together with `typecheck`.
**Measure:** time per run on multi-file tasks, with no lint errors at the end.

#### QUAL-003: Measure the review gate
Benchmark task with a PR above 60 lines and a planted bug: does the `independent-reviewer` find it, and how much does the review cost?
**Measure:** detection rate of the planted bug and cost per review.

---

## P1 — Short term

### OSS-002: Project health files
`CONTRIBUTING.md` (how to run the three test suites, the hook prefix rule, commit format), `SECURITY.md`, issue templates (bug, feature, new agent/skill) and a PR template.

### QA-001: CI on macOS and Windows
CI runs only on `ubuntu-latest`. Hooks are `.mjs` precisely to be cross-platform, and `statusline` avoids symlinks because of Windows, but nothing tests it. Add `macos-latest` and `windows-latest` to the matrix (at least on Node 22).

### QA-002: Lint and format
No linter today. Adopt Biome (`npm run lint`, `npm run format`) and run it in CI.

### FEAT-001: `claudiao uninstall`
Removes everything claudião installed: links in `~/.claude/agents|skills|commands`, its hooks and statusline from `settings.json`, untouched rules, the template import in `~/.claude/CLAUDE.md`. Keeps anything the user created or edited. `--dry-run` and interactive confirmation. Also asks whether to delete the telemetry id.

### DOC-001: README demo
Short recording (asciinema → SVG) of `claudiao init` + `doctor`, and a 3-command quickstart at the top.

### DOC-002: README links and counts
Relative links (`./BENCHMARK.md`, `./CHANGELOG.md#upgrading-from-1x`, `./TELEMETRY.md`, `./LICENSE`, `./templates/...`) break on the npm page: point them to `https://github.com/fanticheli/claudiao/blob/main/...`. Check the agent, skill, command and hook counts against `templates/`. A generated catalog with a CI check can come later if the counts drift again.

### SEC-002: Red team out of the defaults
`security-redteam` and `redteam-guard` ship in the `security` module, which is on by default. Move them to an opt-in `redteam` module with an explicit confirmation (interactive prompt or a flag) and a deprecation path for installs that already have them. A separate `claudiao-redteam` package only with real demand.

---

## P2 — Medium term

### QA-003: Hook latency and a thinner review gate
`claudiao doctor --hooks` runs each installed hook with a fixture payload of its event and reports p50/p95 and the exit code, sorted by p95, warning above 300 ms. Move the `review-gate` logic (~700 lines) to `templates/hooks/lib/` with its own unit tests and keep the hook as a thin shell. No slowness reported today, hence P2.

### FEAT-011: `--json` output
`list`, `doctor` and `update` with structured output. `lib/format.ts` already has `setJsonMode`.

### FEAT-012: `claudiao diff`
Shows the difference between an installed hook/rule copy and the package version, before `update --force` replaces it.

### FEAT-010: Shell completion
`claudiao completion bash|zsh|fish`, completing subcommands, modules and installed names.

### FEAT-020: Local usage stats
`claudiao stats` with which agents and skills were invoked, read from local session data only, never sent anywhere. Complements the telemetry for the user's own view.

### FEAT-009: Project scope
Install agents/skills in a project's `.claude/` besides the global one.

### REL-001: Release automation
`publish.yml` publishes on a GitHub release, but the repo has no `NPM_TOKEN` secret and the npm account requires an OTP, so 2.2.x and 2.3.0 were published by hand (`npm publish --otp`). Switch to npm trusted publishing (OIDC from GitHub Actions, no token) so a GitHub release publishes on its own. Then generate the release notes from `CHANGELOG.md` and check that tag, `package.json` version and changelog match before publishing. Add a `next` channel for pre-releases (`X.Y.Z-next.N` published with `--tag next`, promoted with `npm dist-tag add`), documented in the README and `CONTRIBUTING.md`: 6 releases went out in about 24 hours (2.0.0 to 2.4.0), one of them a major.

---

## P3 — Only with real demand

Revisit when telemetry (TEL-002) or issues show demand:
- **FEAT-007** Import agent/skill from a URL or gist
- **FEAT-013** Community catalog of agents/skills
- **FEAT-014** End-to-end CLI tests in a temporary `HOME`
- **FEAT-032** Backup before `install`/`update`/`init` and `claudiao rollback`, keeping the last 5 snapshots (pairs with FEAT-001)
- **FEAT-033** Schema validation of `~/.claudiao/local.json`, with the exact path of an invalid field and a warning for unknown keys
- **FEAT-029** Docs site / landing page (with privacy-friendly analytics, e.g. Plausible)

---

## Dropped

- **Profiles (FEAT-016) and bundles (FEAT-031):** covered by modules since 2.0.
- **Presets (`init --preset minimal|team|full`, external review of 2026-12-08):** same as modules. Personal-taste rules that should leave the defaults move to an opt-in module instead.
- **Enable/disable (FEAT-005), `--verbose` (FEAT-030), command tests (FEAT-003):** delivered.
- **Granular selection in `init` (FEAT-004):** covered by modules.
- **Template engine (FEAT-018), watch mode (FEAT-017), pre/post install hooks (FEAT-015), migrate command (FEAT-019):** no demand; `install` and `update` already migrate the config.
- **Third-party plugin management:** removed in 1.5.0; the native `claude /plugin` owns it.

---

## Notes

- Every new feature ships with tests and a README/CHANGELOG update.
- Keep Node.js 18+ support while it is in the CI matrix.
- P2/P3 items should get a GitHub issue before implementation.
