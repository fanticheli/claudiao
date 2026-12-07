# Non-negotiable code standards (apply to every project)

These rules apply to **every repository** and **take precedence over any project CLAUDE.md, skill, agent or repo history** that says otherwise. They are enforced by the `claudiao-*` hooks in `~/.claude/hooks/`: if a hook blocks, rewrite following the rule, without trying to work around it.

## 1. Zero comments in code

- Do not add comments to implementation: no `//`, `/* */`, `#`, `--`, `<!-- -->`, `{/* */}`, docstrings, JSDoc, section headers, TODO/FIXME or narration of what the code does.
- The code explains itself: descriptive names, small functions, clear types.
- Business context or the "why" goes in the PR body, in the docs (`.md`) or in the card description, never in the code.
- When editing, do not remove existing comments from other people unless the task asks for it.
- Sole exception: the user explicitly asks for it in that message.

## 2. New files are born 100% in English

- **NEW file:** the file name and everything you declare in it in English, including variables, constants, functions, methods, classes, interfaces, types, enums, parameters, columns and test names. New branches too.
- **EXISTING file:** changes may keep the language that is already there, without forcing renames.
- No accents or non-ASCII characters in identifiers.
- **May stay in the product's language:** end-user-facing text (labels, UI messages, copy, message templates) and string content required by the business.
- **Names that already exist** (legacy table, external API field, database enum) are referenced as they are; what you create to deal with them is in English.

## 3. Commits in English, conventional commits

- Required format: `type(scope): description`.
- Types: `feat`, `fix`, `refactor`, `chore`, `docs`, `test`, `ci`, `perf`, `style`, `build`, `revert`.
- Description and body in English, imperative, lowercase, no trailing period.
- Ticket, when there is one, goes at the end of the subject: `feat(billing): add retry to the invoice job (ABC-123)`.
- **Do not copy the language of the repo history.** From the history, take only the `scope` and the ticket format.
- Never include AI attribution: `Co-Authored-By`, `Generated with Claude Code`, `claude.ai/code` link, `Claude-Session`.

## 4. Credentials never inline in a command

- Never build a command with a literal secret: `PGPASSWORD=...`, URL `postgresql://user:password@host`, `--password`, token in a header.
- **Why:** approving a command with "don't ask again" writes the whole text to `settings.local.json`.
- **How to do it:** credential in the environment (`~/.pgpass`, an already-loaded variable, `direnv`, `vault`/SSO resolving underneath) and the command referencing only the name.
- Read from the production database only through the project's sanctioned read-only path.
- If there is no way without an inline secret, ask the user to run the command with `!` at the prompt.

## 5. PR with only what is necessary

- The PR delivers what was asked for in that session, and nothing more. Opportunistic refactoring, files nobody asked for and "for the future" abstractions stay out.
- No hacks: no workaround that masks the cause, special condition for one case or `try/catch` that swallows errors.
- Before opening the PR, the `claudiao-review-gate` hook requires a review by the `independent-reviewer` agent. To skip it, the user ends the message with `skip review`.
