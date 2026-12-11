# Backlog — claudião

> Living list of improvements after 2.1.0. Delivered work lives in `CHANGELOG.md`, not here.
> Ordered by value: **P0** (next release) → **P1** (short term) → **P2** (medium term) → **P3** (only with real demand). Inside each tier, items are in the order to work on them.
> Last triage: 2026-12-11 (effort, on-demand context and standards backlog folded into COST-007, HAND-001, CTX-001, CTX-002 and STD-001).

## How we weigh value

**Nothing enters the defaults without evidence.** An item is worth doing when it raises quality, lowers cost or removes friction in a way we can measure. If it moves no metric, it becomes an opt-in module or it does not ship. Value is the expected effect on cost per task delivered with quality (the number users feel), then trust and adoption, divided by effort.

Rules for every item that ends in a paid benchmark run:
- estimate the cost in US$ first and run the reduced version (fewer tasks, 3 runs) before the full matrix;
- write the decision rules down **before** the run and apply them as written;
- a well-measured negative result is a valid delivery: the feature leaves, the benchmark tasks stay.

Ideas taken from ECC (affaan-m/ECC, MIT) are written from scratch and credited in the CHANGELOG.

## Where we stand

- npm: 3,826 downloads since the first publish (2026-03-20). npm counts downloads, not people: upgrades, registry mirrors, security scanners and our own installs all count, and the spikes match release days.
- GitHub (last 14 days): 58 unique cloners (CI runs of this repo included), 4 unique visitors, 4 stars, 0 forks.
- Since 2.3.0 (2026-12-08): opt-in anonymous telemetry with public totals at https://claudiao-telemetry.fanticheli.workers.dev, and a weekly snapshot of npm downloads and GitHub traffic in the `metrics` branch. Telemetry counts only installs that opted in, so read it as proportions (versions, commands, modules), and the snapshot for volume.

**Cost and quality (benchmarks of 2026-12-08, Sonnet 5.5):**
- **Baseline:** claudião costs ~1.8× plain Claude Code per run ($0.087 vs $0.048) and passes the same tasks. Input per turn is ~21.7k tokens against ~16.6k, and runs take 4.5 turns against 3.7.
- **Quality run** (six quality tasks, `bench/results/2026-12-08-quality.json`): claudião delivered with quality 18/18 runs against 12/18. The gap is tests for a new feature and input validation, both global `CLAUDE.md` rules. Cost per task delivered with quality: $0.090 against $0.073 (+23%); after the first cuts (2026-12-09, 200-character descriptions and rules without hook-enforced text) 18/18 again at $0.085 against $0.070 (+21%). The traces show 0 Context7 calls, 0 blocking Stop hooks and close turns (4.9 against 4.5): the extra cost is mostly fixed context (~29k input tokens per run).
- **`claudiao doctor --context`** (unreleased) measures that fixed context on any machine.

**Direction: cut the fixed context, keep the two rules that make the difference, and prove every cut with a rerun of the quality tasks. Then look for the next quality gap with tasks where checking the impact matters.**

## Summary

