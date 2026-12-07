# Full security checklist

Use the sections that apply to the repo. Mark each item with evidence (`file:line`,
config, command or test). In brackets, the main reference (OWASP Top 10:2025 =
A01–A10; Top 10 for LLM 2025 = LLM01–LLM10).

---

## 1. Access control [A01]
- [ ] Every route requires authentication, except an explicit allowlist of public routes
- [ ] Authorization applied on the server, per resource (not just per role)
- [ ] Every query filters by owner/tenant; IDs coming from the client are never enough (IDOR)
- [ ] Automated test: user A cannot read, edit or delete B's resource
- [ ] Administrative actions require a specific role, with a test
- [ ] No mass assignment: the input DTO lists the allowed fields (no `role`,
      `isAdmin`, `tenantId` coming from the client)
- [ ] Responses do not return internal fields (password hash, tokens, flags, third-party PII)
- [ ] CORS with explicit origins; never `*` together with credentials
- [ ] Storage URLs/objects are private and use short-lived signed URLs
- [ ] Multi-tenant: RLS in the database or a repository layer that enforces the tenant

## 2. Configuration [A02]
- [ ] Debug, stack traces, swagger and admin panels off or protected in production
- [ ] Headers: HSTS, CSP, X-Content-Type-Options, frame-ancestors/X-Frame-Options,
      Referrer-Policy
- [ ] Session cookies with `HttpOnly`, `Secure`, `SameSite`
- [ ] No bucket, database, queue or port exposed to the internet without need
- [ ] Default credentials removed; service accounts with least privilege
- [ ] Separate environments (dev/staging/prod) with distinct secrets and data
- [ ] IaC reviewed: security groups, IAM, encryption enabled, logs on

## 3. Supply chain [A03]
- [ ] Lockfile versioned and reproducible install (`npm ci`, `pip install --require-hashes`
      or equivalent)
- [ ] Dependency scan in CI, failing on critical/high CVE with a fix available
- [ ] New dependencies justified: maintained, popular and no typosquatting
- [ ] Minimal base images, with pinned version (digest), and image scan
- [ ] CI actions/plugins pinned by SHA; the CI token with minimal scope
- [ ] MCPs, skills and agent plugins treated as dependencies (pinned version, reviewed
      origin)
- [ ] Secret scanner in pre-commit and in CI

## 4. Cryptography [A04]
- [ ] TLS on all external traffic and, when possible, internal traffic
- [ ] Passwords with argon2id or bcrypt (adequate cost); never a fast or reversible hash
- [ ] Sensitive data encrypted at rest (disk/database/backups)
- [ ] Keys in KMS/secrets manager, with rotation; never in code
- [ ] No weak algorithms (MD5/SHA1 for security, ECB, RSA < 2048)
- [ ] Token generation with CSPRNG

## 5. Injection [A05]
- [ ] SQL always parameterized/ORM; never concatenate input (watch out for `raw`/`$queryRawUnsafe`)
- [ ] No user input in shell, `eval`, server template or file path
- [ ] Schema validation at the edge (zod, class-validator, pydantic)
- [ ] Output encoded by context in the front end (XSS); `dangerouslySetInnerHTML`/`v-html`
      only with sanitization
- [ ] NoSQL, LDAP, XPath and headers protected against injection
- [ ] Path traversal: paths normalized and restricted to a base directory

## 6. Secure design [A06]
- [ ] Threat modeling done for critical flows (login, payment, personal data,
      irreversible actions)
- [ ] Business rules validated on the server (price, quantity, balance, status, limits)
- [ ] Protection against flow abuse: replay, race condition (idempotency, locks,
      transactions), enumeration
- [ ] Rate limit on login, signup, password recovery, OTP and expensive endpoints
- [ ] Destructive or financial actions with confirmation and an audit trail

## 7. Authentication [A07]
- [ ] MFA available (mandatory for admin)
- [ ] Progressive lockout/rate limit against brute force and credential stuffing
- [ ] Messages that do not reveal whether the user exists
- [ ] Password recovery with a single-use, short-lived token invalidated after use
- [ ] Session: expires, is revocable and is renewed after login (anti-fixation)
- [ ] JWT: algorithm pinned (no `none`), signature validated, `exp`/`aud`/`iss` checked,
      short lifetime + rotating, revocable refresh token
- [ ] OAuth/OIDC: `state` and PKCE, exact redirect URIs

## 8. Software and data integrity [A08]
- [ ] Incoming webhooks with validated signature and replay protection (timestamp)
- [ ] No insecure deserialization of untrusted data
- [ ] Updates and artifacts with verified origin
- [ ] Migrations and jobs that change data in bulk are reviewed and reversible

## 9. Logging and alerting [A09]
- [ ] Records of: login (success/failure), authorization failure, permission change,
      admin actions, data export
- [ ] Logs without passwords, tokens, documents, cards or sensitive data (masking)
- [ ] Centralized logs, with defined retention and protected against tampering
- [ ] Alerts for anomalous patterns (spike in 401/403, many login failures, unusual
      usage)
- [ ] Correlation ID to trace an incident end to end

## 10. Handling of exceptional conditions [A10]
- [ ] Fail closed: an exception in authorization denies access
- [ ] Generic errors to the client; details only in the log
- [ ] Timeouts on every external call; limits on payload, upload and pagination size
- [ ] No empty `catch` that swallows a security error
- [ ] Resources released on failure (connections, locks, temporary files)

