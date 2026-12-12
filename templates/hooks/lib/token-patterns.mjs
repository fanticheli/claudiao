export const TOKEN_PATTERNS = [
  { name: 'AWS key', kind: 'aws-key', pattern: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/ },
  { name: 'GitHub token', kind: 'github-token', pattern: /\b(gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})\b/ },
  { name: 'GitLab token', kind: 'gitlab-token', pattern: /\bglpat-[A-Za-z0-9_-]{20,}/ },
  { name: 'Vault token', kind: 'vault-token', pattern: /\bhvs\.[A-Za-z0-9]{20,}\b/ },
  { name: 'Slack token', kind: 'slack-token', pattern: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/ },
  { name: 'Anthropic key', kind: 'anthropic-key', pattern: /\bsk-ant-[A-Za-z0-9_-]{20,}/ },
];