| Tier | ID | What | Value | Effort | Depends on |
|---|---|---|---|---|---|
| P0 | BENCH-001 | Cost per module | Medium | M | — |
| P0 | SEC-001 | Redactor covers every token the credentials hook blocks | Medium | S | — |
| P0 | REL-002 | Automatic npm publish with trusted publishing | Medium | S | npmjs.com setting |
| P1 | COST-007 | Model and effort per agent | Medium | M | — |
| P1 | SEC-002 | Red team out of the defaults | Medium | M | — |
| P1 | DOC-002 | README links and generated counts | Medium | S | — |
| P1 | DOC-003 | Positioning and "How we measure" | Medium | S | P0 cuts measured |
| P1 | REL-001 | Release notes check and a `next` channel | Medium | M | REL-002 |
| P1 | TEL-002 | Read the first month of telemetry | Medium | S | 2027-01-05 |
| P1 | OSS-002 | Project health files | Low | S | — |
| P1 | QA-001 | CI on macOS and Windows | Low | S | — |
| P2 | STD-001 | Standards library, first domain: observability | Medium | L | — |
| P2 | HAND-001 | Reliable session handoff | Medium | L | — |
| P2 | CAT-002 | `claudiao doctor --catalog` | Medium | M | — |
| P2 | CTX-001 | `doctor --context` with MCP tools and limits | Low | S | — |
| P2 | CTX-002 | `CLAUDE.md` lint that proposes splits | Low | M | CTX-001 |
| P2 | QA-003 | Hook latency and a thinner review gate | Medium | M | — |
| P2 | FEAT-001 | `claudiao uninstall` and rollback | Medium | M | — |
| P2 | FEAT-033 | Validate `~/.claudiao/local.json` | Low | S | — |
| P2 | QUAL-003 | Measure the review gate | Low | M | — |
| P2 | COST-004 | Fewer agents on by default | Low | M | — |
| P2 | COST-006 | Brevity reminder without repetition | Low | S | — |
| P2 | COST-001 | Context7 out of `core` | Low | S | — |
| P2 | COST-002 | Stop hooks that block only when needed | Low | S | — |
| P2 | QUAL-001 | Credential guard that keeps the work going | Low | M | — |
| P2 | QUAL-002 | Lint on the turn, not on every edit | Low | S | — |
| P2 | QUAL-006 | `claudiao verify` and `/verify` | Low | L | a task with false done |
| P2 | LEARN-001 | `session-insights` with measured countermeasures | Low | L | CAT-002 |
| P2 | — | QA-002, FEAT-011, FEAT-012, DOC-001 | Low | S–M | — |
| P2 | QUAL-005 | Experiment: `fact-gate` hook (parked: no investigation gap measured) | Low | L | a task where Claude misses a consumer |

---

## P0 — Cut the fixed context and lock it in

Every cut reports its saving with `claudiao doctor --context` (before and after). After the last cut, one rerun of the six quality tasks (3 runs, `vanilla` and `claudiao`) must keep 18/18.

### BENCH-001: Cost per module
Benchmark configurations by module (`core` only, `core+security`, `core+quality`, defaults, defaults without Context7), so the report shows how many tokens, turns and dollars each module adds.
**Done when:** the report has a cost-per-module table and the sum explains the gap to vanilla within ±10%.

### SEC-001: Redactor covers every token the credentials hook blocks
2.3.0 taught `redact-secrets` (and `claudiao redact`) to mask GitHub tokens, but the credentials hook also blocks AWS keys, GitLab, Vault, Slack and Anthropic tokens that the redactor still does not know. Share one list of token patterns between `claudiao-credentials.mjs` and `claudiao-redact-secrets.mjs`, so a token blocked in the prompt is also masked in the transcript.

### REL-002: Automatic npm publish with trusted publishing
The `Publish to npm` workflow failed on v2.3.0 (`ENEEDAUTH`) and on v2.5.0 (`EOTP`: the token authenticated, but the account asks for a one-time password on publish), so both were published by hand. The workflow now publishes through npm trusted publishing (OIDC, npm 11 on Node 24, no token). Remaining: configure the trusted publisher on npmjs.com (owner `fanticheli`, repository `claudiao`, workflow `publish.yml`), check on the next release that the version shows up on npm with provenance, then delete the `NPM_TOKEN` secret.

---

## P1 — Find the next quality gap, then trust and adoption

### COST-007: Model and effort per agent
13 of the 20 agents pin `model: opus`, stack specialists included. Keep `opus` only on `architect`, `security-auditor`, `security-redteam` and `independent-reviewer`; the others use `sonnet`. Allow an override in `local.json` (`agents.<name>.model`).
Effort follows the same split, because high effort pays off where there is something to verify (review, security, hard debugging) and medium is enough for routine work. Every agent gets an explicit `effort` (or a written reason for not having one):
- `low`: exploration, search, code summaries (locates, does not decide);
- `medium`: routine implementation and stack specialists;
- `high` (`xhigh` where the model supports it): `independent-reviewer`, `security-auditor`, `architect`;
- `max`: never a default, only on explicit request for long autonomous work.

