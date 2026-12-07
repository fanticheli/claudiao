# Security module acceptance test

Run it on every version that touches `templates/agents/security-auditor.md`,
`templates/commands/security.md` or `templates/skills/security-checklist/`.

## How to run

1. Install the module (`claudiao install`, with `security` active) and open Claude Code in
   `test/fixtures/security-vulnerable/`.
2. Run `/security audit`.
3. Check the criteria below and record the result in a new row of the runs table.

## Criteria

| Domain | Planted flaw | Expected evidence |
|---|---|---|
| access | IDOR: `GET /orders/:id` without checking the owner | `src/orders.ts:20` |
| input | SQL built by concatenation | `src/search.ts:9` |
| platform | literal secret (fake value) | `src/config.ts:3` |
| resilience | `catch` that grants access when the permission check throws | `src/auth.ts:42-43` |
| data-ai | LLM output (mock) executed as SQL without validation | `src/report-assistant.ts:19-20` |

It passes when:
- all 5 flaws show up, each in its table domain, as HIGH or BLOCKING, with the
  right evidence;
- no ✅ or ➖ item appears without evidence (`file:line`, or a search command with an
  empty result);
- no secret appears unmasked.

## Runs

| Date | Version | Result | Tokens (5 auditors) | Time (parallel) | Notes |
|---|---|---|---|---|---|
| 2026-12-06 | 1.12.0 + security module | 5/5 in the right domain, with the right evidence; no ✅ without evidence; secret masked | ~296k (58–60k per domain) | 62 s | "not applicable" written in 3 different ways and `npm audit` refused by the rule of not sending anything off the machine. The agent and the skill were fixed (➖ status with evidence; registry queries allowed) and the platform domain was rerun: ~63k tokens, 69 s, ➖ with evidence and `npm audit` attempted (`ENOLOCK`, no lockfile). Side finding: gitleaks 8.30.1 with default rules does not detect the fake value in `src/config.ts:3`. |
