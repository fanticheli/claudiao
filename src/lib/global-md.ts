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

export type GlobalMdAction =
  | 'created'
  | 'converted'
  | 'import-refreshed'
  | 'import-added'
  | 'unchanged'
  | 'kept-foreign-symlink'
  | 'kept-without-import'
  | 'not-created';

export interface GlobalMdOptions {
  claudeMd: string;
  source: string;
  dryRun: boolean;
  createIfMissing: boolean;
  addImport: () => Promise<boolean>;
}

export interface GlobalMdResult {
  action: GlobalMdAction;
  backup?: string;
}

function expandHome(path: string): string {
  return path.startsWith('~/') ? join(homedir(), path.slice(2)) : path;
}

export function templateImportOf(text: string): string | null {
  return text.match(IMPORT_LINE)?.[1] ?? null;
}

export function userClaudeMd(source: string): string {
  return [
    `@${source}`,
    '',
    PERSONAL_RULES_HEADING,
    '',
    'Your own instructions go below. claudiao never edits this section; `claudiao update` only refreshes the import line above.',
    '',
  ].join('\n');
}

export function withImport(text: string, source: string): string {
  if (templateImportOf(text) !== null) return text.replace(IMPORT_LINE, `@${source}`);
  return `@${source}\n\n${text}`;
}

export function inspectGlobalMd(claudeMd: string, source: string): GlobalMdState {
  if (isSymlink(claudeMd)) {
    const target = resolveSymlinkTarget(claudeMd);
    const pointsToTemplate = target !== null && (resolve(target) === resolve(source) || resolve(target).endsWith(join('templates', TEMPLATE_FILE_NAME)));
    return pointsToTemplate ? { kind: 'legacy-symlink', target } : { kind: 'foreign-symlink', target };
  }
  if (!existsSync(claudeMd)) return { kind: 'missing' };
  const importPath = templateImportOf(readFileSync(claudeMd, 'utf-8'));
  if (importPath === null) return { kind: 'no-import' };
  const absolute = expandHome(importPath);
  return {
    kind: 'imported',
    importPath,
    resolves: existsSync(resolve(dirname(claudeMd), absolute)),
    current: resolve(dirname(claudeMd), absolute) === resolve(source),
  };
}

function writeAtomically(path: string, content: string): void {
  ensureDir(dirname(path));
  const tmp = `${path}.${process.pid}.tmp`;
  writeFileSync(tmp, content);
  renameSync(tmp, path);
}

export async function migrateGlobalMd(options: GlobalMdOptions): Promise<GlobalMdResult> {
  const { claudeMd, source, dryRun } = options;
  const state = inspectGlobalMd(claudeMd, source);

  switch (state.kind) {
    case 'missing':
      if (!options.createIfMissing) return { action: 'not-created' };
      if (!dryRun) writeAtomically(claudeMd, userClaudeMd(source));
      return { action: 'created' };

    case 'legacy-symlink': {
      const previous = state.target !== null && existsSync(state.target) ? readFileSync(state.target, 'utf-8') : null;
      const backup = previous === null ? undefined : nextFreeBackupPath(claudeMd);
      if (!dryRun) {
        if (backup !== undefined && previous !== null) writeFileSync(backup, previous);
        rmSync(claudeMd);
        writeAtomically(claudeMd, userClaudeMd(source));
      }
      return { action: 'converted', backup };
    }

    case 'foreign-symlink':
      return { action: 'kept-foreign-symlink' };

    case 'imported':
      if (state.current) return { action: 'unchanged' };
      if (!dryRun) writeAtomically(claudeMd, withImport(readFileSync(claudeMd, 'utf-8'), source));
      return { action: 'import-refreshed' };

    case 'no-import':
      if (!(await options.addImport())) return { action: 'kept-without-import' };
      if (!dryRun) writeAtomically(claudeMd, withImport(readFileSync(claudeMd, 'utf-8'), source));
      return { action: 'import-added' };
  }
}
