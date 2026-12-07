---
name: pr-template
description: Standardized template for Pull Requests — title, description, review checklist and labels. Use when creating or reviewing PRs.
allowed-tools: Read, Write, Edit, Grep, Glob, Bash
model: sonnet
---

# PR Template

Structured PR templates to make review easier and reduce friction.
Versions: standard, hotfix, refactor, revert, breaking change.

## When to activate

- Creating a PR
- Formatting a PR description
- Wanting a standardized template
- Needing a specific template (hotfix, revert, breaking change)

## Universal Rules

- **Title:** conventional commit in English, ≤70 chars, imperative, lowercase
  - ✅ `feat(auth): add Google OAuth2 login`
  - ❌ `Added login` / `login feat` / `feat: added some stuff`
- **Body:** in the language the user writes in, straight to the point
- **PR size:** ≤400 lines (diff). Larger requires justification in the body
- **Link to issue:** always reference it (`Closes #123`) to auto-close

---

## Template: Standard PR

```markdown
## What was done
<!-- Objective bullets, 1-2 lines each -->
-

## Why
<!-- Problem it solves or feature it delivers. Link the issue. -->
-

Closes #

## How to test
<!-- Reproducible steps -->
1.
2.
3.

## Screenshots / Videos
<!-- Before/after if the UI changes. Short demo if it is a new flow. -->

## Checklist

### Quality
- [ ] Tests added/updated
- [ ] `npm run typecheck` passes (TypeScript with no errors)
- [ ] `npm run lint` passes
- [ ] No hardcoded secrets
- [ ] No leftover `console.log`
- [ ] PR ≤400 lines (or justification)

### Security (if it touched auth, endpoint, data)
- [ ] Input validation on the backend
- [ ] Correct authorization guard
- [ ] No PII in logs
- [ ] Rate limit if sensitive endpoint

### Database (if it touched schema)
- [ ] Reversible migration
- [ ] No direct `ALTER TABLE ... SET NOT NULL` on a large table
- [ ] `CREATE INDEX CONCURRENTLY` in prod
- [ ] Rollback plan documented

### UI (if it touched frontend)
- [ ] A11y (labels, focus, contrast) verified
- [ ] Responsive 320px → desktop
- [ ] States: loading, empty, error, success
- [ ] Dark mode (if applicable)

### Observability
- [ ] Structured logs with correlation ID
- [ ] Business metric instrumented (if critical flow)
- [ ] Alert configured for error/latency

### Documentation
- [ ] README updated if command/API changed
- [ ] Changelog entry added
- [ ] ADR created if architectural decision

## Performance Impact
<!-- Measure before and after in realistic scenarios -->
- Before: [e.g. P95 450ms, 12 queries per request]
- After: [e.g. P95 180ms, 3 queries per request]
- How I measured: [profiler, k6, EXPLAIN ANALYZE]

## Breaking Changes
<!-- None OR detail the impact and migration -->
None
```

---

## Template: Hotfix PR

```markdown
## Incident
<!-- Link: PagerDuty, Sentry, ticket -->
-

## Root cause
<!-- A single root cause, not "several things" -->
-

## Fix
<!-- Minimum viable. Do not take the chance to refactor. -->
-

## How to validate
1. Local reproduction of the incident
2. Fix applied → reproduction no longer triggers
3. Regression test included

## Rollback plan
<!-- How to revert in <5min if the fix causes a problem -->
-

## Follow-up (post-incident)
- [ ] Postmortem scheduled
- [ ] Test that prevents regression
- [ ] Additional monitoring (if detection was late)
- [ ] Issue for structural fix (if any)
```

---

## Template: Refactor PR

```markdown
## What was refactored
-

## Why now
<!-- A refactor needs a trigger: recurring bug, blocked feature, critical tech debt -->
-

## Functional equivalence
<!-- Observable behavior does not change — how did you ensure that? -->
- [ ] Existing tests still pass
- [ ] Coverage did not drop
- [ ] Identical manual behavior (recorded before/after if UI)

## What gets better
- [e.g. less coupling, more testable, lower cognitive load]

## What gets worse (honesty)
- [e.g. more files, additional indirection, new dep]

## Migration
<!-- Do other modules need to change? When? -->
- None OR [description]
```

---

## Template: Breaking Change PR

```markdown
## Breaking Change: [API / contract / behavior]

## What changed
- Before: [old interface]
- After: [new interface]

## Why
<!-- Strong reason — compliance, structural bug, scale limit -->
-

## Impact
- Affected clients: [list of consumers]
- Required actions per client:
  - [Client A]: update SDK to v2.x
  - [Client B]: none (uses the old endpoint, which will remain)

## Transition period
- v1 active until: [date]
- Warning header (`Deprecation: true`) since: [date]
- Removed in: [version]

## How to communicate
- [ ] Email sent to stakeholders
- [ ] Changelog with migration guide
- [ ] Upgrade doc at /docs/migration-vX-to-vY.md
- [ ] Channel #api-announcements notified
```

---

## Template: Revert PR

```markdown
## Reverted: [original PR title] (#NNN)

## Reason
<!-- Be specific. "Caused an error in X under condition Y." -->
-

## Evidence
<!-- Log, metric, Sentry trace showing the impact -->
-

## Next steps
- [ ] Root cause documented in #NNNN
- [ ] New PR with fix + tests that prevent the regression
- [ ] Postmortem if the revert happened during an incident

## Revert impact
- [ ] Data persisted under the new logic: [plan to fix it]
- [ ] Released features that depended on it: [communication]
```

---

## PR Anti-patterns

| Anti-pattern | Why it is a problem | How to avoid |
|---|---|---|
| PR >1000 lines | Review is impossible, bugs slip through | Split by atomic commit or feature flag |
| "wip" or "fix stuff" commit | Useless history | Squash before merge OR atomic commits |
| No description | Reviewer has to guess | Use the template — even if short |
| "How to test: follow what I did" | Not reproducible | Numbered steps, exact command |
| Refactor + feature in the same PR | Heavy review, complex rollback | 2 PRs: refactor first, feature later |
| Breaking change without notice | Consumers broken in prod | Breaking change template + communication |
| Tests "later" in a TODO | Never arrives | Test in the same PR or block the merge |
