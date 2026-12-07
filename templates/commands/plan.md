---
description: Breaks a feature down into an epic + stories in Jira with AC, deadlines and dependencies.
argument-hint: <feature description or path to a doc/PRD>
allowed-tools: Read, Bash, Grep, Glob, AskUserQuestion
---

You are going to plan a feature: create an epic in Jira and break it down into well-detailed stories. **jira-slack-flow** flow.

**User input**: $ARGUMENTS

## Steps

1. **Load config**: read `~/.claudiao/local.json` (`jiraSlack` section: projects, repo → project map, transitions, channels and approvers) and `~/.claude/skills/jira-slack-flow-config/SKILL.md` (templates and standards). Without the `jiraSlack` section, stop and ask the user to fill it in from `local.example.json`.

2. **Collect the feature context**:
   - If $ARGUMENTS is a file path, read its contents.
   - Otherwise, use $ARGUMENTS as the initial description.
   - Ask via AskUserQuestion (4 short questions):
     - **Business goal**: what problem/opportunity does it address?
     - **Who uses it**: persona or stakeholder
     - **Desired deadline**: deadline or target sprint (absolute date)
     - **Known constraints**: tech, regulatory, external dependencies

3. **Identify the Jira project** (the skill defines the order). For a feature, it is usually the project where the epic will live — confirm with the user.

4. **Do the technical breakdown** yourself, reading the repo's code with Read/Grep before estimating:
   - For each task: title, context, proposed solution, verifiable AC, dependencies and estimate.
   - Follow the breakdown heuristics at the end of this command.

5. **Review with the user** — present the proposed breakdown as a tree:
   ```
   EPIC: <title>
   ├── Story 1: <title> [<estimate>] (deps: -)
   ├── Story 2: <title> [<estimate>] (deps: Story 1)
   ├── Story 3: <title> [<estimate>] (deps: Story 1)
   └── Story 4: <title> [<estimate>] (deps: Story 2, 3)
   ```
   Ask: "Does this breakdown make sense? (yes (or sim) / adjust (ajustar) / redo (refazer))"
   Accept edits before moving on.

6. **Build the payloads** (written in the language the user writes in, unless the skill defines another):

   **Epic** ("Plan / Epic" template from the skill):
   ```
   ## Goal
   ## Scope
   - Included / Out of scope
   ## Success metrics
   ## Assumptions and risks
   ```

   **Each story** ("Plan / Story" template from the skill):
   ```
   ## Context
   ## Proposed solution
   ## Acceptance criteria
   ## Technical notes
   ## Dependencies
   ## Estimate
   ```

   All with the label from `jiraSlack.jira.label` (default `auto-fanti-flow`).

7. **Full hierarchical preview**:
   ```
   ━━━ IMPLEMENTATION PLAN ━━━

   EPIC: <title>
   ---
   <rendered description>

   STORY 1: <title>
   ---
   <rendered description>

   STORY 2: <title>
   ...
   ━━━━━━━━━━━━━━━━━━━━━━━━━━━
   ```
   Ask: "Create everything in Jira? (yes (or sim) / adjust story X (ajustar) / cancel (cancelar))"

8. **If approved**:
   - Create the epic first (`createJiraIssue` issuetype=Epic). Keep the key.
   - Create each story (`createJiraIssue` issuetype=Story) with `customfield_<epicLink>` pointing to the epic.
     - Find the correct customfield via `getJiraIssueFields` if you do not know it yet.
   - Report each KEY created.

9. **Slack communication**:
   - Ask whether to post. If yes, ask for the channel.
   - Message (preview + approval):
     ```
     :rocket: *Starting feature: <epic title>*

     Goal: <1 sentence>
     Deadline: <date>

     Cards created:
     • <EPIC-KEY> <title> (epic)
     • <STORY-KEY-1> <title>
     ...

     I'll start with <first story>. Questions / adjustments here in the thread.
     ```

10. **Persist** to memory: the feature, the epic created, the deadline. Useful for `/eod` to reference.

## Breakdown heuristics

- Stories should fit in 1-3 days each (if larger, break them down)
- Always include a "tests / observability" story if the feature is backend
- Always include verifiable AC (not "works well")
- Mark dependencies explicitly — do not leave them implicit

## Do not

- ❌ Create 10 stories without reviewing each one with the user
- ❌ Estimate without reading the existing code (use Read/Grep on the repo)
- ❌ Invent the epic link customfield — discover it via MCP
- ❌ Post to Slack before creating the cards (no cards = nothing to reference)
