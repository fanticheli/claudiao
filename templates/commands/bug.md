---
description: Creates a bug card in Jira (with preview and approval) and optionally announces it in Slack.
argument-hint: <short bug description>
allowed-tools: Read, Bash, Grep, Glob, AskUserQuestion
---

You are going to create a bug card in Jira following the **jira-slack-flow** flow.

**User input**: $ARGUMENTS

## Steps

1. **Load config**: read `~/.claudiao/local.json` (`jiraSlack` section: projects, repo → project map, transitions, channels and approvers) and `~/.claude/skills/jira-slack-flow-config/SKILL.md` (templates and standards). Without the `jiraSlack` section, stop and ask the user to fill it in from `local.example.json`.

2. **Identify the Jira project** following the order defined in the skill:
   - `--project=KEY` flag in the input?
   - Does the CWD match a repo in the table?
   - Does the current branch have an issue key prefix?
   - Otherwise, ask the user via AskUserQuestion (with the list of projects from the skill).

3. **Collect missing information** via AskUserQuestion (short, practical questions):
   - **Severity**: Critical / High / Medium / Low
   - **Impact**: who is affected and how (1 sentence)
   - **Where**: affected module/route/component (if the user knows)
   - **Reproduction**: short steps or "still investigating"

   If the initial description already covers an item, do NOT ask again — just fill it in.

4. **Search for duplicates** in Jira via `searchJiraIssuesUsingJql`:
   - JQL: `project = <KEY> AND issuetype in (Bug, Problema) AND text ~ "<2-3 keywords>" AND created > -30d`
   - If there is a relevant result, show it to the user and ask whether it is the same bug.

5. **Build the payload** following the **"Bug card" template** in the skill:
   - Issue type: the name used in the workspace (usually `Bug` in EN or `Problema` in PT) — see the skill
   - Priority: derive it from the severity (only if the project has this field — check via `getJiraIssueTypeMetaWithFields`)
   - Labels: the label from `jiraSlack.jira.label` (default `auto-fanti-flow`) + any the user asked for
   - Reporter + Assignee: the user (account_id from the skill / `atlassianUserInfo`)
   - Description in the language the user writes in (unless the skill defines another language)

6. **Preview** in a readable markdown block:
   ```
   ━━━ CARD PREVIEW ━━━
   Project: <KEY>
   Type: <Bug | Problema>
   Priority: <...>
   Title: <...>
   Labels: <...>

   <rendered description>
   ━━━━━━━━━━━━━━━━━━━━━━
   ```
   Ask: "Create it? (yes (or sim) / adjust (ajustar) / cancel (cancelar))"

7. **If approved**: create it via `mcp__atlassian__createJiraIssue`. Report with a clickable link.

8. **Optional Slack**: ask "announce in Slack? (yes (or sim) / no (or não))". If yes:
   - Ask for the channel (use `slack_search_channels` if you need to list them) — unless the skill defines a default channel
   - Build a short message: ":bug: New bug logged: <KEY> — <title>. Severity: <X>. <link>"
   - Preview → approval → send

9. **Save context**: keep the issue key that was created — if the user runs `/bug-close` next without specifying a key, use this one.

## Do not

- ❌ Create without searching for duplicates
- ❌ Post to Slack without asking for the channel (unless the skill defines a default)
- ❌ Write the card in a language other than the one the user writes in (or the one the skill defines)
- ❌ Forget the flow label (`jiraSlack.jira.label`, default `auto-fanti-flow`)
- ❌ Skip the preview "because it's simple"
