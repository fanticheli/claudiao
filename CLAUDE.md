# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this project is

A CLI called "claudião" that manages Claude Code agents, skills, slash commands, hooks and global rules. It installs via symlink into `~/.claude/` (agents/skills/commands) or by copy (hooks and rules).

## Stack

- Node.js 18+ / TypeScript strict (ESM)
- Commander.js (CLI), Chalk v5 (colors), Inquirer v12 (interactive prompts), gray-matter (YAML frontmatter)

## Development commands

```bash
npm run build          # Compiles TypeScript (tsc)
npm run dev            # Runs directly with tsx (no build)
npm run typecheck      # Checks types without compiling
npm test               # vitest (src) + node:test (hooks) + unittest (skill)
npm run test:hooks     # Only the bundled hooks suite
npm run test:skill     # Only the session-insights skill extractor
npm run dev -- init    # Try a specific command
npm run catalog:check  # Fixed-context budget of templates/ (catalog-budget.json), also run in CI
```

Three suites, three runners:
- `src/lib/__tests__/`, `src/commands/__tests__/` and `telemetry-server/test/` → vitest, running **only** `src` and `telemetry-server` (`dist/` is left out on purpose: it had an old compiled test breaking `npm test`).
- `.github/scripts/*.test.mjs` → `node --test` (adoption metrics collector).
- `templates/hooks/tests/` → `node --test` with a glob (`*.test.mjs`; passing the directory breaks on Node 22).
- `templates/skills/session-insights/scripts/test-extract-episodes.py` → unittest.

CI (`.github/workflows/ci.yml`) runs `npm test` on Node 18, 20 and 22.

