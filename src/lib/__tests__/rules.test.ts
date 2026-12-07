import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mkdtempSync, rmSync, existsSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

vi.mock('../paths.js', async () => ({
  CLAUDE_DIR: '',
  getTemplatesPath: () => TEMPLATES_DIR,
}));

let CLAUDE_DIR_OVERRIDE = '';
let TEMPLATES_DIR = '';
let tmpRoot = '';

async function importRules() {
  const paths = await import('../paths.js');
  // @ts-expect-error test override
  paths.CLAUDE_DIR = CLAUDE_DIR_OVERRIDE;
  return import('../rules.js');
}

beforeEach(() => {
  tmpRoot = mkdtempSync(join(tmpdir(), 'claudiao-rules-'));
  CLAUDE_DIR_OVERRIDE = join(tmpRoot, 'claude');
  TEMPLATES_DIR = join(tmpRoot, 'templates');
  mkdirSync(join(TEMPLATES_DIR, 'rules'), { recursive: true });
  writeFileSync(join(TEMPLATES_DIR, 'rules', 'code-standards.md'), 'regra nova\n');
  writeFileSync(join(TEMPLATES_DIR, 'rules', 'jira-slack-flow.md'), 'jira flow\n');
});

afterEach(() => {
  if (existsSync(tmpRoot)) rmSync(tmpRoot, { recursive: true, force: true });
  vi.resetModules();
});

describe('global rules install', () => {
  it('installs a rule that is not there yet', async () => {
    const { availableRules, installRules, RULES_DIR } = await importRules();
    const installed = installRules(availableRules(['core']), false);
    expect(installed).toHaveLength(1);
    expect(readFileSync(join(RULES_DIR, 'code-standards.md'), 'utf-8')).toBe('regra nova\n');
  });

  it('never overwrites a rule the user edited unless forced', async () => {
    const { availableRules, installRules, RULES_DIR } = await importRules();
    mkdirSync(RULES_DIR, { recursive: true });
    writeFileSync(join(RULES_DIR, 'code-standards.md'), 'minha versao\n');

    expect(availableRules(['core'])[0].state).toBe('different');
    expect(installRules(availableRules(['core']), false)).toHaveLength(0);
    expect(readFileSync(join(RULES_DIR, 'code-standards.md'), 'utf-8')).toBe('minha versao\n');

    expect(installRules(availableRules(['core']), true)).toHaveLength(1);
    expect(readFileSync(join(RULES_DIR, 'code-standards.md'), 'utf-8')).toBe('regra nova\n');
  });

  it('reports an already installed rule as identical and rewrites nothing', async () => {
    const { availableRules, installRules } = await importRules();
    installRules(availableRules(['core']), false);
    expect(availableRules(['core'])[0].state).toBe('identical');
    expect(installRules(availableRules(['core']), false)).toHaveLength(0);
  });

  it('offers only the rules of the active modules', async () => {
    const { availableRules } = await importRules();
    expect(availableRules(['core']).map((rule) => rule.name)).toEqual(['code-standards.md']);
    expect(availableRules(['core', 'jira-slack']).map((rule) => rule.name)).toEqual(['code-standards.md', 'jira-slack-flow.md']);
    expect(availableRules().map((rule) => rule.name)).toEqual(['code-standards.md', 'jira-slack-flow.md']);
  });
});

describe('module rule sync', () => {
  it('installs the rules of active modules and removes untouched rules of inactive ones', async () => {
    const { syncModuleRules, RULES_DIR } = await importRules();
    expect(syncModuleRules(['core', 'jira-slack'], false).installed).toEqual(['code-standards.md', 'jira-slack-flow.md']);
    const off = syncModuleRules(['core'], false);
    expect(off.removed).toEqual(['jira-slack-flow.md']);
    expect(existsSync(join(RULES_DIR, 'jira-slack-flow.md'))).toBe(false);
    expect(existsSync(join(RULES_DIR, 'code-standards.md'))).toBe(true);
  });

  it('never overwrites or deletes a rule the user edited', async () => {
    const { syncModuleRules, RULES_DIR } = await importRules();
    mkdirSync(RULES_DIR, { recursive: true });
    writeFileSync(join(RULES_DIR, 'code-standards.md'), 'minha versao\n');
    writeFileSync(join(RULES_DIR, 'jira-slack-flow.md'), 'meu fluxo\n');
    const result = syncModuleRules(['core'], false);
    expect(result).toEqual({ installed: [], removed: [], keptModified: ['code-standards.md'], keptInactive: ['jira-slack-flow.md'] });
    expect(readFileSync(join(RULES_DIR, 'code-standards.md'), 'utf-8')).toBe('minha versao\n');
    expect(readFileSync(join(RULES_DIR, 'jira-slack-flow.md'), 'utf-8')).toBe('meu fluxo\n');
  });

  it('changes nothing in dry-run', async () => {
    const { syncModuleRules, RULES_DIR } = await importRules();
    expect(syncModuleRules(['core', 'jira-slack'], true).installed).toHaveLength(2);
    expect(existsSync(RULES_DIR)).toBe(false);
  });
});
