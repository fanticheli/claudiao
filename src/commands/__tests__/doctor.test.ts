import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

let tmpRoot = '';
const claudeDir = () => join(tmpRoot, 'claude');

vi.mock('../../lib/paths.js', () => ({
  get CLAUDE_DIR() {
    return claudeDir();
  },
  get CLAUDE_AGENTS_DIR() {
    return join(claudeDir(), 'agents');
  },
  get CLAUDE_SKILLS_DIR() {
    return join(claudeDir(), 'skills');
  },
  get CLAUDE_COMMANDS_DIR() {
    return join(claudeDir(), 'commands');
  },
  get CLAUDE_MD() {
    return join(claudeDir(), 'CLAUDE.md');
  },
  get CONFIG_FILE() {
    return join(claudeDir(), '.claudiao.json');
  },
  get STABLE_GLOBAL_MD() {
    return join(claudeDir(), 'claudiao', 'global-CLAUDE.md');
  },
  get TELEMETRY_FILE() {
    return join(tmpRoot, 'claudiao', 'telemetry.json');
  },
  STABLE_GLOBAL_MD_IMPORT: '~/.claude/claudiao/global-CLAUDE.md',
  getAgentsSource: () => null,
  getExternalRepoPath: () => null,
  getGlobalMdSource: () => join(tmpRoot, 'pkg', 'global-CLAUDE.md'),
}));

vi.mock('../../lib/rules.js', () => ({
  get RULES_DIR() {
    return join(claudeDir(), 'rules');
  },
}));

vi.mock('../../lib/hooks.js', () => ({ readSettings: () => ({}) }));

vi.mock('../doctor-setup.js', () => ({ printSetupReport: () => 0 }));

const { doctor } = await import('../doctor.js');

function runDoctor(): string {
  const lines: string[] = [];
  const capture = (...args: unknown[]) => {
    lines.push(args.map(String).join(' '));
  };
  const log = vi.spyOn(console, 'log').mockImplementation(capture);
  const err = vi.spyOn(console, 'error').mockImplementation(capture);
  const warn = vi.spyOn(console, 'warn').mockImplementation(capture);
  try {
    doctor();
  } finally {
    log.mockRestore();
    err.mockRestore();
    warn.mockRestore();
  }
  return lines.join('\n');
}

function writeStableSetup(copyContent: string): void {
  mkdirSync(join(tmpRoot, 'pkg'));
  writeFileSync(join(tmpRoot, 'pkg', 'global-CLAUDE.md'), '## 1. Identity\n');
  mkdirSync(join(claudeDir(), 'claudiao'));
  writeFileSync(join(claudeDir(), 'claudiao', 'global-CLAUDE.md'), copyContent);
  writeFileSync(join(claudeDir(), 'CLAUDE.md'), `@${join(claudeDir(), 'claudiao', 'global-CLAUDE.md')}\n\n## Personal rules\n`);
}

describe('doctor', () => {
  beforeEach(() => {
    tmpRoot = mkdtempSync(join(tmpdir(), 'claudiao-doctor-'));
    for (const dir of ['agents', 'skills', 'commands']) mkdirSync(join(claudeDir(), dir), { recursive: true });
  });

  afterEach(() => {
    rmSync(tmpRoot, { recursive: true, force: true });
  });

  it('accepts global rules in place of the global CLAUDE.md', () => {
    mkdirSync(join(claudeDir(), 'rules'));
    writeFileSync(join(claudeDir(), 'rules', 'code-standards.md'), '# rules\n');
    const output = runDoctor();
    expect(output).toContain('Global rules in');
    expect(output).not.toContain('Global CLAUDE.md not installed');
  });

  it('still warns when there is neither a global CLAUDE.md nor global rules', () => {
    expect(runDoctor()).toContain('Global CLAUDE.md not installed');
  });

  it('accepts a user CLAUDE.md that imports an up-to-date stable copy', () => {
    writeStableSetup('## 1. Identity\n');
    expect(runDoctor()).toContain('Global CLAUDE.md imports the template');
  });

  it('flags an import that points at the package instead of the stable copy', () => {
    mkdirSync(join(tmpRoot, 'pkg'));
    writeFileSync(join(tmpRoot, 'pkg', 'global-CLAUDE.md'), '## 1. Identity\n');
    writeFileSync(join(claudeDir(), 'CLAUDE.md'), `@${join(tmpRoot, 'pkg', 'global-CLAUDE.md')}\n\n## Personal rules\n`);
    expect(runDoctor()).toContain('outside the stable path');
  });

  it('flags a stable copy that differs from the package template', () => {
    writeStableSetup('## 0. Older template\n');
    expect(runDoctor()).toContain('differs from the package template');
  });

  it('flags the legacy link to the package template', () => {
    mkdirSync(join(tmpRoot, 'pkg'));
    writeFileSync(join(tmpRoot, 'pkg', 'global-CLAUDE.md'), '## 1. Identity\n');
    symlinkSync(join(tmpRoot, 'pkg', 'global-CLAUDE.md'), join(claudeDir(), 'CLAUDE.md'));
    expect(runDoctor()).toContain('is a link to the package template');
  });

  it('flags an import that does not resolve', () => {
    mkdirSync(join(tmpRoot, 'pkg'));
    writeFileSync(join(tmpRoot, 'pkg', 'global-CLAUDE.md'), '## 1. Identity\n');
    writeFileSync(join(claudeDir(), 'CLAUDE.md'), '@/gone/claudiao/templates/global-CLAUDE.md\n');
    expect(runDoctor()).toContain('imports a template that does not exist');
  });

  it('reports a user CLAUDE.md without the import', () => {
    writeFileSync(join(claudeDir(), 'CLAUDE.md'), '# mine\n');
    expect(runDoctor()).toContain('does not import the claudiao template');
  });

  it('ignores the skills directory managed by Claude Code', () => {
    mkdirSync(join(claudeDir(), 'skills', 'synced', 'some-uuid'), { recursive: true });
    expect(runDoctor()).not.toContain('Skill synced');
  });
});