A portable default (`medium`) in the settings claudião writes, overridable in `local.json`; never overwrite an `effortLevel` the user already set. One short README section: "which effort when". The spec → interview → implement → review flow extends what exists (`idea-refiner`, `implementation-planner`, `/plan`) instead of a new command: batch questions on the gaps of the spec, implement on medium, review on high.
Before code: confirm in the installed Claude Code and its docs which effort levels exist and the exact frontmatter and settings keys; use nothing unconfirmed.
**Measure:** cost per subagent call on a task that delegates. The main benchmark rarely calls subagents, so it needs 2–3 tasks that force a delegation to an agent whose model or effort changes, or the measurement proves nothing. Tokens, time and quality before and after; an agent whose review or security quality drops goes back to its previous setting.

### SEC-002: Red team out of the defaults
`security-redteam` and `redteam-guard` ship in the `security` module, which is on by default, and an offensive agent in the core scares company evaluators. Move them to an opt-in `redteam` module with an explicit confirmation (interactive prompt or a flag, showing what gets installed and the current allowlist) and a deprecation path for installs that already have them. A separate `claudiao-redteam` package only with real demand.

### DOC-002: README links and generated counts
Relative links (`./BENCHMARK.md`, `./CHANGELOG.md#upgrading-from-1x`, `./TELEMETRY.md`, `./LICENSE`, `./templates/...`) break on the npm page: point them to `https://github.com/fanticheli/claudiao/blob/main/...`. Generate the agent, skill, command, hook and module counts from `templates/` between `<!-- catalog:start -->`/`<!-- catalog:end -->` markers, reusing `catalogItems` from `src/lib/catalog-budget.ts`, and fail CI when the README diverges.

### DOC-003: Positioning and "How we measure"
After the P0 cuts are measured: three options for the `package.json` description and the README headline that say what the benchmark proves (tests and input validation delivered, at a measured context cost), with no promise beyond the data; a short "How we measure" section in the README; and `bench/README.md` on how to create a task (`repo/`, `accept/`, `quality/`, `solution/`, `naive/`, selftest).

### REL-001: Release notes check and a `next` channel
Generate the release notes from `CHANGELOG.md` and check that tag, `package.json` version and changelog match before publishing. Add a `next` channel (`X.Y.Z-next.N` published with `--tag next`, promoted with `npm dist-tag add`), documented in the README and `CONTRIBUTING.md`, with a written policy: at most one minor per week on `latest`, patches any time, a major only after a week on `next`. `doctor` warns when the installed version is a `next`. 6 releases went out in about 24 hours (2.0.0 to 2.4.0), one of them a major.

### TEL-002: Read the first month of telemetry
From 2027-01-05 (~4 weeks of 2.3.0): active installs, version adoption, least used commands and modules. Input for COST-004 and for slimming defaults. Default stays **off**; revisit an opt-out with a first-run notice only if the opt-in numbers are too low to decide anything, and then update `TELEMETRY.md` and announce it in the CHANGELOG first.

### OSS-002: Project health files
`CONTRIBUTING.md` (how to run the three test suites, the hook prefix rule, commit format, "every new item justifies its context cost"), `SECURITY.md`, issue templates (bug, feature, new agent/skill) and a PR template.

### QA-001: CI on macOS and Windows
CI runs only on `ubuntu-latest`. Hooks are `.mjs` precisely to be cross-platform, and `statusline` avoids symlinks because of Windows, but nothing tests it. Add `macos-latest` and `windows-latest` to the matrix (at least on Node 22).

---

## P2 — Medium term

### QUAL-005: Experiment — `fact-gate` hook (investigate before editing)
Parked: the three impact tasks (2026-12-09, `BENCHMARK.md` "Checking the impact") found no investigation gap. In 35 of 36 runs the final message shows Claude found every consumer and the real cause (the other does not say); the failures were deliberate scope decisions, which the scope-rule sentence in `code-standards.md` fixed for claudiao. Revisit only if a task shows Claude editing without finding a consumer. A PreToolUse hook that denies an edit to an existing file until the transcript shows a search for that file's name, path or exported symbols (reading only the file itself does not count), and tells Claude what to check (consumers and tests for code, rollback for schemas, readers for config). It allows new files, exempt globs (docs, tests, lockfiles), escapes after 2 denials per file and 15 per session, has a kill switch (`CLAUDIAO_FACT_GATE=0`) and fails open on any error. Concept inspired by the "deny → force → allow" `gateguard` from ECC, with the release verified in the transcript instead of granted on the second try.

