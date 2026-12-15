import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { PACKAGE_ROOT } from '../paths.js';
import { planSetup, applyDenyRules, categoriesForModules, migrateConfig, CATALOG_MODULES_MIGRATION, REDTEAM_MODULE_MIGRATION, STACK_MODULES_MIGRATION, STRICT_MODULE_MIGRATION, type ItemPresence } from '../setup.js';
import { MODULES, SECURITY_DENY_RULES, defaultModules, resolveActiveModules, belongsToActiveModule } from '../modules.js';
import type { SettingsJson } from '../hooks.js';

const HOOKS_DIR = '/home/user/.claude/hooks';

function userSettings(): SettingsJson {
  return {
    model: 'opus',
    permissions: { allow: ['Bash(ls:*)'], deny: ['Read(**/.env)'] },
    hooks: {
      PreToolUse: [
        { matcher: 'Bash', hooks: [{ type: 'command', command: '/home/user/.claude/hooks/sql-write-guard.mjs', timeout: 5 }] },
        {
          matcher: 'Edit|Write|MultiEdit|NotebookEdit|Bash|Agent|Task',
          hooks: [{ type: 'command', command: `${HOOKS_DIR}/claudiao-review-gate.mjs`, timeout: 15 }],
        },
      ],
      SessionEnd: [{ hooks: [{ type: 'command', command: 'python3 /home/user/.claude/scripts/redact-secrets.py --hook', timeout: 60 }] }],
    },
  };
}

describe('planSetup', () => {
  it('produces zero diff when run twice', () => {
    const first = planSetup({ settings: userSettings(), config: {}, activeModules: defaultModules(), hooksDir: HOOKS_DIR });
    const second = planSetup({ settings: first.settings, config: first.config, activeModules: defaultModules(), hooksDir: HOOKS_DIR });
    expect(JSON.stringify(second.settings)).toBe(JSON.stringify(first.settings));
    expect(JSON.stringify(second.config)).toBe(JSON.stringify(first.config));
  });

  it('keeps everything that is not claudiao-* intact', () => {
    const { settings } = planSetup({ settings: userSettings(), config: {}, activeModules: defaultModules(), hooksDir: HOOKS_DIR });
    expect(settings.model).toBe('opus');
    expect((settings.permissions as { allow: string[] }).allow).toEqual(['Bash(ls:*)']);
    const commands = Object.values(settings.hooks ?? {}).flatMap((list) => (list ?? []).flatMap((m) => m.hooks.map((h) => h.command)));
    expect(commands).toContain('/home/user/.claude/hooks/sql-write-guard.mjs');
    expect(commands).toContain('python3 /home/user/.claude/scripts/redact-secrets.py --hook');
  });

  it('preserves a timeout the user already tuned on a claudiao hook', () => {
    const settings = userSettings();
    settings.hooks!.PreToolUse![1].hooks[0].timeout = 30;
    const result = planSetup({ settings, config: {}, activeModules: ['core'], hooksDir: HOOKS_DIR });
    const gate = result.settings.hooks!.PreToolUse!.flatMap((m) => m.hooks).find((h) => h.command.endsWith('claudiao-review-gate.mjs'));
    expect(gate?.timeout).toBe(30);
  });

  it('registers every hook of the active modules on their events', () => {
    const { settings } = planSetup({ settings: {}, config: {}, activeModules: ['quality'], hooksDir: HOOKS_DIR });
    expect(settings.hooks?.PostToolUse?.[0]).toMatchObject({ matcher: 'Edit|Write|MultiEdit' });
    expect(settings.hooks?.Stop?.[0].hooks[0]).toMatchObject({ command: `${HOOKS_DIR}/claudiao-typecheck.mjs`, timeout: 180 });
  });

  it('removes hooks of a module that was turned off, and only them', () => {
    const withQuality = planSetup({ settings: userSettings(), config: {}, activeModules: ['core', 'quality'], hooksDir: HOOKS_DIR });
    const withoutQuality = planSetup({ settings: withQuality.settings, config: withQuality.config, activeModules: ['core'], hooksDir: HOOKS_DIR });
    const commands = Object.values(withoutQuality.settings.hooks ?? {}).flatMap((list) => (list ?? []).flatMap((m) => m.hooks.map((h) => h.command)));
    expect(commands.some((c) => c.includes('claudiao-eslint-fix'))).toBe(false);
    expect(commands.some((c) => c.includes('claudiao-review-gate'))).toBe(true);
    expect(commands).toContain('/home/user/.claude/hooks/sql-write-guard.mjs');
  });

  it('records which deny rules it added and keeps rules the user already had', () => {
    const { settings, config } = planSetup({ settings: userSettings(), config: {}, activeModules: ['security'], hooksDir: HOOKS_DIR });
    const deny = (settings.permissions as { deny: string[] }).deny;
    expect(deny[0]).toBe('Read(**/.env)');
    for (const rule of SECURITY_DENY_RULES) expect(deny).toContain(rule);
    expect(config.managed?.deny).toEqual([...SECURITY_DENY_RULES].sort());
  });
});

