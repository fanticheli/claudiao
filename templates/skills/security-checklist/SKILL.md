---
name: security-checklist
description: Applied security for any repo and stack, based on OWASP Top 10:2025, ASVS 5.0 L2, OWASP Top 10 for LLM and LGPD (Brazil's General Data Protection Law). Use when the request is a security audit, pentest preparation, security review, or when the change touches authentication, authorization, personal data, upload, webhook, external integration, payment, infrastructure or LLM/agents. Triggers - "security", "security audit", "pentest", "LGPD", "vulnerability", "IDOR", "OWASP".
allowed-tools: Read, Write, Edit, Grep, Glob, Bash
model: sonnet
---

# Security Checklist

100% secure software does not exist. The goal is different: **no obvious flaws, defense in
depth and everything verifiable by evidence**, so that a pentest finds little and nothing
critical.

Base: OWASP Top 10:2025, OWASP ASVS 5.0 (level L2 as the default), OWASP Top 10 for LLM
(2025) and LGPD. The full checklist is in `references/checklist.md`; read only the
sections the context calls for.

This skill is the judgment layer. The deterministic layer is claudião's `security`
module: `permissions.deny` for sensitive files, gitleaks before commit and a guard
against credentials in prompts and commands. For an in-depth audit, use `/security` (which
triggers the `security-auditor` agent).

## Rules that always apply

1. **Deny by default.** Every route, queue, bucket and agent tool starts closed.
   Access is granted explicitly.
2. **Authorization on the server, per resource.** Never trust the front end or IDs coming
   from the client. Every query filters by owner/tenant. It is the #1 flaw in pentests (IDOR).
3. **All input is hostile**, including input from another internal service, from webhooks and
   from LLM output. Validate with a schema at the edge.
4. **Secrets never in code, logs, the front end or the prompt.** They come from a secrets
   manager, with minimal scope and rotation.
5. **Fail closed.** An error, timeout or exception must not grant access or leak internal
   details.
6. **No evidence, not ok.** Each verified item points to `file:line`, config or
   test. "Looks ok" counts as "not verified".
7. **Automated test for each critical control**, mainly: user A cannot
   access user B's data.

## Mode 1: Architecture (when proposing a solution that touches security)

The proposal includes a **"Security"** section covering, at a minimum:

| Piece | What to define |
|---|---|
| Identity | Who authenticates (IdP, OIDC), MFA, session vs. token, expiration and revocation |
| Authorization | Model (RBAC/ABAC/per tenant), where it is applied, how it is tested |
| Trust boundaries | What is public, what is internal, what is third-party |
| Data | Classification (personal, sensitive, secret), encryption in transit and at rest, retention and disposal (LGPD) |
| Secrets | Where they live, who reads them, how they rotate |
| Network | What is exposed, WAF, rate limit, controlled egress (anti-SSRF) |
| Supply chain | Lockfile, dependency scan, minimal base images, signed pipeline |
| Observability | Security logs (login, authz failure, permission change), alerts, no personal data in logs |
| Resilience | Timeouts, size limits, backpressure, behavior on failure |
| LLM/agents (if any) | Prompt injection isolation, least-privilege tools, human approval for irreversible actions, cost limit |
| Threats | Top 5 threats with a short STRIDE and the mitigation for each |

Anti over-engineering rule: propose the **minimum that closes the real threats** of the
context. Each control must answer "which attack does this prevent?". If it does not,
cut it.

## Mode 2: Implementation and review (on every sensitive change)

Before declaring it done, check what the change touches:

- **New or changed endpoint:** authentication required? Authorization per resource? Input
  schema? Rate limit? Response does not expose internal fields (mass assignment / excessive
  data exposure)?
- **Database query:** parameterized? Filters by tenant/owner? RLS, if applicable?
- **New personal data:** is it mapped? Does it need to be stored? Is it kept out of logs?
- **Upload/file:** type validated by content, maximum size, stored outside the
  webroot, server-generated name, scanned if opened by others.
- **Call to an external URL:** can the URL be controlled by the user? If so, destination
  allowlist (SSRF).
- **Incoming webhook:** signature validated and replay protection?
- **New dependency:** necessary? Maintained? No critical CVE? Version pinned in the lockfile?
- **Error/exception:** fails closed? Generic message to the client and details only in the log?
- **Infra/config:** nothing public by accident (bucket, port, debug, CORS `*` with
  credentials)?
- **LLM/agent:** model output treated as untrusted input? Tools with minimal
  scope?

Found a problem: fix it or record it as a pending item with severity. Do not silence it.

## Mode 3: Audit and pentest preparation

1. Map the surface: routes, queues, webhooks, jobs, admin panels, buckets, ports,
   integrations and agent tools.
2. Walk through `references/checklist.md` section by section, marking each item.
3. Run the tools already installed, without installing anything without asking and without sending code
   off the machine:
   - secrets: `gitleaks detect --no-git --redact`
   - dependencies: `npm audit --omit=dev`, `pip-audit` or `osv-scanner`
   - SAST: `semgrep --config p/owasp-top-ten --metrics=off` (never `--config auto`, which
     requires sending project metadata)
   - IaC: `checkov -d .`, `trivy fs .`
4. Prioritize by what the pentester tests first ("Pentest-ready" section of the checklist).

### Audit output format

| # | Control | Status | Severity | Evidence | Fix |
|---|---|---|---|---|---|

- **Status:** ✅ ok / ⚠️ partial / ❌ fail / ❔ not verified / ➖ not applicable. Every ✅ and
  every ➖ carries evidence (`file:line`, or the search command and the empty result)
- **Severity:** BLOCKING (direct exploitation, leaks data or grants access) / HIGH / MEDIUM /
  LOW
- After the table: the 5 highest-risk, lowest-effort fixes, in order.
- Never expose secrets found: show only the file, key and masked value.

## Limits

- This skill does not replace a real pentest or human review: it reduces what the pentest
  finds.
- Only actively test (dynamic scanner, fuzzing, exploitation) your own systems or systems with
  written authorization.
