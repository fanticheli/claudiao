---
name: pm-templates
description: Project management templates — user stories, ADRs, sprint planning, retrospectives and roadmaps. Use when you need to create PM artifacts.
allowed-tools: Read, Write, Edit, AskUserQuestion
model: sonnet
---

# Project Management Templates

Project management templates. They cover the full cycle: refinement → planning
→ execution → retro → roadmap. All ready to paste into
Jira/Notion/Linear/GitHub.

## When to activate

- Writing user stories or acceptance criteria
- Defining Definition of Ready / Definition of Done
- Documenting architecture decisions (ADR)
- Planning a sprint, quarter or roadmap
- Facilitating a retrospective
- Breaking an epic into stories

---

## User Story

```markdown
## [ID] — [Short, specific title]

**As** [specific persona — not "user"],
**I want** [concrete action],
**So that** [measurable benefit].

### Context
[Why now? Link to the feedback, data or discovery that motivated it.]

### Acceptance Criteria (Given-When-Then)
- [ ] **Given** [initial context], **when** [user action], **then** [observable result]
- [ ] **Given** [context], **when** [action], **then** [result]
- [ ] **Given** [error case], **when** [action], **then** [expected behavior]

### Out of Scope
<!-- What you know you will be asked about and the answer is "no" -->
- [item that will NOT be part of this story]
- [future functionality mapped in another story]

### Technical Notes
- Affected modules: [list]
- Dependencies: [other stories, teams, integrations]
- Risks: [what can go wrong]

### Definition of Done
- [ ] Acceptance criteria met
- [ ] Unit + integration tests
- [ ] Code review approved
- [ ] Documentation updated (if public API changed)
- [ ] Staging deploy validated
- [ ] Monitoring/alert configured (if critical flow)
- [ ] Feature flag (if gradual rollout)

### Estimate
- Story Points: [X]  (based on historical velocity, not hours)
- T-Shirt: [S / M / L / XL]
- Confidence: [high / medium / low] — if low, do a spike first
```

---

## Definition of Ready (DoR) — when a story enters the sprint

Before accepting a story into the sprint, validate:

```markdown
## DoR Checklist

- [ ] Clear problem, not just a solution
- [ ] Specific persona identified
- [ ] Acceptance criteria written in Given-When-Then
- [ ] Out of scope made explicit
- [ ] Mockup/wireframe if there is UI
- [ ] Dependencies identified (other teams, integrations)
- [ ] Estimated by the team (planning poker or consensus)
- [ ] No pending blockers
- [ ] Fits in a sprint (if not, split it)
```

---

## Definition of Done (DoD) — when a story can be closed

```markdown
## DoD — [Story]

### Implementation
- [ ] Code on the `main` branch (or trunk)
- [ ] No TODOs/FIXMEs without a linked issue
- [ ] TypeScript strict without `any`

### Tests
- [ ] Unit tests covering happy path + edge cases
- [ ] Integration test if the flow crosses modules
- [ ] E2E if critical and user-facing
- [ ] Coverage maintained or increased

### Quality
- [ ] Code review approved by ≥1 reviewer
- [ ] Lint + typecheck + build pass in CI
- [ ] Performance measured (if hot path)

### Deploy
- [ ] Merged and deployed to staging
- [ ] Manual smoke test in staging
- [ ] Feature flag configured (if gradual rollout)

### Observability
- [ ] Structured logs
- [ ] Business metric instrumented (if critical flow)
- [ ] Alert configured

### Documentation
- [ ] README/docs updated
- [ ] Changelog entry
- [ ] Stakeholders notified (if user-facing)
```

---

## ADR (Architecture Decision Record)

```markdown
# ADR-NNN: [Decision Title]

**Status:** Proposed | Accepted | Deprecated | Superseded by ADR-YYY
**Date:** YYYY-MM-DD
**Decision makers:** [names]

## Context
[What problem are we solving? What constraints (time, budget, tech,
regulatory) exist? Why now?]

## Decision
[What we decided to do, in 1-2 clear sentences.]

## Alternatives Considered

### Option A: [name] ✅ (chosen)
- Pros: ...
- Cons: ...
- Estimated cost: [time / $ / complexity]

### Option B: [name]
- Pros: ...
- Cons: ...
- Reason for rejection: ...

### Option C: [name]
- Pros: ...
- Cons: ...
- Reason for rejection: ...

## Consequences

### Positive
- [concrete benefit]

### Negative
- [accepted trade-off]

### Risks and Mitigations
| Risk | Probability | Impact | Mitigation |
|-------|--------------|---------|-----------|
|       |              |         |           |

## Triggers to Revisit
- If [volume > X], evaluate Option B
- If [team grows to N devs], reconsider
- On [date], review the decision

## References
- [Link to benchmark, article, issue, discussion]
```

