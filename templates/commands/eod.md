---
description: End-of-day summary — updates the Jira cards worked on today and posts a consolidated status to Slack.
argument-hint: <optional, extra context for the day>
allowed-tools: Read, Bash, Grep, Glob, AskUserQuestion
---

You are going to wrap up the user's day: update Jira cards and post a status to Slack. **jira-slack-flow** flow.

**User input (extra context)**: $ARGUMENTS

## Steps

1. **Load config**: read `~/.claudiao/local.json` (`jiraSlack` section: projects, repo → project map, transitions, channels and approvers) and `~/.claude/skills/jira-slack-flow-config/SKILL.md` (templates and standards). Without the `jiraSlack` section, stop and ask the user to fill it in from `local.example.json`.

2. **Discover today's activity** — for each repo listed in the skill's "Local repo → Project key" map, run in parallel:
   ```bash
   cd <repo> && git log --author="$(git config user.email)" \
     --since="midnight" --pretty="%h%x09%s%x09%D" 2>/dev/null
   ```
   If the repo does not exist or has no commits for the day, ignore it silently.

   If the skill has no repo mapped, ask the user which repos to check (or use the CWD if it is a git repo).

3. **Extract issue keys** from the commits (regex `[A-Z]+-\d+` in the subject and branch).

4. **For each issue key found**: read the card via `mcp__atlassian__getJiraIssue` to get the title, status and assignee.

5. **Ask what else belongs**:
   - "Besides these cards, did you do anything else today? (meetings, decisions, blockers, spikes without commits)"
   - "Should any of the listed cards move to another status? (e.g. In Review, Done)"
   - "Are there any blockers to report?"

6. **Build the updates**:

   **Comment per card** (skill format, in the language the user writes in unless the skill defines another):
   ```
   **Progress (<date>)**
   <1-2 sentences on what moved forward today on this card>

   - Commits: <hashes>
   - Next step: <...>
   - Blockers: <none | description>
   ```

   **Consolidated Slack message** (a single one, same language rule):
   ```
   :wave: *EOD <date>*

   *In progress*
   • <KEY> <title> — <line>
   ...

   *Done today*
   • <KEY> <title>

   *Blockers*
   • <none | description>
   ```

7. **Full preview**:
   ```
   ━━━ EOD <date> ━━━

   JIRA COMMENTS (<N> cards):
   --- <KEY-1>: <title>
   <comment>

   --- <KEY-2>: <title>
   <comment>
   ...

   TRANSITIONS (if any):
   <KEY-X>: <from> → <to>

   SLACK MESSAGE:
   <render>
   ━━━━━━━━━━━━━━━━━━
   ```

   Ask: "Apply everything? (yes (or sim) / adjust item X (ajustar) / cancel (cancelar))"

   If the user asks for an adjustment, redo only the adjusted part and ask again.

8. **If approved**:
   - For each card: `addCommentToJiraIssue` (and `transitionJiraIssue` if the status changes)
   - Ask which Slack channel (unless the skill defines a default channel)
   - `slack_send_message` with the consolidated message
   - Report the successes one by one

9. **Persist what you learned**: if you found a Slack channel used today, save it to memory to suggest as the first option in the next EOD.

## Edge cases

- **No commits today**: ask whether there was non-code work (PRs reviewed, meetings, planning). If so, post only to Slack without touching Jira.
- **Commit without an issue key**: list it and ask which card to associate it with (or whether to create a new one, or ignore it).
- **Card with a different assignee**: warn before commenting — they may have paired and the assignee is not the user.
- **Current status is already Done**: do not comment "progress" — add a final note only if it is relevant.

## Do not

- ❌ Post to Slack without a preview
- ❌ Assume the Slack channel — always ask (unless the skill defines a default)
- ❌ Comment on someone else's card without warning
- ❌ Forget the time zone (use the local date — the memory's `currentDate` is the source)
