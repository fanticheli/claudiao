import { chmodSync, copyFileSync, existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { getTemplatesPath } from './paths.js';
import { HOOKS_DIR } from './hooks.js';
import { availableRules, type RuleStatus } from './rules.js';
import { categoriesForModules } from './setup.js';
import { ensureDir, nextFreeBackupPath } from './symlinks.js';
import type { ModuleId } from './modules.js';

export interface StaleHookFile {
  file: string;
  executable: boolean;
}

export interface StaleCopies {
  hooks: StaleHookFile[];
  missingHooks: string[];
  rules: RuleStatus[];
  missingRules: string[];
}

export interface RefreshResult {
  hooks: string[];
  rules: string[];
  backups: string[];
}

function sameBytes(left: string, right: string): boolean {
  return readFileSync(left).equals(readFileSync(right));
}

export function findStaleCopies(active: ModuleId[]): StaleCopies {
  const source = join(getTemplatesPath(), 'hooks');
  const hooks: StaleHookFile[] = [];
  const missingHooks: string[] = [];
  const seen = new Set<string>();
  for (const category of categoriesForModules(active)) {
    for (const file of [category.script, ...(category.extraFiles ?? [])]) {
      if (seen.has(file)) continue;
      seen.add(file);
      const template = join(source, file);
      const installed = join(HOOKS_DIR, file);
      if (!existsSync(template)) continue;
      if (!existsSync(installed)) missingHooks.push(file);
      else if (!sameBytes(template, installed)) hooks.push({ file, executable: file === category.script });
    }
  }
  const ruleStates = availableRules(active);
  const rules = ruleStates.filter((rule) => rule.state === 'different');
  const missingRules = ruleStates.filter((rule) => rule.state === 'missing').map((rule) => rule.name);
  return { hooks, missingHooks, rules, missingRules };
}

export function refreshStaleCopies(stale: StaleCopies): RefreshResult {
  const source = join(getTemplatesPath(), 'hooks');
  const result: RefreshResult = { hooks: [], rules: [], backups: [] };
  for (const hook of stale.hooks) {
    const destination = join(HOOKS_DIR, hook.file);
    ensureDir(dirname(destination));
    copyFileSync(join(source, hook.file), destination);
    if (hook.executable) chmodSync(destination, 0o755);
    result.hooks.push(hook.file);
  }
  for (const rule of stale.rules) {
    const backup = nextFreeBackupPath(rule.destination);
    copyFileSync(rule.destination, backup);
    copyFileSync(rule.source, rule.destination);
    result.rules.push(rule.name);
    result.backups.push(backup);
  }
  return result;
}
