import chalk from 'chalk';
import inquirer from 'inquirer';
import {
  HOOK_CATEGORIES,
  HookCategory,
  copyHookScripts,
  mergeHooksIntoSettings,
  writeSettings,
  removeClaudiaoHooks,
  listInstalledHooks,
  migrateClaudiaoHookMatchers,
  parseOnlyFlag,
  SETTINGS_FILE,
} from '../lib/hooks.js';
import { banner, success, warn, error, info, heading, dim, separator, raw } from '../lib/format.js';

export async function installHooks(options?: { only?: string; dryRun?: boolean }): Promise<void> {
  banner();
  heading('Installing claudiao hooks');

  const dryRun = options?.dryRun ?? false;
  if (dryRun) {
    info('[dry-run] No changes will be made');
    raw('');
  }

  // Silently heal hooks installed by older claudiao versions whose
  // matcher drifted (e.g. migration shipped as 'Write' in 1.2.0 and is
  // 'Write|Edit' from 1.2.1 on).
  if (!dryRun) {
    const migrated = migrateClaudiaoHookMatchers();
    if (migrated > 0) {
      dim(`Migrated ${migrated} hook(s) with outdated matchers from previous versions.`);
    }
  }

  // Resolve categorias a instalar
  let selected: HookCategory[];
  if (options?.only) {
    const parsed = parseOnlyFlag(options.only);
    if (!parsed.ok) {
      error(`Unknown categories: ${parsed.invalid.join(', ')}`);
      dim(`Available: ${HOOK_CATEGORIES.map((c) => c.id).join(', ')}`);
      process.exitCode = 1;
      return;
    }
    if (parsed.categories.length === 0) {
      error('No category given in --only.');
      process.exitCode = 1;
      return;
    }
    selected = parsed.categories;
  } else {
    // Interactive: multi-select
    raw(chalk.dim('  Hooks remind, validate or block at key moments of the session.'));
    raw(chalk.dim('  Their messages are injected into Claude\'s context.'));
    raw('');

    const { picked } = await inquirer.prompt<{ picked: string[] }>([
      {
        type: 'checkbox',
        name: 'picked',
        message: 'Select hooks to install (space to toggle, enter to confirm):',
        choices: HOOK_CATEGORIES.map((c) => ({
          name: `${chalk.bold(c.name)} ${chalk.dim('— ' + c.description)}`,
          value: c.id,
          checked: true,
        })),
      },
    ]);

    if (picked.length === 0) {
      warn('No hook selected. Aborting.');
      return;
    }

    selected = HOOK_CATEGORIES.filter((c) => picked.includes(c.id));
  }

  // Shows what will be done
  raw('');
  for (const cat of selected) {
    info(`${chalk.bold(cat.name)} — ${chalk.dim(cat.description)}`);
  }
  raw('');

  if (dryRun) {
    info(`[dry-run] Would copy ${selected.length} script(s) to ~/.claude/hooks/`);
    info(`[dry-run] Would merge into ${SETTINGS_FILE}`);
    return;
  }

  // Copy scripts
  const copied = copyHookScripts(selected);
  success(`${copied.length} script(s) copied to ~/.claude/hooks/`);

  // Merge into settings.json
  const settings = mergeHooksIntoSettings(selected);
  writeSettings(settings);
  success(`Hooks registered in ${SETTINGS_FILE}`);

  separator();
  raw(chalk.green.bold('  claudiao hooks active.'));
  separator();

  raw(chalk.bold('  Next steps:'));
  raw(`  ${chalk.cyan('1.')} Open a new Claude Code session (hooks load on SessionStart)`);
  raw(`  ${chalk.cyan('2.')} Edit an endpoint, component or migration and the reminder shows up automatically`);
  raw(`  ${chalk.cyan('3.')} Run ${chalk.yellow('claudiao hooks list')} to see what is active`);
  raw(`  ${chalk.cyan('4.')} Run ${chalk.yellow('claudiao hooks uninstall')} to remove them`);
  raw('');
}

