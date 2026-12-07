import { existsSync } from 'node:fs';
import { join } from 'node:path';
import chalk from 'chalk';
import { CLAUDE_AGENTS_DIR, CLAUDE_SKILLS_DIR, CLAUDE_COMMANDS_DIR, getAgentsSource, getSkillsSource, getCommandsSource } from '../lib/paths.js';
import { createSymlink, ensureDir } from '../lib/symlinks.js';
import { disabledNames, enable, isDisabled, DisabledKind } from '../lib/disabled.js';
import { banner, success, warn, error, heading, info, dim, raw } from '../lib/format.js';

type ItemType = 'agent' | 'skill' | 'command';

const VALID_NAME = /^[a-z][a-z0-9-]*$/;

const KIND: Record<ItemType, DisabledKind> = { agent: 'agents', skill: 'skills', command: 'commands' };

function locate(type: ItemType, name: string): { source: string; target: string } | null {
  if (type === 'agent') {
    const source = getAgentsSource();
    return source ? { source: join(source, `${name}.md`), target: join(CLAUDE_AGENTS_DIR, `${name}.md`) } : null;
  }
  if (type === 'command') {
    const source = getCommandsSource();
    return source ? { source: join(source, `${name}.md`), target: join(CLAUDE_COMMANDS_DIR, `${name}.md`) } : null;
  }
  const source = getSkillsSource();
  return source ? { source: join(source, name), target: join(CLAUDE_SKILLS_DIR, name) } : null;
}

export function enableItem(type: ItemType, name: string, options?: { dryRun?: boolean }): void {
  banner();
  heading(`Reativar ${type}: ${name}`);

  if (!VALID_NAME.test(name)) {
    error(`Invalid name: "${name}". Use lowercase letters, numbers and hyphens.`);
    return;
  }

  const paths = locate(type, name);
  const hasSource = Boolean(paths) && existsSync(paths!.source);

  if (!hasSource && !isDisabled(KIND[type], name)) {
    error(`${type} "${name}" does not exist in the templates.`);
    dim(`Run \`claudiao list ${KIND[type]}\` to see what is available.`);
    return;
  }

  if (options?.dryRun) {
    info(`[dry-run] Would remove ${name} from the disabled list`);
    if (hasSource) info(`[dry-run] Would link at ${paths!.target}`);
    return;
  }

  if (!enable(KIND[type], name)) warn(`${name} was not in the disabled list.`);

  if (!hasSource) {
    warn(`${name} left the list, but its source no longer exists in the templates.`);
    raw('');
    return;
  }

  if (existsSync(paths!.target)) {
    info(`${name} is already installed.`);
  } else {
    ensureDir(type === 'skill' ? CLAUDE_SKILLS_DIR : type === 'agent' ? CLAUDE_AGENTS_DIR : CLAUDE_COMMANDS_DIR);
    createSymlink(paths!.source, paths!.target);
    success(`${name} re-enabled and linked.`);
  }
  raw('');
}

export function listDisabled(): void {
  banner();
  heading('Disabled (not recreated by update/init)');

  let total = 0;
  for (const kind of ['agents', 'skills', 'commands'] as DisabledKind[]) {
    const names = [...disabledNames(kind)];
    total += names.length;
    if (names.length === 0) continue;
    raw(`  ${chalk.bold(kind)}: ${names.join(', ')}`);
  }

  if (total === 0) info('Nothing disabled.');
  raw('');
  dim('Disable: `claudiao remove agent|skill|command <name>`. Re-enable: `claudiao enable agent|skill|command <name>`.');
}
