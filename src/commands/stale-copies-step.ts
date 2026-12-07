import { readConfig } from '../lib/disabled.js';
import { resolveActiveModules } from '../lib/modules.js';
import { findStaleCopies, refreshStaleCopies } from '../lib/stale-copies.js';
import { dim, info, success, warn } from '../lib/format.js';

export function reportStaleCopies(options: { force: boolean; dryRun: boolean }): void {
  const stale = findStaleCopies(resolveActiveModules(readConfig().modules));
  const outdated = stale.hooks.length + stale.rules.length;
  const missing = stale.missingHooks.length + stale.missingRules.length;

  if (outdated === 0 && missing === 0) {
    info('Hooks and rules of the active modules match the package');
    return;
  }

  if (outdated > 0 && options.force && !options.dryRun) {
    const result = refreshStaleCopies(stale);
    for (const file of result.hooks) success(`Updated hooks/${file}`);
    for (const name of result.rules) success(`Updated rules/${name}`);
    for (const backup of result.backups) dim(`Previous rule saved to ${backup}`);
  } else if (outdated > 0) {
    const verb = options.force ? '[dry-run] Would replace' : 'Differs from the package';
    for (const hook of stale.hooks) warn(`${verb}: hooks/${hook.file}`);
    for (const rule of stale.rules) warn(`${verb}: rules/${rule.name} (outdated or edited locally)`);
    if (!options.force) dim('Run: claudiao update --force (rules are saved to .bak before being replaced)');
  }

  for (const file of stale.missingHooks) warn(`Not installed: hooks/${file}`);
  for (const name of stale.missingRules) warn(`Not installed: rules/${name}`);
  if (missing > 0) dim('Run: claudiao install');
}
