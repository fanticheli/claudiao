---
name: product-templates
description: Ready-to-use templates for PRD, RICE scoring, product brief and go-to-market. Use when you need to document product decisions.
allowed-tools: Read, Write, Edit, AskUserQuestion
model: sonnet
---

# Product Templates

Product templates with built-in reasoning. They are not just tables —
each template includes narrative, rationale and revisit triggers,
because a product decision without a "why" ages poorly.

## When to activate

- Creating a PRD or product brief for a feature
- Prioritizing a backlog with frameworks (RICE, WSJF)
- Defining MVP and scope
- Planning go-to-market
- Documenting a hypothesis before discovery

## Principles

1. **Hypothesis before solution.** Always articulate the problem and the bet
   before describing features.
2. **Baseline + Target + Deadline** on every metric. Without them, you cannot
   declare success or failure.
3. **Out of scope is as important as scope.** It prevents 80% of the
   discussions in refinement.
4. **RICE without narrative is numbered anxiety.** Every prioritization has
   context — document it.

---

## Product Brief / PRD

```markdown
# [Feature Name]

**Author:** [name]  **Status:** Discovery | Ready | Shipped  **Updated:** YYYY-MM-DD

## Problem

[What is the user's pain? What evidence is there?]

**Evidence:**
- [Quantitative data: number of tickets, % drop-off, NPS driver]
- [Qualitative data: interview quote, recorded feedback]
- [Competition/benchmark, if relevant]

## Hypothesis

We believe that **[solution]** for **[persona]** will result in
**[measurable outcome]**.

We will know we are successful when **[key metric]** changes from
**[baseline]** to **[target]** within **[timeframe]**.

## MVP Scope

### Includes
- [item 1 — with clear acceptance criterion]
- [item 2]

### Does not include (v2)
- [future item 1 — reason for the cut]
- [future item 2]

### Explicitly rejected
- [thing someone will ask for and the answer is "no"] — [reason]

## Success Metrics

| Metric | Baseline | Target | Deadline | Source |
|---------|----------|--------|-------|-------|
| [leading] | | | | [where to measure] |
| [lagging] | | | | [dashboard] |

> **Rule**: every feature needs 1 leading metric (immediate behavior)
> + 1 lagging metric (business impact).

## Risks

| Risk | Probability | Impact | Mitigation |
|-------|--------------|---------|-----------|
| [technical risk] | High/Medium/Low | H/M/L | [action] |
| [adoption risk] | | | |
| [regulatory risk] | | | |

## Dependencies

- [technical dependency — team X delivers Y by Z]
- [external dependency — partner integration]
- [required approvals — legal, security]

## Timeline

| Phase | Date | Deliverable |
|------|------|-----------|
| Discovery | | Interviews + hypothesis validation |
| Design | | Mockups + approved flow |
| MVP dev | | Internal release |
| Beta (10%) | | Metrics validated with a sample |
| GA | | 100% rollout |

## Kill/Continue Decision

After [deadline], if [metric] does not reach [threshold]:
- [ ] Kill (archive and document the learning)
- [ ] Pivot (change the hypothesis)
- [ ] Continue (invest more)
```

---

## RICE Scoring — with Narrative

Pure RICE (a table of numbers) is easy to manipulate. Always document the
reasoning per feature and revisit triggers.

