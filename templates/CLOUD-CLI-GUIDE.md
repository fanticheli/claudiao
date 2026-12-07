# Guide: Cloud Specialists + Direct CLI

How to connect Claude Code directly to your clouds via CLI to validate architecture, investigate errors, analyze logs and operate infrastructure — all by talking in natural language.

> **This is the most powerful use case of the toolkit.** You connect the cloud CLI, and Claude Code becomes your infra copilot — it runs real commands, interprets outputs, and guides you through live troubleshooting.

---

## How it works

```
You: "why is the ECS task restarting?"
  │
  ▼
Claude Code detects the AWS context
  │
  ▼
aws-specialist is invoked automatically
  │
  ▼
Runs: aws ecs describe-tasks, aws logs tail, aws cloudwatch get-metric-data...
  │
  ▼
Analyzes the outputs and gives you the diagnosis + suggested fix
```

The cloud specialists (`aws-specialist`, `gcp-specialist`, `azure-specialist`) have access to the **Bash** tool, which means they can run any cloud CLI command. The only thing you need to make sure of is that the CLI is authenticated.

---

## 1. Setup: CLI Authentication

### AWS — SSO Login

```bash
# 1. Install AWS CLI v2
# https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html

# 2. Configure SSO (once)
aws configure sso
# Fill in: SSO start URL, region, account ID, role name
# This creates a profile in ~/.aws/config

# 3. Log in (lasts ~8h, repeat when it expires)
aws sso login --profile my-profile

# 4. Export the profile for the session (IMPORTANT — without this Claude doesn't know which profile to use)
export AWS_PROFILE=my-profile

# 5. Test
aws sts get-caller-identity
```

**Day-to-day tip:** add this to your `.bashrc` / `.zshrc`:

```bash
# Default profile for AWS SSO
export AWS_PROFILE=my-profile

# Alias for quick login
alias awslogin='aws sso login --profile my-profile'
```

### GCP — gcloud Auth

```bash
# 1. Install the gcloud CLI
# https://cloud.google.com/sdk/docs/install

# 2. Log in (opens the browser)
gcloud auth login

# 3. Set the default project
gcloud config set project my-project-id

# 4. Authenticate application credentials (required for some APIs)
gcloud auth application-default login

# 5. Test
gcloud config list
gcloud projects describe my-project-id
```

**Day-to-day tip:** set up multiple projects with `gcloud config configurations`:

```bash
# Create named configurations
gcloud config configurations create production
gcloud config set project my-project-prod
gcloud config set compute/region us-east1

gcloud config configurations create staging
gcloud config set project my-project-staging
gcloud config set compute/region us-east1

# Switch between them
gcloud config configurations activate production
```

### Azure — az login

```bash
# 1. Install the Azure CLI
# https://learn.microsoft.com/en-us/cli/azure/install-azure-cli

# 2. Log in (opens the browser)
az login

# 3. Select the subscription
az account set --subscription "my-subscription-id"

# 4. Test
az account show
```

**Day-to-day tip:** for multiple subscriptions:

```bash
# List subscriptions
az account list --output table

# Switch quickly
alias azprod='az account set --subscription "prod-sub-id"'
alias azstaging='az account set --subscription "staging-sub-id"'
```

### Multi-cloud: all connected at the same time

You can have AWS, GCP and Azure authenticated simultaneously. Claude Code uses the right specialist based on the context:

```bash
# Connect everything before opening Claude Code
aws sso login --profile my-profile
gcloud auth login
az login

# Open Claude Code
claude
```

---

## 2. Claude Code Permissions

When Claude Code runs a CLI command for the first time, it asks for your permission. You can:

- **Approve case by case** — safest, recommended at the start
- **Approve per session** — approve once and it holds until you close it
- **Configure automatic permissions** — for read-only commands you always use

### Recommended permissions (safe read-only)

If you want Claude to run read commands without asking every time, configure it in `~/.claude/settings.json`:

```json
{
  "permissions": {
    "allow": [
      "Bash(aws sts *)",
      "Bash(aws ecs describe-*)",
      "Bash(aws ecs list-*)",
      "Bash(aws logs *)",
      "Bash(aws cloudwatch *)",
      "Bash(aws rds describe-*)",
      "Bash(aws s3 ls *)",
      "Bash(aws ec2 describe-*)",
      "Bash(aws iam list-*)",
      "Bash(aws iam get-*)",
      "Bash(aws lambda list-*)",
      "Bash(aws lambda get-*)",
      "Bash(gcloud *)",
      "Bash(az *)"
    ]
  }
}
```

