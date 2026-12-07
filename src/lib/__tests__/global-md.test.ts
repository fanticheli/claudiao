import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import {
  PERSONAL_RULES_HEADING,
  inspectGlobalMd,
  inspectStableCopy,
  migrateGlobalMd,
  templateImportOf,
} from '../global-md.js';

let root = '';
let source = '';
let claudeMd = '';
let stableCopy = '';

const yes = () => Promise.resolve(true);
const no = () => Promise.resolve(false);

function packageTemplate(prefix: string, content: string): string {
  const path = join(root, prefix, 'lib', 'node_modules', 'claudiao', 'templates', 'global-CLAUDE.md');
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
  return path;
}

function migrate(overrides: { dryRun?: boolean; createIfMissing?: boolean; addImport?: () => Promise<boolean>; from?: string } = {}) {
  return migrateGlobalMd({
    claudeMd,
    stableCopy,
    importPath: stableCopy,
    source: overrides.from ?? source,
    dryRun: overrides.dryRun ?? false,
    createIfMissing: overrides.createIfMissing ?? true,
    addImport: overrides.addImport ?? yes,
  });
}

function inspect() {
  return inspectGlobalMd(claudeMd, stableCopy, source);
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'claudiao-global-md-'));
  source = packageTemplate('node-a', '## 1. Identity\n');
  claudeMd = join(root, 'claude', 'CLAUDE.md');
  stableCopy = join(root, 'claude', 'claudiao', 'global-CLAUDE.md');
  mkdirSync(join(root, 'claude'));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('global CLAUDE.md as a user file', () => {
  it('creates a user file that imports the stable copy and has a personal rules section', async () => {
    expect(await migrate()).toEqual({ action: 'created', copy: 'created' });
    const text = readFileSync(claudeMd, 'utf-8');
    expect(lstatSync(claudeMd).isSymbolicLink()).toBe(false);
    expect(templateImportOf(text)).toBe(stableCopy);
    expect(text).toContain(PERSONAL_RULES_HEADING);
    expect(readFileSync(stableCopy, 'utf-8')).toBe('## 1. Identity\n');
    expect(inspect()).toEqual({ kind: 'imported', importPath: stableCopy, resolves: true, current: true });
  });

  it('does not create the file nor the stable copy when asked not to', async () => {
    expect((await migrate({ createIfMissing: false })).action).toBe('not-created');
    expect(existsSync(claudeMd)).toBe(false);
    expect(existsSync(stableCopy)).toBe(false);
  });

  it('converts the legacy symlink into a user file and keeps the old content in a .bak', async () => {
    writeFileSync(source, '## 1. Identity\nedited inside the package\n');
    symlinkSync(source, claudeMd);
    const result = await migrate();
    expect(result).toEqual({ action: 'converted', backup: `${claudeMd}.bak`, copy: 'created' });
    expect(readFileSync(`${claudeMd}.bak`, 'utf-8')).toContain('edited inside the package');
    expect(lstatSync(claudeMd).isSymbolicLink()).toBe(false);
    expect(templateImportOf(readFileSync(claudeMd, 'utf-8'))).toBe(stableCopy);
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
    expect(await migrate()).toEqual({ action: 'unchanged', copy: 'unchanged' });
    expect(readFileSync(claudeMd, 'utf-8')).toBe(converted);
  });

  it('adds the import at the top of a user file without removing anything, only when accepted', async () => {
    writeFileSync(claudeMd, '# My rules\n- be brief\n');
    expect((await migrate({ addImport: no })).action).toBe('kept-without-import');
    expect(readFileSync(claudeMd, 'utf-8')).toBe('# My rules\n- be brief\n');
    expect(existsSync(stableCopy)).toBe(false);

    expect((await migrate({ addImport: yes })).action).toBe('import-added');
    expect(readFileSync(claudeMd, 'utf-8')).toBe(`@${stableCopy}\n\n# My rules\n- be brief\n`);
  });

  it('moves an import of the package template to the stable copy, with a backup', async () => {
    writeFileSync(claudeMd, `@${source}\n\n${PERSONAL_RULES_HEADING}\n- mine\n`);
    expect(inspect()).toMatchObject({ kind: 'imported', resolves: true, current: false });
    expect(await migrate()).toEqual({ action: 'import-refreshed', backup: `${claudeMd}.bak`, copy: 'created' });
    expect(readFileSync(claudeMd, 'utf-8')).toBe(`@${stableCopy}\n\n${PERSONAL_RULES_HEADING}\n- mine\n`);
    expect(readFileSync(`${claudeMd}.bak`, 'utf-8')).toBe(`@${source}\n\n${PERSONAL_RULES_HEADING}\n- mine\n`);
  });

  it('keeps the import resolving after the package moves to another Node prefix', async () => {
    writeFileSync(claudeMd, `@${source}\n\n${PERSONAL_RULES_HEADING}\n`);
    await migrate();
    const imported = readFileSync(claudeMd, 'utf-8');

    const movedSource = packageTemplate('node-b', '## 1. Identity\n## 2. New section\n');
    rmSync(join(root, 'node-a'), { recursive: true });

    expect(await migrate({ from: movedSource })).toEqual({ action: 'unchanged', copy: 'updated' });
    expect(readFileSync(claudeMd, 'utf-8')).toBe(imported);
    expect(inspectGlobalMd(claudeMd, stableCopy, movedSource)).toMatchObject({ kind: 'imported', resolves: true, current: true });
    expect(readFileSync(stableCopy, 'utf-8')).toBe('## 1. Identity\n## 2. New section\n');
    expect(inspectStableCopy(stableCopy, movedSource)).toBe('current');
  });

  it('resolves an import written relative to the home directory', async () => {
    const previousHome = process.env.HOME;
    process.env.HOME = join(root, 'home');
    try {
      const homeCopy = join(root, 'home', '.claude', 'claudiao', 'global-CLAUDE.md');
      mkdirSync(dirname(homeCopy), { recursive: true });
      writeFileSync(homeCopy, '## 1. Identity\n');
      writeFileSync(claudeMd, '@~/.claude/claudiao/global-CLAUDE.md\n');
      expect(inspectGlobalMd(claudeMd, homeCopy, source)).toMatchObject({ kind: 'imported', resolves: true, current: true });
    } finally {
      process.env.HOME = previousHome;
    }
  });

  it('leaves a link to a dotfile that happens to share the template name alone', async () => {
    const dotfile = join(root, 'dotfiles', 'global-CLAUDE.md');
    mkdirSync(join(root, 'dotfiles'));
    writeFileSync(dotfile, 'mine\n');
    symlinkSync(dotfile, claudeMd);
    expect(await migrate()).toEqual({ action: 'kept-foreign-symlink' });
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
    expect(await migrate({ dryRun: true })).toEqual({ action: 'converted', backup: `${claudeMd}.bak`, copy: 'created' });
    expect(lstatSync(claudeMd).isSymbolicLink()).toBe(true);
    expect(existsSync(`${claudeMd}.bak`)).toBe(false);
    expect(existsSync(stableCopy)).toBe(false);

    rmSync(claudeMd);
    writeFileSync(claudeMd, `@${source}\n`);
    expect((await migrate({ dryRun: true })).action).toBe('import-refreshed');
    expect(readFileSync(claudeMd, 'utf-8')).toBe(`@${source}\n`);
    expect(existsSync(`${claudeMd}.bak`)).toBe(false);

    writeFileSync(claudeMd, 'mine\n');
    let asked = false;
    expect((await migrate({ dryRun: true, addImport: () => { asked = true; return Promise.resolve(true); } })).action).toBe('import-added');
    expect(asked).toBe(true);
    expect(readFileSync(claudeMd, 'utf-8')).toBe('mine\n');
  });
});