`.github/workflows/metrics.yml` runs weekly and needs the `TRAFFIC_TOKEN` repository secret: a fine-grained PAT for this repo only with **Administration: read** (GitHub's traffic API refuses the default Actions token). Data goes to the orphan `metrics` branch.

## Architecture: 3 layers

1. **Entry/Routing** (`src/index.ts`) — Commander tree: `init`, `create agent|skill`, `list`, `remove`, `update`, `doctor`, `hooks install|uninstall|list`, `rules install|list`, `statusline install|uninstall|list`, `attribution`, `telemetry on|off|status|show`
2. **Commands** (`src/commands/*`) — Business logic + Inquirer prompts
3. **Utilities** (`src/lib/*`) — paths, symlinks, templates, frontmatter, format, hooks, rules

## Non-obvious architecture decisions

### Symlinks for agents/skills, copies for hooks and rules
Agents, skills and commands are symlinks from `~/.claude/` to the templates: editing the template takes effect immediately. Hooks and rules are **copied**, because Claude Code runs the script and the user may want to diverge from the package version. That is why `rules install` never overwrites a locally changed rule without `--force`, and `hooks install` must be run again after updating the package.

### Path resolution cascade (external > bundled)
`lib/paths.ts`: an external repo configured in `.claudiao.json` (`repoPath`) takes priority over the `templates/` that ships in the npm package.

### Hooks: one category can cover several events and carry dependencies
`HookCategory` (`src/lib/hooks.ts`) has `event` + `matcher` and two more fields:
- `extraEvents`: the same script registered on other events (`review-gate` uses `PreToolUse`, `SubagentStop` and `UserPromptSubmit`). The `matcher` is only applied on events that support it (`PreToolUse`/`PostToolUse`); on the others the entry has no matcher.
- `extraFiles`: files the script imports (`lib/shell.mjs`, `lib/portuguese.mjs`), copied along with it. `src/lib/__tests__/hook-dependencies.test.ts` fails if a relative `import` is not declared — including transitive ones.

`isClaudiaoHook` recognizes a hook by the `claudiao-` prefix in its file name: **every new hook needs this prefix**, otherwise install/uninstall/list do not see it.

### A new hook needs the `invokedDirectly()` guard
The hook reads the payload from `fd 0`, and without the guard any `import` of its functions hangs on stdin forever — including in tests. The 5 enforcement hooks and the gate already have it; the old reminders (`*-reminder.mjs`, `english-code`) still read at top level and can only be tested through a subprocess.

### Review gate: blocks the PR, not the end of the turn
`claudiao-review-gate.mjs` denies `gh pr create` and equivalents while the diff against the base branch exceeds 60 lines without an `independent-reviewer` review. Non-obvious points:
- the base is the **merge-base** with `origin/HEAD`/`main`/`master`/`develop`/`trunk`, not the tree at the start of the session: what matters is what goes into the PR, even if done in another session;
- the base does **not** change after a review: it stays at the merge-base, so the whole PR is covered;
- after a review, only what changed since the reviewed tree counts (restricted to the PR files). Below 60 lines the PR goes through; above, the gate asks for an **incremental review** of the diff since the review, not a full review. That is what avoids the review → fix → review everything again loop;
- the reviewer runs on Sonnet; the gate asks for `model: "opus"` when the diff exceeds 400 lines;
- recording the review and blocking use the **same** base; if they diverge, the PR gets stuck with no way out;
- the gate only judges the repo where the PR is being opened;
- when the reviewer is launched, the snapshot covers only the repos cited in the prompt (absolute path or `~/`) and the current folder's; with none, it uses the repo of the last blocked PR. Snapshotting every repo the session touched blew the hook's 5 s timeout in long sessions, and the review was never recorded;
- the reviewer prompt must cite every changed file;
- the user releases the gate by ending the message with `skip review` (`sem review` and `no-review` are also accepted).

### Shell command parsing is shared
`templates/hooks/lib/shell.mjs` exposes `unquotedSegments` (splits on `&&`, `||`, `|`, `;` and newline, respecting quotes) and `commandSegments` (strips wrappers such as `sudo`, `timeout`, `xargs`, `then`, parentheses and assignments, and enters `bash -c`/`eval`). A hook that decides by command must use `commandSegments`, otherwise it escapes through a wrapper — that is how `PR_URL=$(gh pr create)` got past the gate.

### Modules and local values
`src/lib/modules.ts` maps each module to hooks, commands, skills, deny rules, MCPs and binaries. An item without a module belongs to `core`. `src/lib/setup.ts` computes the final settings purely (testable and idempotent) and `src/commands/install.ts` does the IO, writing only when the content changes. Machine/company values never go into `templates/`: they go to `~/.claudiao/local.json`, read at runtime by the commands and by `claudiao-db`.

### Content published to npm is generic
`templates/` ships in the public package: no person names, database hosts, Vault users, real tickets or machine paths. `files` excludes `templates/hooks/tests` and `templates/**/__pycache__`.

### Portuguese detection is data, not text
`templates/hooks/lib/portuguese.mjs` (used by `english-code` and `commit-message`) and the patterns in the `session-insights` extractor keep Portuguese words on purpose: they detect Portuguese in code and in user messages. Everything else is in English.

### settings.json: lenient vs. strict reading
`readSettings()` (lenient, for `list`/`doctor`) × `readSettingsForWrite()` (strict, required in read→modify→write, so it never erases other plugins' config). `writeSettings()` is atomic (tmp + rename).

### Telemetry: CLI only, server outside the package
`src/lib/telemetry.ts` sends one event per CLI command, only after an explicit opt-in, and `src/index.ts` calls it after `parseAsync`. Hooks never send telemetry. Sending uses `node:http` instead of `fetch` on purpose: an aborted `fetch` leaves the TCP connect pending and kept the process alive ~10 s with the endpoint down. The payload fields are fixed in three places that must change together: `buildPayload`, `telemetry-server/src/validate.ts` (rejects any other field) and `TELEMETRY.md`. `telemetry-server/` is a Cloudflare Worker with its own `package.json`, outside `files`; its validation tests run in the root `npm test`.

### Plugin management was removed (v1.5.0)
Plugins are the native system's responsibility (`claude /plugin`). `claudiao install <type> <name>` still shows the deprecation message; `claudiao install` without arguments is the module installer (v1.12.0).

## Conventions

- ESM (`"type": "module"`), imports with the `.js` extension (moduleResolution nodenext)
- Everything in English: CLI output, templates, docs and tests; file names in kebab-case
- Templates tell Claude to respond in the language the user writes in
- No `any` — TypeScript strict
- All paths through `lib/paths.ts` (never hardcode `~/.claude`)
- Output always through `lib/format.ts`; frontmatter through `lib/frontmatter.ts`
- Zero comments in code, here as in any repo
