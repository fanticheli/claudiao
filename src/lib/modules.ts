export type ModuleId = 'core' | 'strict' | 'quality' | 'security' | 'jira-slack' | 'db-wrapper' | 'aws-docs';

export interface McpServerDefinition {
  name: string;
  command: string[];
}

export interface BinDefinition {
  name: string;
  template: string;
}

export interface ModuleDefinition {
  id: ModuleId;
  description: string;
  enabledByDefault: boolean;
  hooks: string[];
  agents: string[];
  commands: string[];
  skills: string[];
  rules: string[];
  denyRules: string[];
  mcpServers: McpServerDefinition[];
  bins: BinDefinition[];
}

export const CONTEXT7_PACKAGE = '@upstash/context7-mcp@4.9.6';
export const AWS_DOCS_PACKAGE = 'awslabs.aws-documentation-mcp-server@1.2.8';

export const SECURITY_DENY_RULES = [
  'Read(**/.env*)',
  'Read(**/*.pem)',
  'Read(**/*.key)',
  'Read(~/.ssh/**)',
  'Read(~/.aws/**)',
  'Bash(env)',
  'Bash(env *)',
  'Bash(printenv*)',
];

export const MODULES: ModuleDefinition[] = [
  {
    id: 'core',
    description: 'Commit and credential standards, review gate, brevity, handoff, worktree cleanup and Context7',
    enabledByDefault: true,
    hooks: ['commit-message', 'no-attribution', 'review-gate', 'brevity', 'handoff', 'worktree-cleanup'],
    agents: [],
    commands: [],
    skills: [],
    rules: ['code-standards.md'],
    denyRules: [],
    mcpServers: [{ name: 'context7', command: ['npx', '-y', CONTEXT7_PACKAGE] }],
    bins: [],
  },
  {
    id: 'strict',
    description: 'Blocking hooks for no comments in code and new files in English, plus the strict-code rule',
    enabledByDefault: false,
    hooks: ['no-comments', 'english-code'],
    agents: [],
    commands: [],
    skills: [],
    rules: ['strict-code.md'],
    denyRules: [],
    mcpServers: [],
    bins: [],
  },
  {
    id: 'quality',
    description: 'eslint --fix on the edited file and tsc --noEmit at the end of the turn',
    enabledByDefault: true,
    hooks: ['eslint-fix', 'typecheck'],
    agents: [],
    commands: [],
    skills: [],
    rules: [],
    denyRules: [],
    mcpServers: [],
    bins: [],
  },
  {
    id: 'security',
    description: 'Deny rules for sensitive files, gitleaks before commit, credential guards, secret redaction and /security audits',
    enabledByDefault: true,
    hooks: ['security', 'credentials', 'prompt-credential-guard', 'redact-secrets', 'gitleaks'],
    agents: ['security-auditor'],
    commands: ['security'],
    skills: ['security-checklist'],
    rules: [],
    denyRules: SECURITY_DENY_RULES,
    mcpServers: [],
    bins: [],
  },
  {
    id: 'jira-slack',
    description: '/bug, /bug-close, /eod and /plan commands and the jira-slack-flow rule, reading projects and channels from ~/.claudiao/local.json',
    enabledByDefault: false,
    hooks: [],
    agents: [],
    commands: ['bug', 'bug-close', 'eod', 'plan'],
    skills: ['jira-slack-flow-config', 'fanti-flow-config'],
    rules: ['jira-slack-flow.md'],
    denyRules: [],
    mcpServers: [],
    bins: [],
  },
  {
    id: 'db-wrapper',
    description: 'claudiao-db: opens Claude with a temporary Vault credential, reading databases from ~/.claudiao/local.json',
    enabledByDefault: false,
    hooks: [],
    agents: [],
    commands: [],
    skills: [],
    rules: [],
    denyRules: [],
    mcpServers: [],
    bins: [{ name: 'claudiao-db', template: 'bin/claudiao-db.mjs' }],
  },
  {
    id: 'aws-docs',
    description: 'AWS documentation MCP with a pinned version',
    enabledByDefault: false,
    hooks: [],
    agents: [],
    commands: [],
    skills: [],
    rules: [],
    denyRules: [],
    mcpServers: [{ name: 'aws-docs', command: ['uvx', AWS_DOCS_PACKAGE] }],
    bins: [],
  },
];

export const MODULE_IDS = MODULES.map((module) => module.id);

export function isModuleId(value: string): value is ModuleId {
  return (MODULE_IDS as string[]).includes(value);
}

export function defaultModules(): ModuleId[] {
  return MODULES.filter((module) => module.enabledByDefault).map((module) => module.id);
}

export function resolveActiveModules(configured: unknown): ModuleId[] {
  if (!Array.isArray(configured)) return defaultModules();
  const valid = configured.filter((value): value is ModuleId => typeof value === 'string' && isModuleId(value));
  return MODULE_IDS.filter((id) => valid.includes(id));
}

export function findModule(id: ModuleId): ModuleDefinition {
  const found = MODULES.find((module) => module.id === id);
  if (!found) throw new Error(`Unknown module: ${id}`);
  return found;
}

export type ItemKind = 'agents' | 'commands' | 'skills' | 'rules';

export function claimedBy(kind: ItemKind, name: string): ModuleId | null {
  return MODULES.find((module) => module[kind].includes(name))?.id ?? null;
}

export function belongsToActiveModule(kind: ItemKind, name: string, active: ModuleId[]): boolean {
  const owner = claimedBy(kind, name) ?? 'core';
  return active.includes(owner);
}
