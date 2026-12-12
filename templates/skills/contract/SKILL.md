---
name: contract
description: Before acting on a vague goal or a verdict, agree on goal, evidence, thresholds and scope.
---

# Contract before acting

A request with no measurable definition of done gets filled in with assumptions, and the work drifts. Close a short contract with the user first, keep it in a file, and measure the delivery against it.

## When to open one

- The request asks for a verdict, an analysis, a comparison or a recommendation.
- It crosses more than one repository or system.
- It uses a criterion with no number behind it: "better", "a lot", "clean", "elegant", "the best way".
- The direction changed in the middle of the work.

Do not open one for a clear, small request (a bug with a reproduction, a feature whose result fits in one sentence). Just do it.

## Before asking anything

Read what the project already documents: the CLAUDE.md files, the planning or decision folder it points to, the latest log entries, the code and the data. Ask only what is not there, and say in one line what you found ("the log says X; I assume Y").

## The contract

Reply with the draft, in the user's language, in this order:

1. **Goal:** the business outcome in your own words, in one sentence. Not the task, the reason for it.
2. **Questions the delivery answers:** numbered.
3. **Evidence per question:** the metric, query or test that answers it, the level (overall, per segment, per item) and the threshold that decides the verdict. A question without a threshold is still open.
4. **Out of scope:** what will not be done now.
5. **Strongest alternative:** the other path you would consider and why not, in one line. If the request itself looks like the wrong path, say so here.
6. **Done when:** what will be shown to prove it.

Then ask the open points one at a time, each with your recommended answer, until no question lacks evidence or a threshold.

## Where it lives

Where the project's CLAUDE.md says plans or decisions go. With no such place, in the session scratchpad. Never loose in the repository worktree. Always tell the user the full path.

## While working

- Execute only after the user's explicit ok on the contract.
- When the user changes direction, or a result contradicts an assumption of the contract, stop, update the file and confirm before going on. Do not keep optimizing the old goal.
- After a context compaction, re-read the file before the next action.

## On delivery

Go through the contract item by item: answered with the evidence, answered differently (and why), or not answered. Anything outside the contract is offered separately, not delivered as part of it.
