---
description: Security with the security-checklist skill - audit by domain in parallel, review a change, design an architecture or fix findings
argument-hint: "audit | domain <name> | change [base] | architecture <description> | fix"
allowed-tools: Read, Write, Edit, Grep, Glob, Bash, Agent
---

Requested mode: $ARGUMENTS

Follow the first argument (if empty, use `change`).

Reports live outside the repo, in `~/.claudiao/security/<repo>/`, where `<repo>` is the name
of the git root folder (`basename "$(git rev-parse --show-toplevel)"`). A report describes
vulnerabilities: never save it inside the repository.

## audit
1. Launch IN PARALLEL 5 runs of the `security-auditor` subagent, one per domain:
   `domain=access`, `domain=input`, `domain=platform`, `domain=resilience`,
   `domain=data-ai`. If the repo has no LLM or personal data, still run `data-ai`:
   confirming the N/A is evidence too.
2. Consolidate the 5 reports:
   - remove findings duplicated across domains (keep the highest severity);
   - **Maturity dashboard:** table | Domain | Maturity | Level | Worst risk |;
   - overall pentest readiness score = lowest maturity among the domains
     (the chain breaks at its weakest link), with one line explaining it;
   - **Improvement plan in 3 waves:**
     - Wave 1 (now): every BLOCKING and HIGH finding;
     - Wave 2 (next weeks): what raises each domain to the 7–8 band;
     - Wave 3 (evolution): CI automation, monitoring and what gets to 9–10.
     Each item with domain, effort (S/M/L) and the test that proves the fix.
3. Save the consolidated report in `~/.claudiao/security/<repo>/report-<YYYY-MM-DD>.md`.
4. If there is a previous report in the folder, show the evolution per domain
   (previous maturity → current).
5. Ask whether I want to proceed to `fix`.

Cost: the full audit spends about 5x the tokens of a single run. Use it before a
release and a pentest; day to day, `change` and `domain` are enough.

## domain <name>
One run of `security-auditor` with `domain=<name>` (access, input, platform,
resilience or data-ai). Show the report and the "To level up" section.

## change [base]
One run of `security-auditor` with `diff=<base>` (default: the main branch). With no
HIGH or BLOCKING finding, answer in up to 5 lines. With findings, show only those, with
the fix.

## architecture <description>
Use the `security-checklist` skill in Mode 1 for the described solution: the 11 pieces, the top 5
threats (STRIDE) with mitigation and, for each control, the attack it prevents. Cut
whatever does not prevent any real attack in this context. Do not write code.

## fix
Use the most recent report in `~/.claudiao/security/<repo>/`, following Wave 1 and then
Wave 2. For each finding:
1. first write the test that reproduces the failure and show that it fails;
2. apply the minimal fix;
3. run the test and the related suite;
4. stop at every BLOCKING or HIGH finding so I can review the diff.
Never change business rules, API contracts or database schema without asking me.
When the wave is done, run `/security domain <name>` on the affected domains and show the
new maturity.