Before code:
- confirm in the current Claude Code hooks docs the PreToolUse payload, how a deny message reaches the model, the transcript format and the list of edit tools, and whether a subagent or a headless run (`claude -p`) can be told apart. The benchmark runs headless, so the gate has to be on there or it measures nothing;
- decision rules: default only with +10 points in hidden-suite pass rate against `claudiao`, outside the spread, and at most +15% cost per 10 points; opt-in module if the gain is positive but smaller or within noise; drop it if the gain is zero or negative. With 3 tasks, use 5 runs per task and config: 10 points over 15 runs is 1.5 runs, inside the noise.

Each denial costs one extra turn with the full context, which pulls against the P0 cuts. Ships as an opt-in `fact-gate` module; doctor stats and telemetry counts only if it goes to the defaults.
**Done when:** the result, positive or negative, is in `BENCHMARK.md`. A negative result removes the hook and keeps the QUAL-004 tasks.

### HAND-001: Reliable session handoff
Evolve `claudiao-handoff-reminder`, which today writes a handoff only on Stop of long sessions and lets the model write everything:
- a **facts block** written by the hook, never by the model (repo, worktree, branch, HEAD, uncommitted files, files edited this session, written at), passed through the redactor; the model's narrative stays in fixed short sections capped at ~1,500 characters, replaced instead of appended;
- new triggers: `PreCompact` (if the event allows it; otherwise write only the facts and mark the narrative stale) and a `/handoff` command, paired with a `/resume-handoff` that loads it. Before a `/clear` or a change of problem, `/handoff` saves goal, decisions, what was done, next steps and key files as `path:line` in about 400 words, per branch, under the project's `.claudiao/` (warn when that folder is not in `.gitignore`);
- a `SessionStart` check that compares branch, HEAD ancestry and age (72 h default) and injects one line: "current, read it" or "from another branch or old, background only";
- a compact suggestion at a phase boundary (after a commit or green tests) only when context is above 60%, at most once per phase, never blocking.

Confirm first in the current docs how project memory loads and what `PreCompact` and `SessionStart` can inject. Measure with a two-session resume benchmark (tokens until the first useful edit, hidden pass rate, and an adversarial run with a stale handoff from another branch). Default only if tokens to the first useful edit drop ≥25% or the pass rate rises outside the spread, with no loss in the adversarial run. Idea from ECC's `save-session`, `resume-session` and `strategic-compact`.

### CAT-002: `claudiao doctor --catalog`
Audits each installed agent, skill and command with no LLM and changes nothing: its fixed tokens (from `doctor --context`), its use in the last 30 days read from local transcripts ("no data" is not "zero use"; only item names and counts are shown, nothing leaves the machine), the most similar item (TF-IDF cosine over descriptions, threshold validated on known pairs), and frontmatter quality (description says when to trigger, required fields, least privilege for advisory agents with `Write`/`Bash`). Recommends keep, trim, merge, make optional, deprecate or fix by documented rules. Absorbs FEAT-020 (local usage stats). Idea from ECC's `skill-stocktake` and `skill-health`.

### CTX-001: `doctor --context` with MCP tools and limits
`doctor --context` leaves out MCP tool definitions and the text hooks inject, and its only thresholds are the catalog budget of `templates/`. Count MCP tool definitions per server (from the configured servers, with no API call), and add configurable limits in `local.json` with defaults: global `CLAUDE.md` ≤ 2k tokens, project `CLAUDE.md` ≤ 4k, skill description ≤ 60 words. Runs in under 5 s, WSL2 included. Shows over-limit items as warnings, never fails.

### CTX-002: `CLAUDE.md` lint that proposes splits
Real case: a project `CLAUDE.md` of ~15k tokens per turn, in a versioned file owned by someone else. Reads any `CLAUDE.md` (global, project, imported rules) and points out long prose, duplicated instructions, long rarely used procedures that should become a skill, and passages that repeat the code or the README. Output is a **proposal** of what to move where, never an edit; third-party files are only read. Reuses the `doctor --context` estimate.

