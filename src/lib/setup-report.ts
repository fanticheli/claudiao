import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { HOOK_CATEGORIES, categoryEvents, isClaudiaoHook, type HookCategory, type SettingsJson } from './hooks.js';
import { belongsToActiveModule, type ModuleId } from './modules.js';

export const SETUP_DEPENDENCIES = ['eslint', 'tsc', 'gitleaks', 'jq', 'bwrap', 'socat'];

export type HookDriftState = 'ok' | 'missing-file' | 'differs' | 'not-registered';

export interface HookDrift {
  category: string;
  script: string;
  state: HookDriftState;
}

export interface MemoryFile {
  path: string;
  tokens: number;
}

export interface OrphanWorktree {
  repo: string;
  path: string;
  branch: string;
  reason: 'prunable' | 'merged-clean';
}

export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

export function importsIn(text: string): string[] {
  const imports: string[] = [];
  let insideFence = false;
  for (const line of text.split('\n')) {
    if (/^\s*```/.test(line)) {
      insideFence = !insideFence;
      continue;
    }
    if (insideFence) continue;
    for (const match of line.matchAll(/(?:^|\s)@((?:~\/|\.{1,2}\/|\/)?[\w.\-/]+\.md)\b/g)) imports.push(match[1]);
  }
  return imports;
}

function resolveImport(reference: string, fromFile: string, home: string): string {
  if (reference.startsWith('~/')) return join(home, reference.slice(2));
  return isAbsolute(reference) ? reference : resolve(dirname(fromFile), reference);
}

export function memoryFilesFor(cwd: string, claudeDir: string, home: string): string[] {
  const roots: string[] = [join(claudeDir, 'CLAUDE.md')];
  const rulesDir = join(claudeDir, 'rules');
  if (existsSync(rulesDir)) {
    for (const file of readdirSync(rulesDir).sort()) if (file.endsWith('.md')) roots.push(join(rulesDir, file));
  }
  const ancestors: string[] = [];
  let current = resolve(cwd);
  while (true) {
    ancestors.unshift(current);
    const parent = dirname(current);
    if (parent === current) break;
    current = parent;
  }
  for (const directory of ancestors) {
    roots.push(join(directory, 'CLAUDE.md'), join(directory, '.claude', 'CLAUDE.md'), join(directory, 'CLAUDE.local.md'));
  }
  const seen = new Set<string>();
  const ordered: string[] = [];
  const visit = (file: string, depth: number): void => {
    if (seen.has(file) || depth > 5 || !existsSync(file) || !statSync(file).isFile()) return;
    seen.add(file);
    ordered.push(file);
    for (const reference of importsIn(readFileSync(file, 'utf-8'))) visit(resolveImport(reference, file, home), depth + 1);
  };
  for (const root of roots) visit(root, 0);
  return ordered;
}

export function measureMemoryFiles(files: string[]): MemoryFile[] {
  return files.map((path) => ({ path, tokens: estimateTokens(readFileSync(path, 'utf-8')) }));
}

export interface PackageContext {
  loaded: MemoryFile[];
  notLoaded: MemoryFile[];
}

export function packageContext(templatesDir: string, active: ModuleId[]): PackageContext {
  const globalMd = join(templatesDir, 'global-CLAUDE.md');
  const rulesDir = join(templatesDir, 'rules');
  const rules = existsSync(rulesDir) ? readdirSync(rulesDir).filter((file) => file.endsWith('.md')).sort() : [];
  const measure = (name: string, path: string): MemoryFile => ({ path: name, tokens: estimateTokens(readFileSync(path, 'utf-8')) });
  const loaded = existsSync(globalMd) ? [measure('global-CLAUDE.md', globalMd)] : [];
  const notLoaded: MemoryFile[] = [];
  for (const rule of rules) {
    const file = measure(`rules/${rule}`, join(rulesDir, rule));
    if (belongsToActiveModule('rules', rule, active)) loaded.push(file);
    else notLoaded.push(file);
  }
  return { loaded, notLoaded };
}

export function commandOnPath(name: string): boolean {
  const result = spawnSync('sh', ['-c', `command -v ${name}`], { stdio: 'ignore' });
  return result.status === 0;
}

export function localBinary(cwd: string, name: string): boolean {
  let current = resolve(cwd);
  while (true) {
    if (existsSync(join(current, 'node_modules', '.bin', name))) return true;
    const parent = dirname(current);
    if (parent === current) return false;
    current = parent;
  }
}

export function dependencyStatus(cwd: string, lookup: (name: string) => boolean = commandOnPath): Record<string, boolean> {
  const status: Record<string, boolean> = {};
  for (const name of SETUP_DEPENDENCIES) {
    status[name] = lookup(name) || ((name === 'eslint' || name === 'tsc') && localBinary(cwd, name));
  }
  return status;
}

function registeredScripts(settings: SettingsJson): Map<string, Set<string>> {
  const registered = new Map<string, Set<string>>();
  for (const [event, list] of Object.entries(settings.hooks ?? {})) {
    for (const matcher of list ?? []) {
      for (const hook of matcher.hooks) {
        if (hook.type !== 'command') continue;
        const script = hook.command.split('/').pop() ?? '';
        const events = registered.get(script) ?? new Set<string>();
        events.add(event);
        registered.set(script, events);
      }
    }
  }
  return registered;
}

export function hookDrift(categories: HookCategory[], templatesHooksDir: string, installedHooksDir: string, settings: SettingsJson): HookDrift[] {
  const registered = registeredScripts(settings);
  return categories.map((category) => {
    const installed = join(installedHooksDir, category.script);
    const template = join(templatesHooksDir, category.script);
    let state: HookDriftState = 'ok';
    if (!existsSync(installed)) state = 'missing-file';
    else if (existsSync(template) && !readFileSync(installed).equals(readFileSync(template))) state = 'differs';
    const events = registered.get(category.script);
    if (state === 'ok' && (!events || categoryEvents(category).some((event) => !events.has(event)))) state = 'not-registered';
    return { category: category.id, script: category.script, state };
  });
}

export function unknownClaudiaoHooks(settings: SettingsJson): string[] {
  const known = new Set(HOOK_CATEGORIES.map((category) => category.script));
  const unknown = new Set<string>();
  for (const list of Object.values(settings.hooks ?? {})) {
    for (const matcher of list ?? []) {
      for (const hook of matcher.hooks) {
        if (hook.type !== 'command' || !isClaudiaoHook(hook.command)) continue;
        const script = hook.command.split('/').pop() ?? '';
        if (!known.has(script)) unknown.add(script);
      }
    }
  }
  return [...unknown].sort();
}

function git(args: string[]): { ok: boolean; stdout: string } {
  const result = spawnSync('git', args, { encoding: 'utf-8', timeout: 20_000 });
  return { ok: result.status === 0, stdout: result.stdout ?? '' };
}

interface WorktreeEntry {
  path: string;
  head: string;
  branch: string;
  prunable: boolean;
}

export function parseWorktreeList(porcelain: string): WorktreeEntry[] {
  return porcelain
    .split(/\n\n+/)
    .map((block) => block.trim())
    .filter((block) => block.length > 0)
    .map((block) => {
      const lines = block.split('\n');
      const value = (key: string): string => lines.find((line) => line.startsWith(`${key} `))?.slice(key.length + 1) ?? '';
      return {
        path: value('worktree'),
        head: value('HEAD'),
        branch: value('branch').replace(/^refs\/heads\//, '') || '(detached)',
        prunable: lines.some((line) => line === 'prunable' || line.startsWith('prunable ')),
      };
    })
    .slice(1);
}

function defaultBranch(repo: string): string | null {
  const symbolic = git(['-C', repo, 'symbolic-ref', '-q', '--short', 'refs/remotes/origin/HEAD']);
  if (symbolic.ok && symbolic.stdout.trim()) return symbolic.stdout.trim();
  for (const candidate of ['origin/main', 'origin/master']) {
    if (git(['-C', repo, 'rev-parse', '--verify', '-q', candidate]).ok) return candidate;
  }
  return null;
}

export function orphanWorktrees(roots: string[]): OrphanWorktree[] {
  const orphans: OrphanWorktree[] = [];
  for (const root of roots) {
    if (!existsSync(root)) continue;
    for (const entry of readdirSync(root, { withFileTypes: true })) {
      const repo = join(root, entry.name);
      if (!entry.isDirectory() || !existsSync(join(repo, '.git')) || !statSync(join(repo, '.git')).isDirectory()) continue;
      const list = git(['-C', repo, 'worktree', 'list', '--porcelain']);
      if (!list.ok) continue;
      const base = defaultBranch(repo);
      for (const worktree of parseWorktreeList(list.stdout)) {
        if (worktree.prunable || !existsSync(worktree.path)) {
          orphans.push({ repo, path: worktree.path, branch: worktree.branch, reason: 'prunable' });
          continue;
        }
        if (!base) continue;
        const clean = git(['-C', worktree.path, 'status', '--porcelain']);
        const merged = git(['-C', repo, 'merge-base', '--is-ancestor', worktree.head, base]).ok;
        if (clean.ok && clean.stdout.trim() === '' && merged) {
          orphans.push({ repo, path: worktree.path, branch: worktree.branch, reason: 'merged-clean' });
        }
      }
    }
  }
  return orphans;
}