describe('applyDenyRules', () => {
  it('removes only the rules it manages when they are no longer required', () => {
    const settings: SettingsJson = { permissions: { deny: ['Read(**/.env)', 'Bash(env)'] } };
    const result = applyDenyRules(settings, [], ['Bash(env)']);
    expect((result.settings.permissions as { deny: string[] }).deny).toEqual(['Read(**/.env)']);
    expect(result.managed).toEqual([]);
  });

  it('does not take ownership of a rule the user wrote before', () => {
    const settings: SettingsJson = { permissions: { deny: ['Bash(env)'] } };
    const result = applyDenyRules(settings, ['Bash(env)'], []);
    expect(result.managed).toEqual([]);
    const removal = applyDenyRules(result.settings, [], result.managed);
    expect((removal.settings.permissions as { deny: string[] }).deny).toEqual(['Bash(env)']);
  });
});

describe('modules', () => {
  it('falls back to the default modules and drops unknown ids', () => {
    expect(resolveActiveModules(undefined)).toEqual(['core', 'quality', 'security', 'frontend']);
    expect(resolveActiveModules(['aws-docs', 'nope', 'core'])).toEqual(['core', 'cloud-aws']);
  });

  it('assigns unclaimed items to core and claimed items to their module', () => {
    expect(belongsToActiveModule('commands', 'bug', ['core'])).toBe(false);
    expect(belongsToActiveModule('commands', 'bug', ['core', 'jira-slack'])).toBe(true);
    expect(belongsToActiveModule('agents', 'independent-reviewer', ['core'])).toBe(true);
  });

  it('installs the security auditor, command and skill only with the security module', () => {
    for (const [kind, name] of [['agents', 'security-auditor'], ['commands', 'security'], ['skills', 'security-checklist']] as const) {
      expect(belongsToActiveModule(kind, name, ['core', 'quality'])).toBe(false);
      expect(belongsToActiveModule(kind, name, ['core', 'quality', 'security'])).toBe(true);
    }
  });

  it('loads the jira-slack-flow rule only with the jira-slack module', () => {
    expect(belongsToActiveModule('rules', 'jira-slack-flow.md', ['core', 'quality', 'security'])).toBe(false);
    expect(belongsToActiveModule('rules', 'jira-slack-flow.md', ['core', 'jira-slack'])).toBe(true);
    expect(belongsToActiveModule('rules', 'code-standards.md', ['core'])).toBe(true);
  });

  it('points every agent, command and skill a module claims to a bundled template', () => {
    const templates = join(PACKAGE_ROOT, 'templates');
    const missing = MODULES.flatMap((module) => [
      ...module.agents.filter((name) => !existsSync(join(templates, 'agents', `${name}.md`))),
      ...module.commands.filter((name) => !existsSync(join(templates, 'commands', `${name}.md`))),
      ...module.skills.filter((name) => !existsSync(join(templates, 'skills', name, 'SKILL.md'))),
      ...module.rules.filter((name) => !existsSync(join(templates, 'rules', name))),
    ]);
    expect(missing).toEqual([]);
  });

  it('maps every module hook id to a real hook category', () => {
    const ids = categoriesForModules(['core', 'quality', 'security']).map((c) => c.id);
    expect(ids).toEqual(expect.arrayContaining(['review-gate', 'eslint-fix', 'typecheck', 'gitleaks', 'credentials', 'worktree-cleanup']));
    expect(ids).toHaveLength(14);
    expect(ids).not.toContain('no-comments');
    expect(ids).not.toContain('redteam-guard');
    expect(categoriesForModules(['redteam']).map((c) => c.id)).toEqual(['redteam-guard']);
    expect(categoriesForModules(['strict']).map((c) => c.id)).toEqual(['no-comments', 'english-code']);
  });
});

