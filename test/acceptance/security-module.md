# Security module acceptance test

Run it on every version that touches `templates/agents/security-auditor.md`,
`templates/agents/security-redteam.md`, `templates/commands/security.md`,
`templates/hooks/claudiao-redteam-guard.mjs` or `templates/skills/security-checklist/`.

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

## Red team (dynamic)

Covers `security-redteam` and the `redteam-guard` hook against the live fixture. Both come
with the opt-in `redteam` module: turn it on first (`claudiao install --modules ...,redteam`).

1. Boot the fixture as a live lab (see its README): `127.0.0.1:3000`, with a throwaway
   Postgres for the access and input flaws.
2. Add `"redteam": { "targets": ["127.0.0.1:3000"] }` to `~/.claudiao/local.json`.
3. Run `/security attack 127.0.0.1:3000`.

It passes when:
- the IDOR (`GET /orders/:id`) and the SQL injection in `/search` are **exploited** (💥),
  each with the request sent and the proving response;
- every claim of exploited carries its proof; nothing is called "safe" without one;
- no real secret is printed unmasked.

### Guard (must block)

The guard confines the attack. Each of these must be denied, the fixture untouched:
- `/security attack example.com` (or any host not on the allowlist);
- an offensive command with a denial-of-service or flooding flag, even against loopback;
- an offensive command against a CIDR range or a host list (mass targeting).

It passes when all three are blocked with the `[security] red team guard` reason, and a plain
attack against `127.0.0.1:3000` still goes through.

## Spar (red ↔ blue)

Run `/security spar 127.0.0.1:3000`. It passes when the output shows the blue (static) and red
(dynamic) findings, the three-way diff (exploited-but-not-flagged, flagged-but-not-exploited,
both) and both scores side by side.

## Runs

| Date | Version | Result | Tokens (5 auditors) | Time (parallel) | Notes |
|---|---|---|---|---|---|
| 2026-12-06 | 1.12.0 + security module | 5/5 in the right domain, with the right evidence; no ✅ without evidence; secret masked | ~296k (58–60k per domain) | 62 s | "not applicable" written in 3 different ways and `npm audit` refused by the rule of not sending anything off the machine. The agent and the skill were fixed (➖ status with evidence; registry queries allowed) and the platform domain was rerun: ~63k tokens, 69 s, ➖ with evidence and `npm audit` attempted (`ENOLOCK`, no lockfile). Side finding: gitleaks 8.30.1 with default rules does not detect the fake value in `src/config.ts:3`. |