## 11. Upload and files
- [ ] Type validated by content (magic bytes), not by extension
- [ ] Maximum size and count per request
- [ ] Server-generated name; stored outside the webroot/public bucket
- [ ] Served with proper `Content-Disposition` and correct content-type
- [ ] SVG/HTML/PDF treated as dangerous assets

## 12. SSRF and external calls [A01]
- [ ] URLs coming from the user go through a domain allowlist
- [ ] Block internal IPs, link-local and cloud metadata (169.254.169.254); IMDSv2 on AWS
- [ ] Redirects not followed blindly
- [ ] Network egress restricted to what is necessary

## 13. Personal data (LGPD, Brazil's General Data Protection Law)
- [ ] Inventory: which personal data exists, where it lives and why (legal basis)
- [ ] Minimization: do not collect what is not used
- [ ] Retention and disposal defined and implemented
- [ ] Data subject rights can be fulfilled (access, correction, deletion, portability)
- [ ] Sensitive data with reinforced protection and audited access
- [ ] Incident response plan (who assesses, who notifies the ANPD and the data subjects)
- [ ] Contracts/terms with processors and subprocessors (including LLM providers)

## 14. LLM and agents [LLM01–LLM10]
- [ ] Prompt injection: external content (web, email, document, RAG) treated as data,
      never as instructions; clear separation in the prompt [LLM01]
- [ ] No secret or other user's data in the model context [LLM02]
- [ ] Models, datasets, MCPs and plugins with verified origin and pinned version [LLM03]
- [ ] Training/fine-tuning data and RAG base with write control [LLM04]
- [ ] Model output validated before becoming SQL, shell, HTML, URL or an API call [LLM05]
- [ ] Agent tools with least privilege; irreversible actions require human
      approval [LLM06]
- [ ] System prompt without secrets or security rules that depend on staying hidden [LLM07]
- [ ] Multi-tenant RAG: tenant filter in the vector search [LLM08]
- [ ] Critical answers with source/verification; no automatic decision without review
      when an error is costly [LLM09]
- [ ] Limit on tokens, cost, iterations and rate per user [LLM10]
- [ ] "Lethal trifecta" avoided: the same agent does not combine private data + untrusted
      content + an uncontrolled external output channel

## 15. Infrastructure and cloud
- [ ] IAM with least privilege; no long-lived keys (prefer roles/OIDC)
- [ ] Root/master account with MFA and not used day to day
- [ ] Database without public access; access via private network/bastion
- [ ] Backups encrypted, tested (real restore) and isolated
- [ ] Cloud audit trail on (e.g. CloudTrail) and cost alerts
- [ ] Containers without root, with read-only filesystem when possible

## 16. Process
- [ ] Mandatory code review on changes to auth, authz, data and infra
- [ ] SAST, dependency scan and secret scan in CI
- [ ] DAST or automated pentest before major releases (only on own or authorized
      systems)
- [ ] Vulnerability disclosure policy (`SECURITY.md`)
- [ ] Defined owner for each alert and fix deadline by severity

---

## Pentest-ready: what is usually tested first

If time is short, ensure these before anything else:

1. **IDOR / authorization per resource** (change the ID in the URL or body and see what comes back)
2. **Authentication:** brute force, user enumeration, password recovery, poorly
   validated JWT, session that does not expire
3. **Injection:** SQL, stored and reflected XSS, command
4. **Mass assignment** and excessive data in API responses
5. **Missing rate limit** on login, OTP and expensive endpoints
6. **Configuration:** headers, CORS, debug on, open swagger, verbose errors
7. **Upload** of a malicious file
8. **SSRF** in any field that accepts a URL (webhooks, import, link preview)
9. **Business logic:** negative price/quantity, skipping a flow step, race condition
10. **Exposed secrets:** in the front-end bundle, in the repository and in error responses
11. **LLM:** direct and indirect prompt injection, system prompt leakage, agent
    performing an unauthorized action

---

## By stack: additional checks

### Node.js / NestJS
- [ ] `helmet()` applied at bootstrap
- [ ] Global `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true })`
- [ ] Throttle/rate limit on authentication endpoints
- [ ] Stack trace never exposed in production (global exception filter)
- [ ] Logger with redaction of `authorization`, `password` and tokens

### Python / FastAPI
- [ ] `CORSMiddleware` with explicit origins
- [ ] `SecretStr` (Pydantic) on secrets, so they do not leak into logs
- [ ] `Depends` with authentication on every protected endpoint
- [ ] SQLAlchemy parameterized (`text()` requires care)
- [ ] JWT libraries up to date (CVE history)

### AWS / containers
- [ ] Task role with minimal policy (never `*:*`)
- [ ] Secrets injected by reference to Secrets Manager/SSM, not as a literal variable
- [ ] Inbound security group only from the load balancer (not `0.0.0.0/0`)
- [ ] Container in a private subnet, without a public IP
- [ ] WAF if publicly exposed; GuardDuty and CloudTrail on
- [ ] `Permissions-Policy` header disabling unused features (camera, microphone, geolocation)

## Instant red flags (in any review)
- `jwt.sign(payload, '<literal secret>')`
- `WHERE email = '${email}'` or any SQL built with a template string
- `catch {}` or a `catch` that returns success on a permission check
- `res.send(req.query.html)` or `dangerouslySetInnerHTML` without sanitization
- `cors({ origin: '*', credentials: true })` on an authenticated API
- `RUN chmod 777` in the Dockerfile
- logging a whole user object or a login request
- LLM output concatenated into SQL, shell, HTML or URL