describe('strict module', () => {
  const strictHook = (script: string): SettingsJson => ({
    hooks: { PreToolUse: [{ matcher: 'Write|Edit', hooks: [{ type: 'command', command: `${HOOKS_DIR}/${script}`, timeout: 5 }] }] },
  });
  const ALL_MIGRATIONS = [STRICT_MODULE_MIGRATION, STACK_MODULES_MIGRATION, REDTEAM_MODULE_MIGRATION, CATALOG_MODULES_MIGRATION];

  it('is off by default and owns the blocking style hooks and the strict-code rule', () => {
    expect(defaultModules()).toEqual(['core', 'quality', 'security', 'frontend']);
    expect(belongsToActiveModule('rules', 'strict-code.md', defaultModules())).toBe(false);
    expect(belongsToActiveModule('rules', 'strict-code.md', ['core', 'strict'])).toBe(true);
  });

  it('is added for a 1.x config that saved modules with core', () => {
    const result = migrateConfig({ modules: ['core', 'quality'] }, {});
    expect(result.added).toEqual(['strict']);
    expect(result.config.modules).toEqual(['core', 'strict', 'quality']);
    expect(result.config.migrations).toEqual(ALL_MIGRATIONS);
  });

  it('is added when no modules were saved but the hooks are registered', () => {
    for (const script of ['claudiao-no-comments.mjs', 'claudiao-english-code.mjs', 'claudiao-no-comments.sh']) {
      const result = migrateConfig({}, strictHook(script));
      expect(result.added).toEqual(['strict']);
      expect(result.config.modules).toEqual(['core', 'strict', 'quality', 'security', 'frontend']);
    }
  });

  it('is not added for a new install, and each migration is recorded only once', () => {
    const fresh = migrateConfig({}, {});
    expect(fresh).toEqual({ config: { migrations: ALL_MIGRATIONS }, added: [] });
    const turnedOff = migrateConfig({ modules: ['core'], migrations: ALL_MIGRATIONS }, strictHook('claudiao-no-comments.mjs'), () => true);
    expect(turnedOff.added).toEqual([]);
    expect(turnedOff.config.modules).toEqual(['core']);
  });

  it('does not add strict to a saved selection without core', () => {
    expect(migrateConfig({ modules: ['quality'] }, strictHook('claudiao-no-comments.mjs')).added).toEqual([]);
  });
});

describe('stack modules', () => {
  const installed = (names: string[]): ItemPresence => (_kind, name) => names.includes(name);

  it('put cloud, frontend and product items in their own modules', () => {
    expect(belongsToActiveModule('agents', 'aws-specialist', defaultModules())).toBe(false);
    expect(belongsToActiveModule('agents', 'azure-specialist', ['core', 'cloud-azure'])).toBe(true);
    expect(belongsToActiveModule('agents', 'react-specialist', defaultModules())).toBe(true);
    expect(belongsToActiveModule('skills', 'product-templates', defaultModules())).toBe(false);
    expect(belongsToActiveModule('agents', 'independent-reviewer', defaultModules())).toBe(true);
  });

  it('accepts aws-docs as an alias of cloud-aws', () => {
    expect(resolveActiveModules(['core', 'aws-docs'])).toEqual(['core', 'cloud-aws']);
  });

  it('keeps the stack modules a 1.x install was using, ignoring disabled items', () => {
    const result = migrateConfig(
      { modules: ['core', 'quality'], disabled: { agents: ['gcp-specialist', 'product-owner'] }, migrations: [STRICT_MODULE_MIGRATION] },
      {},
      installed(['react-specialist', 'azure-specialist', 'gcp-specialist', 'product-owner']),
    );
    expect(result.added).toEqual(['frontend', 'cloud-azure']);
    expect(result.config.modules).toEqual(['core', 'quality', 'frontend', 'cloud-azure']);
  });

  it('keeps them for an install without saved modules when their agents are linked', () => {
    const result = migrateConfig({ migrations: [STRICT_MODULE_MIGRATION] }, {}, installed(['gcp-specialist']));
    expect(result.added).toEqual(['cloud-gcp']);
    expect(result.config.modules).toEqual(['core', 'quality', 'security', 'frontend', 'cloud-gcp']);
  });

  it('never turns on a module that would install an MCP server the user did not choose', () => {
    const result = migrateConfig({ modules: ['core'], migrations: [STRICT_MODULE_MIGRATION] }, {}, installed(['aws-specialist']));
    expect(result.added).toEqual([]);
    expect(result.config.modules).toEqual(['core']);
  });

  it('does not add a module the saved config already has through its alias', () => {
    const result = migrateConfig({ modules: ['core', 'aws-docs'], migrations: [STRICT_MODULE_MIGRATION] }, {}, installed(['aws-specialist']));
    expect(result.added).toEqual([]);
    expect(result.config.modules).toEqual(['core', 'aws-docs']);
  });
});