export async function uninstallHooks(options?: { yes?: boolean; only?: string }): Promise<void> {
  banner();
  heading('Removing claudiao hooks');

  let filterIds: string[] | undefined;
  if (options?.only) {
    const parsed = parseOnlyFlag(options.only);
    if (!parsed.ok) {
      error(`Unknown categories: ${parsed.invalid.join(', ')}`);
      dim(`Available: ${HOOK_CATEGORIES.map((c) => c.id).join(', ')}`);
      process.exitCode = 1;
      return;
    }
    if (parsed.categories.length === 0) {
      error('No category given in --only.');
      process.exitCode = 1;
      return;
    }
    filterIds = parsed.categories.map((c) => c.id);
  }

  const installed = listInstalledHooks();
  if (installed.length === 0) {
    info('No claudiao hooks installed. Nothing to remove.');
    return;
  }

  const targeted = filterIds
    ? installed.filter((h) => h.category !== null && filterIds!.includes(h.category))
    : installed;

  if (targeted.length === 0) {
    info('No installed hooks match --only. Nothing to remove.');
    return;
  }

  raw(chalk.dim(`  ${targeted.length} claudiao hook(s) to remove:`));
  for (const h of targeted) {
    const matcherLabel = h.matcher.length > 0 ? h.matcher : '(none)';
    raw(`    - ${h.event} / matcher=${chalk.dim(matcherLabel)} / category=${chalk.yellow(h.category ?? '?')}`);
  }
  raw('');

  if (!options?.yes) {
    const message = filterIds
      ? `Remove hooks of categories [${filterIds.join(', ')}]? (scripts in ~/.claude/hooks/ are not deleted)`
      : 'Remove all claudiao hooks? (scripts in ~/.claude/hooks/ are not deleted)';
    const { confirm } = await inquirer.prompt<{ confirm: boolean }>([
      {
        type: 'confirm',
        name: 'confirm',
        message,
        default: false,
      },
    ]);
    if (!confirm) {
      warn('Cancelled.');
      return;
    }
  }

  const { removedCount, categoriesRemoved } = removeClaudiaoHooks(filterIds);

  if (removedCount === 0) {
    info('Nothing was removed.');
    return;
  }

  success(`${removedCount} hook(s) removed from settings.json`);
  if (categoriesRemoved.length > 0) {
    dim(`Categories: ${categoriesRemoved.join(', ')}`);
  }
  dim('The scripts in ~/.claude/hooks/ were kept (remove them manually if you want).');
  raw('');
}

export function listHooks(): void {
  banner();
  heading('Installed claudiao hooks');

  const installed = listInstalledHooks();

  if (installed.length === 0) {
    info('No claudiao hooks installed.');
    raw('');
    dim(`Install with: ${chalk.yellow('claudiao hooks install')}`);
    raw('');
    raw(chalk.bold('  Available categories:'));
    for (const cat of HOOK_CATEGORIES) {
      raw(`    ${chalk.yellow(cat.id.padEnd(12))}${chalk.dim(cat.description)}`);
    }
    raw('');
    return;
  }

  const byCategory = new Map<string, typeof installed>();
  for (const h of installed) {
    const key = h.category ?? h.command;
    byCategory.set(key, [...(byCategory.get(key) ?? []), h]);
  }

  for (const [key, entries] of byCategory) {
    const cat = HOOK_CATEGORIES.find((c) => c.id === key);
    const name = cat?.name ?? 'desconhecido';
    const events = entries.map((e) => e.event).join(', ');
    const matcherLabel = entries.find((e) => e.matcher.length > 0)?.matcher ?? '(none)';
    raw(`  ${chalk.green('●')} ${chalk.bold(name)} ${chalk.dim('[' + key + ']')}`);
    dim(`events=${events}  matcher=${matcherLabel}`);
    dim(`script=${entries[0].command}`);
    raw('');
  }

  raw(chalk.bold('  Categories not installed:'));
  const installedIds = new Set(installed.map((h) => h.category));
  const available = HOOK_CATEGORIES.filter((c) => !installedIds.has(c.id));
  if (available.length === 0) {
    dim('(all installed)');
  } else {
    for (const cat of available) {
      raw(`    ${chalk.dim('○')} ${chalk.yellow(cat.id.padEnd(12))}${chalk.dim(cat.description)}`);
    }
  }
  raw('');
}
