---
description: After fixing a bug, reads commits/diff, builds a comment with cause + solution and moves the card to Done.
argument-hint: <card KEY | empty to use the last one created in the session>
allowed-tools: Read, Bash, Grep, Glob, AskUserQuestion
---

You are going to close a bug in Jira by adding the resolution to the card, following **jira-slack-flow**.

**User input**: $ARGUMENTS

## Steps

1. **Load config**: read `~/.claudiao/local.json` (`jiraSlack` section: projects, repo → project map, transitions, channels and approvers) and `~/.claude/skills/jira-slack-flow-config/SKILL.md` (templates and standards). Without the `jiraSlack` section, stop and ask the user to fill it in from `local.example.json`.

2. **Identify the issue key**:
   - If $ARGUMENTS matches the pattern `[A-Z]+-\d+`, use it.
   - Otherwise, use the last key created in the session (if it exists in the context).
   - Otherwise, ask the user.

3. **Read the current card** via `mcp__atlassian__getJiraIssue` to get the title, status, original description and who the assignee is.

4. **Collect evidence from the code**:
   ```bash
   git log --author="$(git config user.email)" --since="3 days ago" --oneline -20
   git log --grep="<KEY>" --oneline -10
   git diff HEAD~3..HEAD --stat
   ```
   Identify commits related to the bug. If ambiguous, show the list and ask which ones to include.

5. **Collect root cause and solution** via AskUserQuestion (short questions):
   - **Root cause**: 1-2 sentences (what was wrong)
   - **Solution applied**: 1-2 sentences (how you fixed it)
   - **How to validate**: steps for QA/PM (1-3 items)

6. **Find the correct transition**:
   - `mcp__atlassian__getTransitionsForJiraIssue` on the card
   - Look for a transition whose destination is "Done" / "Concluído" / "Resolved" (varies by workflow)
   - If there are multiple candidates, ask which one to use

7. **Build the comment** following the **"Bug close" template** in the skill. Language: the one the user writes in (unless the skill defines another).

8. **Preview**:
   ```
   ━━━ CLOSE BUG <KEY> ━━━
   Card: <current title>
   Current status: <...> → New status: <Done>

   Comment to add:
   <rendered comment>
   ━━━━━━━━━━━━━━━━━━━━━━━
   ```
   Ask: "Apply it? (yes (or sim) / adjust (ajustar) / cancel (cancelar))"

9. **If approved, in sequence**:
   - `mcp__atlassian__addCommentToJiraIssue`
   - `mcp__atlassian__transitionJiraIssue`
   - Report each step

10. **Optional Slack**: ask whether to announce it.
    - Default message: ":white_check_mark: <KEY> resolved — <title>. <link>"
    - Ask for the channel, preview, approval, send.

## Do not

- ❌ Move to Done without confirming the transition name in the workflow
- ❌ Attribute commits that are not the user's without asking
- ❌ Post to Slack if someone else is the assignee — warn first
- ❌ Skip the root cause step (it is what gives the card value to the team)
