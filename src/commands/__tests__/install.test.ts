import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';

const TEMPLATES = join(__dirname, '..', '..', '..', 'templates');
let tmpRoot = '';
const claudeDir = () => join(tmpRoot, 'claude');

vi.mock('../../lib/paths.js', () => ({
  get CLAUDE_DIR() { return claudeDir(); },
  get CLAUDE_AGENTS_DIR() { return join(claudeDir(), 'agents'); },
  get CLAUDE_SKILLS_DIR() { return join(claudeDir(), 'skills'); },
  get CLAUDE_COMMANDS_DIR() { return join(claudeDir(), 'commands'); },
  get CLAUDE_BIN_DIR() { return join(claudeDir(), 'bin'); },
  get CONFIG_FILE() { return join(claudeDir(), '.claudiao.json'); },
  get USER_BIN_DIR() { return join(tmpRoot, 'local-bin'); },
  get LOCAL_CONFIG_FILE() { return join(tmpRoot, 'claudiao', 'local.json'); },
  get PACKAGE_ROOT() { return join(TEMPLATES, '..'); },
  getTemplatesPath: () => TEMPLATES,
  getExternalRepoPath: () => null,
  getAgentsSource: () => join(TEMPLATES, 'agents'),
  getSkillsSource: () => join(TEMPLATES, 'skills'),
  getCommandsSource: () => join(TEMPLATES, 'commands'),
}));

interface RunnerCall { command: string; args: string[] }

function fakeRunner(installed: Set<string>, calls: RunnerCall[]) {
  return (command: string, args: string[]) => {
    calls.push({ command, args });
    if (args[1] === 'get') return { status: installed.has(args[2]) ? 0 : 1, stdout: '' };
    if (args[1] === 'add') {
      installed.add(args[4]);
      return { status: 0, stdout: '' };
    }
    return { status: 1, stdout: '' };
  };
}

function snapshot(dir: string): Record<string, string> {
  const result: Record<string, string> = {};
  const walk = (current: string): void => {
    for (const entry of readdirSync(current)) {
      const path = join(current, entry);
      const stat = lstatSync(path);
      const key = relative(dir, path);
      if (stat.isSymbolicLink()) result[key] = `-> ${readlinkSync(path)}`;
      else if (stat.isDirectory()) walk(path);
      else result[key] = `${stat.mode.toString(8)} ${readFileSync(path, 'utf-8')}`;
    }
  };
  walk(dir);
  return result;
}

beforeEach(() => {
  tmpRoot = mkdtempSync(join(tmpdir(), 'claudiao-install-'));
  mkdirSync(join(claudeDir(), 'commands'), { recursive: true });
  mkdirSync(join(tmpRoot, 'local-bin'));
  writeFileSync(join(claudeDir(), 'settings.json'), JSON.stringify({
    model: 'opus',
    hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: '/x/sql-write-guard.mjs', timeout: 5 }] }] },
  }, null, 2));
  writeFileSync(join(claudeDir(), 'commands', 'bug.md'), '---\ndescription: local copy\n---\nlocal\n');
  vi.resetModules();
});

afterEach(() => {
  rmSync(tmpRoot, { recursive: true, force: true });
});