describe('redteam module', () => {
  const EARLIER_MIGRATIONS = [STRICT_MODULE_MIGRATION, STACK_MODULES_MIGRATION];
  const ALL_REDTEAM_MIGRATIONS = [...EARLIER_MIGRATIONS, REDTEAM_MODULE_MIGRATION, CATALOG_MODULES_MIGRATION];
  const guardRegistered: SettingsJson = {
    hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: `${HOOKS_DIR}/claudiao-redteam-guard.mjs`, timeout: 5 }] }] },
  };
  const agentLinked: ItemPresence = (kind, name) => kind === 'agents' && name === 'security-redteam';

  it('is off by default and owns the offensive agent, apart from the security module', () => {
    expect(defaultModules()).not.toContain('redteam');
    expect(belongsToActiveModule('agents', 'security-redteam', defaultModules())).toBe(false);
    expect(belongsToActiveModule('agents', 'security-redteam', ['core', 'redteam'])).toBe(true);
    expect(belongsToActiveModule('agents', 'security-auditor', defaultModules())).toBe(true);
  });

  it('is kept for an install without saved modules when the agent is linked', () => {
    const result = migrateConfig({ migrations: EARLIER_MIGRATIONS }, {}, agentLinked);
    expect(result.added).toEqual(['redteam']);
    expect(result.config.modules).toEqual(['core', 'quality', 'security', 'redteam', 'frontend']);
    expect(result.config.migrations).toEqual(ALL_REDTEAM_MIGRATIONS);
  });

  it('is kept for a saved selection when only the guard hook is registered', () => {
    const result = migrateConfig({ modules: ['core', 'quality', 'security'], migrations: EARLIER_MIGRATIONS }, guardRegistered);
    expect(result.added).toEqual(['redteam']);
    expect(result.config.modules).toEqual(['core', 'quality', 'security', 'redteam']);
  });

  it('is not added for a new install, a disabled agent, or once the migration ran', () => {
    expect(migrateConfig({ migrations: EARLIER_MIGRATIONS }, {}).added).toEqual([]);
    expect(migrateConfig({ migrations: EARLIER_MIGRATIONS, disabled: { agents: ['security-redteam'] } }, {}, agentLinked).added).toEqual([]);
    const done = migrateConfig({ modules: ['core', 'security'], migrations: ALL_REDTEAM_MIGRATIONS }, guardRegistered, agentLinked);
    expect(done.added).toEqual([]);
    expect(done.config.modules).toEqual(['core', 'security']);
  });
});

describe('catalog modules', () => {
  const BEFORE_CATALOG = [STRICT_MODULE_MIGRATION, STACK_MODULES_MIGRATION, REDTEAM_MODULE_MIGRATION];
  const installed = (names: string[]): ItemPresence => (_kind, name) => names.includes(name);

  it('moves stack specialists and workflow items out of the defaults, keeping the reviewer and contract in core', () => {
    expect(defaultModules()).not.toContain('stacks');
    expect(defaultModules()).not.toContain('workflow');
    expect(belongsToActiveModule('agents', 'nodejs-specialist', defaultModules())).toBe(false);
    expect(belongsToActiveModule('skills', 'sql-templates', ['core', 'stacks'])).toBe(true);
    expect(belongsToActiveModule('agents', 'architect', ['core', 'workflow'])).toBe(true);
    expect(belongsToActiveModule('skills', 'session-insights', defaultModules())).toBe(false);
    expect(belongsToActiveModule('skills', 'contract', defaultModules())).toBe(true);
    expect(belongsToActiveModule('skills', 'task', defaultModules())).toBe(true);
  });

  it('keeps the modules whose items an install without saved modules had linked', () => {
    const result = migrateConfig({ migrations: BEFORE_CATALOG }, {}, installed(['nodejs-specialist', 'pr-template']));
    expect(result.added).toEqual(['stacks', 'workflow']);
    expect(result.config.modules).toEqual(['core', 'quality', 'security', 'frontend', 'stacks', 'workflow']);
    expect(result.config.migrations).toEqual([...BEFORE_CATALOG, CATALOG_MODULES_MIGRATION]);
  });

  it('keeps only the module in use for a saved selection with core, ignoring disabled items', () => {
    const result = migrateConfig(
      { modules: ['core', 'quality'], disabled: { agents: ['architect'] }, migrations: BEFORE_CATALOG },
      {},
      installed(['architect', 'python-specialist']),
    );
    expect(result.added).toEqual(['stacks']);
    expect(result.config.modules).toEqual(['core', 'quality', 'stacks']);
  });

  it('is not added for a new install, a selection without core, or once the migration ran', () => {
    expect(migrateConfig({ migrations: BEFORE_CATALOG }, {}).added).toEqual([]);
    expect(migrateConfig({ modules: ['security'], migrations: BEFORE_CATALOG }, {}, installed(['architect'])).added).toEqual([]);
    expect(migrateConfig({ migrations: [...BEFORE_CATALOG, CATALOG_MODULES_MIGRATION] }, {}, installed(['architect'])).added).toEqual([]);
  });
});
