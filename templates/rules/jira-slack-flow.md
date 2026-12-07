# Jira+Slack flow (jira-slack-flow)

A system of slash commands for communicating with Jira and Slack via Claude Code, with **mandatory preview + approval** before any write.

**Prerequisite**: Atlassian (`https://mcp.atlassian.com/v1/mcp`, Streamable HTTP) and Slack (`claude.ai Slack`) MCPs configured and authenticated via `/mcp`.

## When to use each command

| Command | When | Example |
|---|---|---|
| `/bug <description>` | A bug just showed up | `/bug login returns 500 for emails with a dot before the @` |
| `/bug-close [KEY]` | Finished the fix, about to document the resolution | `/bug-close` (uses the session's last bug) or `/bug-close GPT-456` |
| `/eod [context]` | End of the day (5pm-6pm) | `/eod` or `/eod today had a meeting with product about reports` |
| `/plan <feature>` | New demand arrived, before coding | `/plan add CSV export to the reports` |

## How the system decides the Jira project

In order: 1) `--project=KEY` flag in the input  2) the repo's CWD  3) branch prefix (`LOV-123`)  4) last commit  5) ask the user.

## Non-negotiable principles

- **Nothing goes to Jira/Slack without explicit approval** — always preview + prompt `yes` / `adjust` / `cancel` (the Portuguese `sim` / `ajustar` / `cancelar` are also accepted)
- **Ask for the Slack channel** before posting (policy: decide on the spot)
- **Search for duplicates** before creating a card — do not pollute the board
- **Label** from `jiraSlack.jira.label` in `~/.claudiao/local.json` (default `auto-fanti-flow`) on everything it creates — traceability

## Config and customization

- Card templates and patterns: `jira-slack-flow-config` skill (`~/.claude/skills/jira-slack-flow-config/SKILL.md`)
- Projects, channels and approvers: `~/.claudiao/local.json`, `jiraSlack` section (model in `local.example.json`)

## Typical day flow

| Time | Situation | Command |
|---|---|---|
| morning | bug shows up | `/bug` |
| midday | new feature arrives | `/plan` |
| afternoon | bug fixed | `/bug-close` |
| 6pm | end of the workday | `/eod` |