describe('claudiao install', () => {
  it('produces zero diff on the second run', async () => {
    const { install } = await import('../install.js');
    const installed = new Set<string>();
    const calls: RunnerCall[] = [];
    await install({ modules: 'core,docs,quality,security,jira-slack,db-wrapper,aws-docs', runner: fakeRunner(installed, calls) });
    const afterFirst = snapshot(tmpRoot);
    expect(Object.keys(afterFirst)).toEqual(expect.arrayContaining([
      'claude/hooks/claudiao-eslint-fix.mjs',
      'claude/hooks/claudiao-redact-secrets.mjs',
      'claude/bin/claudiao-db.mjs',
      'local-bin/claudiao-db',
      'claude/commands/eod.md',
      'claude/rules/code-standards.md',
      'claude/rules/jira-slack-flow.md',
      'claude/.claudiao.json',
    ]));
    expect(afterFirst['claude/settings.json']).toContain('claudiao-worktree-cleanup.mjs');
    expect(afterFirst['claude/settings.json']).toContain('Read(**/.env*)');

    vi.resetModules();
    const again = await import('../install.js');
    await again.install({ runner: fakeRunner(installed, calls) });
    expect(snapshot(tmpRoot)).toEqual(afterFirst);
    expect(calls.filter((call) => call.args[1] === 'add').map((call) => call.args[4])).toEqual(['context7', 'aws-docs']);
  });

  it('keeps foreign hooks, settings and local files untouched', async () => {
    const { install } = await import('../install.js');
    await install({ modules: 'core,jira-slack', runner: fakeRunner(new Set(), []) });
    const settings = JSON.parse(readFileSync(join(claudeDir(), 'settings.json'), 'utf-8'));
    expect(settings.model).toBe('opus');
    expect(settings.hooks.PreToolUse[0].hooks[0].command).toBe('/x/sql-write-guard.mjs');
    expect(readFileSync(join(claudeDir(), 'commands', 'bug.md'), 'utf-8')).toContain('local copy');
    expect(lstatSync(join(claudeDir(), 'commands', 'eod.md')).isSymbolicLink()).toBe(true);
  });

  it('removes the python redactor left by 1.x installs', async () => {
    mkdirSync(join(claudeDir(), 'hooks'), { recursive: true });
    writeFileSync(join(claudeDir(), 'hooks', 'claudiao-redact-secrets.py'), 'print(1)\n');
    const { install } = await import('../install.js');
    await install({ runner: fakeRunner(new Set(['context7']), []) });
    expect(readdirSync(join(claudeDir(), 'hooks'))).not.toContain('claudiao-redact-secrets.py');
    expect(readdirSync(join(claudeDir(), 'hooks'))).toContain('claudiao-redact-secrets.mjs');
  });

  it('leaves the strict hooks out of a new install', async () => {
    const { install } = await import('../install.js');
    await install({ runner: fakeRunner(new Set(['context7']), []) });
    const settings = readFileSync(join(claudeDir(), 'settings.json'), 'utf-8');
    expect(settings).not.toContain('claudiao-no-comments.mjs');
    expect(settings).not.toContain('claudiao-english-code.mjs');
    expect(readdirSync(join(claudeDir(), 'rules'))).toEqual(['code-standards.md']);
  });

  it('keeps the strict hooks of a 1.x config that saved modules, and does not add them back once turned off', async () => {
    writeFileSync(join(claudeDir(), '.claudiao.json'), JSON.stringify({ modules: ['core', 'quality', 'security'] }));
    const { install } = await import('../install.js');
    await install({ runner: fakeRunner(new Set(['context7']), []) });
    const config = JSON.parse(readFileSync(join(claudeDir(), '.claudiao.json'), 'utf-8'));
    expect(config.modules).toEqual(['core', 'strict', 'quality', 'security']);
    expect(readFileSync(join(claudeDir(), 'settings.json'), 'utf-8')).toContain('claudiao-no-comments.mjs');
    expect(readdirSync(join(claudeDir(), 'rules'))).toContain('strict-code.md');

    vi.resetModules();
    await (await import('../install.js')).install({ modules: 'core,quality,security', runner: fakeRunner(new Set(['context7']), []) });
    vi.resetModules();
    await (await import('../install.js')).install({ runner: fakeRunner(new Set(['context7']), []) });
    expect(JSON.parse(readFileSync(join(claudeDir(), '.claudiao.json'), 'utf-8')).modules).toEqual(['core', 'quality', 'security']);
    expect(readFileSync(join(claudeDir(), 'settings.json'), 'utf-8')).not.toContain('claudiao-no-comments.mjs');
  });

  it('shows in dry-run which modules and items come in and go out', async () => {
    writeFileSync(join(claudeDir(), '.claudiao.json'), JSON.stringify({ modules: ['core', 'quality', 'aws-docs'], migrations: ['strict-module', 'stack-modules'] }));
    const lines: string[] = [];
    const log = vi.spyOn(console, 'log').mockImplementation((...args: unknown[]) => { lines.push(args.map(String).join(' ')); });
    try {
      const { install } = await import('../install.js');
      await install({ modules: 'core,quality,product', dryRun: true, runner: fakeRunner(new Set(['context7']), []) });
    } finally {
      log.mockRestore();
    }
    const output = lines.join('\n');
    expect(output).toContain('Would turn on: product');
    expect(output).toContain('Would turn off: cloud-aws');
    expect(output).toMatch(/Would change: link agents\/product-owner \[product\]/);
    expect(output).toContain('Module aws-docs is deprecated and will be removed in 3.0.0: use cloud-aws');
    expect(output).not.toContain('Skill /fanti-flow-config');
  });

  it('does not warn about the skill alias that the jira-slack module installs on its own', async () => {
    const lines: string[] = [];
    const log = vi.spyOn(console, 'log').mockImplementation((...args: unknown[]) => { lines.push(args.map(String).join(' ')); });
    try {
      const { install } = await import('../install.js');
      await install({ modules: 'core,jira-slack', dryRun: true, runner: fakeRunner(new Set(['context7']), []) });
    } finally {
      log.mockRestore();
    }
    expect(lines.join('\n')).not.toContain('fanti-flow-config is deprecated');
  });

  it('writes nothing in dry-run', async () => {
    const before = snapshot(tmpRoot);
    const { install } = await import('../install.js');
    await install({ dryRun: true, runner: fakeRunner(new Set(), []) });
    expect(snapshot(tmpRoot)).toEqual(before);
  });

  it('unlinks package items of a module that was turned off', async () => {
    const { install } = await import('../install.js');
    await install({ modules: 'core,jira-slack', runner: fakeRunner(new Set(['context7']), []) });
    vi.resetModules();
    const again = await import('../install.js');
    await again.install({ modules: 'core', runner: fakeRunner(new Set(['context7']), []) });
    expect(readdirSync(join(claudeDir(), 'commands'))).toEqual(['bug.md']);
    expect(readdirSync(join(claudeDir(), 'rules'))).toEqual(['code-standards.md']);
  });

  it('makes doctor warn about deprecated aliases in use', async () => {
    writeFileSync(join(claudeDir(), '.claudiao.json'), JSON.stringify({ modules: ['core', 'aws-docs'] }));
    mkdirSync(join(claudeDir(), 'skills', 'fanti-flow-config'), { recursive: true });
    const lines: string[] = [];
    const log = vi.spyOn(console, 'log').mockImplementation((...args: unknown[]) => { lines.push(args.map(String).join(' ')); });
    try {
      const { printSetupReport } = await import('../doctor-setup.js');
      printSetupReport(tmpRoot);
    } finally {
      log.mockRestore();
    }
    const output = lines.join('\n');
    expect(output).toContain('Module aws-docs is deprecated and will be removed in 3.0.0');
    expect(output).toContain('Skill /fanti-flow-config is deprecated and will be removed in 3.0.0');
  });

  it('makes doctor report the installed modules as in sync with the package', async () => {
    const { printSetupReport } = await import('../doctor-setup.js');
    expect(printSetupReport(tmpRoot)).toBeGreaterThan(0);
    const { install } = await import('../install.js');
    await install({ runner: fakeRunner(new Set(), []) });
    expect(printSetupReport(tmpRoot)).toBe(0);
  });
  describe('redteam module', () => {
    const DEFAULTS_WITH_REDTEAM = 'core,quality,security,frontend,redteam';
    const settingsFile = () => join(claudeDir(), 'settings.json');
    const agentLink = () => join(claudeDir(), 'agents', 'security-redteam.md');

    async function captured(run: () => Promise<void>): Promise<string> {
      const lines: string[] = [];
      const log = vi.spyOn(console, 'log').mockImplementation((...args: unknown[]) => { lines.push(args.map(String).join(' ')); });
      try {
        await run();
      } finally {
        log.mockRestore();
      }
      return lines.join('\n');
    }

    afterEach(() => {
      process.exitCode = undefined;
    });

    it('is left out of a new install', async () => {
      const { install } = await import('../install.js');
      await install({ interactive: false, runner: fakeRunner(new Set(['context7']), []) });
      expect(readFileSync(settingsFile(), 'utf-8')).not.toContain('claudiao-redteam-guard.mjs');
      expect(readdirSync(join(claudeDir(), 'agents'))).not.toContain('security-redteam.md');
      expect(readdirSync(join(claudeDir(), 'agents'))).toContain('security-auditor.md');
    });

    it('is kept, once and with a notice, for an install that already had the red team', async () => {
      mkdirSync(join(claudeDir(), 'agents'), { recursive: true });
      symlinkSync(join(TEMPLATES, 'agents', 'security-redteam.md'), agentLink());
      writeFileSync(settingsFile(), JSON.stringify({
        hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: join(claudeDir(), 'hooks', 'claudiao-redteam-guard.mjs'), timeout: 5 }] }] },
      }));
      writeFileSync(join(claudeDir(), '.claudiao.json'), JSON.stringify({ modules: ['core', 'quality', 'security', 'frontend'], migrations: ['strict-module', 'stack-modules'] }));
      const { install } = await import('../install.js');
      const output = await captured(() => install({ interactive: false, runner: fakeRunner(new Set(['context7']), []) }));
      expect(output).toContain('Kept the red team');
      expect(output).toContain('claudiao install --modules core,quality,security,frontend');
      expect(process.exitCode).toBeUndefined();
      expect(JSON.parse(readFileSync(join(claudeDir(), '.claudiao.json'), 'utf-8')).modules).toEqual(['core', 'quality', 'security', 'redteam', 'frontend']);
      expect(readFileSync(settingsFile(), 'utf-8')).toContain('claudiao-redteam-guard.mjs');
      expect(lstatSync(agentLink()).isSymbolicLink()).toBe(true);

      vi.resetModules();
      const again = await import('../install.js');
      expect(await captured(() => again.install({ interactive: false, runner: fakeRunner(new Set(['context7']), []) }))).not.toContain('red team');
    });

    it('changes nothing without --yes when not interactive, and shows what it would install and the allowlist', async () => {
      mkdirSync(join(tmpRoot, 'claudiao'), { recursive: true });
      writeFileSync(join(tmpRoot, 'claudiao', 'local.json'), JSON.stringify({ redteam: { targets: ['lab.internal:8080'] } }));
      const before = snapshot(tmpRoot);
      const { install } = await import('../install.js');
      const output = await captured(() => install({ modules: DEFAULTS_WITH_REDTEAM, interactive: false, runner: fakeRunner(new Set(['context7']), []) }));
      expect(snapshot(tmpRoot)).toEqual(before);
      expect(process.exitCode).toBe(1);
      expect(output).toContain('security-redteam');
      expect(output).toContain('redteam-guard');
      expect(output).toContain('lab.internal:8080');
      expect(output).toContain('--yes');
    });

    it('installs with --yes when not interactive', async () => {
      const { install } = await import('../install.js');
      await install({ modules: DEFAULTS_WITH_REDTEAM, yes: true, interactive: false, runner: fakeRunner(new Set(['context7']), []) });
      expect(process.exitCode).toBeUndefined();
      expect(readFileSync(settingsFile(), 'utf-8')).toContain('claudiao-redteam-guard.mjs');
      expect(lstatSync(agentLink()).isSymbolicLink()).toBe(true);
    });

    it('asks once in a terminal and respects the answer', async () => {
      const before = snapshot(tmpRoot);
      const questions: string[] = [];
      const { install } = await import('../install.js');
      await install({ modules: DEFAULTS_WITH_REDTEAM, interactive: true, confirm: async (message) => { questions.push(message); return false; }, runner: fakeRunner(new Set(['context7']), []) });
      expect(snapshot(tmpRoot)).toEqual(before);
      expect(questions).toHaveLength(1);

      vi.resetModules();
      const again = await import('../install.js');
      await again.install({ modules: DEFAULTS_WITH_REDTEAM, interactive: true, confirm: async () => true, runner: fakeRunner(new Set(['context7']), []) });
      expect(lstatSync(agentLink()).isSymbolicLink()).toBe(true);

      vi.resetModules();
      const third = await import('../install.js');
      await third.install({ interactive: true, confirm: async () => { throw new Error('asked again'); }, runner: fakeRunner(new Set(['context7']), []) });
      expect(lstatSync(agentLink()).isSymbolicLink()).toBe(true);
    });

    it('shows the plan in dry-run without asking', async () => {
      const { install } = await import('../install.js');
      const output = await captured(() => install({ modules: DEFAULTS_WITH_REDTEAM, dryRun: true, interactive: true, confirm: async () => { throw new Error('asked in dry-run'); }, runner: fakeRunner(new Set(['context7']), []) }));
      expect(output).toContain('Current allowlist: loopback');
      expect(output).toMatch(/Would change: link agents\/security-redteam \[redteam\]/);
    });
  });
});
