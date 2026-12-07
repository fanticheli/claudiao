import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import chalk from 'chalk';
import inquirer from 'inquirer';
import { CLAUDE_AGENTS_DIR, CLAUDE_SKILLS_DIR, CLAUDE_COMMANDS_DIR, getAgentsSavePath, getCommandsSavePath } from '../lib/paths.js';
import { removeSymlink, isSymlink } from '../lib/symlinks.js';
import { banner, success, error, heading, warn, info, dim, raw } from '../lib/format.js';
import { dryRunnable } from '../lib/dry-run.js';
import { disable, DisabledKind } from '../lib/disabled.js';

function registerDisabled(kind: DisabledKind, singular: string, name: string): void {
  if (disable(kind, name)) {
    dim(`Recorded as disabled: \`claudiao update\` will not recreate it. Re-enable it with \`claudiao enable ${singular} ${name}\`.`);
  }
}

export async function removeAgent(name: string, options?: { dryRun?: boolean }): Promise<void> {
  const dryRun = options?.dryRun ?? false;
  banner();
  heading(`Remove agent: ${name}`);

  if (dryRun) {
    info('[dry-run] No changes will be made');
    raw('');
  }

  const symlinkPath = join(CLAUDE_AGENTS_DIR, `${name}.md`);

  if (!existsSync(symlinkPath)) {
    error(`Agent "${name}" not found in ~/.claude/agents/`);
    dim('Run `claudiao list agents` to see what is available.');
    return;
  }

  const { confirm } = await inquirer.prompt([{
    type: 'confirm',
    name: 'confirm',
    message: `Remove agent "${name}"?`,
    default: false,
  }]);

  if (!confirm) {
    raw(chalk.dim('  Cancelled.'));
    return;
  }

  const isLink = isSymlink(symlinkPath);
  const dryRemoveMsg = isLink
    ? `Would remove symlink: ~/.claude/agents/${name}.md`
    : `Would remove file: ~/.claude/agents/${name}.md`;

  dryRunnable({ dryRun }, () => {
    const removed = removeSymlink(symlinkPath);
    if (removed) {
      success(`Symlink removed: ~/.claude/agents/${name}.md`);
      registerDisabled('agents', 'agent', name);
    } else {
      rmSync(symlinkPath);
      success(`File removed: ~/.claude/agents/${name}.md`);
      registerDisabled('agents', 'agent', name);
    }
  }, dryRemoveMsg);

  // Ask if should also remove source
  const savePath = getAgentsSavePath();
  if (savePath) {
    const sourcePath = join(savePath, `${name}.md`);
    if (existsSync(sourcePath)) {
      if (dryRun) {
        info(`[dry-run] Would ask whether to remove the source: ${sourcePath}`);
      } else {
        const { removeSource } = await inquirer.prompt([{
          type: 'confirm',
          name: 'removeSource',
          message: 'Also remove the source file from the repository?',
          default: false,
        }]);

        if (removeSource) {
          rmSync(sourcePath);
          success(`Source removed: ${sourcePath}`);
        }
      }
    }
  }

  raw('');
}

export async function removeCommand(name: string, options?: { dryRun?: boolean }): Promise<void> {
  const dryRun = options?.dryRun ?? false;
  banner();
  heading(`Remove slash command: /${name}`);

  if (dryRun) {
    info('[dry-run] No changes will be made');
    raw('');
  }

  const symlinkPath = join(CLAUDE_COMMANDS_DIR, `${name}.md`);

  if (!existsSync(symlinkPath)) {
    error(`Command "/${name}" not found in ~/.claude/commands/`);
    dim('Run `claudiao list commands` to see what is available.');
    return;
  }

  const { confirm } = await inquirer.prompt([{
    type: 'confirm',
    name: 'confirm',
    message: `Remove command "/${name}"?`,
    default: false,
  }]);

  if (!confirm) {
    raw(chalk.dim('  Cancelled.'));
    return;
  }

  const isLink = isSymlink(symlinkPath);
  const dryRemoveMsg = isLink
    ? `Would remove symlink: ~/.claude/commands/${name}.md`
    : `Would remove file: ~/.claude/commands/${name}.md`;

  dryRunnable({ dryRun }, () => {
    const removed = removeSymlink(symlinkPath);
    if (removed) {
      success(`Symlink removed: ~/.claude/commands/${name}.md`);
      registerDisabled('commands', 'command', name);
    } else {
      rmSync(symlinkPath);
      success(`File removed: ~/.claude/commands/${name}.md`);
      registerDisabled('commands', 'command', name);
    }
  }, dryRemoveMsg);

  // Ask if should also remove source
  const savePath = getCommandsSavePath();
  if (savePath) {
    const sourcePath = join(savePath, `${name}.md`);
    if (existsSync(sourcePath)) {
      if (dryRun) {
        info(`[dry-run] Would ask whether to remove the source: ${sourcePath}`);
      } else {
        const { removeSource } = await inquirer.prompt([{
          type: 'confirm',
          name: 'removeSource',
          message: 'Also remove the source file from the repository?',
          default: false,
        }]);

        if (removeSource) {
          rmSync(sourcePath);
          success(`Source removed: ${sourcePath}`);
        }
      }
    }
  }

  raw('');
}

export async function removeSkill(name: string, options?: { dryRun?: boolean }): Promise<void> {
  const dryRun = options?.dryRun ?? false;
  banner();
  heading(`Remove skill: ${name}`);

  if (dryRun) {
    info('[dry-run] No changes will be made');
    raw('');
  }

  const symlinkPath = join(CLAUDE_SKILLS_DIR, name);

  if (!existsSync(symlinkPath)) {
    error(`Skill "${name}" not found in ~/.claude/skills/`);
    dim('Run `claudiao list skills` to see what is available.');
    return;
  }

  const { confirm } = await inquirer.prompt([{
    type: 'confirm',
    name: 'confirm',
    message: `Remove skill "/${name}"?`,
    default: false,
  }]);

  if (!confirm) {
    raw(chalk.dim('  Cancelled.'));
    return;
  }

  const isLink = isSymlink(symlinkPath);
  const dryRemoveMsg = isLink
    ? `Would remove symlink: ~/.claude/skills/${name}`
    : `Would remove directory: ~/.claude/skills/${name}`;

  dryRunnable({ dryRun }, () => {
    const removed = removeSymlink(symlinkPath);
    if (removed) {
      success(`Symlink removed: ~/.claude/skills/${name}`);
      registerDisabled('skills', 'skill', name);
    } else {
      rmSync(symlinkPath, { recursive: true });
      success(`Directory removed: ~/.claude/skills/${name}`);
      registerDisabled('skills', 'skill', name);
    }
  }, dryRemoveMsg);

  raw('');
}