> **Warning:** NEVER add automatic write/delete permissions (e.g. `aws ecs update-*`, `gcloud run deploy`, `az webapp delete`). Destructive operations must always ask for confirmation.

---

## 3. Real use cases

### Troubleshooting: "why is it failing?"

```bash
# Situation: ECS task restarting
you: The orders-api service on ECS has tasks restarting every 5 minutes.
     Investigate what is going on.

# Claude Code (via aws-specialist) will:
# 1. aws ecs describe-services → check status and desired/running count
# 2. aws ecs describe-tasks → check the stopped reason
# 3. aws logs tail → get the latest container logs
# 4. aws cloudwatch get-metric-data → check CPU/memory
# 5. Give you the diagnosis: "OOM kill — container using 480MB with a 512MB limit"
# 6. Suggest: "increase memoryReservation to 1024 in the task definition"
```

```bash
# Situation: Cloud Run returning 503
you: The auth service on Cloud Run is returning intermittent 503s.
     Look at the logs and find out what is going on.

# Claude Code (via gcp-specialist) will:
# 1. gcloud run services describe → check config and status
# 2. gcloud logging read → filter error logs
# 3. gcloud run revisions list → check whether a revision is failing
# 4. Diagnosis: "8s cold start + 10s timeout = 503 at peaks"
# 5. Suggestion: "set min-instances=1 and increase the timeout to 30s"
```

### Architecture validation: "is it configured correctly?"

```bash
# Validate security groups
you: Validate the production RDS security groups.
     Is there any port exposed that shouldn't be?

# Claude Code will:
# 1. aws rds describe-db-instances → get the associated SG
# 2. aws ec2 describe-security-groups → list ingress/egress rules
# 3. Analysis: "port 5432 open to 0.0.0.0/0 — CRITICAL"
# 4. Fix: "restrict it to the VPC CIDR: 10.0.0.0/16"
```

```bash
# Check IAM
you: List the permissions of the ECS task role and tell me if there is any
     excessive permission (least privilege principle).

# Claude Code will:
# 1. aws iam list-attached-role-policies
# 2. aws iam get-policy → get the policy document of each one
# 3. Analysis: "it has AmazonS3FullAccess — it should only have s3:GetObject on the specific bucket"
```

### Cost analysis: "how much is it costing?"

```bash
# Cost breakdown
you: Get the cost for the last 30 days by service and tell me where the
     biggest spend is and what I can optimize.

# Claude Code will:
# 1. aws ce get-cost-and-usage → cost per service
# 2. Analysis: "RDS: $450/month (63%) — db.r5.xlarge running 24/7"
# 3. Suggestion: "consider a Reserved Instance (~40% savings) or
#    Aurora Serverless v2 if the workload is variable"
```

### Log analysis: "what happened?"

```bash
# Filter logs by pattern
you: Search the CloudWatch logs of the payments-api service
     for all occurrences of "timeout" in the last 2 hours.
     Group by endpoint and tell me which one is worst.

# Claude Code will:
# 1. aws logs filter-log-events with pattern "timeout"
# 2. Group and analyze: "POST /payments/process: 47 timeouts (89%)"
# 3. Suggestion: "investigate the downstream — it could be the payment gateway"
```

```bash
# BigQuery — analyze data
you: Run a query in BigQuery to see the top 10 endpoints
     with the highest p99 latency in the last 24h.

# Claude Code will:
# 1. bq query --use_legacy_sql=false 'SELECT ...'
# 2. Format the result as a table
# 3. Analyze: "GET /api/reports/export has a p99 of 12s — it probably needs pagination"
```

### Guided operations: "help me do X"

```bash
# Guided deploy
you: I need to deploy a new version of the users-api service on ECS.
     Guide me step by step — I want to understand each step before executing.

# Claude Code will:
# 1. Show the current task definition
# 2. Explain what will change
# 3. Ask for confirmation BEFORE each destructive command
# 4. Monitor the deploy: aws ecs wait services-stable
# 5. Validate: aws ecs describe-services → running count == desired
```

