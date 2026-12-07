import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const TEMPLATES = join(__dirname, '..', '..', '..', 'templates');
let tmpRoot = '';
const claudeDir = () => join(tmpRoot, 'claude');

vi.mock('../paths.js', () => ({
  get CLAUDE_DIR() { return claudeDir(); },
  getTemplatesPath: () => TEMPLATES,
}));

beforeEach(() => {
  tmpRoot = mkdtempSync(join(tmpdir(), 'claudiao-stale-'));
  mkdirSync(join(claudeDir(), 'hooks', 'lib'), { recursive: true });
  mkdirSync(join(claudeDir(), 'rules'), { recursive: true });
  vi.resetModules();
});

afterEach(() => {
  rmSync(tmpRoot, { recursive: true, force: true });
});

function installPackageCopies(): void {
  for (const file of ['claudiao-commit-message.mjs', 'lib/portuguese.mjs', 'lib/shell.mjs']) {
    copyFileSync(join(TEMPLATES, 'hooks', file), join(claudeDir(), 'hooks', file));
  }
  copyFileSync(join(TEMPLATES, 'rules', 'code-standards.md'), join(claudeDir(), 'rules', 'code-standards.md'));
}

describe('stale hook and rule copies', () => {
  it('reports nothing when the copies match the package', async () => {
    installPackageCopies();
    const { findStaleCopies } = await import('../stale-copies.js');
    const stale = findStaleCopies(['core']);
    expect(stale.hooks).toEqual([]);
    expect(stale.rules).toEqual([]);
    expect(stale.missingHooks).toContain('claudiao-review-gate.mjs');
    expect(stale.missingHooks).not.toContain('claudiao-commit-message.mjs');
  });

  it('finds outdated hook scripts, their helper files and rules', async () => {
    installPackageCopies();
    writeFileSync(join(claudeDir(), 'hooks', 'claudiao-commit-message.mjs'), 'old\n');
    writeFileSync(join(claudeDir(), 'hooks', 'lib', 'shell.mjs'), 'old\n');
    writeFileSync(join(claudeDir(), 'rules', 'code-standards.md'), 'old rule\n');
    const { findStaleCopies } = await import('../stale-copies.js');
    const stale = findStaleCopies(['core']);
    expect(stale.hooks).toEqual([
      { file: 'claudiao-commit-message.mjs', executable: true },
      { file: 'lib/shell.mjs', executable: false },
    ]);
    expect(stale.rules.map((rule) => rule.name)).toEqual(['code-standards.md']);
  });

  it('ignores hooks and rules of inactive modules', async () => {
    writeFileSync(join(claudeDir(), 'hooks', 'claudiao-no-comments.mjs'), 'old\n');
    writeFileSync(join(claudeDir(), 'rules', 'strict-code.md'), 'old\n');
    const { findStaleCopies } = await import('../stale-copies.js');
    const stale = findStaleCopies(['core']);
    expect(stale.hooks.map((hook) => hook.file)).not.toContain('claudiao-no-comments.mjs');
    expect(stale.rules.map((rule) => rule.name)).not.toContain('strict-code.md');
  });

  it('replaces outdated copies, keeps hook scripts executable and backs up rules', async () => {
    installPackageCopies();
    writeFileSync(join(claudeDir(), 'hooks', 'claudiao-commit-message.mjs'), 'old\n');
    writeFileSync(join(claudeDir(), 'rules', 'code-standards.md'), 'my edited rule\n');
    const { findStaleCopies, refreshStaleCopies } = await import('../stale-copies.js');
    const result = refreshStaleCopies(findStaleCopies(['core']));
    expect(result.hooks).toEqual(['claudiao-commit-message.mjs']);
    expect(result.rules).toEqual(['code-standards.md']);
    const hook = join(claudeDir(), 'hooks', 'claudiao-commit-message.mjs');
    expect(readFileSync(hook).equals(readFileSync(join(TEMPLATES, 'hooks', 'claudiao-commit-message.mjs')))).toBe(true);
    expect(statSync(hook).mode & 0o111).not.toBe(0);
    expect(readFileSync(join(claudeDir(), 'rules', 'code-standards.md.bak'), 'utf-8')).toBe('my edited rule\n');
    expect(findStaleCopies(['core']).hooks).toEqual([]);
    expect(findStaleCopies(['core']).rules).toEqual([]);
  });
});
