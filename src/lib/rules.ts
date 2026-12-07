import { existsSync, readdirSync, readFileSync, copyFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { CLAUDE_DIR, getTemplatesPath } from './paths.js';
import { ensureDir } from './symlinks.js';
import { belongsToActiveModule, type ModuleId } from './modules.js';

export const RULES_DIR = join(CLAUDE_DIR, 'rules');

export interface RuleStatus {
  name: string;
  source: string;
  destination: string;
  state: 'missing' | 'identical' | 'different';
}

export interface RuleSyncResult {
  installed: string[];
  removed: string[];
  keptModified: string[];
  keptInactive: string[];
}

export function rulesSource(): string {
  return join(getTemplatesPath(), 'rules');
}

function ruleStatus(name: string): RuleStatus {
  const from = join(rulesSource(), name);
  const to = join(RULES_DIR, name);
  if (!existsSync(to)) return { name, source: from, destination: to, state: 'missing' };
  const same = readFileSync(from, 'utf-8') === readFileSync(to, 'utf-8');
  return { name, source: from, destination: to, state: same ? 'identical' : 'different' };
}

function bundledRuleNames(): string[] {
  const source = rulesSource();
  if (!existsSync(source)) return [];
  return readdirSync(source).filter((file) => file.endsWith('.md')).sort();
}

export function availableRules(active?: ModuleId[]): RuleStatus[] {
  return bundledRuleNames()
    .filter((name) => active === undefined || belongsToActiveModule('rules', name, active))
    .map(ruleStatus);
}

export function installRules(rules: RuleStatus[], force: boolean): RuleStatus[] {
  const installable = rules.filter((rule) => rule.state === 'missing' || force);
  if (installable.length === 0) return [];
  ensureDir(RULES_DIR);
  for (const rule of installable) copyFileSync(rule.source, rule.destination);
  return installable;
}

export function syncModuleRules(active: ModuleId[], dryRun: boolean): RuleSyncResult {
  const result: RuleSyncResult = { installed: [], removed: [], keptModified: [], keptInactive: [] };
  for (const name of bundledRuleNames()) {
    const rule = ruleStatus(name);
    const wanted = belongsToActiveModule('rules', name, active);
    if (wanted && rule.state === 'missing') {
      result.installed.push(name);
      if (!dryRun) installRules([rule], false);
    } else if (wanted && rule.state === 'different') {
      result.keptModified.push(name);
    } else if (!wanted && rule.state === 'identical') {
      result.removed.push(name);
      if (!dryRun) rmSync(rule.destination);
    } else if (!wanted && rule.state === 'different') {
      result.keptInactive.push(name);
    }
  }
  return result;
}
