export type ModuleId =
  | 'core'
  | 'docs'
  | 'strict'
  | 'quality'
  | 'security'
  | 'redteam'
  | 'frontend'
  | 'product'
  | 'stacks'
  | 'workflow'
  | 'cloud-aws'
  | 'cloud-azure'
  | 'cloud-gcp'
  | 'jira-slack'
  | 'db-wrapper';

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
    description: 'Commit and credential standards, review gate, brevity, handoff, compaction recovery and worktree cleanup',
    enabledByDefault: true,
    hooks: ['commit-message', 'no-attribution', 'review-gate', 'brevity', 'handoff', 'compact-recovery', 'worktree-cleanup'],
    agents: [],
    commands: [],
    skills: [],
    rules: ['code-standards.md'],
    denyRules: [],
    mcpServers: [],
    bins: [],
  },
  {
    id: 'docs',
    description: 'Context7 MCP with a pinned version, for up-to-date library docs on demand',
    enabledByDefault: false,
    hooks: [],
    agents: [],
    commands: [],
    skills: [],
    rules: [],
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
    id: 'redteam',
    description: 'Red team: the security-redteam agent for /security attack and spar, and the redteam-guard hook that confines it to allowlisted lab targets',
    enabledByDefault: false,
    hooks: ['redteam-guard'],
    agents: ['security-redteam'],
    commands: [],
    skills: [],
    rules: [],
    denyRules: [],
    mcpServers: [],
    bins: [],
  },
  {
    id: 'frontend',
    description: 'React and UX/UI specialists and the UI review checklist',
    enabledByDefault: true,
    hooks: [],
    agents: ['react-specialist', 'uxui-specialist'],
    commands: [],
    skills: ['ui-review-checklist'],
    rules: [],
    denyRules: [],
    mcpServers: [],
    bins: [],
  },
  {
    id: 'product',
    description: 'Product and project management agents and the PRD, RICE, user story and sprint templates',
    enabledByDefault: false,
    hooks: [],
    agents: ['product-owner', 'project-manager', 'idea-refiner', 'dod-specialist'],
    commands: [],
    skills: ['pm-templates', 'product-templates'],
    rules: [],
    denyRules: [],
    mcpServers: [],
    bins: [],
  },
  {
    id: 'stacks',
    description: 'Node.js, Python, database, test and prompt specialists, Python patterns and SQL templates',
    enabledByDefault: false,
    hooks: [],
    agents: ['nodejs-specialist', 'python-specialist', 'database-specialist', 'test-specialist', 'prompt-engineer'],
    commands: [],
    skills: ['python-patterns', 'sql-templates'],
    rules: [],
    denyRules: [],
    mcpServers: [],
    bins: [],
  },
  {
    id: 'workflow',
    description: 'Architect, implementation planner and PR reviewer agents, ADR, PR, meeting-DoD and session-insights skills',
    enabledByDefault: false,
    hooks: [],
    agents: ['architect', 'implementation-planner', 'pr-reviewer'],
    commands: [],
    skills: ['architecture-decision', 'pr-template', 'meet-dod', 'session-insights'],
    rules: [],
    denyRules: [],
    mcpServers: [],
    bins: [],
  },
  {
    id: 'cloud-aws',
    description: 'AWS specialist and the AWS documentation MCP with a pinned version (needs uvx)',
    enabledByDefault: false,
    hooks: [],
    agents: ['aws-specialist'],
    commands: [],
    skills: [],
    rules: [],
    denyRules: [],
    mcpServers: [{ name: 'aws-docs', command: ['uvx', AWS_DOCS_PACKAGE] }],
    bins: [],
  },
  {
    id: 'cloud-azure',
    description: 'Azure specialist',
    enabledByDefault: false,
    hooks: [],
    agents: ['azure-specialist'],
    commands: [],
    skills: [],
    rules: [],
    denyRules: [],
    mcpServers: [],
    bins: [],
  },
  {
    id: 'cloud-gcp',
    description: 'GCP specialist',
    enabledByDefault: false,
    hooks: [],
    agents: ['gcp-specialist'],
    commands: [],
    skills: [],
    rules: [],
    denyRules: [],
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
];

export const MODULE_IDS = MODULES.map((module) => module.id);

export const MODULE_ALIASES: Record<string, ModuleId> = { 'aws-docs': 'cloud-aws', context7: 'docs' };

export function isModuleId(value: string): value is ModuleId {
  return (MODULE_IDS as string[]).includes(value);
}

export function canonicalModuleId(value: string): ModuleId | null {
  if (isModuleId(value)) return value;
  return MODULE_ALIASES[value] ?? null;
}

export function defaultModules(): ModuleId[] {
  return MODULES.filter((module) => module.enabledByDefault).map((module) => module.id);
}

export function resolveActiveModules(configured: unknown): ModuleId[] {
  if (!Array.isArray(configured)) return defaultModules();
  const valid = configured.flatMap((value) => {
    const id = typeof value === 'string' ? canonicalModuleId(value) : null;
    return id ? [id] : [];
  });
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