```bash
# Create a resource with IaC
you: I need an S3 bucket to store uploads with:
     - Versioning enabled
     - Lifecycle: move to Glacier after 90 days
     - Public access blocked
     Generate the Terraform.

# Claude Code will:
# 1. Check whether Terraform infra already exists in the project
# 2. Follow the existing pattern (module structure, naming)
# 3. Generate the complete Terraform code
# 4. Suggest: "run terraform plan to validate before the apply"
```

---

## 4. Advanced tips

### Combine clouds in a single request

```bash
you: Compare the cost of running our API service (Node.js, 2 instances,
     4GB RAM, ~500k req/month) on AWS (Fargate), GCP (Cloud Run) and Azure
     (Container Apps). Use the CLIs to get current prices if possible.
```

### Use ultrathink for complex problems

```bash
you: Ultrathink: our payments service has growing latency.
     Investigate using CloudWatch metrics (CPU, memory, network),
     ECS logs, and RDS metrics. Correlate everything and give me
     the most likely diagnosis.
```

### Parallel subagents for multi-cloud investigation

```bash
you: Use parallel subagents to:
     1. Check the health of the ECS services on AWS (production cluster)
     2. Check the Cloud Run services on GCP (analytics project)
     3. Check active alarms in CloudWatch
     Consolidate into a status report.
```

### MCP Servers: extra superpowers for AWS

The `aws-specialist` has access to two MCP servers that expand its capabilities:

| MCP Server | What it does |
|------------|--------------|
| `mcp__aws-docs` | Searches and reads the official AWS documentation in real time |
| `mcp__aws-logs` | Runs CloudWatch Log Insights queries, analyzes metrics and alarms |

This means that besides CLI commands, Claude Code can:

```bash
# Search the official documentation
you: What is the limit of simultaneous connections for RDS PostgreSQL db.r5.large?
# → aws-specialist consults the official doc via MCP and answers with the source

# Run Log Insights queries
you: Run a query in CloudWatch Logs to find the most frequent errors
     of the orders-api service in the last hour.
# → Uses the aws-logs MCP to run the query directly, without having to build the CLI JSON

# Check alarms
you: Are there any alarms firing right now in my AWS account?
# → Uses the MCP to list active alarms with context
```

To configure the MCP servers, see the Claude Code documentation on [MCP servers](https://docs.anthropic.com/en/docs/claude-code/mcp).

---

## 5. Checklist: is everything ready?

Before using the cloud specialists with the direct CLI, confirm:

- [ ] **AWS CLI v2** installed (`aws --version`)
- [ ] **gcloud CLI** installed (`gcloud --version`)
- [ ] **Azure CLI** installed (`az --version`)
- [ ] **Active login** on the cloud(s) you will use
- [ ] **Default profile/project** configured (or exported via env var)
- [ ] **Tested** with a simple command (`aws sts get-caller-identity`, `gcloud config list`, `az account show`)
- [ ] **Claude Code** opened in the terminal where the CLIs are authenticated (same shell session)

> **Reminder:** SSO/OAuth login expires (AWS SSO ~8-12h, gcloud ~1h with a refresh token, Azure ~varies). If Claude Code starts giving authentication errors, just run the login again in the same terminal.

---

## 6. Security: what to keep in mind

| Rule | Why |
|------|-----|
| **Never give automatic permission for write commands** | `aws ecs update-service`, `gcloud run deploy`, `terraform apply` must always ask for confirmation |
| **Use roles/profiles with least privilege** | If possible, use a read-only role for investigation and a separate one for deploy |
| **Beware of sensitive data in logs** | Claude Code can see command outputs — avoid running commands that print secrets |
| **Review before approving** | Read the command Claude wants to run before approving, especially if it involves `delete`, `update`, `put`, `create` |
| **Separate environments** | Use different profiles/configurations for prod vs staging — switch explicitly |

---

## Summary

| Step | What to do |
|-------|-------------|
| **1. Install CLIs** | AWS CLI v2, gcloud, az — the ones you use |
| **2. Authenticate** | `aws sso login`, `gcloud auth login`, `az login` |
| **3. Configure profile** | `export AWS_PROFILE=x`, `gcloud config set project x`, `az account set` |
| **4. Open Claude Code** | In the same authenticated terminal |
| **5. Talk** | Describe what you want to investigate/do — the right specialist is invoked automatically |
| **6. Approve commands** | Review and approve the CLI commands Claude wants to run |