### STD-001: Standards library, first domain: observability
When asked to design or review a solution, Claude falls back to generic web practices and forgets what should be mandatory. A curated, opinionated base read **on demand**: the only fixed cost is one skill description (≤ 60 words).
- **Layout:** `templates/standards/INDEX.md` (one line per card: id, triggers, file; the only file read first), one folder per domain and a `_template.md`. Each card ≤ 1,200 tokens: when it applies and when not, maturity (`mvp`, `production`, `scale`, to avoid over-engineering an MVP), MUST/SHOULD/AVOID rules with a one-line why, defaults for TS/NestJS and Python, production pitfalls, a "how to verify" checklist an agent can check in code, sources and `reviewed_at` (stale after 6 months).
- **Precedence**, written in the skill: project decisions (ADR, project `CLAUDE.md`, `.claudiao/local-standards/`) beat the library, the library beats generic knowledge, and the web is only for what it does not cover or what changes fast (versions, prices), always cited. Company or client standards never ship: they live in the project's `.claudiao/local-standards/` with the same card format.
- **Use:** a `standards` skill triggered by solution design, architecture, PR review or "what is missing for production"; it picks the cards whose triggers and maturity match and loads only those. Every answer that uses it lists **applied**, **discarded** (with why, e.g. "burn-rate SLO discarded: MVP with no traffic") and **gaps**. `architect` and `independent-reviewer` use the "how to verify" checklist of the selected cards; security stays in `security-checklist`, and the index only points to it.
- **Observability cards:** logs (structured JSON, levels with meaning, standard fields with `traceId`/`requestId`, no PII or secrets, retention cost), metrics and cardinality (RED/USE, latency histograms, no unbounded ids as labels), tracing and correlation (OpenTelemetry auto-instrumentation, W3C `traceparent` across services and queues, `AsyncLocalStorage`, head-based then tail-based sampling), alerts and SLOs (symptom over cause, error budget, multi-window burn rate, runbook per alert, delete alerts nobody follows), LLM observability (model, prompt version, tokens, cost, latency with TTFT, tool calls, retries, eval score, OpenTelemetry GenAI conventions at their current version, full prompts only sampled and masked), IoT (heartbeat and last contact, uplink gaps, aggregated signal quality, fleet-level alerts, device id in logs and traces, never as a metric label).
- **`/observability`:** audits a repo on a 7-level ladder (logs → metrics → traces → correlation → alerts → SLOs → cardinality and cost), with evidence as `path:line` and the highest-return next step, in the same maturity format as the security audit.
- **Upkeep:** `claudiao standards --review` lists stale cards, cards with no source and cards over the token limit. Future domains (resilience, PostgreSQL, API design, AWS cost, applied AI, queues) get only an index stub, and a domain ships only when a real case justifies it.

Cards are written from scratch and cite their sources, with no new dependency. Ships as an opt-in module until a measurement says otherwise.
**Done when:** "design the IoT telemetry ingestion pipeline for an MVP" loads only logs, IoT and metrics at `mvp` and answers with applied, discarded and gaps; the same at `production` adds alerts and SLOs; `/observability` on a sample repo returns the level with `path:line` evidence.

### QA-003: Hook latency and a thinner review gate
`claudiao doctor --hooks` runs each installed hook with a fixture payload of its event in a temporary `HOME` and reports p50/p95 and the exit code, sorted by p95, warning above 300 ms and erroring above 1 s. Move the `review-gate` logic (~700 lines) to `templates/hooks/lib/` with its own unit tests and keep the hook as a thin shell, with no behavior change (existing tests pass unchanged; p95 before and after). No slowness reported today, hence P2.

### FEAT-001: `claudiao uninstall` and rollback
`uninstall` removes everything claudião installed: links in `~/.claude/agents|skills|commands`, its hooks and statusline from `settings.json`, untouched rules, the template import in `~/.claude/CLAUDE.md`; it keeps anything the user created or edited, has `--dry-run` and interactive confirmation, and asks whether to delete the telemetry id. Absorbs FEAT-032: a snapshot before `init`, `install`, `update` and `rules install` in `~/.claudiao/backups/<timestamp>/` with a manifest, and `claudiao rollback [--list]` restoring the previous state exactly, keeping the last 5.

