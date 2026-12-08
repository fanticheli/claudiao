import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { ensureDir, isSymlink, nextFreeBackupPath, resolveSymlinkTarget } from './symlinks.js';

export const TEMPLATE_FILE_NAME = 'global-CLAUDE.md';
export const PERSONAL_RULES_HEADING = '## Personal rules';

const IMPORT_LINE = /^@(\S*global-CLAUDE\.md)[ \t]*$/m;

export type GlobalMdState =
  | { kind: 'missing' }
  | { kind: 'legacy-symlink'; target: string | null }
  | { kind: 'foreign-symlink'; target: string | null }
  | { kind: 'imported'; importPath: string; resolves: boolean; current: boolean }
  | { kind: 'no-import' };

export type StableCopyState = 'missing' | 'differs' | 'current';

export type GlobalMdAction =
  | 'created'
  | 'converted'
  | 'import-refreshed'
  | 'import-added'
  | 'unchanged'
  | 'kept-foreign-symlink'
  | 'kept-without-import'
  | 'not-created';

export interface GlobalMdTarget {
  claudeMd: string;
  stableCopy: string;
  importPath: string;
}

export interface GlobalMdOptions extends GlobalMdTarget {
  source: string;
  dryRun: boolean;
  createIfMissing: boolean;
  addImport: () => Promise<boolean>;
}

export interface GlobalMdResult {
  action: GlobalMdAction;
  backup?: string;
  copy?: 'created' | 'updated' | 'unchanged';
}

export function expandHome(path: string): string {
  return path.startsWith('~/') ? join(homedir(), path.slice(2)) : path;
}

export function templateImportOf(text: string): string | null {
  return text.match(IMPORT_LINE)?.[1] ?? null;
}

export function userClaudeMd(importPath: string): string {
  return [
    `@${importPath}`,
    '',
    PERSONAL_RULES_HEADING,
    '',
    'Your own instructions go below. claudiao never edits this section; `claudiao update` only refreshes the import line above.',
    '',
  ].join('\n');
}

export function withImport(text: string, importPath: string): string {
  if (templateImportOf(text) !== null) return text.replace(IMPORT_LINE, `@${importPath}`);
  return `@${importPath}\n\n${text}`;
}

function isPackageTemplate(path: string, source: string): boolean {
  const absolute = resolve(path);
  return absolute === resolve(source) || absolute.endsWith(join('templates', TEMPLATE_FILE_NAME));
}

export function inspectGlobalMd(claudeMd: string, stableCopy: string, source: string): GlobalMdState {
  if (isSymlink(claudeMd)) {
    const target = resolveSymlinkTarget(claudeMd);
    return target !== null && isPackageTemplate(target, source)
      ? { kind: 'legacy-symlink', target }
      : { kind: 'foreign-symlink', target };
  }
  if (!existsSync(claudeMd)) return { kind: 'missing' };
  const importPath = templateImportOf(readFileSync(claudeMd, 'utf-8'));
  if (importPath === null) return { kind: 'no-import' };
  const absolute = resolve(dirname(claudeMd), expandHome(importPath));
  return {
    kind: 'imported',
    importPath,
    resolves: existsSync(absolute),
    current: absolute === resolve(stableCopy),
  };
}

export function inspectStableCopy(stableCopy: string, source: string): StableCopyState {
  if (!existsSync(stableCopy)) return 'missing';
  return readFileSync(stableCopy, 'utf-8') === readFileSync(source, 'utf-8') ? 'current' : 'differs';
}

function writeAtomically(path: string, content: string): void {
  ensureDir(dirname(path));
  const tmp = `${path}.${process.pid}.tmp`;
  writeFileSync(tmp, content);
  renameSync(tmp, path);
}

function syncStableCopy(stableCopy: string, source: string, dryRun: boolean): GlobalMdResult['copy'] {
  const state = inspectStableCopy(stableCopy, source);
  if (state === 'current') return 'unchanged';
  if (!dryRun) writeAtomically(stableCopy, readFileSync(source, 'utf-8'));
  return state === 'missing' ? 'created' : 'updated';
}

function backupOf(path: string, dryRun: boolean): string {
  const backup = nextFreeBackupPath(path);
  if (!dryRun) writeFileSync(backup, readFileSync(path, 'utf-8'));
  return backup;
}

async function migrateClaudeMd(options: GlobalMdOptions): Promise<GlobalMdResult> {
  const { claudeMd, stableCopy, importPath, source, dryRun } = options;
  const state = inspectGlobalMd(claudeMd, stableCopy, source);

  switch (state.kind) {
    case 'missing':
      if (!options.createIfMissing) return { action: 'not-created' };
      if (!dryRun) writeAtomically(claudeMd, userClaudeMd(importPath));
      return { action: 'created' };

    case 'legacy-symlink': {
      const previous = state.target !== null && existsSync(state.target) ? readFileSync(state.target, 'utf-8') : null;
      const backup = previous === null ? undefined : nextFreeBackupPath(claudeMd);
      if (!dryRun) {
        if (backup !== undefined && previous !== null) writeFileSync(backup, previous);
        rmSync(claudeMd);
        writeAtomically(claudeMd, userClaudeMd(importPath));
      }
      return { action: 'converted', backup };
    }

    case 'foreign-symlink':
      return { action: 'kept-foreign-symlink' };

    case 'imported': {
      if (state.current) return { action: 'unchanged' };
      const backup = backupOf(claudeMd, dryRun);
      if (!dryRun) writeAtomically(claudeMd, withImport(readFileSync(claudeMd, 'utf-8'), importPath));
      return { action: 'import-refreshed', backup };
    }

    case 'no-import':
      if (!(await options.addImport())) return { action: 'kept-without-import' };
      if (!dryRun) writeAtomically(claudeMd, withImport(readFileSync(claudeMd, 'utf-8'), importPath));
      return { action: 'import-added' };
  }
}

const IMPORTS_STABLE_COPY: ReadonlySet<GlobalMdAction> = new Set(['created', 'converted', 'import-refreshed', 'import-added', 'unchanged']);

export async function migrateGlobalMd(options: GlobalMdOptions): Promise<GlobalMdResult> {
  const result = await migrateClaudeMd(options);
  if (!IMPORTS_STABLE_COPY.has(result.action)) return result;
  return { ...result, copy: syncStableCopy(options.stableCopy, options.source, options.dryRun) };
}
