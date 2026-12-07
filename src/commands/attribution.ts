import chalk from 'chalk';
import { readSettings, SETTINGS_FILE } from '../lib/hooks.js';
import {
  disableAttribution,
  enableAttribution,
  getAttributionState,
  type AttributionState,
} from '../lib/attribution.js';
import { banner, success, info, heading, dim, raw } from '../lib/format.js';

const STATE_LABEL: Record<AttributionState, string> = {
  disabled: chalk.green('disabled'),
  enabled: chalk.yellow('enabled (Claude Code default)'),
  partial: chalk.yellow('partial'),
};

export async function attributionOff(): Promise<void> {
  banner();
  heading('Disabling Claude Code attribution');
  dim('Removes "🤖 Generated with Claude Code" from PRs and "Co-Authored-By: Claude" from commits');
  raw('');

  const result = disableAttribution();
  if (result.changed) {
    success('Attribution disabled in ~/.claude/settings.json');
    dim('attribution.commit = "", attribution.pr = "", includeCoAuthoredBy = false');
  } else {
    info('Attribution was already disabled');
  }
  raw('');
  dim('Jira, Slack and docs are covered by the rule in the global CLAUDE.md, not by this setting.');
}

export async function attributionOn(): Promise<void> {
  banner();
  heading('Re-enabling Claude Code attribution');
  raw('');

  const result = enableAttribution();
  if (result.changed) {
    success('Attribution re-enabled (keys removed from settings.json)');
  } else {
    info('Attribution was already at the Claude Code default');
  }
}

export function attributionStatus(): void {
  banner();
  heading('Claude Code attribution status');
  raw('');

  const state = getAttributionState(readSettings());
  raw(`  Estado: ${STATE_LABEL[state]}`);
  dim(`  Config: ${SETTINGS_FILE}`);
  raw('');

  if (state !== 'disabled') {
    dim('Run `claudiao attribution off` to disable it.');
  }
}