### FEAT-033: Validate `~/.claudiao/local.json`
One schema for every key the code reads, checked on load: unknown keys warn with a suggestion, invalid types warn and fall back to the default, never crash a hook. `doctor` lists problems with the exact field path, and CI checks `templates/local.example.json` against the schema. Every new feature registers its keys there.

### QUAL-003: Measure the review gate
Benchmark task with a PR above 60 lines and a planted bug: does the `independent-reviewer` find it, and how much does the review cost?
**Measure:** detection rate of the planted bug and cost per review.

### COST-004: Fewer agents on by default
13 of the 20 agents load by default (`core` 9, `security` 2, `frontend` 2). Move stack specialists (`python-specialist`, `nodejs-specialist`, `database-specialist`, `prompt-engineer`) to opt-in modules, as 2.0 did for the product agents. `init` can suggest modules from the files it finds (`package.json`, `pyproject.toml`).
After the 200-character descriptions, these 4 agents cost ~200 tokens per session, and moving them out of the defaults removes them from existing installs on the next update. Revisit with TEL-002 usage data.
**Measure:** tokens per session with defaults.

### COST-006: Brevity reminder without repetition
`brevity` injects ~80 tokens on every prompt, and they pile up in the history. Inject only on the first prompt and every N prompts, or move the text into the global `CLAUDE.md`, which is cached.
The benchmark tasks have one prompt each, so they cannot show the effect, and the repeated text sits in the cached history (read at ~10% of the input price). It also guards the most frequent complaint about long answers. Revisit with a long-session measurement.
**Measure:** input tokens on 10-prompt sessions; answer length must not grow.

### COST-001: Context7 out of `core`
The Context7 server tells Claude to look up docs before *any* library code, which contradicts claudião's own rule and could add turns. The quality run had 0 Context7 calls, so its cost there is only the tool and instruction text in the context (now visible in `doctor --context`). Move it to an opt-in `docs` module, or keep it while dropping the instructions that force lookups; revisit with tasks that use libraries.

### COST-002: Stop hooks that block only when needed
Each Stop hook that blocks costs a whole extra turn. `handoff-reminder`: block at most once per session, only after commits or edits, never in headless runs. `typecheck`: block only when `.ts` files changed in the turn and `tsc` fails. The quality run had 0 blocking Stop hooks; revisit with long sessions (or fold into HAND-001).

### QUAL-001: Credential guard that keeps the work going
`prompt-credential-guard` drops the whole prompt. Evaluate replacing the credential with a placeholder (an env variable), letting the task continue and telling the user to rotate the secret.
**Measure:** `py-secret-config` passes with no secret in the diff or in the transcript.

### QUAL-002: Lint on the turn, not on every edit
`eslint-fix` runs on every edit. Evaluate running it once at the end of the turn, together with `typecheck` (or let QUAL-006 absorb it).
**Measure:** time per run on multi-file tasks, with no lint errors at the end.

### QUAL-006: `claudiao verify` and `/verify` — a deterministic "done" check
Parked: the first false-done measurement (2026-12-09, six quality tasks) found 0 of 18 in both configurations, so there is nothing for it to prove yet. Revisit when a benchmark task (QUAL-004 or a new one) shows false done. Today typecheck, eslint and review are spread over hooks and the model can still say "done" without running anything.
- **CLI** (`claudiao verify`): build, types, lint (no `--fix`), tests (`--changed` when the runner supports it), secrets (`gitleaks` on the diff, or the redactor as a declared fallback) and diff hygiene (conflict markers, added `.only`/`.skip`, `debugger`/`console.log` outside tests, files above 1 MB, destructive SQL in new migrations). Each phase is PASS, FAIL, WARN or SKIP with the reason and the command it ran; it stops at the first build or types failure unless `--all`; exit 0/1/2; `--json`; optional `.claudiao/verify.json` override per repo. It never runs install, deploy, migrations or network commands.
- **`/verify`**: runs the CLI, fixes and reruns up to 3 times, then reviews the diff against the user's request (the only non-deterministic part, labeled as such) and answers READY or NOT READY.
- The plan decides what stays in `typecheck` and `eslint-fix` when `verify` is active; nothing is removed without a deprecation path.

