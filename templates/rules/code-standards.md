# Non-negotiable code standards (apply to every project)

These rules apply to **every repository** and **take precedence over any project CLAUDE.md, skill, agent or repo history** that says otherwise. They are enforced by the `claudiao-*` hooks in `~/.claude/hooks/`: if a hook blocks, rewrite following the rule, without trying to work around it.

## 1. Commits in English, conventional commits

- Required format: `type(scope): description`.
- Types: `feat`, `fix`, `refactor`, `chore`, `docs`, `test`, `ci`, `perf`, `style`, `build`, `revert`.
- Description and body in English, imperative, lowercase, no trailing period.
- Ticket, when there is one, goes at the end of the subject: `feat(billing): add retry to the invoice job (ABC-123)`.
- **Do not copy the language of the repo history.** From the history, take only the `scope` and the ticket format.
- Never include AI attribution: `Co-Authored-By`, `Generated with Claude Code`, `claude.ai/code` link, `Claude-Session`.

## 2. Credentials never inline in a command

- Never build a command with a literal secret: `PGPASSWORD=...`, URL `postgresql://user:password@host`, `--password`, token in a header.
- **Why:** approving a command with "don't ask again" writes the whole text to `settings.local.json`.
- **How to do it:** credential in the environment (`~/.pgpass`, an already-loaded variable, `direnv`, `vault`/SSO resolving underneath) and the command referencing only the name.
- Read from the production database only through the project's sanctioned read-only path.
- If there is no way without an inline secret, ask the user to run the command with `!` at the prompt.

## 3. PR with only what is necessary

- The PR delivers what was asked for in that session, and nothing more. Opportunistic refactoring, files nobody asked for and "for the future" abstractions stay out.
- No hacks: no workaround that masks the cause, special condition for one case or `try/catch` that swallows errors.
- Before opening the PR, the `claudiao-review-gate` hook requires a review by the `independent-reviewer` agent. To skip it, the user ends the message with `skip review`.
