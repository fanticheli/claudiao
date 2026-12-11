---
description: Security with the security-checklist skill - audit by domain in parallel, review a change, design an architecture or fix findings
argument-hint: "audit | domain <name> | change [base] | architecture <description> | fix | attack [target] | spar [target]"
allowed-tools: Read, Write, Edit, Grep, Glob, Bash, Agent
---

Requested mode: $ARGUMENTS

Follow the first argument (if empty, use `change`).

Reports live outside the repo, in `~/.claudiao/security/<repo>/`, where `<repo>` is the name
of the git root folder (`basename "$(git rev-parse --show-toplevel)"`). A report describes
vulnerabilities: never save it inside the repository.

## Exporting a report (audit, attack and spar)

After `audit`, `attack` or `spar`, besides answering in the chat, export the findings so there
is a durable, CI-ready artifact. Write a findings file and run the bundled exporter:

1. Build a findings JSON that matches this contract:
   ```json
   {
     "repo": "<git root folder name>",
     "mode": "audit | attack | spar",
     "target": "<host:port, for attack and spar>",
     "generatedAt": "<ISO 8601>",
     "scores": { "blueMaturity": 0, "redExploitability": 0 },
     "findings": [
       {
         "id": "<kebab-case stable id>",
         "domain": "access | input | platform | resilience | data-ai",
         "title": "<short title>",
         "severity": "blocking | high | medium | low | info",
         "status": "exploited | failing | partial | held | not_verified | not_applicable",
         "location": { "file": "<path>", "line": 0, "endpoint": "<request, for red team>" },
         "evidence": "<file:line, or the request and the proving response; mask secrets>",
         "remediation": "<the fix>"
       }
     ]
   }
   ```
   Use `location.file` + `line` for static findings (blue) and `location.endpoint` for dynamic
   ones (red). Keep `evidence` masked (`sk-****`), never a full dump.
2. Save it to a scratch path (not the repo), then run:
   `claudiao security export --in <that-file.json>`.
   It writes `report-<mode>-<timestamp>.sarif.json` and `.md` to `~/.claudiao/security/<repo>/`.
3. Tell me the two paths. The SARIF plugs into CI and code-scanning dashboards; the markdown is
   for reading and for attaching to a pull request.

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

## attack [target]
Dynamic red team run against a RUNNING target you are authorized to test.
Needs the opt-in `redteam` module (the `security-redteam` agent and the `redteam-guard` hook).
If the agent is not available, stop and tell the user to turn it on with
`claudiao install --modules <current modules>,redteam`; do not attack without the guard.
1. Resolve the target: the argument, else the first entry in `redteam.targets` in
   `~/.claudiao/local.json`, else ask. The target must be loopback or allowlisted; the
   `redteam-guard` hook blocks anything else.
2. One run of the `security-redteam` subagent with `target=<host:port>`.
3. Show its report: the exploitability score and the proven paths, each with its proof.
4. Export the findings (see "Exporting a report"): the SARIF and markdown land in
   `~/.claudiao/security/<repo>/`, never in the repository.

Never point this at production, a shared environment or a host you do not own. The lab is a
target you run yourself (a local container or your own VM).

## spar [target]
The red ↔ blue tuning loop: each side sharpens the other against the same lab. Needs the
`redteam` module, like `attack`.
1. **Blue (static):** one `security-auditor` run with `domain=` omitted or `repo`, to get the
   flaws found by reading the code, per domain.
2. **Red (dynamic):** one `security-redteam` run with `target=<target>` against the running
   lab, to get the flaws actually exploited.
3. **Diff, the point of the exercise:**
   - **Exploited but not flagged** — red broke in where blue saw nothing: the blue checklist
     or the auditor's coverage has a gap. Say which check would have caught it.
   - **Flagged but not exploited** — blue raised it, red could not prove it: either a control
     already blocks it (downgrade, with the proof) or red lacked the access to reach it (say
     what access).
   - **Both** — a real, confirmed flaw: top priority to fix.
4. One tuning cycle: for an *exploited but not flagged* gap, propose the concrete addition to
   the `security-checklist` skill or the `security-auditor` scope. Do not change business
   code here; this loop tunes the security module, not the app.
5. End with the two scores side by side (blue maturity vs. red exploitability) and the one
   change that would move both the most.
6. Export the combined findings (see "Exporting a report") with `mode: "spar"` and both scores,
   so the run leaves a SARIF and a markdown in `~/.claudiao/security/<repo>/`.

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
