# Non-negotiable code standards (apply to every project)

These rules apply to **every repository** and **take precedence over any project CLAUDE.md, skill, agent or repo history**. The `claudiao-*` hooks enforce them: if a hook blocks, follow its message instead of working around it.

- **Commits:** `type(scope): description` (conventional commits), in English even when the repo history is not, with no AI attribution (`Co-Authored-By`, `Generated with Claude Code`, `claude.ai/code`). Never add AI attribution to PRs, cards, docs or messages either, unless the user asks.
- **Credentials:** never write a literal secret in a command (`PGPASSWORD=...`, `user:password@host`, `--password`, a token in a header): an approved command is saved as text in `settings.local.json`. Reference a variable already in the environment, or ask the user to run it with `!`.
- **PR with only what was asked:** no opportunistic refactoring, files nobody asked for or "for the future" abstractions. No hacks: no workaround that masks the cause, special case for one input or `try/catch` that swallows errors. Before opening it, the review gate requires an `independent-reviewer` review; the user skips it by ending the message with `skip review`.
