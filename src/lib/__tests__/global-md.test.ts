import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PERSONAL_RULES_HEADING, inspectGlobalMd, migrateGlobalMd, templateImportOf } from '../global-md.js';

let root = '';
let source = '';
let claudeMd = '';

const yes = () => Promise.resolve(true);
const no = () => Promise.resolve(false);

function migrate(overrides: { dryRun?: boolean; createIfMissing?: boolean; addImport?: () => Promise<boolean> } = {}) {
  return migrateGlobalMd({
    claudeMd,
    source,
    dryRun: overrides.dryRun ?? false,
    createIfMissing: overrides.createIfMissing ?? true,
    addImport: overrides.addImport ?? yes,
  });
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'claudiao-global-md-'));
  source = join(root, 'pkg', 'templates', 'global-CLAUDE.md');
  claudeMd = join(root, 'claude', 'CLAUDE.md');
  mkdirSync(join(root, 'pkg', 'templates'), { recursive: true });
  mkdirSync(join(root, 'claude'));
  writeFileSync(source, '## 1. Identity\n');
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('global CLAUDE.md as a user file', () => {
  it('creates a user file that imports the template and has a personal rules section', async () => {
    expect((await migrate()).action).toBe('created');
    const text = readFileSync(claudeMd, 'utf-8');
    expect(lstatSync(claudeMd).isSymbolicLink()).toBe(false);
    expect(templateImportOf(text)).toBe(source);
    expect(text).toContain(PERSONAL_RULES_HEADING);
    expect(inspectGlobalMd(claudeMd, source)).toEqual({ kind: 'imported', importPath: source, resolves: true, current: true });
  });

  it('does not create the file when asked not to', async () => {
    expect((await migrate({ createIfMissing: false })).action).toBe('not-created');
    expect(existsSync(claudeMd)).toBe(false);
  });

  it('converts the legacy symlink into a user file and keeps the old content in a .bak', async () => {
    writeFileSync(source, '## 1. Identity\nedited inside the package\n');
    symlinkSync(source, claudeMd);
    const result = await migrate();
    expect(result).toEqual({ action: 'converted', backup: `${claudeMd}.bak` });
    expect(readFileSync(`${claudeMd}.bak`, 'utf-8')).toContain('edited inside the package');
    expect(lstatSync(claudeMd).isSymbolicLink()).toBe(false);
    expect(templateImportOf(readFileSync(claudeMd, 'utf-8'))).toBe(source);
    expect(readFileSync(source, 'utf-8')).toContain('edited inside the package');
  });

  it('never overwrites an earlier backup', async () => {
    writeFileSync(`${claudeMd}.bak`, 'older backup\n');
    symlinkSync(source, claudeMd);
    expect((await migrate()).backup).toBe(`${claudeMd}.bak.1`);
    expect(readFileSync(`${claudeMd}.bak`, 'utf-8')).toBe('older backup\n');
  });

  it('is idempotent after the conversion', async () => {
    symlinkSync(source, claudeMd);
    await migrate();
    const converted = readFileSync(claudeMd, 'utf-8');
    expect((await migrate()).action).toBe('unchanged');
    expect(readFileSync(claudeMd, 'utf-8')).toBe(converted);
  });

  it('adds the import at the top of a user file without removing anything, only when accepted', async () => {
    writeFileSync(claudeMd, '# My rules\n- be brief\n');
    expect((await migrate({ addImport: no })).action).toBe('kept-without-import');
    expect(readFileSync(claudeMd, 'utf-8')).toBe('# My rules\n- be brief\n');

    expect((await migrate({ addImport: yes })).action).toBe('import-added');
    expect(readFileSync(claudeMd, 'utf-8')).toBe(`@${source}\n\n# My rules\n- be brief\n`);
  });

  it('points a stale import at the current template and keeps the personal rules', async () => {
    writeFileSync(claudeMd, `@/old/node_modules/claudiao/templates/global-CLAUDE.md\n\n${PERSONAL_RULES_HEADING}\n- mine\n`);
    expect(inspectGlobalMd(claudeMd, source)).toMatchObject({ kind: 'imported', resolves: false, current: false });
    expect((await migrate()).action).toBe('import-refreshed');
    expect(readFileSync(claudeMd, 'utf-8')).toBe(`@${source}\n\n${PERSONAL_RULES_HEADING}\n- mine\n`);
  });

  it('leaves a link to a dotfile that happens to share the template name alone', async () => {
    const dotfile = join(root, 'dotfiles', 'global-CLAUDE.md');
    mkdirSync(join(root, 'dotfiles'));
    writeFileSync(dotfile, 'mine\n');
    symlinkSync(dotfile, claudeMd);
    expect((await migrate()).action).toBe('kept-foreign-symlink');
    expect(lstatSync(claudeMd).isSymbolicLink()).toBe(true);
  });

  it('leaves a link to a file outside claudiao alone', async () => {
    const dotfile = join(root, 'dotfiles', 'CLAUDE.md');
    mkdirSync(join(root, 'dotfiles'));
    writeFileSync(dotfile, 'mine\n');
    symlinkSync(dotfile, claudeMd);
    expect((await migrate()).action).toBe('kept-foreign-symlink');
    expect(lstatSync(claudeMd).isSymbolicLink()).toBe(true);
  });

  it('writes nothing in dry-run', async () => {
    symlinkSync(source, claudeMd);
    expect((await migrate({ dryRun: true })).action).toBe('converted');
    expect(lstatSync(claudeMd).isSymbolicLink()).toBe(true);
    expect(existsSync(`${claudeMd}.bak`)).toBe(false);

    rmSync(claudeMd);
    writeFileSync(claudeMd, 'mine\n');
    let asked = false;
    expect((await migrate({ dryRun: true, addImport: () => { asked = true; return Promise.resolve(true); } })).action).toBe('import-added');
    expect(asked).toBe(true);
    expect(readFileSync(claudeMd, 'utf-8')).toBe('mine\n');
  });
});
