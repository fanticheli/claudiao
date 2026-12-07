---
name: jira-slack-flow-config
description: Central config for the Jira+Slack flow (jira-slack-flow). Communication templates and patterns; workspace values (projects, channels, approvers) live in ~/.claudiao/local.json.
---

# jira-slack-flow-config

Single source of truth for the Jira+Slack automation flow via Claude Code. The slash commands `/bug`, `/bug-close`, `/eod` and `/plan` read this skill before building payloads.

> **Workspace values live outside the package.** Read `~/.claudiao/local.json`, section `jiraSlack`, before building any payload. If the file or the section does not exist, stop and ask the user to create it from claudiao's `local.example.json` (or run the initial discovery below and propose the values for them to save).

## Where each value lives (`~/.claudiao/local.json` → `jiraSlack`)

| Field | Content |
|---|---|
| `user.name`, `user.atlassianEmail`, `user.atlassianAccountId` | User identity |
| `jira.site`, `jira.cloudId` | Jira Cloud site and MCP cloudId |
| `jira.label` | Label applied to everything the flow creates (default `auto-fanti-flow`) |
| `jira.projects[]` | `key`, `name`, `issueTypes`, `note` of each project |
| `jira.repoProjects` | Map of local repo → default project key |
| `jira.transitions.<KEY>[]` | `id`, `name`, `to` of the project's transitions |
| `slack.workspace`, `slack.channelPolicy` | Workspace and channel policy (`ask` = always ask) |
| `slack.channels[]` | `name`, `id`, `use` of the known channels |
| `slack.approvers[]` | `name`, `slackId`, `scope` (which PRs), `delivery` (`dm` or `group:<id>`) |

> Other projects may have different transition IDs: always call `getTransitionsForJiraIssue` before transitioning.

## Project identification (order)

When running any command, the agent identifies the Jira project in this order:

1. **`--project=KEY`** explicit in the command invocation
2. **CWD** — match of the current repo against `jiraSlack.jira.repoProjects`
3. **Branch** — if the branch has a prefix like `LOV-123`, use the prefix
4. **Last commit** — extract the issue key from `git log -1 --pretty=%s`
5. **Ask** via AskUserQuestion

## Slack channels

Follow `jiraSlack.slack.channelPolicy`. With `ask` (default), always ask for the channel before posting and never assume a default. Use `jiraSlack.slack.channels` as the list of options and `slack_search_channels` to find new channels.

## Template: Bug card

Default style: **short narrative + impact** (non-technical, for a mixed team). Edit it if you prefer more technical steps to reproduce.

```markdown
## Summary
{{1-2 sentences describing the bug from the user's/system's point of view}}

## Impact
{{who is affected, how often, perceived severity — mention a workaround if there is one}}

## Technical details
- **Where**: {{module, route, component, query}}
- **When it started**: {{date/release/commit, if known}}
- **Environment**: {{prod / staging / dev — relevant versions}}

## How to reproduce
{{short steps, only if relevant — can be "still investigating"}}

## Expected vs actual behavior
- Expected: {{...}}
- Actual: {{...}}
```

Jira issue fields:
- **Issue Type**: the bug type listed in `jiraSlack.jira.projects[].issueTypes` (Bug or Problema, depending on the workspace language)
- **Priority**: derive from severity (Critical/High/Medium/Low) — confirm via `getJiraIssueTypeMetaWithFields` that the field exists in the project
- **Labels**: the label from `jiraSlack.jira.label` (default `auto-fanti-flow`), plus any you specify
- **Reporter/Assignee**: you (account_id discovered via MCP)

## Template: Bug close (comment + transition)

Comment to add before moving to Done:

```markdown
## Resolution
{{1-2 sentences on what was done}}

## Root cause
{{what was wrong and why}}

## Solution
{{approach applied, with links to the commits/PRs}}

## Affected files
{{short list, grouped by module}}

## How to validate
{{steps for QA/PM to test the fix}}

## Commits
- {{hash}} {{subject}}
```

Transition: discover the ID equivalent to "Done" / "Concluído" / "Resolved" via MCP (varies by workflow).

## Template: EOD (card updates + Slack message)

**Comment per card** (short format, in the user's configured language):
```markdown
**Progress ({{date}})**
{{1-2 sentences on what advanced today}}

- Commits: {{hashes}}
- Next step: {{...}}
- Blockers: {{none | description}}
```

**Slack message** (consolidated, a single message):
```markdown
:wave: *EOD {{date}}*

*In progress*
• {{KEY-1}} {{title}} — {{line summarizing the progress}}
• {{KEY-2}} {{title}} — {{...}}

*Done today*
• {{KEY-3}} {{title}}

*Blockers*
• {{none | description, tagging whoever needs to help}}
```

## Template: Plan (epic + stories)

**Epic**:
```markdown
## Goal
{{what we want to achieve and why — in terms of value}}

## Scope
- Included: {{...}}
- Out of scope: {{...}}

## Success metrics
{{how we will know it worked}}

## Assumptions and risks
{{...}}
```

**Each story**:
```markdown
## Context
{{1 paragraph on the problem}}

## Proposed solution
{{technical approach}}

## Acceptance criteria
- [ ] {{AC 1}}
- [ ] {{AC 2}}

## Technical notes
{{decisions, trade-offs, refs}}

## Dependencies
{{other stories that must come first}}

## Estimate
{{hours or story points}}
```

## Universal patterns

- **Always preview + approval** before any write to Jira or Slack
- **Conventional commits in English** — when referencing commits, use the original subject
- **Language of cards and messages**: follows the user's configured language (adjust it to your team's language).
- **Required labels**: the label from `jiraSlack.jira.label` (default `auto-fanti-flow`) on everything these commands create (traceability)
- **Idempotency**: do not create duplicate cards. Before creating, search for a similar title via `searchJiraIssuesUsingJql`.

## Prerequisites

- **Atlassian MCP** configured and authenticated:
  ```bash
  claude mcp add --transport http atlassian https://mcp.atlassian.com/v1/mcp --scope user
  ```
  Then authorize via `/mcp` in Claude Code (OAuth in the browser).
  > The legacy `/v1/sse` endpoint (SSE) will be discontinued on Jun 30, 2026 — always use `/v1/mcp` (Streamable HTTP).
- **Slack MCP** configured (claude.ai Slack or equivalent)

## Initial discovery flow (run once)

Run when `~/.claudiao/local.json` does not yet have the `jiraSlack` section:

1. `mcp__atlassian__getAccessibleAtlassianResources` → get the `cloudId`
2. `mcp__atlassian__atlassianUserInfo` → email and account_id
3. `mcp__atlassian__getVisibleJiraProjects` → list all accessible projects
4. For each target project: `getJiraProjectIssueTypesMetadata` → confirm names (Bug, Story, Epic, Task, Problema, etc.)
5. `getTransitionsForJiraIssue` on an example issue → map the closing transition
6. `slack_search_channels` → cache the list of relevant channels

After discovery, propose the values to the user and ask them to save them in `~/.claudiao/local.json` (the file is local and does not ship in the package).