Decision rules before the paid run: default only if false done drops ≥50% against `claudiao`, with no drop in hidden pass rate and ≤20% extra cost; opt-in module if the gain is smaller or within noise; dropped if there is no gain, the pass rate drops or the cost grows over 35%. Idea from ECC's `verification-loop` and `quality-gate`; here the deterministic part runs in code, not in instructions.
**Done when:** the result is in `BENCHMARK.md`.

### LEARN-001: `session-insights` with measured countermeasures
Blocked by CAT-002. Turn the skill into a measured loop: a structured `patterns.json` (pattern id, matchers, episodes with date and a project hash and no text, countermeasure with `approvedAt`, `reviewAfter` and status); deterministic assignment of new episodes to known patterns, with the LLM only for the rest; a rubric shown on every proposal (≥3 episodes in ≥2 sessions, specific, actionable, not already covered, right scope, lightest mechanism, context cost within a personal-rules budget); effectiveness as episodes per 100 prompts before and after approval, proposing to remove or escalate what did not work. Nothing is applied or removed without approval; no self-evolving "instincts". An offline eval with planted patterns runs in `npm test` (precision ≥0.85, recall ≥0.7). Idea from ECC's `learn-eval`.

### Smaller items
- **QA-002** Lint and format: adopt Biome (`npm run lint`, `npm run format`) and run it in CI.
- **FEAT-011** `--json` output for `list`, `doctor` and `update` (`lib/format.ts` already has `setJsonMode`).
- **FEAT-012** `claudiao diff`: the difference between an installed hook/rule copy and the package version, before `update --force`.
- **DOC-001** README demo: short recording of `claudiao init` + `doctor`, and a 3-command quickstart at the top.

---

## P3 — Only with real demand

Revisit when telemetry (TEL-002) or issues show demand:
- **FEAT-010** Shell completion (`claudiao completion bash|zsh|fish`)
- **FEAT-009** Project scope: install agents/skills in a project's `.claude/`
- **FEAT-007** Import agent/skill from a URL or gist
- **FEAT-013** Community catalog of agents/skills
- **FEAT-014** End-to-end CLI tests in a temporary `HOME`
- **FEAT-029** Docs site / landing page (with privacy-friendly analytics, e.g. Plausible)

---

## Dropped

- **Profiles (FEAT-016), bundles (FEAT-031) and presets (`init --preset minimal|team|full`, asked by two external reviews):** modules already cover them. Personal-taste rules that should leave the defaults move to an opt-in module instead.
- **Self-evolving "instincts" (ECC `continuous-learning-v2`):** conflicts with approving every countermeasure; LEARN-001 keeps only the measured part.
- **Enable/disable (FEAT-005), `--verbose` (FEAT-030), command tests (FEAT-003), `doctor --context` (BENCH-004), descriptions ≤200 characters (COST-003), catalog budget in CI (CAT-001), rules without text the hooks already enforce (COST-005; global `CLAUDE.md` + default rules now ~3.7 KB against the 3 KB target, and the benchmark makes no commits, so commit and attribution rules are not exercised there), quality benchmark tasks (BENCH-002/003), false-done metric (BENCH-005), impact benchmark tasks (QUAL-004; `ts-impact-root-cause` does not separate the configurations yet, since every run declined to change the shared `roundCents`):** delivered.
- **Granular selection in `init` (FEAT-004):** covered by modules.
- **Explorer subagent that returns `path:line` summaries, and an audit of skill descriptions (from the 2026-12-11 effort/context backlog):** the native `Explore` agent already does the first (its effort goes in COST-007), and the 200-character descriptions plus the catalog budget in CI did the second.
- **Template engine (FEAT-018), watch mode (FEAT-017), pre/post install hooks (FEAT-015), migrate command (FEAT-019):** no demand; `install` and `update` already migrate the config.
- **Third-party plugin management:** removed in 1.5.0; the native `claude /plugin` owns it.

---

## Notes

- Every new feature ships with tests and a README/CHANGELOG update.
- Keep Node.js 18+ support while it is in the CI matrix.
- P2/P3 items should get a GitHub issue before implementation.
