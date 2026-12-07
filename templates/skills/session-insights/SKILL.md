---
name: session-insights
description: Mines the Claude Code session history to find the mistakes Claude repeats with the user (corrections, complaints, review requests) and proposes countermeasures (hook, rule, reviewer checklist or memory). Activate when the user says "what do I correct you on the most", "analyze my sessions", "why do you get things wrong so often with me", "look at my usage patterns", or periodically (every 2 weeks).
allowed-tools: Read, Bash, Grep, Glob, Agent, AskUserQuestion
model: sonnet
---

# Session Insights

Discovers, from the real history, **what Claude does wrong repeatedly** with this user and decides whether it is worth creating something to prevent it. It is cheap on purpose:
- extraction runs locally, spending no tokens;
- the analysis uses **one** agent only;
- nothing is implemented without approval.

## When to activate

- The user asks to understand their own patterns or Claude's recurring mistakes.
- After a sequence of complaints ("again", "I already said", "do a review").
- Biweekly routine, to measure whether previous countermeasures worked.

## Step 1 — Extract episodes (local, no tokens)

An episode is a user message that corrects, complains or asks for a review, right after a Claude turn. The script masks known credentials (password in a variable, user:password in a URL, tokens) before truncating. Even so, check the summary.

```bash
SKILL_DIR=~/.claude/skills/session-insights
WORK_DIR="${TMPDIR:-/tmp}/session-insights/$(date +%F)"
mkdir -p "$WORK_DIR"
python3 "$SKILL_DIR/scripts/extract-episodes.py" --days 15 --output "$WORK_DIR/episodes-$(hostname).jsonl"
```

- Sessions modified in the last 10 minutes (the current one and parallel ones) are skipped by default. Adjust with `--skip-active-minutes`.
- `--exclude '<regex>'` skips projects the user asked to ignore.
- Show the printed summary: prompts analyzed, active sessions skipped, episodes, KB, signals and projects.
- **Multiple machines:** the history is per machine. Ask the user to run the same command on the others and copy the `episodes-<host>.jsonl` files to `$WORK_DIR`. The directory is per day, so old runs do not get mixed in. Before merging, list what is there (`ls -la "$WORK_DIR"`) and confirm that each file belongs to this run. Then merge only those: `cat "$WORK_DIR"/episodes-*.jsonl > "$WORK_DIR/merged.jsonl"`. Each episode carries the `machine` field.
- Above ~400 KB, reduce `--days` or keep only the most recent ones. Never cut silently: say what was left out.
- Run the script's tests if it was changed: `python3 "$SKILL_DIR/scripts/test-extract-episodes.py"`.

## Step 2 — Inventory of what already exists

Build a short list (path + 1 line) so the analyst knows what is already covered:
- rules: `~/.claude/rules/*.md` and `~/.claude/CLAUDE.md`, if it exists;
- hooks registered in `~/.claude/settings.json`, with what each one blocks or reminds;
- personal agents and skills with a quality function (reviewer, checklists);
- feedback-type memories: `grep -l "type: feedback" ~/.claude/projects/*/memory/*.md`.

## Step 3 — Analyze with ONE agent

Call the Agent (`general-purpose`, `model: sonnet`) read-only, passing the episodes file and the inventory. Base prompt:

> Read <file> in full. Each line is an episode: `user` (the user's message), `assistant_before` (end of Claude's previous reply), `tools_before`, `files_before`, `signals` (noisy regex), `machine`, `project`, `date`.
> 1. Discard false positives (new task, pasted log, "no" that is not a correction). Count them.
> 2. Group the real episodes into concrete, actionable CLAUDE ERROR PATTERNS (level: "declared done without running the test for the changed path", not "bad quality").
> 3. For each pattern: name, number of episodes, 2-3 short literal quotes (date, project), Claude's mistake, coverage by the inventory (yes/partial/no) and the countermeasure (hook / rule / reviewer checklist / project memory / nothing) with 1 sentence of justification.
> 4. List the user's recurring requests (workflow, not error).
> Concise format: DISCARDED, PATTERNS (by frequency), RECURRING REQUESTS, TOP 3 ACTIONS.

Do not use a multi-agent workflow or a larger model without the user authorizing the cost.

## Step 4 — Verify before believing

The analyst often gets coverage wrong: it marks as "not covered" something a hook already blocks, or counts episodes from before the countermeasure existed.
- For each pattern with "no" or "partial" coverage, confirm with `grep` in the hooks, rules and settings.
- Compare the episodes' dates with the countermeasure's creation date. An earlier episode does not prove it fails.
- Fix the report and explicitly say what you fixed.

## Step 5 — Decide the countermeasure

| Type | When to use |
|---|---|
| **Blocking hook** | Error detectable by text or command (attribution, inline credential, dangerous command) **and** that repeats despite a rule or memory |
| **Rule in `~/.claude/rules/`** | Behavior or judgment (response format, where to save an artifact, confirm before publishing) |
| **Reviewer checklist** | Quality verifiable after the fact (tsc/build run, smallest possible change, claim measured) |
| **Project memory** | Specific to a repo or domain |
| **Nothing** | 1 isolated episode, already resolved, or cost greater than the annoyance |

Prefer the lightest mechanism that solves it. A hook is code: it needs a test and a review.

## Step 6 — Present and ask for approval

- Open with the conclusion in 1-2 sentences: the N main patterns.
- Table: pattern, episodes, verified coverage, proposed countermeasure.
- Cost of the analysis (agent tokens) and estimated cost to implement each item.
- **Do not implement anything without explicit approval.** The user can approve item by item.

## Step 7 — Record to measure the trend

Append a dated section to `~/.claude/session-insights/history.md` (fixed path, independent of the project the skill ran in): window, machines, count per pattern and approved countermeasures, with the date of each. On the next run, read this file **before** step 3 and compare only episodes after each countermeasure. If the pattern did not drop, the countermeasure does not work and should be escalated (rule → hook).

## Precautions

- The episodes contain work conversation: never send them off the machine (gist, Slack, public artifact).
- The script masks credentials, but check the summary: if anything looks like a secret, stop and warn.
- Do not cite third parties' names from the conversations in the report. Use the role ("a colleague", "the client").
