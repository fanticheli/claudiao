import chalk from 'chalk';
import { availableRules, installRules, RULES_DIR } from '../lib/rules.js';
import { readConfig } from '../lib/disabled.js';
import { belongsToActiveModule, claimedBy, resolveActiveModules } from '../lib/modules.js';
import { banner, success, warn, info, heading, dim, raw } from '../lib/format.js';

export function installRulesCommand(options?: { force?: boolean; dryRun?: boolean }): void {
  banner();
  heading('Installing global rules in ~/.claude/rules');

  const rules = availableRules(resolveActiveModules(readConfig().modules));
  if (rules.length === 0) {
    warn('No rules found in templates/rules.');
    return;
  }

  const pending = rules.filter((rule) => rule.state === 'missing' || options?.force);
  if (options?.dryRun) {
    for (const rule of pending) info(`[dry-run] ${rule.name} would be written to ${rule.destination}`);
    if (pending.length === 0) info('[dry-run] Nothing to do');
    return;
  }

  const installed = installRules(rules, options?.force ?? false);
  for (const rule of installed) success(`${rule.name} installed`);

  const skipped = rules.filter((rule) => rule.state === 'different' && !options?.force);
  for (const rule of skipped) {
    warn(`${rule.name} already exists and differs; kept. Use --force to overwrite.`);
  }

  if (installed.length === 0 && skipped.length === 0) info('Everything was already up to date.');
  raw('');
  dim(`Claude Code loads the rules in every session from ${RULES_DIR}`);
}

export function listRulesCommand(): void {
  banner();
  heading('Global rules');
  const rules = availableRules();
  if (rules.length === 0) {
    warn('No rules found in templates/rules.');
    return;
  }
  const active = resolveActiveModules(readConfig().modules);
  const label = { missing: chalk.red('not installed'), identical: chalk.green('installed'), different: chalk.yellow('modified locally') };
  for (const rule of rules) {
    const owner = claimedBy('rules', rule.name) ?? 'core';
    const moduleState = belongsToActiveModule('rules', rule.name, active) ? '' : chalk.dim(` (module ${owner} inactive)`);
    raw(`  ${chalk.bold(rule.name)} ${label[rule.state]}${moduleState}`);
    dim(rule.destination);
  }
  raw('');
}