---

## Sprint Planning

```markdown
## Sprint [N] — [YYYY-MM-DD] to [YYYY-MM-DD]

### Sprint Goal
<!-- ONE sentence that guides decisions during the sprint -->

### Capacity
- Devs: [N] people
- Working days: [N] (excluding holidays, vacations)
- Average velocity (last 3 sprints): [X] SP
- Estimated capacity: [X] SP (80% of velocity to leave a buffer)

### Sprint Backlog

| ID | Story | SP | Owner | Priority | Status |
|----|-------|----|-------|----------|--------|
|    |       |    |       | P0/P1/P2 |        |

**Total committed:** [X] SP / [Y] SP capacity

### Known Risks and Dependencies
- [external risk]
- [dependency on another team]

### Carryover from Previous Sprint
- [unfinished item] — **reason:** [...]
- [unfinished item] — **reason:** [...]

### Outside the Sprint (prioritized backlog if time remains)
- [optional story]
```

---

## Retrospective

```markdown
## Retro Sprint [N] — [YYYY-MM-DD]

### Was the Sprint Goal achieved?
- [Yes / Partially / No] — [reason]

### Sprint Metrics
- Velocity: [X] SP (planned) → [Y] SP (delivered)
- Average cycle time: [X] days per story
- Carryover: [N] stories → [aggregated reason]
- Escaped defects: [N] bugs found in prod after merge
- Deploy frequency: [N] deploys in the week

### What went well 🟢
- [concrete item, not "teamwork"]

### What can improve 🟡
- [specific item with evidence]

### What needs to change 🔴
- [recurring problem that deserves an action]

### Action Items (max 3, actionable)

| Action | Owner | Deadline | Success criterion |
|--------|-------|----------|-------------------|
|        |       |          |                   |

### Follow-up from the previous retro
- [Action item from the last sprint] — [Status: done / in progress / dropped]
```

---

## Epic → Stories Breakdown

Template for breaking a large epic into executable stories:

```markdown
## Epic: [Name]

### Business objective
[Measurable outcome — metric + target + deadline]

### User flow
1. [User step]
2. [User step]
3. ...

### Stories (delivery order)

#### Sprint 1 — Foundation
- [ ] Story 1.1: [name] — [SP]
- [ ] Story 1.2: [name] — [SP]

#### Sprint 2 — Functional MVP
- [ ] Story 2.1: [name] — [SP]
- [ ] Story 2.2: [name] — [SP]

#### Sprint 3 — Polish + GA
- [ ] Story 3.1: [name] — [SP]
- [ ] Story 3.2: [name] — [SP]

### "Epic done" criteria
- [ ] Metric X reached target Y
- [ ] All P0 stories closed
- [ ] Feedback from ≥N users collected

### Stories explicitly out of scope (v2)
- [future feature 1]
- [future feature 2]
```

---

## Quarterly Roadmap (Now-Next-Later)

```markdown
## Roadmap Q[N] YYYY — [Quarter theme]

### Now (in execution — this sprint/next)
- [Epic A] — P0 — [expected outcome]
- [Epic B] — P1 — [expected outcome]

### Next (next 2-6 weeks — committed)
- [Epic C] — [outcome]
- [Epic D] — [outcome]

### Later (after 6 weeks — directional, not committed)
- [Epic E]
- [Epic F]

### Explicitly NOT doing (say no to the obvious things)
- [thing stakeholders ask for but we reject]
- [thing that seems important but is not]

### Re-prioritization triggers
- If [metric] does not move in [timeframe], review Now
- If [competitor] launches [feature], review Next
```

---

## PM Antipatterns

| Antipattern | Problem | Solution |
|---|---|---|
| "Improve performance" story | Vague, has no DoR | Metric + baseline + concrete target |
| Fluid DoR ("we'll figure it out") | Stories enter without criteria, become carryover | Mandatory checklist before accepting |
| Quarterly roadmap detailed in tasks | Becomes planning, not direction | Now-Next-Later with outcomes, not tasks |
| Retro without action items | Retro becomes venting | Max 3 actions with owner + deadline |
| Velocity as a performance metric | Encourages gaming ("I'll estimate everything as 13") | Velocity is a planning tool, not a KPI |
| "Zero tolerance" carryover | Team hides blocked work | Carryover is information — understand the cause |
