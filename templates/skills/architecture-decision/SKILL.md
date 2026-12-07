---
name: architecture-decision
description: ADR (Architecture Decision Record) template for documenting technical decisions with context, options and trade-offs. Use when making an architecture decision.
allowed-tools: Read, Write, Edit, Grep, Glob, Bash
model: sonnet
---

# Architecture Decision Record (ADR)

Template for documenting architecture decisions in a structured, searchable way.

## When to activate

Activate when the user is:
- Making a relevant technical decision (database, framework, pattern)
- Documenting the reasoning behind a choice
- Needing an ADR template
- Evaluating trade-offs between options

## Template: Full ADR

```markdown
# ADR-[NNN]: [Decision title]

**Status:** [Proposed | Accepted | Deprecated | Superseded by ADR-XXX]
**Date:** YYYY-MM-DD
**Decision makers:** [names]

## Context

[What problem are we solving? What are the constraints?]

## Decision

[What we decided to do]

## Options considered

### Option A: [Name]
**Pros:**
-

**Cons:**
-

**Estimated cost:** [time/money]

### Option B: [Name]
**Pros:**
-

**Cons:**
-

**Estimated cost:** [time/money]

## Rationale

[Why we chose Option X over the others]

## Consequences

**Positive:**
-

**Negative:**
-

**Risks:**
- [Risk] → [Mitigation]

## References

- [Links to docs, benchmarks, articles]
```

## Template: Quick ADR (lightweight)

```markdown
# ADR: [Title]

**Date:** YYYY-MM-DD | **Status:** Accepted

**Context:** [1-2 sentences describing the problem]

**Decision:** [What we decided]

**Discarded alternatives:**
- [Option B] — [reason]
- [Option C] — [reason]

**Consequences:** [What changes from now on]
```

## When to create an ADR

- Choosing a database, ORM or framework
- Changing a pattern (monolith → microservices, REST → GraphQL)
- Infrastructure decisions (cloud provider, containerization)
- Changing the testing strategy
- Adopting or removing a critical dependency
- Any decision someone will ask "why?" about in 6 months
