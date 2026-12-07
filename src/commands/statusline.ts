import chalk from 'chalk';
import inquirer from 'inquirer';
import {
  STATUSLINE_DEST,
  STATUSLINE_SCRIPT,
  isClaudiaoStatusline,
  getInstalledStatusline,
  copyStatuslineScript,
  buildStatuslineEntry,
  writeStatuslineIntoSettings,
  removeStatuslineFromSettings,
  SETTINGS_FILE,
} from '../lib/statusline.js';
import { banner, success, warn, error, info, heading, dim, separator, raw } from '../lib/format.js';

export async function installStatusline(options?: { force?: boolean; dryRun?: boolean }): Promise<void> {
  banner();
  heading('Installing the claudiao statusline');

  const dryRun = options?.dryRun ?? false;
  const force = options?.force ?? false;

  if (dryRun) {
    info('[dry-run] No changes will be made');
    raw('');
  }

  const current = getInstalledStatusline();

  if (current && !isClaudiaoStatusline(current.command) && !force) {
    warn('settings.json already has a statusLine that was not installed by claudiao.');
    dim(`Atual: ${current.command}`);
    raw('');
    const { confirm } = await inquirer.prompt<{ confirm: boolean }>([
      {
        type: 'confirm',
        name: 'confirm',
        message: 'Replace it with the claudiao statusline? (the current one will be lost)',
        default: false,
      },
    ]);
    if (!confirm) {
      warn('Cancelled. Use --force to skip this question.');
      return;
    }
  }

  raw(chalk.dim('  context-bar: shows dir, branch, model, context % used and session cost.'));
  raw(chalk.dim('  Colors: green <60%, yellow 60-85%, red >85%.'));
  raw('');

  if (dryRun) {
    info(`[dry-run] Would copy the template to ${STATUSLINE_DEST}`);
    info(`[dry-run] Would register the statusLine in ${SETTINGS_FILE}`);
    return;
  }

  const dest = copyStatuslineScript();
  success(`Script copied to ${dest}`);

  const entry = buildStatuslineEntry();
  writeStatuslineIntoSettings(entry);
  success(`statusLine registered in ${SETTINGS_FILE}`);

  separator();
  raw(chalk.green.bold('  claudiao statusline active.'));
  separator();

  raw(chalk.bold('  Next steps:'));
  raw(`  ${chalk.cyan('1.')} Open a new Claude Code session`);
  raw(`  ${chalk.cyan('2.')} The bar shows up in the footer with real-time context usage`);
  raw(`  ${chalk.cyan('3.')} Run ${chalk.yellow('claudiao statusline list')} to see the status`);
  raw(`  ${chalk.cyan('4.')} Run ${chalk.yellow('claudiao statusline uninstall')} to remove it`);
  raw('');
}

export async function uninstallStatusline(options?: { yes?: boolean }): Promise<void> {
  banner();
  heading('Removing the claudiao statusline');

  const current = getInstalledStatusline();
  if (!current) {
    info('No statusLine configured. Nothing to remove.');
    return;
  }
  if (!isClaudiaoStatusline(current.command)) {
    warn('The current statusLine was not installed by claudiao, so it will not be touched.');
    dim(`Atual: ${current.command}`);
    return;
  }

  if (!options?.yes) {
    const { confirm } = await inquirer.prompt<{ confirm: boolean }>([
      {
        type: 'confirm',
        name: 'confirm',
        message: `Remove the claudiao statusLine from ${SETTINGS_FILE}? (the script in ~/.claude/statusline/ is not deleted)`,
        default: false,
      },
    ]);
    if (!confirm) {
      warn('Cancelled.');
      return;
    }
  }

  const { removed, reason } = removeStatuslineFromSettings();
  if (!removed) {
    error(`Not removed: ${reason ?? 'unknown reason'}`);
    return;
  }

  success('statusLine removed from settings.json');
  dim(`Script at ${STATUSLINE_DEST} was kept (remove it manually if you want).`);
  raw('');
}

export function listStatusline(): void {
  banner();
  heading('claudiao statusline');

  const current = getInstalledStatusline();
  if (!current) {
    info('No statusLine configured.');
    raw('');
    dim(`Install with: ${chalk.yellow('claudiao statusline install')}`);
    raw('');
    return;
  }

  const managed = isClaudiaoStatusline(current.command);
  const label = managed ? chalk.green('managed by claudiao') : chalk.yellow('not managed by claudiao');
  raw(`  ${chalk.bold('statusLine')} ${chalk.dim('—')} ${label}`);
  dim(`type=${current.type}`);
  dim(`command=${current.command}`);
  raw('');

  if (managed) {
    raw(chalk.dim('  Script bundled:'));
    dim(`  ~/.claude/statusline/${STATUSLINE_SCRIPT}`);
    raw('');
  } else {
    raw(chalk.dim('  To replace it with the claudiao one, use:'));
    dim(`  claudiao statusline install --force`);
    raw('');
  }
}