```markdown
## RICE Prioritization — [Context / Quarter]

### Summary

| # | Feature | Reach | Impact | Conf | Effort | RICE | P |
|---|---------|------:|-------:|-----:|-------:|-----:|---|
| 1 | [name] | 800 | 1.0 | 90% | 1 pw | **720** | 🥇 |
| 2 | [name] | 1200 | 2.0 | 50% | 6 pw | **200** | 🥈 |
| 3 | [name] | 150 | 3.0 | 40% | 10 pw | **18** | 🥉 |

**Formula:** RICE = (Reach × Impact × Confidence) / Effort
**Impact scale:** 0.25 (minimal) | 0.5 (low) | 1 (medium) | 2 (high) | 3 (massive)
**Confidence:** 100% = concrete data | 80% = strong feedback | 50% = reasonable hypothesis | 20% = guess

---

### Reasoning per Feature

#### 1. [Feature] — RICE [score]

- **Reach:** [number] per quarter. [How it was calculated. What % of the base.]
- **Impact:** [scale]. [What behavior changes. Which metric moves.]
- **Confidence:** [%]. [Basis for the confidence — feedback, data, research.]
- **Effort:** [pw]. [Breakdown: backend X pw, frontend Y pw, QA Z pw.]
- **Verdict:** [what this means in practice — low-hanging fruit?
  a bet? requires discovery?]
- **Revisit trigger:** [condition that changes the score — e.g. if Reach
  doubles, it becomes P0]

#### 2. [Feature] — RICE [score]
(same structure)

#### 3. [Feature] — RICE [score]
(same structure)

---

### Recommendation

1. **Current sprint:** [feature 1] — [short reason]
2. **In parallel:** [discovery / research / validation for feature 2]
3. **Next cycle:** [feature 2] if [condition]; otherwise [alternative]
4. **Backlog with trigger:** [feature 3] — only execute when [trigger]

### Anti-patterns avoided

- Do not build before validating (feature with Confidence <50%)
- Do not confuse Reach (volume) with Impact (intensity)
- Do not inflate Effort to justify prioritization
- Do not add up RICE of interdependent features (add the effort, not the score)
```

---

## Feature Discovery Brief

Before prioritizing, validate that the feature solves a real problem.

```markdown
## Discovery — [Feature]

**Goal:** validate whether [feature] solves [problem] for [persona].
**Deadline:** [X weeks]  **Budget:** [Y hours]

### Hypothesis to Validate

[We believe X will happen because Y.]

### Research Plan

- [ ] 5 interviews with [persona] — focus on [main question]
- [ ] Data analysis: [query / dashboard] to confirm [signal]
- [ ] Clickable prototype (Figma) tested with 3 users
- [ ] Benchmark of 3 competitors

### Key Questions (interviews)

1. Tell me about the last time you [tried X]. What happened?
2. What workaround do you use today?
3. If this did not exist, what would happen?
4. If I gave you [feature], what would you do first?
5. [context-specific question]

### Decision Criteria

**Go** if:
- ≥4 of 5 interviewees confirm the pain with a concrete example
- Quantitative data shows [signal X]
- Estimated effort <= [Y pw]

**Kill** if:
- The pain exists but is occasional (<1x/month)
- The current workaround is "good enough"
- The problem is one of awareness (marketing), not product
```

---

## Go-to-Market Checklist

```markdown
## GTM — [Feature]

**Target date:** YYYY-MM-DD  **Type:** New | Update | Public beta

### Pre-launch (T-2 weeks)

- [ ] Feature flag configured and tested in staging
- [ ] Docs updated: help center, API reference, changelog
- [ ] Landing page / blog post (if publicized)
- [ ] Internal communication: CS, sales, support aligned
- [ ] Rollout plan defined: 5% → 25% → 50% → 100%
- [ ] Kill switch tested (everything reverts in <5min)
- [ ] Monitoring dashboard created

### Launch (T-0)

- [ ] Deploy to production
- [ ] Feature flag opened to beta group (5% or specific customers)
- [ ] Announcement in appropriate channels (internal Slack, email, in-app)
- [ ] Team on-call for 4h after rollout
- [ ] Metrics being collected correctly (validate)

### Post-launch (T+7 days)

- [ ] Metrics analysis vs PRD target
- [ ] Feedback collected (support tickets, NPS, quick interviews)
- [ ] Reported bugs triaged and prioritized
- [ ] Decision: expand rollout, iterate, or roll back

### Post-launch (T+30 days)

- [ ] Success review: did the metric hit the target?
- [ ] Retrospective: what did we learn?
- [ ] Roadmap adjusted with next iterations (or documented kill)
```

---

## Anti-patterns in Product Docs

| Anti-pattern | Why it is a problem | How to avoid |
|---|---|---|
| "Let me justify it with RICE" after already choosing | Prioritization becomes theater | Run RICE before defending the feature |
| Metric without a baseline | You cannot declare success | Measure **before** building |
| MVP scope growing during refinement | "Just one more thing" = 3 months late | "Does not include" section signed off by stakeholders |
| 10-page PRD without a clear hypothesis | Documents the solution, not the problem | One-sentence hypothesis at the top |
| Features without an owner after GA | Tech debt accumulates | GTM has an explicit "post-launch owner" |
| Vague kill criteria ("if it doesn't work…") | Zombie feature survives indefinitely | Numeric threshold + fixed date |
